"""Messenger against a real database: polls from start to close, forwarding a NAS card,
messages whose sender is gone, and the lists built from a conversation."""

from __future__ import annotations

import uuid

import pytest
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import BadRequestError, NotFoundError
from app.models.message import ChatConversation, ChatMessage, ChatPoll
from app.models.nas import NasShareGrant
from app.models.user import User
from app.modules.messages.service import MessageService
from app.schemas.message import (
    MAX_POLL_OPTION_LENGTH,
    MAX_POLL_QUESTION_LENGTH,
    ChatConversationRead,
    ChatMessageRead,
    ChatPollRead,
)
from app.schemas.nas import NasRecipient, NasShareCreate
from tests.integration.test_nas_sharing import (  # noqa: F401 - fixture
    FakeNas,
    _setup,
    _sharing,
    _user,
    nas,
)

pytestmark = pytest.mark.integration


async def _group(session: AsyncSession) -> tuple[User, User, ChatConversationRead, MessageService]:
    alice, bob = await _user(session), await _user(session)
    service = MessageService(session)
    chat = await service.create_group(alice, title="Lunch", member_ids=[bob.id])
    return alice, bob, chat, service


def _poll(message: ChatMessageRead) -> ChatPollRead:
    assert message.poll is not None
    return message.poll


def _votes(message: ChatMessageRead) -> dict[str, int]:
    return {option.text: option.vote_count for option in _poll(message).options}


# ---------------------------------------------------------------------- polls


async def test_a_poll_is_tidied_and_checked_before_it_is_posted(session: AsyncSession) -> None:
    alice, _bob, chat, service = await _group(session)

    created = await service.create_poll(
        alice, chat.id, question="  Where? ", options=[" Pho ", "", "pho", "Bun cha"]
    )
    assert _poll(created).question == "Where?"
    assert _votes(created) == {"Pho": 0, "Bun cha": 0}

    with pytest.raises(BadRequestError, match=f"question cannot exceed {MAX_POLL_QUESTION_LENGTH}"):
        await service.create_poll(
            alice, chat.id, question="x" * (MAX_POLL_QUESTION_LENGTH + 1), options=["a", "b"]
        )
    with pytest.raises(BadRequestError, match=f"options cannot exceed {MAX_POLL_OPTION_LENGTH}"):
        await service.create_poll(
            alice, chat.id, question="Q", options=["a", "b" * (MAX_POLL_OPTION_LENGTH + 1)]
        )
    assert len((await session.scalars(select(ChatPoll))).all()) == 1


async def test_a_single_choice_poll_moves_the_vote(session: AsyncSession) -> None:
    alice, bob, chat, service = await _group(session)
    poll = _poll(
        await service.create_poll(
            alice, chat.id, question="Day?", options=["Mon", "Tue"], allow_multiple=False
        )
    )
    monday, tuesday = poll.options

    await service.toggle_poll_vote(alice, poll.id, option_id=monday.id)
    await service.toggle_poll_vote(bob, poll.id, option_id=monday.id)
    moved = await service.toggle_poll_vote(bob, poll.id, option_id=tuesday.id)
    assert _votes(moved) == {"Mon": 1, "Tue": 1}

    # Suggesting an option is voting for it, so the vote moves there too.
    added = await service.add_poll_option(bob, poll.id, text=" Wed ")
    assert _votes(added) == {"Mon": 1, "Tue": 0, "Wed": 1}
    assert _poll(added).total_voters == 2
    assert [o.text for o in _poll(added).options if o.voted_by_me] == ["Wed"]


async def test_a_multiple_choice_poll_keeps_every_vote(session: AsyncSession) -> None:
    alice, _bob, chat, service = await _group(session)
    poll = _poll(
        await service.create_poll(alice, chat.id, question="Toppings?", options=["A", "B"])
    )
    await service.toggle_poll_vote(alice, poll.id, option_id=poll.options[0].id)
    await service.toggle_poll_vote(alice, poll.id, option_id=poll.options[1].id)

    added = await service.add_poll_option(alice, poll.id, text="C")

    assert _votes(added) == {"A": 1, "B": 1, "C": 1}
    assert _poll(added).total_votes == 3 and _poll(added).total_voters == 1


async def test_options_are_checked_and_a_closed_poll_takes_no_more(session: AsyncSession) -> None:
    alice, bob, chat, service = await _group(session)
    poll = _poll(await service.create_poll(alice, chat.id, question="Q", options=["A", "B"]))

    with pytest.raises(BadRequestError, match="cannot be empty"):
        await service.add_poll_option(bob, poll.id, text="   ")
    with pytest.raises(BadRequestError, match="cannot exceed"):
        await service.add_poll_option(bob, poll.id, text="x" * (MAX_POLL_OPTION_LENGTH + 1))

    closed = _poll(await service.close_poll(alice, poll.id))
    assert closed.is_closed and closed.closed_at is not None
    with pytest.raises(BadRequestError, match="has been closed"):
        await service.add_poll_option(bob, poll.id, text="Late")
    # Closing it twice keeps the time it was really closed.
    assert _poll(await service.close_poll(alice, poll.id)).closed_at == closed.closed_at


async def test_a_poll_cannot_be_edited_and_goes_with_its_message(session: AsyncSession) -> None:
    alice, bob, chat, service = await _group(session)
    message = await service.create_poll(alice, chat.id, question="Q", options=["A", "B"])
    poll = _poll(message)

    with pytest.raises(BadRequestError, match="Polls cannot be edited"):
        await service.edit_message(alice, message.id, body="Another question")

    await service.unsend_message(alice, message.id, storage=None)  # type: ignore[arg-type]
    with pytest.raises(NotFoundError):
        await service.toggle_poll_vote(bob, poll.id, option_id=poll.options[0].id)
    with pytest.raises(NotFoundError):
        await service.close_poll(alice, uuid.uuid4())


# ----------------------------------------------------------------- forwarding


async def test_the_owner_forwards_a_nas_card_and_the_new_chat_gets_in(
    session: AsyncSession,
    nas: FakeNas,  # noqa: F811
) -> None:
    owner, connection_id = await _setup(session)
    carol, erin = await _user(session), await _user(session)
    service = MessageService(session)
    first = await service.create_group(owner, title="First", member_ids=[carol.id])
    second = await service.create_group(owner, title="Second", member_ids=[erin.id])
    shared = await _sharing(session, owner).share(
        NasShareCreate(
            connection_id=connection_id,
            path="Reports/q3.pdf",
            permission="view",
            recipients=[NasRecipient(kind="conversation", id=first.id)],
        )
    )
    item_id = shared.item.id
    card = (
        await session.scalars(
            select(ChatMessage).where(ChatMessage.nas_share_grant_id.is_not(None))
        )
    ).one()
    with pytest.raises(NotFoundError):
        await _sharing(session, erin).view(item_id, None)

    (forwarded,) = await service.forward_message(
        owner,
        card.id,
        conversation_ids=[second.id],
        user_ids=[],
        storage=None,  # type: ignore[arg-type]
    )

    assert forwarded.is_forwarded and forwarded.body == ""
    assert forwarded.nas_share is not None and forwarded.nas_share.name == "q3.pdf"
    # The second chat has a grant of its own, on the same terms.
    grant = await session.get(NasShareGrant, forwarded.nas_share.grant_id)
    assert grant is not None and grant.id != card.nas_share_grant_id
    assert grant.conversation_id == second.id and grant.permission == "view"
    page = await service.list_messages(erin, second.id)
    seen = next(m for m in page.items if m.id == forwarded.id)
    assert seen.nas_share is not None and seen.nas_share.accessible
    assert (await _sharing(session, erin).view(item_id, None)).item.id == item_id


# --------------------------------------------------- senders that are no more


async def test_messages_of_a_deleted_account_can_still_be_found_and_answered(
    session: AsyncSession,
) -> None:
    alice, _bob, chat, service = await _group(session)
    # What deleting an account leaves behind (the sender is set to nothing).
    orphan = ChatMessage(conversation_id=chat.id, sender_id=None, body="the old zephyr plan")
    session.add(orphan)
    await session.flush()

    (hit,) = await service.search_messages(alice, q="zephyr")
    assert hit.message.id == orphan.id and hit.message.sender is None
    assert hit.conversation_title == "Lunch"

    reply = await service.send_message(alice, chat.id, body="still true?", reply_to_id=orphan.id)
    assert reply.reply_to is not None
    assert reply.reply_to.sender_id is None and reply.reply_to.sender_name == "User"
    assert reply.reply_to.body == "the old zephyr plan"


# ---------------------------------------------------------------------- lists


async def test_links_are_listed_with_and_without_a_preview(session: AsyncSession) -> None:
    alice, _bob, chat, service = await _group(session)
    session.add_all(
        [
            ChatMessage(
                conversation_id=chat.id, sender_id=alice.id, body="see https://plain.example/a"
            ),
            ChatMessage(
                conversation_id=chat.id,
                sender_id=alice.id,
                body="",
                link_preview={"url": "https://card.example/b", "title": "Card"},
            ),
        ]
    )
    await session.flush()

    links = await service.list_links(alice, chat.id)

    assert {link.url: link.title for link in links} == {
        "https://plain.example/a": None,
        "https://card.example/b": "Card",
    }


async def test_editing_the_words_around_a_link_keeps_its_preview(session: AsyncSession) -> None:
    alice, _bob, chat, service = await _group(session)
    preview = {"url": "https://card.example/b", "title": "Card"}
    message = ChatMessage(
        conversation_id=chat.id,
        sender_id=alice.id,
        body="https://card.example/b",
        link_preview=preview,
    )
    session.add(message)
    await session.flush()

    edited = await service.edit_message(alice, message.id, body="read https://card.example/b")

    assert edited.body == "read https://card.example/b" and edited.edited_at is not None
    assert edited.link_preview is not None and edited.link_preview.title == "Card"


async def test_people_and_conversations_are_filtered_by_what_is_typed(
    session: AsyncSession,
) -> None:
    alice, bob, chat, service = await _group(session)

    assert [u.id for u in await service.search_users(alice, q=" ")] == [bob.id]
    assert await service.search_users(alice, q="nobody-by-that-name") == []
    assert [c.id for c in await service.list_conversations(alice, q="LUNCH")] == [chat.id]
    assert [c.id for c in await service.list_conversations(alice, q=bob.username)] == [chat.id]
    assert await service.list_conversations(alice, q="nothing like it") == []


async def test_the_last_member_can_leave_a_group(session: AsyncSession) -> None:
    alice, bob, chat, service = await _group(session)
    await service.remove_or_leave_member(alice, chat.id, alice.id)
    promoted = await service.get_conversation(bob, chat.id)
    assert [p.role for p in promoted.participants if p.user.id == bob.id] == ["owner"]

    await service.remove_or_leave_member(bob, chat.id, bob.id)

    assert await service.list_conversations(bob) == []
    assert await session.get(ChatConversation, chat.id) is not None
