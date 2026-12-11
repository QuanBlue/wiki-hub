"""Unit tests for the Yjs-compatible collaborative binary wire protocol."""

from __future__ import annotations

import json

import pytest

from app.modules.collab.protocol import (
    MSG_AWARENESS,
    MSG_CONTROL,
    MSG_SYNC,
    SYNC_STEP_1,
    SYNC_STEP_2,
    SYNC_UPDATE,
    build_awareness_remove_update,
    decode_control_payload,
    decode_frame,
    decode_sync_payload,
    decode_varbytes,
    decode_varuint,
    encode_awareness_message,
    encode_control,
    encode_sync_step1,
    encode_sync_step2,
    encode_sync_update,
    encode_varbytes,
    encode_varuint,
    parse_awareness_client_clocks,
)


def test_varuint_roundtrip_and_errors() -> None:
    for value in (0, 1, 127, 128, 16384, 2**32 + 9):
        encoded = encode_varuint(value)
        decoded, pos = decode_varuint(encoded)
        assert decoded == value
        assert pos == len(encoded)

    with pytest.raises(ValueError, match="non-negative"):
        encode_varuint(-1)

    with pytest.raises(ValueError, match="Unexpected end"):
        decode_varuint(b"\x80")

    with pytest.raises(ValueError, match="overflow"):
        decode_varuint(b"\x80" * 10 + b"\x01")


def test_varbytes_roundtrip_and_truncated() -> None:
    raw = encode_varbytes(b"wikihub-crdt")
    payload, pos = decode_varbytes(raw)
    assert payload == b"wikihub-crdt"
    assert pos == len(raw)

    with pytest.raises(ValueError, match="Unexpected end"):
        decode_varbytes(encode_varuint(10) + b"short")


def test_sync_and_control_frames() -> None:
    for sync_type, fn in (
        (SYNC_STEP_1, encode_sync_step1),
        (SYNC_STEP_2, encode_sync_step2),
        (SYNC_UPDATE, encode_sync_update),
    ):
        frame = fn(b"\x01\x02\x03")
        msg_type, body = decode_frame(frame)
        assert msg_type == MSG_SYNC
        parsed_type, payload = decode_sync_payload(body)
        assert parsed_type == sync_type
        assert payload == b"\x01\x02\x03"

    ctrl_frame = encode_control({"type": "meta", "editors_count": 2})
    msg_type, body = decode_frame(ctrl_frame)
    assert msg_type == MSG_CONTROL
    assert decode_control_payload(body) == {"type": "meta", "editors_count": 2}

    bad_ctrl = encode_varuint(MSG_CONTROL) + encode_varbytes(json.dumps([1, 2]).encode())
    _, bad_body = decode_frame(bad_ctrl)
    with pytest.raises(ValueError, match="JSON object"):
        decode_control_payload(bad_body)


def test_awareness_parsing_and_removal() -> None:
    assert build_awareness_remove_update({}) == b""

    raw_update = (
        encode_varuint(1)
        + encode_varuint(42)
        + encode_varuint(3)
        + encode_varbytes(b'{"user":{"name":"Alice"}}')
    )
    frame = encode_awareness_message(raw_update)
    msg_type, body = decode_frame(frame)
    assert msg_type == MSG_AWARENESS
    payload, _ = decode_varbytes(body)
    clocks = parse_awareness_client_clocks(payload)
    assert clocks == {42: 3}

    removal = build_awareness_remove_update(clocks)
    removed_clocks = parse_awareness_client_clocks(removal)
    assert removed_clocks == {42: 4}

    too_many = encode_varuint(9999)
    with pytest.raises(ValueError, match="Too many awareness"):
        parse_awareness_client_clocks(too_many)
