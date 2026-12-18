"""Print the text drawn in a ReportLab PDF (used by smoke checks; no extra dependency).

Usage: python backend/scripts/pdf_text.py <file.pdf>
ReportLab writes page streams as ASCII85 + Flate, with text in `(...) Tj` operators.
"""

import base64
import re
import sys
import zlib


def extract_text(pdf: bytes) -> str:
    lines: list[str] = []
    for m in re.finditer(rb"stream\r?\n(.*?)endstream", pdf, re.S):
        raw = m.group(1).strip()
        if raw.endswith(b"~>"):
            raw = raw[:-2]
        try:
            data = zlib.decompress(base64.a85decode(raw))
        except Exception:
            continue
        for t in re.finditer(rb"\(((?:\\.|[^\\)])*)\)\s*Tj", data, re.S):
            s = re.sub(rb"\\(.)", rb"\1", t.group(1))
            lines.append(s.decode("latin-1"))
    return "\n".join(lines)


if __name__ == "__main__":
    with open(sys.argv[1], "rb") as fh:
        sys.stdout.write(extract_text(fh.read()))
