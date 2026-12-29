"""DO-2 spike: render a one-page NCR sample in Arabic (rtl) and French (ltr) with WeasyPrint.

    python3.12 -m venv /tmp/pdf-spike && /tmp/pdf-spike/bin/pip install -r requirements.txt
    /tmp/pdf-spike/bin/python render.py      # writes output/sample-ncr-ar.pdf and output/sample-ncr-fr.pdf

Only files inside this folder can be loaded: any other URL (http, https, data:, another folder) stops
the render, so the PDF cannot depend on a CDN or a remote font (PRIV-04). Any WeasyPrint warning, such
as an ignored CSS property or a font that does not load, also fails the run. All data are fictional.
"""

import html
import json
import logging
import sys
from pathlib import Path
from string import Template
from urllib.parse import urlsplit
from urllib.request import url2pathname

from weasyprint import HTML
from weasyprint.text.fonts import FontConfiguration
from weasyprint.urls import URLFetcher

HERE = Path(__file__).resolve().parent
OUTPUT = HERE / "output"


class LocalFilesOnly(URLFetcher):
    def __init__(self):
        super().__init__(allowed_protocols={"file"}, fail_on_errors=True)

    def fetch(self, url, headers=None):
        path = Path(url2pathname(urlsplit(url).path)).resolve()
        if not path.is_relative_to(HERE):
            raise ValueError(f"refused, not a file of {HERE}: {url}")
        return super().fetch(url, headers)


class Warnings(logging.Handler):
    def __init__(self):
        super().__init__(logging.WARNING)
        self.messages = []

    def emit(self, record):
        self.messages.append(record.getMessage())


def esc(value: str) -> str:
    return html.escape(value, quote=True)


def css_string(value: str) -> str:
    return value.replace("\\", "\\\\").replace('"', '\\"')


def fields(text: dict) -> dict:
    facts = text["facts"]
    fact_rows = []
    for i in range(0, len(facts), 2):
        cells = "".join(f"<th>{esc(label)}</th><td><bdi>{esc(value)}</bdi></td>" for label, value in facts[i : i + 2])
        fact_rows.append(f"      <tr>{cells}</tr>")

    defect_rows = []
    for number, code, defect, severity, count in text["defects"]:
        critical = ' class="critical"' if severity == text["critical"] else ""
        defect_rows.append(
            f'        <tr{critical}><td class="num">{esc(number)}</td><td class="code"><bdi>{esc(code)}</bdi></td>'
            f'<td>{esc(defect)}</td><td class="severity">{esc(severity)}</td><td class="num">{esc(count)}</td></tr>'
        )

    head = "".join(f"<th>{esc(cell)}</th>" for cell in text["defects_head"])
    return {
        **{key: esc(value) for key, value in text.items() if isinstance(value, str)},
        "reference": esc(facts[0][1]),
        "footer": css_string(text["footer"]),
        "page": css_string(text["page"]),
        "of": css_string(text["of"]),
        "facts": "\n".join(fact_rows),
        "defects_head": head,
        "defects": "\n".join(defect_rows),
        "total_label": esc(text["defects_total"][0]),
        "total": esc(text["defects_total"][1]),
        "containment": "\n".join(f"      <li>{esc(item)}</li>" for item in text["containment"]),
        "checks": "\n".join(
            f"        <tr><th>{esc(label)}</th><td>{esc(sample)}</td></tr>" for label, sample in text["checks"]
        ),
        "signatures": "\n".join(
            f'        <tr><th>{esc(label)}</th><td class="role">{esc(role)}</td>'
            f'<td class="date"><bdi>{esc(at)}</bdi></td><td class="line"></td></tr>'
            for label, role, at in text["signatures"]
        ),
    }


def main() -> int:
    warnings = Warnings()
    logging.getLogger("weasyprint").addHandler(warnings)
    template = Template((HERE / "template.html").read_text(encoding="utf-8"))
    content = json.loads((HERE / "content.json").read_text(encoding="utf-8"))
    OUTPUT.mkdir(exist_ok=True)
    problems = []

    for lang, text in content.items():
        page = template.substitute(fields(text))
        document = HTML(string=page, base_url=HERE.as_uri() + "/", url_fetcher=LocalFilesOnly())
        target = OUTPUT / f"sample-ncr-{lang}.pdf"
        rendered = document.render(font_config=FontConfiguration())
        rendered.write_pdf(target, pdf_tags=True)
        print(f"{target.relative_to(HERE)}: {len(rendered.pages)} page(s), {target.stat().st_size // 1024} KiB")
        if len(rendered.pages) != 1:
            problems.append(f"{target.name} has {len(rendered.pages)} pages; the sample must fit on one")

    for message in warnings.messages + problems:
        print(f"PROBLEM: {message}", file=sys.stderr)
    return 1 if warnings.messages or problems else 0


if __name__ == "__main__":
    sys.exit(main())
