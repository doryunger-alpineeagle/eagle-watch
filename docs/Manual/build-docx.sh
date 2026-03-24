#!/usr/bin/env bash
set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DOCS_DIR="$(dirname "${SCRIPT_DIR}")"
MD_FILE="${SCRIPT_DIR}/OPERATOR_MANUAL.md"
OUTPUT_FILE="${SCRIPT_DIR}/OPERATOR_MANUAL.docx"

"${DOCS_DIR}/build-docx.sh" "${MD_FILE}" "${OUTPUT_FILE}"

if ! command -v pipx &>/dev/null; then
  echo "pipx not found, skipping layout table insertion"
  exit 0
fi

echo "Inserting layout table..."
pipx run --spec python-docx python3 -c "
from docx import Document
from docx.shared import Pt, Cm
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.oxml.ns import qn
from lxml import etree

doc = Document('${OUTPUT_FILE}')

insert_idx = None
for i, p in enumerate(doc.paragraphs):
    if p.text.strip() == '2.1 Toolbar':
        insert_idx = i
        break

if insert_idx is None:
    print('No layout table insertion point found, skipping')
    exit(0)

table = doc.add_table(rows=3, cols=2)
table.alignment = WD_TABLE_ALIGNMENT.CENTER

def set_cell_borders(cell):
    tc = cell._tc
    tc_pr = tc.get_or_add_tcPr()
    borders = etree.SubElement(tc_pr, qn('w:tcBorders'))
    for edge in ['top', 'left', 'bottom', 'right']:
        el = etree.SubElement(borders, qn(f'w:{edge}'))
        el.set(qn('w:val'), 'single')
        el.set(qn('w:sz'), '4')
        el.set(qn('w:space'), '0')
        el.set(qn('w:color'), '000000')

def center_cell_vertical(cell):
    tc_pr = cell._tc.get_or_add_tcPr()
    v_align = etree.SubElement(tc_pr, qn('w:vAlign'))
    v_align.set(qn('w:val'), 'center')

def set_cell_margins(cell, top=120, bottom=120, left=120, right=120):
    tc_pr = cell._tc.get_or_add_tcPr()
    margins = etree.SubElement(tc_pr, qn('w:tcMar'))
    for edge, val in [('top', top), ('bottom', bottom), ('start', left), ('end', right)]:
        el = etree.SubElement(margins, qn(f'w:{edge}'))
        el.set(qn('w:w'), str(val))
        el.set(qn('w:type'), 'dxa')

def set_cell_text(cell, text):
    cell.text = ''
    p = cell.paragraphs[0]
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    run = p.add_run(text)
    run.bold = True
    run.font.name = 'Arial'
    run.font.size = Pt(11)
    set_cell_borders(cell)
    center_cell_vertical(cell)
    set_cell_margins(cell)

def set_cell_width(cell, width_cm):
    tc_pr = cell._tc.get_or_add_tcPr()
    tc_w = etree.SubElement(tc_pr, qn('w:tcW'))
    tc_w.set(qn('w:w'), str(int(width_cm * 567)))
    tc_w.set(qn('w:type'), 'dxa')

def set_row_height(row, twips):
    tr_pr = row._tr.get_or_add_trPr()
    tr_height = etree.SubElement(tr_pr, qn('w:trHeight'))
    tr_height.set(qn('w:val'), str(twips))
    tr_height.set(qn('w:hRule'), 'atLeast')

merged_top = table.cell(0, 0).merge(table.cell(0, 1))
set_cell_text(merged_top, 'Toolbar')
set_cell_margins(merged_top, top=200, bottom=200)

set_cell_text(table.cell(1, 0), 'Map')
set_cell_width(table.cell(1, 0), 12)
set_cell_margins(table.cell(1, 0), top=400, bottom=400)
set_row_height(table.rows[1], 1000)

alerts_cell = table.cell(1, 1)
set_cell_text(alerts_cell, 'Alerts Menu')
set_cell_width(alerts_cell, 4)
set_cell_margins(alerts_cell, top=400, bottom=400)
tc_pr = alerts_cell._tc.get_or_add_tcPr()
v_merge = etree.SubElement(tc_pr, qn('w:vMerge'))
v_merge.set(qn('w:val'), 'restart')

set_cell_text(table.cell(2, 0), 'Control Panel')
set_cell_width(table.cell(2, 0), 12)
set_cell_margins(table.cell(2, 0), top=200, bottom=200)
set_row_height(table.rows[2], 720)

continue_cell = table.cell(2, 1)
continue_cell.text = ''
set_cell_borders(continue_cell)
set_cell_width(continue_cell, 4)
tc_pr2 = continue_cell._tc.get_or_add_tcPr()
v_merge2 = etree.SubElement(tc_pr2, qn('w:vMerge'))

tbl_element = table._tbl
body = doc.element.body
body.remove(tbl_element)
target_p = doc.paragraphs[insert_idx]
target_p._element.addprevious(tbl_element)

doc.save('${OUTPUT_FILE}')
print('Layout table inserted')
"

echo "Done: ${OUTPUT_FILE}"
