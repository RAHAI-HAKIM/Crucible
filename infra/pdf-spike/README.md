# PDF spike: one-page Arabic and French NCR (DO-2)

Spike for F14 and risk R14 in the specification: before F11 starts, show that the chosen engine renders
Arabic correctly (letter shaping, right-to-left tables, mixed Arabic and Latin digits) with an embedded font.
All data in the sample are fictional.

**Result: it works.** WeasyPrint 70.0 with Pango 1.52 and HarfBuzz 8.3 renders correct Arabic shaping and
right-to-left tables with the UI's own fonts embedded. Four independent PDF engines draw the page the same
way. The French-only fallback named in R14 is not needed. The main lesson for F11 is the bidi rule in
[Findings §4](#4-mixed-direction-text-the-rule-for-f11).

| File | What it is |
|---|---|
| [`output/sample-ncr-ar.pdf`](output/sample-ncr-ar.pdf), [`output/sample-ncr-fr.pdf`](output/sample-ncr-fr.pdf) | The two rendered samples |
| `render.py` | Renders both PDFs from `template.html`, `style.css` and `content.json` |
| `check.sh` | Opens both PDFs with Poppler, MuPDF and Ghostscript: fonts, text, PNG previews |
| `fonts/` | IBM Plex Sans Arabic 1.1.0 and IBM Plex Sans 2.0.0, Regular and Bold, unchanged; `OFL.txt` |
| `requirements.txt` | `weasyprint==70.0`, for this spike only |

## Run it

Linux or WSL (Ubuntu 24.04). WeasyPrint was not tried on native Windows, where it needs GTK libraries.

```
sudo apt install -y libpango-1.0-0 libpangoft2-1.0-0 libharfbuzz-subset0     # rendering
sudo apt install -y poppler-utils mupdf-tools ghostscript                    # check.sh only
python3.12 -m venv /tmp/pdf-spike && /tmp/pdf-spike/bin/pip install -r requirements.txt
/tmp/pdf-spike/bin/python render.py
./check.sh /tmp/pdf-spike-preview
```

`render.py` fails if a sample spills onto a second page or if WeasyPrint logs any warning (an ignored CSS
property, a font that does not load). Its URL fetcher only serves files from this folder, so a CDN or remote
font would stop the render (PRIV-04). `check.sh` fails if a font other than IBM Plex is used or if a font is
not embedded.

## Findings

### 1. Engine and system dependencies

- Tested with WeasyPrint 70.0, pydyf 0.13.0, fontTools 4.69.1, Pango 1.52.1, HarfBuzz 8.3.0, FriBidi 1.0.13
  and fontconfig 2.15.0 on Ubuntu 24.04.
- Only three system packages are needed to render: `libpango-1.0-0`, `libpangoft2-1.0-0` and
  `libharfbuzz-subset0`. The CI image and the staging Docker image will need them when F11 starts.
- Each output is a 24–29 KiB, A4, PDF 1.7, tagged PDF (`pdf_tags=True`), with the title and language taken
  from `<title>` and `<html lang>`.

### 2. Fonts

- IBM Plex Sans Arabic and IBM Plex Sans are the fonts of the UI tokens (`--f-ar`, `--f-ui`). They come
  from IBM's npm packages `@ibm/plex-sans-arabic@1.1.0` and `@ibm/plex-sans@2.0.0`, as published, under the
  SIL Open Font License 1.1. Their embedding flag is 0 (installable), so embedding in PDFs is allowed.
- WeasyPrint loads the official `.woff` files directly through `@font-face`, so no conversion to TTF is needed.
  It embeds only the glyphs used, as subsets.
- IBM Plex Sans Arabic also covers Latin, all French accents and both digit sets. It lacks U+202F, the narrow
  no-break space that French number formatting uses (`1 250`, `12 %`). Keep both families in the font stack,
  in the same order as the UI tokens: French `"IBM Plex Sans", "IBM Plex Sans Arabic"`, Arabic the reverse.
- The font stacks name no generic family, so a missing glyph would appear as an extra font in `pdffonts`.
  None does: the Arabic PDF embeds only IBM Plex Sans Arabic, and the French PDF embeds both families.

### 3. Readers, layout and shaping

- The page is drawn identically by Poppler 24.02 (Evince, Okular), MuPDF 1.23 (SumatraPDF),
  Ghostscript 10.02 and PDFium (Chrome, Edge) through pypdfium2 5.16.1.
- Arabic letters join correctly in Regular and Bold, with diacritics and the lam-alef ligature.
- Tables run right to left: the first column is on the right, and numbers align to the end side.
- WeasyPrint 70 supports the logical properties we need: `margin-`, `padding-`, `border-` and
  `inset-inline/block`, `inline-size`, `block-size`, and `text-align: start/end`. So one stylesheet serves
  both directions, as the CSS rule requires.
- The page footer, built with `counter(page)` and `counter(pages)`, reads correctly in both languages.

### 4. Mixed-direction text: the rule for F11

Latin codes, dates and plain numbers inside Arabic text display correctly without help (`LOT-2026-0117`,
`29/12/2026 08:45`, `12%`). Some values break, as they would in a browser, because the Unicode bidi
algorithm resolves them against the surrounding Arabic. The sample shows each case without and with a fix:

| Value in Arabic text | Without isolation | With isolation |
|---|---|---|
| `-0.08 mm` | minus on the wrong side, reads `0.08-` | `-0.08 mm` |
| `« Fournisseur A » — réf. SL-889` | quotation marks surround the wrong words | correct |
| `12.40–12.60 mm` | shows `12.60–12.40` (right-to-left order) | `12.40–12.60 mm` |
| Eastern digits `٠١٢٣ — ٢٩/١٢` in French text | the two numbers swap places | correct |

**Rule:**
- Wrap every value inserted into a template in an isolate: `<bdi>` around a table cell or field, or
  U+2068 … U+2069 (FSI … PDI) around a value inside a sentence.
- Keep a symbol, its number and its unit together with no-break spaces (`Ø 12.48 mm`); otherwise a line
  break can leave `Ø` alone at the end of a line.

The isolate characters are invisible and need no extra glyph.

### 5. Copying and searching Arabic text depends on the reader

How each reader extracts Arabic text from the PDF varies, even though the page looks right:
- **Poppler** gives reading order with small artefacts (`لا` comes out as `ال`, an extra space inside a word).
- **MuPDF** gives visual (reversed) order.

French text extracts cleanly in both. This affects copy-paste and search inside the PDF, not printing or
reading. Adobe Acrobat was not tested.

## Not verified

- The samples have not been opened by a person in desktop readers (Edge and Adobe Acrobat Reader, for
  example); only the four engines above were used, through scripts.
- The Arabic wording has not been reviewed. F14 requires a quality professional to review the Arabic terms,
  for example تقرير عدم المطابقة, الدفعة, إجراءات الاحتواء, إعادة المعالجة, حرج / رئيسي / ثانوي. The
  quotation-mark style in Arabic also needs that review.
- WeasyPrint on native Windows, and pages longer than one (table headers repeating across pages).

## Open decisions (F14 and F11)

- **Arabic number format.** The sample uses Western digits with `.` as the decimal separator. CLDR `ar-DZ`
  uses `,`, and some users may expect Eastern digits. Both digit sets render. This is a product decision for
  F14, not an engine limit.
- **Ranges in Arabic.** Isolated (`12.40–12.60 mm`, left to right) or not (lower bound on the right).

## Moving to F11 (Sprint 3)

These are outside this spike's folder and need their owners' agreement:

1. **`.gitignore` (product owner).** The bare `reports/` pattern also ignores `backend/apps/reports/` and
   `frontend/src/features/reports/`. Anchor it as `/reports/`, or add `!backend/apps/reports/` and
   `!frontend/src/features/reports/`.
2. **`backend/config/settings/base.py` (backend lead).** Add `apps.reports` to `INSTALLED_APPS`.
3. **`backend/requirements/base.txt` (backend lead).** Add WeasyPrint. Version 70 needs Pillow 9.1 or later,
   which fits the current `Pillow>=11,<13`.
4. **CI and staging (DevOps).** Install the three Pango and HarfBuzz packages in the backend job and in the
   staging image.
5. **Fonts.** Move them to the reports app. The frontend can self-host the same families (PRIV-04).
