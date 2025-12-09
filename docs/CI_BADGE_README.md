# CI/CD Pipeline Configuration Guide

This document explains how to configure the GitHub Actions CI/CD pipeline for Cloud in a Box, including required secrets and setup instructions.

## CI Pipeline Overview

The CI pipeline automatically runs on:
- **Push to `main` branch**: Full pipeline execution including image building and pushing
- **Pull Requests to `main`**: Full pipeline execution without image pushing to production

## Pipeline Stages

1. **Checkout and Setup**: Repository checkout and dependency installation (Node.js + Python)
2. **Linting**: ESLint (JavaScript/TypeScript) and Flake8 (Python)
3. **Unit Tests**: Vitest tests with coverage reporting (JUnit + LCOV formats)
4. **Integration Tests**: KIND cluster deployment and integration testing
5. **E2E Smoke Tests**: End-to-end smoke tests against running services
6. **Security Dependency Scan**: Snyk vulnerability scanning
7. **SAST Scan**: Semgrep static analysis with SARIF upload
8. **SBOM Generation**: CycloneDX Software Bill of Materials
9. **Container Build**: Docker image build and push to GHCR
10. **Container Security Scan**: Trivy vulnerability scanning
11. **Image Signing**: Cosign-based image signing
12. **Artifact Upload**: Collection and upload of all test results and reports

## Required GitHub Secrets

Configure these secrets in your GitHub repository: **Settings → Secrets and variables → Actions → New repository secret**

### 1. `GHCR_TOKEN`

**Purpose**: Authenticates to GitHub Container Registry (GHCR) for pushing container images.

**How to create**:
1. Go to GitHub Settings → Developer settings → Personal access tokens → Tokens (classic)
2. Generate a new token with the following scopes:
   - `write:packages` - Upload packages to GitHub Container Registry
   - `read:packages` - Download packages from GitHub Container Registry
   - `delete:packages` - Delete packages (optional, for cleanup)

**Alternative (recommended for repositories)**:
1. Go to Settings → Actions → General → Workflow permissions
2. Enable "Read and write permissions"
3. For fine-grained control, create a GitHub App or use repository-scoped tokens

**Usage in workflow**: Used by `docker/login-action` to authenticate with `ghcr.io`

### 2. `SIGNING_KEY`

**Purpose**: Private key for signing container images with Cosign for supply chain security.

**How to generate**:
```bash
# Generate a Cosign key pair
cosign generate-key-pair

# This creates:
# - cosign.key (private key) - Store as SIGNING_KEY secret
# - cosign.pub (public key) - Can be committed to repo or stored separately
```

**How to store**:
1. Copy the contents of `cosign.key` (the private key)
2. Create a new repository secret named `SIGNING_KEY`
3. Paste the entire private key content (including `-----BEGIN PRIVATE KEY-----` and `-----END PRIVATE KEY-----`)

**Note**: If you want to use a password-protected key, also set `SIGNING_KEY_PASSWORD` secret.

**Alternative (keyless signing with GitHub OIDC)**:
For public repositories, you can use keyless signing with GitHub's OIDC provider. The workflow includes support for this, but you'll need to modify the signing step to use keyless mode.

### 3. `SNYK_TOKEN`

**Purpose**: Authenticates to Snyk API for vulnerability scanning and dependency analysis.

**How to obtain**:
1. Sign up for a Snyk account at https://snyk.io
2. Go to Settings → Account → General → Auth Token
3. Click "Click to show" or generate a new token
4. Copy the token

**Free tier**: Snyk offers a free tier with limited scans per month, which is sufficient for most projects.

**Alternative**: If you prefer to use OWASP Dependency-Check instead of Snyk:
- Remove the `security-dependency-scan` job
- Add an OWASP Dependency-Check job
- No token required (open source tool)

## Optional Secrets

### `SIGNING_KEY_PASSWORD`

**Purpose**: Password for password-protected Cosign signing keys (if applicable).

**When needed**: Only if you generated your Cosign key pair with a password.

**How to set**: Create a repository secret with your Cosign key password.

## Repository Settings

### Workflow Permissions

Ensure your repository has the correct workflow permissions:

1. Go to **Settings → Actions → General**
2. Under **Workflow permissions**, select:
   - ✅ **Read and write permissions** (required for pushing to GHCR)
   - ✅ **Allow GitHub Actions to create and approve pull requests** (optional)

### Branch Protection Rules

To enforce strict merge gating, configure branch protection on `main`:

1. Go to **Settings → Branches**
2. Add or edit rule for `main` branch
3. Enable:
   - ✅ **Require a pull request before merging**
   - ✅ **Require status checks to pass before merging**
   - ✅ Select all CI jobs (lint, test, integration-tests, e2e-smoke-tests, etc.)
   - ✅ **Require branches to be up to date before merging**

## CI Badge

Add this badge to your `README.md` to show CI status:

```markdown
![CI](https://github.com/karthik-iyer/cloud-in-a-box/workflows/CI%20Pipeline/badge.svg?branch=main)
```

Or use shields.io for a more customizable badge:

```markdown
![CI](https://img.shields.io/github/actions/workflow/status/karthik-iyer/cloud-in-a-box/ci.yml?branch=main&label=CI)
```

## Troubleshooting

### Pipeline fails with "authentication required"

**Problem**: Docker login fails when pushing to GHCR.

**Solution**: 
- Verify `GHCR_TOKEN` is set correctly
- Ensure the token has `write:packages` permission
- Check that the repository name matches `karthik-iyer/cloud-in-a-box`

### Snyk scan fails with "Unauthorized"

**Problem**: Snyk token is invalid or expired.

**Solution**:
- Regenerate your Snyk token
- Update the `SNYK_TOKEN` secret
- For public repos, consider using Snyk's GitHub App integration instead

### Image signing fails

**Problem**: Cosign signing step fails.

**Solution**:
- Verify `SIGNING_KEY` secret is set with the complete private key
- Check that the key format is correct (PEM format)
- If using a password, ensure `SIGNING_KEY_PASSWORD` is set
- For testing, the workflow includes `continue-on-error` for signing

### KIND cluster creation timeout

**Problem**: Integration tests timeout during KIND cluster setup.

**Solution**:
- Increase the timeout in the `integration-tests` job
- Check GitHub Actions runner resources (KIND requires significant resources)
- Consider using a larger runner or optimizing cluster configuration

### SBOM generation fails

**Problem**: CycloneDX tools fail to generate SBOM.

**Solution**:
- Verify Node.js and Python dependencies are installed correctly
- Check that package manager lockfiles are present
- The workflow includes fallback logic for missing tools

## Workflow Customization

### Adjusting Test Thresholds

Edit the coverage thresholds in:
- `backend/vitest.config.js` - Backend coverage settings
- `frontend/vitest.config.js` - Frontend coverage settings

### Changing Image Registry

To use a different registry (e.g., Docker Hub, AWS ECR):

1. Update `REGISTRY` and `IMAGE_NAME` in workflow environment variables
2. Update login credentials and secrets accordingly
3. Modify the `docker/login-action` step

### Disabling Optional Jobs

To skip optional jobs (e.g., if Snyk token is not available):

```yaml
security-dependency-scan:
  if: ${{ secrets.SNYK_TOKEN != '' }}
```

## Security Best Practices

1. **Never commit secrets**: Always use GitHub Secrets
2. **Rotate tokens regularly**: Update tokens every 90 days
3. **Use least privilege**: Grant only necessary permissions to tokens
4. **Review scan results**: Regularly review Snyk and Trivy findings
5. **Keep dependencies updated**: Address critical vulnerabilities promptly
6. **Sign all releases**: Always sign production images
7. **Verify signatures**: Verify image signatures before deployment

## Additional Resources

- [GitHub Actions Documentation](https://docs.github.com/en/actions)
- [GitHub Container Registry Documentation](https://docs.github.com/en/packages/working-with-a-github-packages-registry/working-with-the-container-registry)
- [Snyk Documentation](https://docs.snyk.io/)
- [Semgrep Documentation](https://semgrep.dev/docs/)
- [Trivy Documentation](https://aquasecurity.github.io/trivy/)
- [Cosign Documentation](https://docs.sigstore.dev/cosign/overview/)
- [CycloneDX Documentation](https://cyclonedx.org/)

## Support

For issues with the CI pipeline:
1. Check GitHub Actions logs for detailed error messages
2. Verify all secrets are configured correctly
3. Review this documentation for common solutions
4. Open an issue in the repository with:
   - Workflow run URL
   - Error messages
   - Steps to reproduce

