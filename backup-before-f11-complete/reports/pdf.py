"""HTML to PDF with WeasyPrint. Only files from static/reports are loaded (PRIV-04)."""

from pathlib import Path

from django.template.loader import render_to_string

ASSETS = Path(__file__).resolve().parent / "static" / "reports"


def render_pdf(template: str, context: dict) -> bytes:
    # Imported here: WeasyPrint needs system libraries, and a machine without them can still run the rest.
    from weasyprint import HTML
    from weasyprint.urls import URLFetcher

    class LocalOnly(URLFetcher):
        def fetch(self, url, headers=None):
            if not url.startswith(ASSETS.as_uri() + "/"):
                raise ValueError(f"Blocked resource: {url}")
            return super().fetch(url, headers)

    html = render_to_string(template, context)
    return HTML(string=html, base_url=ASSETS.as_uri() + "/", url_fetcher=LocalOnly()).write_pdf()
