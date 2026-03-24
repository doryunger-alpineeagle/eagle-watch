"""
Convert ATP_V0_EagleWatch.md to a styled PDF via WeasyPrint.

Usage:
    python3 generate_pdf.py
    python3 generate_pdf.py --input OTHER.md --output OTHER.pdf

Requirements:
    pip install markdown weasyprint
"""

import argparse
import re
import markdown
from weasyprint import HTML

CSS = """
@page {
    size: A4 portrait;
    margin: 8mm 5mm 8mm 5mm;
    @bottom-center {
        content: "Page " counter(page) " of " counter(pages);
        font-size: 8px;
        color: #888;
    }
}
body {
    font-family: "Segoe UI", "Helvetica Neue", Arial, sans-serif;
    font-size: 10px;
    line-height: 1.4;
    color: #1a1a1a;
}
h1 {
    font-size: 20px;
    border-bottom: 2px solid #2c3e50;
    padding-bottom: 5px;
    margin-top: 24px;
    color: #2c3e50;
}
h2 {
    font-size: 15px;
    color: #2c3e50;
    margin-top: 20px;
    border-bottom: 1px solid #bdc3c7;
    padding-bottom: 3px;
}
h3 {
    font-size: 12.5px;
    color: #34495e;
    margin-top: 16px;
}
h4 {
    font-size: 11px;
    color: #34495e;
    margin-top: 12px;
}
.test-case {
    page-break-inside: avoid;
}
table {
    width: 100%;
    border-collapse: collapse;
    margin: 5px 0 8px 0;
    font-size: 9px;
}
th {
    background-color: #2c3e50;
    color: #ffffff;
    font-weight: 600;
    text-align: center;
    padding: 4px 6px;
    border: 1px solid #2c3e50;
    white-space: nowrap;
}
td {
    padding: 3px 6px;
    border: 1px solid #ddd;
    vertical-align: top;
}
tr:nth-child(even) td {
    background-color: #f8f9fa;
}
table.test-steps td:first-child { width: 4%; }
table.test-steps td:nth-child(4) { width: 5%; min-width: 35px; }
table.test-steps td:nth-child(5) { width: 11%; min-width: 65px; }
table.info-table {
    width: auto;
    margin: 2px 0 6px 0;
    border: none;
}
table.info-table th {
    display: none;
}
table.info-table td {
    border: none;
    padding: 1px 6px;
    font-size: 9px;
}
table.info-table tr:nth-child(even) td {
    background-color: transparent;
}
hr {
    border: none;
    border-top: 1px solid #ddd;
    margin: 12px 0;
}
strong {
    color: #2c3e50;
}
code {
    background-color: #f4f4f4;
    padding: 1px 3px;
    border-radius: 2px;
    font-size: 8.5px;
}
"""


def convert(input_path: str, output_path: str) -> None:
    """Read a Markdown file and write a styled PDF."""
    with open(input_path, "r") as f:
        md_text = f.read()

    html_body = markdown.markdown(md_text, extensions=["tables", "fenced_code"])

    html_body = re.sub(
        r"<table>((?:(?!</table>).)*<th>Step</th>(?:(?!</table>).)*)</table>",
        r'<table class="test-steps">\1</table>',
        html_body,
        flags=re.DOTALL,
    )

    html_body = re.sub(
        r"<table>((?:(?!</table>).)*<th>Field</th>(?:(?!</table>).)*)</table>",
        r'<table class="info-table">\1</table>',
        html_body,
        flags=re.DOTALL,
    )

    html_body = re.sub(
        r"(<h4[^>]*>.*?)((?=<h4|<h3|<h2|<h1|<hr))",
        r'<div class="test-case">\1</div>\2',
        html_body,
        flags=re.DOTALL,
    )

    last_h4 = html_body.rfind("<h4")
    if last_h4 != -1:
        next_hr = html_body.find("<hr", last_h4)
        if next_hr != -1:
            html_body = (
                html_body[:last_h4]
                + '<div class="test-case">'
                + html_body[last_h4:next_hr]
                + "</div>"
                + html_body[next_hr:]
            )

    html_doc = (
        '<!DOCTYPE html><html><head><meta charset="utf-8">'
        f"<style>{CSS}</style></head><body>{html_body}</body></html>"
    )

    HTML(string=html_doc).write_pdf(output_path)
    print(f"PDF written to {output_path}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Convert Markdown ATP to PDF")
    parser.add_argument(
        "--input", "-i", default="ATP_V0_EagleWatch.md", help="Input Markdown file"
    )
    parser.add_argument(
        "--output", "-o", default="ATP_V0_EagleWatch.pdf", help="Output PDF file"
    )
    args = parser.parse_args()
    convert(args.input, args.output)
