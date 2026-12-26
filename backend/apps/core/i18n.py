"""Master-data labels exist in French, Arabic and English; Accept-Language picks the column."""

from django.utils import translation

SUPPORTED = ("fr", "ar", "en")
FALLBACK = ("fr", "en", "ar")


def current_language() -> str:
    lang = (translation.get_language() or "fr").split("-")[0]
    return lang if lang in SUPPORTED else "fr"


def label(obj, field: str = "name", lang: str | None = None) -> str:
    """obj.name_<lang>, falling back to the first non-empty language."""
    lang = lang or current_language()
    for code in (lang, *FALLBACK):
        value = getattr(obj, f"{field}_{code}", "")
        if value:
            return value
    return ""
