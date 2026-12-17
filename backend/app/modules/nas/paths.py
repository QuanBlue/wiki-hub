"""Paths inside a NAS share, kept strictly relative and free of escapes.

Every path a browser sends (``Reports/2026/q3.pdf``) is untrusted. It is
normalised here into ``/``-separated components that cannot climb out of the
connection's root (``..``), name an NTFS alternate data stream (``a.txt:secret``)
or carry characters SMB servers reject. Only a normalised path is ever joined
onto a UNC path or stored.
"""

from __future__ import annotations

from app.core.exceptions import ValidationError

MAX_PATH_LENGTH = 2048
MAX_COMPONENT_LENGTH = 255

#: Characters Windows/SMB forbid in a file name. ``:`` matters most: on an
#: NTFS-backed share it selects an alternate data stream.
_FORBIDDEN = frozenset('<>:"|?*')

#: Folders NAS vendors and Windows create for their own housekeeping. Listing
#: them would only confuse people, and they never hold anything worth sharing.
HIDDEN_NAMES = frozenset(
    {
        "@eadir",
        "#recycle",
        "#snapshot",
        "$recycle.bin",
        "system volume information",
        ".ds_store",
        "thumbs.db",
        "desktop.ini",
        "@recycle",
        "@recently-snapshot",
        ".@__thumb",
    }
)


def _check_component(part: str) -> None:
    if part == "..":
        raise ValidationError("A path may not go up a folder ('..').", code="nas_path_invalid")
    if len(part) > MAX_COMPONENT_LENGTH:
        raise ValidationError("A file or folder name is too long.", code="nas_path_invalid")
    if any(ch in _FORBIDDEN or ord(ch) < 32 for ch in part):
        raise ValidationError(
            "The path contains characters a NAS does not allow.", code="nas_path_invalid"
        )
    if part != part.rstrip(" ."):
        raise ValidationError(
            "A file or folder name may not end with a space or a dot.", code="nas_path_invalid"
        )


def normalize(path: str | None) -> str:
    """Return ``path`` as clean, relative, ``/``-separated components (``""`` for the root)."""
    if not path:
        return ""
    if "\x00" in path:
        raise ValidationError("The path is not valid.", code="nas_path_invalid")
    parts = [part for part in path.replace("\\", "/").split("/") if part not in ("", ".")]
    for part in parts:
        _check_component(part)
    clean = "/".join(parts)
    if len(clean) > MAX_PATH_LENGTH:
        raise ValidationError("The path is too long.", code="nas_path_invalid")
    return clean


def join(*paths: str) -> str:
    """Join already-relative paths, normalising the result."""
    return normalize("/".join(part for part in paths if part))


def name_of(path: str) -> str:
    return path.rsplit("/", 1)[-1] if path else ""


def parent_of(path: str) -> str:
    return path.rsplit("/", 1)[0] if "/" in path else ""


def is_hidden(name: str) -> bool:
    return name.lower() in HIDDEN_NAMES


def validate_share_name(name: str) -> str:
    """An SMB share name: one component, and never the IPC pipe share."""
    clean = name.strip().strip("\\/")
    if not clean:
        raise ValidationError("Enter the name of the shared folder.", code="nas_share_invalid")
    if "/" in clean or "\\" in clean or len(clean) > 80:
        raise ValidationError(
            "Enter only the shared folder's name, without slashes.", code="nas_share_invalid"
        )
    if any(ch in _FORBIDDEN or ord(ch) < 32 for ch in clean):
        raise ValidationError(
            "The shared folder name contains characters a NAS does not allow.",
            code="nas_share_invalid",
        )
    if clean.upper() == "IPC$":
        raise ValidationError("IPC$ is not a file share.", code="nas_share_invalid")
    return clean


def unc_path(server: str, share: str, *relative: str) -> str:
    """``\\\\server\\share\\a\\b`` from a server, a share and normalised relative paths."""
    tail = "/".join(part for part in relative if part)
    path = f"\\\\{server}\\{share}"
    if tail:
        path += "\\" + tail.replace("/", "\\")
    return path
