#!/usr/bin/env python3

# scripts/csv_to_xlsx.py

# Usage: python3 scripts/csv_to_xlsx.py

# Requires: openpyxl (pip install openpyxl)



import csv
import os
import sys

try:
    from openpyxl import Workbook
except ImportError:
    print("ERROR: openpyxl not installed. Install with: pip install openpyxl")
    sys.exit(1)



# Get repo root relative to script location
SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
REPO_ROOT = os.path.dirname(SCRIPT_DIR)

CSV_PATH = os.path.join(REPO_ROOT, "docs/compliance/control-mapping.csv")
XLSX_PATH = os.path.join(REPO_ROOT, "docs/compliance/control-mapping.xlsx")



os.makedirs(os.path.dirname(XLSX_PATH), exist_ok=True)



if not os.path.exists(CSV_PATH):
    print(f"ERROR: CSV not found at {CSV_PATH}")
    raise SystemExit(1)



wb = Workbook()
ws = wb.active
ws.title = "SOC2 Control Mapping"



with open(CSV_PATH, newline='', encoding='utf-8') as f:
    reader = csv.reader(f)
    for r, row in enumerate(reader, start=1):
        for c, val in enumerate(row, start=1):
            ws.cell(row=r, column=c, value=val)

# Auto-adjust column widths
for column in ws.columns:
    max_length = 0
    column_letter = column[0].column_letter
    for cell in column:
        try:
            if cell.value and len(str(cell.value)) > max_length:
                max_length = len(str(cell.value))
        except:
            pass
    adjusted_width = min(max_length + 2, 50)
    ws.column_dimensions[column_letter].width = adjusted_width



wb.save(XLSX_PATH)
print(f"✅ WROTE: {XLSX_PATH}")

