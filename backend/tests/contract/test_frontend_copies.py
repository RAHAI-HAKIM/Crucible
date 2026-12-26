"""The comparison used by test_copies_match_frontend: line endings are ignored, any other difference is not."""

import pytest

from tests.contract.frontend import content

LF = b"export interface A {\n  id: string;\n}\n"


def _content(tmp_path, data):
    path = tmp_path / "types.ts"
    path.write_bytes(data)
    return content(path)


def test_windows_line_endings_are_the_same_content(tmp_path):
    assert _content(tmp_path, LF.replace(b"\n", b"\r\n")) == _content(tmp_path, LF)


@pytest.mark.parametrize(
    "changed",
    [
        LF.replace(b"string", b"number"),
        LF.replace(b"  id", b" id"),
        LF.replace(b"  id: string;\n", b""),
        LF + b"\n",
        LF.rstrip(b"\n"),
        LF.replace(b"\n", b"\r"),
        LF.replace(b"id:", b"id?:"),
    ],
    ids=["type", "space", "missing-line", "extra-line", "no-final-newline", "lone-cr", "optional"],
)
def test_real_differences_are_still_found(tmp_path, changed):
    crlf = changed.replace(b"\n", b"\r\n")
    assert _content(tmp_path, changed) != _content(tmp_path, LF)
    assert _content(tmp_path, crlf) != _content(tmp_path, LF)
