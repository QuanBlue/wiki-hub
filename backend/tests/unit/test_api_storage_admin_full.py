from unittest.mock import AsyncMock, Mock

import pytest

from app.api.v1.storage_admin import (
    delete_storage_object,
    get_office_preview_config,
    list_storage_objects,
    presign_download,
    read_storage_object,
    read_storage_object_for_office,
    storage_kind,
    storage_proxy_url,
    upload_storage_part,
)
from app.core.exceptions import BadRequestError, NotFoundError, ServiceUnavailableError


def test_storage_kind():
    assert storage_kind("attachments/1.txt") == "page_attachment"
    assert storage_kind("avatars/user.png") == "avatar"
    assert storage_kind("issues/abc/def/shot.png") == "issue_attachment"
    assert storage_kind("chat-attachments/c1/a1/doc.pdf") == "chat_attachment"
    assert storage_kind("chat-avatars/c1/pic.png") == "chat_avatar"
    assert storage_kind("imports/confluence/a.zip") == "import_archive"
    assert storage_kind("imports/documents/job/item/a.docx") == "document_import"
    assert storage_kind("backups/imports/id/a.zip") == "backup_archive"
    assert storage_kind("backups/exports/id/a.zip") == "backup_export"
    assert storage_kind("other/path") == "other"


def test_storage_proxy_url():
    assert storage_proxy_url("a/b c") == "/api/v1/storage/object?key=a%2Fb%20c"
    assert (
        storage_proxy_url("k", download_as="f.png")
        == "/api/v1/storage/object?key=k&download_as=f.png"
    )
    assert storage_proxy_url("k", inline=True) == "/api/v1/storage/object?key=k&inline=true"


@pytest.mark.asyncio
async def test_list_storage_objects():
    session = AsyncMock()
    storage = AsyncMock()
    
    from datetime import UTC, datetime
    dt = datetime.now(UTC)
    
    m1 = Mock()
    m1.key = "attachments/1.txt"
    m1.size = 100
    m1.last_modified = dt
    m1.etag = "1"
    
    m2 = Mock()
    m2.key = "avatars/2.png"
    m2.size = 200
    m2.last_modified = dt
    m2.etag = "2"
    
    m3 = Mock()
    m3.key = "imports/confluence/3.zip"
    m3.size = 300
    m3.last_modified = dt
    m3.etag = "3"
    
    m4 = Mock()
    m4.key = "other/4.bin"
    m4.size = 400
    m4.last_modified = dt
    m4.etag = "4"
    
    storage.list_objects.return_value = [m1, m2, m3, m4]
    
    # 1. Attachment rows
    att_row = ("attachments/1.txt", "pid", "title", "sid", "space")
    m_res = Mock()
    m_res.all.return_value = [att_row]
    session.execute.return_value = m_res
    
    # 2. Avatar keys
    m_s = Mock()
    m_s.all.side_effect = [
        ["avatars/2.png"],
        ["imports/confluence/3.zip"]
    ]
    session.scalars.return_value = m_s
    
    res = await list_storage_objects(Mock(), storage, session)
    assert len(res) == 4
    assert res[0].kind == "page_attachment"
    assert res[0].page_id == "pid"
    assert res[1].kind == "avatar"
    assert res[2].kind == "import_archive"
    assert res[3].kind == "other"

@pytest.mark.asyncio
async def test_presign_download(monkeypatch):
    monkeypatch.setattr("app.api.v1.storage_admin.storage_proxy_url", Mock(return_value="url"))
    storage = AsyncMock()
    
    storage.exists.return_value = False
    with pytest.raises(NotFoundError):
        await presign_download(Mock(), storage, "file.txt", False)
        
    storage.exists.return_value = True
    res = await presign_download(Mock(), storage, "file.txt", False)
    assert res.url == "url"

def _request(range_header: str | None = None) -> Mock:
    return Mock(headers={"range": range_header} if range_header else {})


@pytest.mark.asyncio
async def test_read_storage_object():
    storage = AsyncMock()
    storage.stat.return_value = None
    with pytest.raises(NotFoundError):
        await read_storage_object(Mock(), storage, _request(), "file.txt", None, False)

    storage.stat.return_value = 4

    async def _chunks():
        yield b"da"
        yield b"ta"

    storage.get_stream.return_value = (4, _chunks())
    res = await read_storage_object(Mock(), storage, _request(), "file.txt", None, False)
    assert res.headers["content-length"] == "4"
    assert res.headers["accept-ranges"] == "bytes"
    body = b"".join([chunk async for chunk in res.body_iterator])
    assert body == b"data"


@pytest.mark.asyncio
async def test_read_storage_object_serves_a_requested_byte_range():
    # A video/audio player seeking to a new position asks for exactly the
    # bytes it needs - answering with anything but a matching 206 leaves the
    # seek bar unable to move past whatever was already buffered.
    storage = AsyncMock()
    storage.stat.return_value = 10

    async def _chunks():
        yield b"lo"

    storage.get_range.return_value = (10, _chunks())
    res = await read_storage_object(
        Mock(), storage, _request("bytes=3-4"), "file.txt", None, False
    )
    assert res.status_code == 206
    assert res.headers["content-range"] == "bytes 3-4/10"
    assert res.headers["content-length"] == "2"
    storage.get_range.assert_awaited_once_with("file.txt", 3, 4)


@pytest.mark.asyncio
async def test_read_storage_object_rejects_a_range_past_the_end():
    storage = AsyncMock()
    storage.stat.return_value = 10
    res = await read_storage_object(
        Mock(), storage, _request("bytes=100-200"), "file.txt", None, False
    )
    assert res.status_code == 416
    assert res.headers["content-range"] == "bytes */10"

@pytest.mark.asyncio
async def test_upload_storage_part():
    storage = AsyncMock()
    storage.upload_part.return_value = "etag123"
    request = AsyncMock()
    request.body.return_value = b"part"
    res = await upload_storage_part(request, Mock(), storage, "key", "uid", 1)
    assert res.status_code == 200

@pytest.mark.asyncio
async def test_delete_storage_object():
    storage = AsyncMock()
    session = AsyncMock()
    
    storage.exists.return_value = False
    with pytest.raises(NotFoundError):
        await delete_storage_object(Mock(), storage, session, "key")
        
    # Confluence archive row, backup restore archive row, attachment row.
    storage.exists.return_value = True
    session.scalar.side_effect = [Mock(), None, Mock()]
    res = await delete_storage_object(Mock(), storage, session, "key")
    assert res.archive_cleared is True
    assert res.attachment_deleted is True


@pytest.mark.asyncio
async def test_delete_storage_object_clears_backup_archive():
    """A deleted restore archive must not stay offered as ready to restore.

    Left alone the row keeps its "uploaded"/"scanned" status and its hash, so
    `/backup/archives/uploads/active` goes on advertising an archive whose
    bytes are gone and the restore only fails in the worker.
    """
    storage = AsyncMock()
    session = AsyncMock()
    storage.exists.return_value = True

    archive = Mock()
    archive.sha256 = "abc"
    archive.status = "scanned"
    archive.multipart_upload_id = "upload-1"
    session.scalar.side_effect = [None, archive, None]

    res = await delete_storage_object(
        Mock(), storage, session, "backups/imports/id/backup.zip"
    )
    assert res.archive_cleared is True
    assert res.attachment_deleted is False
    assert archive.status == "cancelled"
    assert archive.sha256 is None
    assert archive.multipart_upload_id is None


MODULE = "app.api.v1.storage_admin"


def test_get_storage_returns_the_s3_backed_implementation() -> None:
    from app.api.v1.storage_admin import get_storage
    from app.services.storage import S3ObjectStorage

    assert isinstance(get_storage(), S3ObjectStorage)


@pytest.mark.asyncio
async def test_list_storage_objects_without_a_session_skips_the_ownership_lookup() -> None:
    # No DB session means no way to say *which* page/space owns an
    # attachment or avatar key - every object still lists, just without
    # that extra context.
    storage = AsyncMock()
    obj = Mock(key="avatars/u1/x.png", size=100, etag="abc", last_modified=None)
    storage.list_objects.return_value = [obj]

    result = await list_storage_objects(Mock(), storage, session=None)

    assert len(result) == 1
    assert result[0].kind == "avatar"


class TestOfficePreviewConfig:
    """The admin Object Storage browser's preview - unlike an attachment's
    own /office/config (attachments.py), authorized by CurrentSuperuser
    alone rather than a page-editor check, since a raw storage key has no
    page to check permissions against."""

    @pytest.mark.asyncio
    async def test_a_missing_object_404s(self) -> None:
        storage = AsyncMock(exists=AsyncMock(return_value=False))
        with pytest.raises(NotFoundError):
            await get_office_preview_config(Mock(), storage, key="avatars/x/y.docx")

    @pytest.mark.asyncio
    async def test_an_unpreviewable_extension_is_rejected(self) -> None:
        storage = AsyncMock(exists=AsyncMock(return_value=True))
        with pytest.raises(BadRequestError, match="cannot be previewed"):
            await get_office_preview_config(Mock(), storage, key="backups/archive.zip")

    @pytest.mark.asyncio
    async def test_returns_a_read_only_config_for_a_previewable_object(
        self, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        storage = AsyncMock(exists=AsyncMock(return_value=True))
        admin = Mock()
        monkeypatch.setattr(
            f"{MODULE}.preview_editor_config",
            Mock(return_value={"documentType": "word"}),
        )

        result = await get_office_preview_config(
            admin, storage, key="avatars/u1/original.docx"
        )

        assert result.config == {"documentType": "word"}


class TestReadStorageObjectForOffice:
    @pytest.mark.asyncio
    async def test_a_vietnamese_object_name_can_be_served(
        self, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        monkeypatch.setattr(f"{MODULE}.require_onlyoffice_enabled", Mock())
        monkeypatch.setattr(f"{MODULE}.verify_preview_ticket", Mock())
        storage = AsyncMock(
            exists=AsyncMock(return_value=True),
            get_stream=AsyncMock(return_value=(9, iter([b"docx bytes"]))),
        )

        response = await read_storage_object_for_office(
            storage, key="attachments/p1/Kế hoạch.docx", token="t"
        )

        assert (
            "filename*=UTF-8''K%E1%BA%BF%20ho%E1%BA%A1ch.docx"
            in response.headers["content-disposition"]
        )

    @pytest.mark.asyncio
    async def test_disabled_raises_service_unavailable(
        self, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        monkeypatch.setattr(
            f"{MODULE}.require_onlyoffice_enabled",
            Mock(side_effect=ServiceUnavailableError("not configured")),
        )
        with pytest.raises(ServiceUnavailableError):
            await read_storage_object_for_office(AsyncMock(), key="x.docx", token="t")

    @pytest.mark.asyncio
    async def test_an_invalid_ticket_is_rejected(self, monkeypatch: pytest.MonkeyPatch) -> None:
        monkeypatch.setattr(f"{MODULE}.require_onlyoffice_enabled", Mock())
        from app.core.exceptions import AuthenticationError

        monkeypatch.setattr(
            f"{MODULE}.verify_preview_ticket",
            Mock(side_effect=AuthenticationError("invalid")),
        )
        with pytest.raises(AuthenticationError):
            await read_storage_object_for_office(AsyncMock(), key="x.docx", token="bad")

    @pytest.mark.asyncio
    async def test_a_missing_object_404s(self, monkeypatch: pytest.MonkeyPatch) -> None:
        monkeypatch.setattr(f"{MODULE}.require_onlyoffice_enabled", Mock())
        monkeypatch.setattr(f"{MODULE}.verify_preview_ticket", Mock())
        storage = AsyncMock(exists=AsyncMock(return_value=False))
        with pytest.raises(NotFoundError):
            await read_storage_object_for_office(storage, key="x.docx", token="t")

    @pytest.mark.asyncio
    async def test_streams_the_object_with_a_guessed_media_type(
        self, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        monkeypatch.setattr(f"{MODULE}.require_onlyoffice_enabled", Mock())
        monkeypatch.setattr(f"{MODULE}.verify_preview_ticket", Mock())
        storage = AsyncMock(
            exists=AsyncMock(return_value=True),
            get_stream=AsyncMock(return_value=(9, iter([b"docx bytes"]))),
        )

        response = await read_storage_object_for_office(
            storage, key="avatars/u1/original.docx", token="t"
        )

        assert response.headers["content-length"] == "9"
        assert 'filename="original.docx"' in response.headers["content-disposition"]


    @pytest.mark.asyncio
    async def test_an_object_of_unknown_size_is_sent_without_a_length(
        self, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        monkeypatch.setattr(f"{MODULE}.require_onlyoffice_enabled", Mock())
        monkeypatch.setattr(f"{MODULE}.verify_preview_ticket", Mock())
        storage = AsyncMock(
            exists=AsyncMock(return_value=True),
            get_stream=AsyncMock(return_value=(None, iter([b"docx bytes"]))),
        )

        response = await read_storage_object_for_office(storage, key="a/plan.docx", token="t")

        assert "content-length" not in response.headers
        assert b"".join([chunk async for chunk in response.body_iterator]) == b"docx bytes"
