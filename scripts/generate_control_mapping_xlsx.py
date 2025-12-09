#!/usr/bin/env python3
"""
Generate Control Mapping Excel from CSV
Converts docs/compliance/control-mapping.csv to Excel format
"""
import csv
import sys
from pathlib import Path

try:
    from openpyxl import Workbook
    from openpyxl.styles import Font, PatternFill, Alignment
    HAS_OPENPYXL = True
except ImportError:
    HAS_OPENPYXL = False

def generate_xlsx(csv_path, output_path):
    """Generate Excel file from CSV"""
    if not HAS_OPENPYXL:
        print("⚠️  openpyxl not installed. Install with: pip install openpyxl")
        print("   CSV file available at:", csv_path)
        return False
    
    wb = Workbook()
    ws = wb.active
    ws.title = "SOC2 Control Mapping"
    
    # Read CSV and write to Excel
    with open(csv_path, 'r') as f:
        reader = csv.reader(f)
        headers = next(reader)
        
        # Write headers with styling
        header_fill = PatternFill(start_color="366092", end_color="366092", fill_type="solid")
        header_font = Font(bold=True, color="FFFFFF")
        for col_idx, header in enumerate(headers, 1):
            cell = ws.cell(row=1, column=col_idx, value=header)
            cell.fill = header_fill
            cell.font = header_font
            cell.alignment = Alignment(horizontal="center", vertical="center")
        
        # Write data rows
        for row_idx, row in enumerate(reader, 2):
            for col_idx, value in enumerate(row, 1):
                ws.cell(row=row_idx, column=col_idx, value=value)
    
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
    
    wb.save(output_path)
    return True

def main():
    repo_root = Path(__file__).parent.parent
    csv_path = repo_root / "docs/compliance/control-mapping.csv"
    output_path = repo_root / "docs/compliance/control-mapping.xlsx"
    
    if not csv_path.exists():
        print(f"❌ CSV file not found: {csv_path}")
        return 1
    
    if generate_xlsx(csv_path, output_path):
        print(f"✅ Excel file generated: {output_path}")
        return 0
    else:
        return 1

if __name__ == "__main__":
    sys.exit(main())

