"""Shared demo data: severities and units used by both configurations."""

SEVERITIES = [
    # code, rank, is_critical, fr, ar, en
    ("CRITICAL", 1, True, "Critique", "حرج", "Critical"),
    ("MAJOR", 2, False, "Majeur", "رئيسي", "Major"),
    ("MINOR", 3, False, "Mineur", "ثانوي", "Minor"),
]

UNITS = [
    # code, symbol, fr, ar, en
    ("MM", "mm", "millimètre", "مليمتر", "millimetre"),
    ("V", "V", "volt", "فولت", "volt"),
    ("MOHM", "MΩ", "mégohm", "ميغا أوم", "megohm"),
    ("MA", "mA", "milliampère", "ميلي أمبير", "milliampere"),
]
