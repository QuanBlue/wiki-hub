"""Binary wire protocol compatible with ``y-protocols`` and ``lib0``."""

from __future__ import annotations

import json
from typing import Any

MSG_SYNC = 0
MSG_AWARENESS = 1
MSG_CONTROL = 100

SYNC_STEP_1 = 0
SYNC_STEP_2 = 1
SYNC_UPDATE = 2

_MAX_AWARENESS_CLIENTS = 512


def encode_varuint(value: int) -> bytes:
    """Encode a non-negative integer as a lib0 unsigned varint."""
    if value < 0:
        raise ValueError("Varuint must be non-negative.")
    out = bytearray()
    remaining = value
    while remaining > 0x7F:
        out.append(0x80 | (remaining & 0x7F))
        remaining >>= 7
    out.append(remaining & 0x7F)
    return bytes(out)


def decode_varuint(data: bytes, offset: int = 0) -> tuple[int, int]:
    """Decode a lib0 unsigned varint starting at ``offset``."""
    num = 0
    shift = 0
    pos = offset
    length = len(data)
    while pos < length:
        byte = data[pos]
        pos += 1
        num |= (byte & 0x7F) << shift
        if (byte & 0x80) == 0:
            return num, pos
        shift += 7
        if shift > 56:
            raise ValueError("Varuint overflow.")
    raise ValueError("Unexpected end of buffer while decoding varuint.")


def encode_varbytes(payload: bytes) -> bytes:
    """Prefix ``payload`` with its lib0 varuint byte length."""
    return encode_varuint(len(payload)) + payload


def decode_varbytes(data: bytes, offset: int = 0) -> tuple[bytes, int]:
    """Decode a length-prefixed byte slice starting at ``offset``."""
    byte_len, pos = decode_varuint(data, offset)
    end = pos + byte_len
    if end > len(data):
        raise ValueError("Unexpected end of buffer while decoding varbytes.")
    return data[pos:end], end


def encode_sync_step1(state_vector: bytes) -> bytes:
    return encode_varuint(MSG_SYNC) + encode_varuint(SYNC_STEP_1) + encode_varbytes(state_vector)


def encode_sync_step2(update: bytes) -> bytes:
    return encode_varuint(MSG_SYNC) + encode_varuint(SYNC_STEP_2) + encode_varbytes(update)


def encode_sync_update(update: bytes) -> bytes:
    return encode_varuint(MSG_SYNC) + encode_varuint(SYNC_UPDATE) + encode_varbytes(update)


def encode_awareness_message(payload: bytes) -> bytes:
    return encode_varuint(MSG_AWARENESS) + encode_varbytes(payload)


def encode_control(data: dict[str, Any]) -> bytes:
    raw = json.dumps(data, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    return encode_varuint(MSG_CONTROL) + encode_varbytes(raw)


def decode_frame(raw: bytes) -> tuple[int, bytes]:
    """Read the leading message type varuint and return ``(msg_type, rest)``."""
    msg_type, pos = decode_varuint(raw, 0)
    return msg_type, raw[pos:]


def decode_sync_payload(body: bytes) -> tuple[int, bytes]:
    """Decode ``(sync_type, payload)`` from the remainder of a ``MSG_SYNC`` frame."""
    sync_type, pos = decode_varuint(body, 0)
    payload, _ = decode_varbytes(body, pos)
    return sync_type, payload


def decode_control_payload(body: bytes) -> dict[str, Any]:
    """Decode JSON dictionary from the remainder of a ``MSG_CONTROL`` frame."""
    raw, _ = decode_varbytes(body, 0)
    parsed = json.loads(raw.decode("utf-8"))
    if not isinstance(parsed, dict):
        raise ValueError("Control frame payload must be a JSON object.")
    return parsed


def parse_awareness_client_clocks(payload: bytes) -> dict[int, int]:
    """Extract ``{client_id: clock}`` entries from an encoded ``y-protocols`` awareness update."""
    count, pos = decode_varuint(payload, 0)
    if count > _MAX_AWARENESS_CLIENTS:
        raise ValueError("Too many awareness entries in a single frame.")
    clocks: dict[int, int] = {}
    for _ in range(count):
        client_id, pos = decode_varuint(payload, pos)
        clock, pos = decode_varuint(payload, pos)
        _, pos = decode_varbytes(payload, pos)
        clocks[client_id] = clock
    return clocks


def build_awareness_remove_update(clocks: dict[int, int]) -> bytes:
    """Build a ``y-protocols`` awareness update setting ``clocks`` states to ``null``."""
    if not clocks:
        return b""
    out = bytearray(encode_varuint(len(clocks)))
    null_state = encode_varbytes(b"null")
    for client_id, clock in clocks.items():
        out.extend(encode_varuint(client_id))
        out.extend(encode_varuint(clock + 1))
        out.extend(null_state)
    return bytes(out)
