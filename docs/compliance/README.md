# Compliance Documentation

This directory contains compliance-related documentation and control mappings for Cloud in a Box.

## Contents

- **control-mapping.xlsx** - SOC2 control mapping spreadsheet
- **README.md** - This file

## SOC2 Controls

### Control Mapping

The control mapping spreadsheet maps Cloud in a Box features and processes to SOC2 Type II controls across the following trust service criteria:

1. **Security**
2. **Availability**
3. **Processing Integrity**
4. **Confidentiality**
5. **Privacy**

### Generating Control Mapping

```bash
# Run compliance export script
bash scripts/export_soc2_evidence.sh
```

## Evidence Collection

SOC2 evidence is collected via:
- Security scans
- Audit logs
- Test results
- Chaos engineering results
- Backup/restore verification

## Compliance Status

- **SOC2 Type I:** In Progress
- **SOC2 Type II:** Planned
- **ISO 27001:** Planned
- **GDPR:** Compliant (data processing controls)

## Contact

For compliance questions, contact the security team.

