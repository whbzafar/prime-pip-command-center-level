# Fonts used for PDF generation (bundled, never downloaded at runtime)

| Font | Version (pinned) | Source | License |
|---|---|---|---|
| Noto Nastaliq Urdu (Arabic subset, 400/700) | @fontsource/noto-nastaliq-urdu 5.3.1 | https://github.com/notofonts/nastaliq (via npm) | SIL OFL 1.1 |
| Noto Naskh Arabic (Arabic subset, 400/700) | @fontsource/noto-naskh-arabic 5.3.1 | https://github.com/notofonts/naskh-arabic (via npm) | SIL OFL 1.1 |
| Noto Sans (Latin + Latin-ext, 400/700) | @fontsource/noto-sans 5.2.10 | https://github.com/notofonts/latin-greek-cyrillic (via npm) | SIL OFL 1.1 |

SHA-256 of every file is in SHA256SUMS.txt; the PDF engine refuses to run Urdu rendering if a file is missing or its hash differs.
The OFL permits bundling and embedding in documents. License texts are alongside.
