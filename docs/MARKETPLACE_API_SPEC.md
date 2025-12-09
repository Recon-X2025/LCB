# Marketplace API Specification
## Local Cloud in a Box

**Version:** 1.0  
**Base URL:** `https://marketplace.localcloud.io/api`  
**Authentication:** Bearer Token (JWT)

---

## Authentication

All API requests (except public endpoints) require authentication via Bearer token.

```
Authorization: Bearer <token>
```

---

## Public Endpoints

### List Plugins

**GET** `/marketplace/plugins`

**Query Parameters:**
- `category` (string, optional): Filter by category
- `search` (string, optional): Search query
- `sort` (string, optional): Sort by (`popular`, `newest`, `rating`, `price`)
- `page` (number, optional): Page number (default: 1)
- `limit` (number, optional): Results per page (default: 20)

**Response:**
```json
{
  "plugins": [
    {
      "id": "com.example.plugin",
      "name": "Example Plugin",
      "version": "1.0.0",
      "description": "Plugin description",
      "author": {
        "name": "Author Name",
        "email": "author@example.com"
      },
      "icon": "https://marketplace.localcloud.io/icons/plugin.png",
      "rating": 4.5,
      "reviews": 42,
      "downloads": 1234,
      "pricing": {
        "type": "paid",
        "price": 9.99,
        "currency": "USD"
      },
      "categories": ["storage", "analytics"]
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 20,
    "total": 100,
    "pages": 5
  }
}
```

---

### Get Plugin Details

**GET** `/marketplace/plugins/:id`

**Response:**
```json
{
  "id": "com.example.plugin",
  "name": "Example Plugin",
  "version": "1.0.0",
  "description": "Full plugin description",
  "author": {
    "name": "Author Name",
    "email": "author@example.com",
    "url": "https://example.com"
  },
  "license": "MIT",
  "homepage": "https://example.com/plugin",
  "repository": "https://github.com/example/plugin",
  "icon": "https://marketplace.localcloud.io/icons/plugin.png",
  "screenshots": [
    "https://marketplace.localcloud.io/screenshots/plugin-1.png"
  ],
  "rating": 4.5,
  "reviews": 42,
  "downloads": 1234,
  "pricing": {
    "type": "paid",
    "price": 9.99,
    "currency": "USD",
    "trialDays": 7
  },
  "categories": ["storage", "analytics"],
  "versions": [
    {
      "version": "1.0.0",
      "releasedAt": "2024-01-15T00:00:00Z",
      "changelog": "Initial release"
    }
  ],
  "reviews": [
    {
      "id": "review-1",
      "userId": "user-123",
      "rating": 5,
      "comment": "Great plugin!",
      "createdAt": "2024-01-20T00:00:00Z"
    }
  ]
}
```

---

### Download Plugin

**GET** `/marketplace/plugins/:id/download`

**Query Parameters:**
- `version` (string, optional): Specific version (default: latest)

**Headers:**
- `Authorization: Bearer <token>` (required for paid plugins)

**Response:**
- Binary file stream (`.lcpkg` file)
- Content-Type: `application/octet-stream`
- Content-Disposition: `attachment; filename="plugin-1.0.0.lcpkg"`

---

### Purchase Plugin

**POST** `/marketplace/plugins/:id/purchase`

**Request Body:**
```json
{
  "version": "1.0.0",
  "paymentMethod": "stripe" | "offline"
}
```

**Response:**
```json
{
  "success": true,
  "license": {
    "pluginId": "com.example.plugin",
    "version": "1.0.0",
    "licenseType": "paid",
    "purchasedAt": "2024-01-15T00:00:00Z",
    "expiresAt": null,
    "userId": "user-123",
    "signature": "base64-signature"
  },
  "downloadUrl": "https://marketplace.localcloud.io/api/marketplace/plugins/com.example.plugin/download?token=..."
}
```

**For Stripe:**
```json
{
  "success": true,
  "checkoutUrl": "https://checkout.stripe.com/...",
  "sessionId": "cs_..."
}
```

---

## Developer Endpoints

### Register Developer

**POST** `/marketplace/developers/register`

**Request Body:**
```json
{
  "name": "Developer Name",
  "email": "developer@example.com",
  "company": "Company Name",
  "website": "https://example.com"
}
```

**Response:**
```json
{
  "success": true,
  "developerId": "dev-123",
  "apiKey": "dev_api_key_..."
}
```

---

### Upload Plugin

**POST** `/marketplace/developers/plugins`

**Content-Type:** `multipart/form-data`

**Form Data:**
- `package`: Plugin package file (`.lcpkg`)
- `manifest`: Plugin manifest JSON (optional, extracted from package)

**Response:**
```json
{
  "success": true,
  "pluginId": "com.example.plugin",
  "version": "1.0.0",
  "status": "pending",
  "reviewId": "review-123"
}
```

---

### Update Plugin

**PUT** `/marketplace/developers/plugins/:id`

**Request Body:**
```json
{
  "version": "1.1.0",
  "package": "base64-encoded-package",
  "changelog": "Bug fixes and improvements"
}
```

**Response:**
```json
{
  "success": true,
  "pluginId": "com.example.plugin",
  "version": "1.1.0",
  "status": "pending"
}
```

---

### List Developer Plugins

**GET** `/marketplace/developers/plugins`

**Response:**
```json
{
  "plugins": [
    {
      "id": "com.example.plugin",
      "name": "Example Plugin",
      "version": "1.0.0",
      "status": "approved",
      "downloads": 1234,
      "revenue": 12340.00,
      "updatedAt": "2024-01-15T00:00:00Z"
    }
  ]
}
```

---

### Get Plugin Analytics

**GET** `/marketplace/developers/plugins/:id/analytics`

**Query Parameters:**
- `startDate` (string, optional): Start date (ISO 8601)
- `endDate` (string, optional): End date (ISO 8601)

**Response:**
```json
{
  "pluginId": "com.example.plugin",
  "period": {
    "start": "2024-01-01T00:00:00Z",
    "end": "2024-01-31T23:59:59Z"
  },
  "metrics": {
    "downloads": 1234,
    "purchases": 56,
    "revenue": 1114.44,
    "payout": 891.55,
    "rating": 4.5,
    "reviews": 42
  },
  "daily": [
    {
      "date": "2024-01-01",
      "downloads": 10,
      "purchases": 2,
      "revenue": 19.98
    }
  ]
}
```

---

## Admin Endpoints

### Submit for Review

**POST** `/marketplace/admin/vet`

**Request Body:**
```json
{
  "pluginId": "com.example.plugin",
  "version": "1.0.0"
}
```

**Response:**
```json
{
  "success": true,
  "reviewId": "review-123",
  "status": "pending",
  "estimatedCompletion": "2024-01-20T00:00:00Z"
}
```

---

### Approve Plugin

**POST** `/marketplace/admin/approve`

**Request Body:**
```json
{
  "reviewId": "review-123",
  "notes": "Approved after security review"
}
```

**Response:**
```json
{
  "success": true,
  "pluginId": "com.example.plugin",
  "version": "1.0.0",
  "status": "approved",
  "publishedAt": "2024-01-15T00:00:00Z"
}
```

---

### Reject Plugin

**POST** `/marketplace/admin/reject`

**Request Body:**
```json
{
  "reviewId": "review-123",
  "reason": "Security concerns",
  "feedback": "Please fix security issues in routes/api.js"
}
```

**Response:**
```json
{
  "success": true,
  "pluginId": "com.example.plugin",
  "version": "1.0.0",
  "status": "rejected",
  "reason": "Security concerns"
}
```

---

## Error Responses

All endpoints may return error responses:

```json
{
  "error": {
    "code": "ERROR_CODE",
    "message": "Human-readable error message",
    "details": {}
  }
}
```

**Common Error Codes:**
- `UNAUTHORIZED`: Authentication required
- `FORBIDDEN`: Insufficient permissions
- `NOT_FOUND`: Resource not found
- `VALIDATION_ERROR`: Invalid request data
- `PAYMENT_REQUIRED`: Payment required for paid plugin
- `REVIEW_PENDING`: Plugin pending review

---

## Rate Limiting

- Public endpoints: 100 requests/minute
- Developer endpoints: 60 requests/minute
- Admin endpoints: 30 requests/minute

Rate limit headers:
```
X-RateLimit-Limit: 100
X-RateLimit-Remaining: 95
X-RateLimit-Reset: 1640995200
```

---

**Document Owner:** Platform Engineering  
**Last Updated:** 2024

