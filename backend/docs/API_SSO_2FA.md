# SSO and 2FA API Documentation

## Overview

Local Cloud in a Box supports enterprise SSO (SAML and OIDC) and TOTP-based two-factor authentication (2FA).

## Authentication Endpoints

### Login with 2FA Support

**POST** `/api/auth/login`

Login with username and password. If the user has 2FA enabled, the response will indicate that a TOTP token is required.

**Request Body:**
```json
{
  "username": "admin",
  "password": "password",
  "tenant": "default",
  "totpToken": "123456"  // Optional, required if 2FA is enabled
}
```

**Response (2FA Required):**
```json
{
  "success": false,
  "requires2FA": true,
  "message": "2FA token required"
}
```

**Response (Success):**
```json
{
  "success": true,
  "user": {
    "id": "user-123",
    "username": "admin",
    "role": "ADMIN",
    "tenant": "default"
  },
  "expiresAt": "2024-01-01T00:00:00.000Z"
}
```

## SAML SSO

### Initiate SAML Login

**GET** `/api/auth/saml/login`

Redirects to the SAML Identity Provider for authentication.

**Response:** Redirect to SAML IdP

### SAML Callback

**POST** `/api/auth/saml/callback`

Handles the SAML response from the Identity Provider. This endpoint is called by the IdP after authentication.

**Note:** Requires passport-saml middleware integration for full functionality.

## OIDC SSO

### Initiate OIDC Login

**GET** `/api/auth/oidc/login`

Initiates the OIDC authentication flow. Generates state and nonce, stores them in cookies, and redirects to the OIDC provider.

**Response:** Redirect to OIDC provider

### OIDC Callback

**GET** `/api/auth/oidc/callback`

Handles the OIDC callback after authentication. Verifies state and nonce, exchanges code for tokens, retrieves user info, and creates a session.

**Query Parameters:**
- `code`: Authorization code from OIDC provider
- `state`: State parameter for CSRF protection

**Response:** Redirect to frontend with session cookie set

## TOTP / 2FA Endpoints

### Enroll TOTP

**POST** `/api/auth/totp/enroll`

Generates a TOTP secret and QR code for the authenticated user.

**Headers:** Requires authentication cookie

**Response:**
```json
{
  "success": true,
  "secret": "JBSWY3DPEHPK3PXP",
  "qrCodeUrl": "data:image/png;base64,iVBORw0KG...",
  "manualEntryKey": "JBSWY3DPEHPK3PXP"
}
```

### Enable TOTP

**POST** `/api/auth/totp/enable`

Enables TOTP for the authenticated user after verifying a token.

**Headers:** Requires authentication cookie

**Request Body:**
```json
{
  "secret": "JBSWY3DPEHPK3PXP",
  "token": "123456"
}
```

**Response:**
```json
{
  "success": true,
  "message": "TOTP enabled successfully"
}
```

### Disable TOTP

**POST** `/api/auth/totp/disable`

Disables TOTP for the authenticated user.

**Headers:** Requires authentication cookie

**Response:**
```json
{
  "success": true,
  "message": "TOTP disabled successfully"
}
```

### Get TOTP Status

**GET** `/api/auth/totp/status`

Checks if TOTP is enabled for the authenticated user.

**Headers:** Requires authentication cookie

**Response:**
```json
{
  "enabled": true
}
```

## Audit Logs

### Query Audit Logs

**GET** `/api/audit/logs`

Query authentication and security audit logs.

**Headers:** Requires authentication cookie and `audit:get` permission

**Query Parameters:**
- `event`: Filter by event type (login, logout, sso-provisioning, 2fa-verify, etc.)
- `userId`: Filter by user ID
- `username`: Filter by username
- `provider`: Filter by SSO provider (saml, oidc)
- `success`: Filter by success status (true/false)
- `startTime`: Filter by start timestamp (ISO 8601)
- `endTime`: Filter by end timestamp (ISO 8601)
- `limit`: Maximum number of results (default: 100)

**Response:**
```json
{
  "logs": [
    {
      "timestamp": "2024-01-01T00:00:00.000Z",
      "event": "login",
      "userId": "user-123",
      "username": "admin",
      "ip": "127.0.0.1",
      "userAgent": "Mozilla/5.0...",
      "success": true,
      "error": null,
      "metadata": {}
    }
  ],
  "count": 1
}
```

## Configuration

### SAML Configuration

SAML provider must be configured before use. Configuration includes:
- `entryPoint`: SAML IdP SSO URL
- `issuer`: Service Provider entity ID
- `cert`: IdP certificate
- `callbackUrl`: SAML callback URL
- `defaultTenant`: Default tenant for SSO users

### OIDC Configuration

OIDC provider must be configured before use. Configuration includes:
- `issuer`: OIDC provider issuer URL
- `clientId`: OIDC client ID
- `clientSecret`: OIDC client secret
- `redirectUri`: OIDC redirect URI
- `scope`: OIDC scopes (default: "openid profile email")
- `defaultTenant`: Default tenant for SSO users

## Security Notes

1. **2FA Tokens**: TOTP tokens are 6-digit codes from authenticator apps (Google Authenticator, Authy, etc.)
2. **Session Security**: Sessions are stored server-side and expire after 24 hours
3. **Audit Logging**: All authentication events are logged to `/data/audit.log` and the storage engine
4. **SSO User Provisioning**: SSO users are automatically created or updated on first login
5. **Password Storage**: SSO users do not have passwords stored locally

## Error Responses

All endpoints may return the following error responses:

**401 Unauthorized:**
```json
{
  "error": "Unauthorized - Invalid or expired session"
}
```

**403 Forbidden:**
```json
{
  "error": "Forbidden - Insufficient permissions"
}
```

**500 Internal Server Error:**
```json
{
  "error": "Error message"
}
```

