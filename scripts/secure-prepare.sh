#!/bin/bash

# Secure Boot Preparation Script
# Validates binary signatures and verifies keystore integrity

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

ERRORS=0
WARNINGS=0

echo -e "${GREEN}=== Secure Boot Preparation Checklist ===${NC}"
echo ""

# Function to check command
check_command() {
  if command -v "$1" &> /dev/null; then
    echo -e "${GREEN}✓${NC} $1 found"
    return 0
  else
    echo -e "${RED}✗${NC} $1 not found"
    ((ERRORS++))
    return 1
  fi
}

# Function to verify file signature
verify_signature() {
  local file="$1"
  local sig_file="$2"
  
  if [ ! -f "$file" ]; then
    echo -e "${RED}✗${NC} File not found: $file"
    ((ERRORS++))
    return 1
  fi

  if [ ! -f "$sig_file" ]; then
    echo -e "${YELLOW}⚠${NC} Signature file not found: $sig_file"
    ((WARNINGS++))
    return 1
  fi

  # Verify signature (using openssl or gpg)
  if command -v openssl &> /dev/null; then
    # Check if public key exists
    local pubkey="${PROJECT_ROOT}/certs/public.pem"
    if [ -f "$pubkey" ]; then
      if openssl dgst -sha256 -verify "$pubkey" -signature "$sig_file" "$file" &> /dev/null; then
        echo -e "${GREEN}✓${NC} Signature valid: $(basename $file)"
        return 0
      else
        echo -e "${RED}✗${NC} Signature invalid: $(basename $file)"
        ((ERRORS++))
        return 1
      fi
    else
      echo -e "${YELLOW}⚠${NC} Public key not found, skipping signature verification: $(basename $file)"
      ((WARNINGS++))
      return 1
    fi
  else
    echo -e "${YELLOW}⚠${NC} openssl not found, skipping signature verification"
    ((WARNINGS++))
    return 1
  fi
}

# Function to verify keystore integrity
verify_keystore() {
  local keystore_path="$1"
  
  if [ ! -f "$keystore_path" ]; then
    echo -e "${YELLOW}⚠${NC} Keystore not found: $keystore_path"
    ((WARNINGS++))
    return 1
  fi

  # Check if keystore is valid JSON
  if command -v node &> /dev/null; then
    if node -e "JSON.parse(require('fs').readFileSync('$keystore_path', 'utf-8'))" &> /dev/null; then
      echo -e "${GREEN}✓${NC} Keystore JSON valid: $(basename $keystore_path)"
      
      # Check keystore structure
      local has_keys=$(node -e "const k=JSON.parse(require('fs').readFileSync('$keystore_path','utf-8')); console.log(k.keys?Object.keys(k.keys).length:0)")
      if [ "$has_keys" -gt 0 ]; then
        echo -e "${GREEN}✓${NC} Keystore contains $has_keys keys"
        return 0
      else
        echo -e "${YELLOW}⚠${NC} Keystore is empty"
        ((WARNINGS++))
        return 1
      fi
    else
      echo -e "${RED}✗${NC} Keystore JSON invalid: $(basename $keystore_path)"
      ((ERRORS++))
      return 1
    fi
  else
    echo -e "${YELLOW}⚠${NC} Node.js not found, skipping keystore verification"
    ((WARNINGS++))
    return 1
  fi
}

# Function to check file permissions
check_permissions() {
  local file="$1"
  local expected_perms="$2"
  
  if [ ! -f "$file" ]; then
    return 1
  fi

  local perms=$(stat -f "%OLp" "$file" 2>/dev/null || stat -c "%a" "$file" 2>/dev/null || echo "000")
  
  if [ "$perms" = "$expected_perms" ]; then
    echo -e "${GREEN}✓${NC} Permissions correct: $(basename $file) ($perms)"
    return 0
  else
    echo -e "${YELLOW}⚠${NC} Permissions unexpected: $(basename $file) ($perms, expected $expected_perms)"
    ((WARNINGS++))
    return 1
  fi
}

# 1. Check required commands
echo -e "${YELLOW}1. Checking required commands...${NC}"
check_command "node"
check_command "npm"
check_command "openssl" || echo "  (Optional: for signature verification)"
echo ""

# 2. Verify binary signatures
echo -e "${YELLOW}2. Verifying binary signatures...${NC}"

# Check backend binaries
if [ -f "${PROJECT_ROOT}/backend/src/index.js" ]; then
  if [ -f "${PROJECT_ROOT}/backend/src/index.js.sig" ]; then
    verify_signature "${PROJECT_ROOT}/backend/src/index.js" "${PROJECT_ROOT}/backend/src/index.js.sig"
  else
    echo -e "${YELLOW}⚠${NC} Signature file not found for backend/src/index.js"
    ((WARNINGS++))
  fi
fi

# Check electron app
if [ -f "${PROJECT_ROOT}/electron-app/main.js" ]; then
  if [ -f "${PROJECT_ROOT}/electron-app/main.js.sig" ]; then
    verify_signature "${PROJECT_ROOT}/electron-app/main.js" "${PROJECT_ROOT}/electron-app/main.js.sig"
  else
    echo -e "${YELLOW}⚠${NC} Signature file not found for electron-app/main.js"
    ((WARNINGS++))
  fi
fi

echo ""

# 3. Verify keystore integrity
echo -e "${YELLOW}3. Verifying keystore integrity...${NC}"

# Check main keystore
verify_keystore "${PROJECT_ROOT}/backend/data/keystore.json"

# Check edge keystore if exists
if [ -f "${PROJECT_ROOT}/backend/data/edge/keystore" ]; then
  verify_keystore "${PROJECT_ROOT}/backend/data/edge/keystore"
fi

echo ""

# 4. Check file permissions
echo -e "${YELLOW}4. Checking file permissions...${NC}"

# Keystore should be readable only by owner
if [ -f "${PROJECT_ROOT}/backend/data/keystore.json" ]; then
  check_permissions "${PROJECT_ROOT}/backend/data/keystore.json" "600"
fi

# Config files should be readable
if [ -f "${PROJECT_ROOT}/backend/config.json" ]; then
  check_permissions "${PROJECT_ROOT}/backend/config.json" "644"
fi

echo ""

# 5. Verify crypto libraries
echo -e "${YELLOW}5. Verifying crypto libraries...${NC}"

if command -v node &> /dev/null; then
  cd "${PROJECT_ROOT}/backend"
  
  # Check if crypto module is available
  if node -e "require('crypto')" &> /dev/null; then
    echo -e "${GREEN}✓${NC} Node.js crypto module available"
  else
    echo -e "${RED}✗${NC} Node.js crypto module not available"
    ((ERRORS++))
  fi

  # Check FIPS mode if enabled
  if [ "$FIPS_MODE" = "true" ]; then
    if node -e "const c=require('crypto'); console.log(c.getFips())" 2>/dev/null | grep -q "1"; then
      echo -e "${GREEN}✓${NC} FIPS mode enabled"
    else
      echo -e "${YELLOW}⚠${NC} FIPS mode requested but not active"
      ((WARNINGS++))
    fi
  fi
fi

echo ""

# 6. Check environment security
echo -e "${YELLOW}6. Checking environment security...${NC}"

# Check for debug mode
if [ "$NODE_ENV" = "development" ]; then
  echo -e "${YELLOW}⚠${NC} Running in development mode (not recommended for production)"
  ((WARNINGS++))
fi

# Check for insecure defaults
if [ -z "$KEYSTORE_PASSWORD" ]; then
  echo -e "${YELLOW}⚠${NC} KEYSTORE_PASSWORD not set (using default)"
  ((WARNINGS++))
fi

echo ""

# Summary
echo -e "${GREEN}=== Security Checklist Summary ===${NC}"
echo "Errors: $ERRORS"
echo "Warnings: $WARNINGS"
echo ""

if [ $ERRORS -gt 0 ]; then
  echo -e "${RED}✗ Security check FAILED${NC}"
  echo "Please fix the errors above before proceeding."
  exit 1
elif [ $WARNINGS -gt 0 ]; then
  echo -e "${YELLOW}⚠ Security check completed with warnings${NC}"
  echo "Review warnings above."
  exit 0
else
  echo -e "${GREEN}✓ Security check PASSED${NC}"
  exit 0
fi

