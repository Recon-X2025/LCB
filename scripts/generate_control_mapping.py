#!/usr/bin/env python3
"""
Generate SOC2 Control Mapping Excel Spreadsheet
Creates control mapping for SOC2 Type II compliance
"""
import sys
from datetime import datetime

try:
    from openpyxl import Workbook
    from openpyxl.styles import Font, PatternFill, Alignment
    HAS_OPENPYXL = True
except ImportError:
    HAS_OPENPYXL = False
    print("⚠️  openpyxl not installed. Install with: pip install openpyxl")


def generate_control_mapping(output_path):
    """Generate SOC2 control mapping Excel file"""
    if not HAS_OPENPYXL:
        # Generate CSV instead
        import csv
        csv_path = output_path.replace('.xlsx', '.csv')
        with open(csv_path, 'w', newline='') as f:
            writer = csv.writer(f)
            writer.writerow(['Control ID', 'Trust Service Criteria', 'Control Description', 'Cloud in a Box Implementation', 'Evidence', 'Status'])
            writer.writerows(get_control_rows())
        print(f"✅ CSV generated: {csv_path}")
        print("   Convert to Excel manually or install openpyxl for Excel generation")
        return
    
    wb = Workbook()
    ws = wb.active
    ws.title = "SOC2 Control Mapping"
    
    # Headers
    headers = ['Control ID', 'Trust Service Criteria', 'Control Description', 
               'Cloud in a Box Implementation', 'Evidence', 'Status']
    ws.append(headers)
    
    # Style headers
    header_fill = PatternFill(start_color="366092", end_color="366092", fill_type="solid")
    header_font = Font(bold=True, color="FFFFFF")
    for cell in ws[1]:
        cell.fill = header_fill
        cell.font = header_font
        cell.alignment = Alignment(horizontal="center", vertical="center")
    
    # Add control rows
    for row in get_control_rows():
        ws.append(row)
    
    # Auto-adjust column widths
    for column in ws.columns:
        max_length = 0
        column_letter = column[0].column_letter
        for cell in column:
            try:
                if len(str(cell.value)) > max_length:
                    max_length = len(str(cell.value))
            except:
                pass
        adjusted_width = min(max_length + 2, 50)
        ws.column_dimensions[column_letter].width = adjusted_width
    
    wb.save(output_path)
    print(f"✅ Control mapping Excel generated: {output_path}")


def get_control_rows():
    """Get control mapping rows"""
    return [
        ['CC1.1', 'Security', 'COSO Principle 1 - Control Environment', 
         'Governance structure, code of conduct, security policies documented in docs/', 
         'docs/ENTERPRISE_RUNBOOK.md, MASTER_BLUEPRINT.md', 'Implemented'],
        ['CC1.2', 'Security', 'Commitment to Competence', 
         'Developer documentation, training materials, contribution guidelines', 
         'CONTRIBUTING.md, docs/TESTING_GUIDE.md', 'Implemented'],
        ['CC1.3', 'Security', 'Accountability', 
         'RBAC system, audit logging, access controls', 
         'backend/src/auth/, backend/src/audit/', 'Implemented'],
        ['CC2.1', 'Security', 'Communication of Objectives', 
         'API documentation, runbooks, architecture docs', 
         'docs/API_COMPLETE.md, docs/ENTERPRISE_RUNBOOK.md', 'Implemented'],
        ['CC3.1', 'Security', 'Risk Assessment Process', 
         'Threat modeling, security scans, vulnerability assessments', 
         'docs/threat_model.md, tools/security/', 'Implemented'],
        ['CC4.1', 'Security', 'Policies and Procedures', 
         'Security policies, runbooks, operational procedures', 
         'docs/security/, docs/runbooks/', 'Implemented'],
        ['CC5.1', 'Security', 'Logical Access Controls', 
         'Authentication, authorization, SSO, 2FA', 
         'backend/src/auth/, backend/src/security/', 'Implemented'],
        ['CC6.1', 'Security', 'System Operations', 
         'Monitoring, logging, alerting, automated failover', 
         'backend/src/monitoring/, scripts/failover_drill.sh', 'Implemented'],
        ['CC7.1', 'Availability', 'System Availability', 
         'High availability, redundancy, failover mechanisms', 
         'backend/src/ha/, tests/chaos/', 'Implemented'],
        ['CC7.2', 'Availability', 'System Monitoring', 
         'Observability, metrics, dashboards', 
         'observability/, backend/src/observability/', 'Implemented'],
        ['CC8.1', 'Processing Integrity', 'Data Processing Integrity', 
         'Data validation, error handling, transaction integrity', 
         'backend/src/core/, backend/src/transactions/', 'Implemented'],
        ['CC9.1', 'Confidentiality', 'Confidentiality Controls', 
         'Encryption at rest and in transit, key management', 
         'backend/src/crypto/, backend/src/secrets/', 'Implemented'],
    ]


if __name__ == "__main__":
    output = sys.argv[1] if len(sys.argv) > 1 else "docs/compliance/control-mapping.xlsx"
    generate_control_mapping(output)

