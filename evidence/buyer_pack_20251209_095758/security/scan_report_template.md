# Security Scan Report Template

This document explains how to run security scans locally and interpret results.

## Available Scanners

### 1. Snyk

**Installation:**
```bash
npm install -g snyk
snyk auth
```

**Usage:**
```bash
# Scan Node.js dependencies
snyk test

# Scan container images
snyk container test ghcr.io/karthik-iyer/cloud-in-a-box:latest

# Generate report
snyk test --json > evidence/security/snyk-report.json
```

**Configuration:**
- Requires `SNYK_TOKEN` environment variable
- Set via: `export SNYK_TOKEN=your-token`

### 2. OWASP Dependency-Check

**Installation:**
```bash
# Download from https://owasp.org/www-project-dependency-check/
# Or use Docker:
docker pull owasp/dependency-check
```

**Usage:**
```bash
# Scan project
dependency-check.sh --project "Cloud in a Box" \
  --scan . \
  --format JSON \
  --out evidence/security/

# Or using Docker:
docker run --rm \
  -v $(pwd):/src \
  -v $(pwd)/evidence/security:/report \
  owasp/dependency-check \
  --scan /src \
  --format JSON \
  --out /report
```

**Configuration:**
- Edit `dependency-check.properties` for custom settings
- First run downloads NVD database (~500MB)

### 3. Semgrep

**Installation:**
```bash
pip install semgrep
# Or
brew install semgrep
```

**Usage:**
```bash
# Run with recommended rules
semgrep --config=auto .

# Run with custom config
semgrep --config=.semgrep.yml .

# Generate SARIF output
semgrep --config=auto --sarif --output=evidence/security/semgrep.sarif .
```

**Configuration:**
- Edit `.semgrep.yml` for custom rules
- Includes OWASP Top 10 and security audit rules by default

## Running All Scans

Use the automation script:

```bash
bash tools/security/run_security_scans.sh
```

This script:
- Checks for required tokens/tools
- Runs all available scanners
- Generates unified summary
- Outputs to `tools/security/scan_summary.json`

## Interpreting Results

### Severity Levels

- **CRITICAL**: Immediate action required (CVSS 9.0-10.0)
- **HIGH**: Address within 7 days (CVSS 7.0-8.9)
- **MEDIUM**: Address within 30 days (CVSS 4.0-6.9)
- **LOW**: Monitor and address when possible (CVSS 0.1-3.9)

### Common Findings

1. **Outdated Dependencies**: Update to latest patched versions
2. **Known CVEs**: Apply security patches or workarounds
3. **Code Issues**: Fix insecure coding patterns
4. **Secrets**: Remove hardcoded credentials

## Remediation Workflow

1. Review scan results
2. Prioritize by severity and exploitability
3. Create tickets for fixes
4. Apply patches/updates
5. Re-run scans to verify fixes
6. Document in security log

## CI Integration

Scans are automatically run in CI pipeline:
- Snyk: Dependency scanning
- Semgrep: SAST scanning
- Trivy: Container scanning

Results uploaded to GitHub Security tab.

