# Backend security setup

## First administrator

On the first startup, the backend can create one administrator when both environment variables are set:

- `LCB_BOOTSTRAP_ADMIN_USERNAME`
- `LCB_BOOTSTRAP_ADMIN_PASSWORD` (minimum 16 characters)

The bootstrap runs only when the identity store is empty. Remove both variables after the first administrator has been created. They do not reset or replace existing accounts.

Do not use a shared default password. Generate a unique password for each installation.

## Credentialed CORS

Set `LCB_CORS_ORIGINS` to a comma-separated list of exact browser origins, for example:

```text
LCB_CORS_ORIGINS=https://lcb.internal.example
```

Development defaults allow only localhost origins. Do not use a wildcard with credentialed requests.

## License keys

Production does not generate license signing keys automatically.

- `LCB_LICENSE_PUBLIC_KEY_PATH` points to the public key used to validate licenses.
- `LCB_LICENSE_PRIVATE_KEY_PATH` points to the private key used to issue licenses.

The private key must be provisioned through a secret manager or a protected mounted file outside the repository. A public key alone supports validation but not issuance. Local development may generate a local key pair under the ignored runtime data directory.

Any previously committed private signing key must be considered compromised and replaced. Replace the corresponding public key and reissue affected licenses as required.

## Runtime data

The root `data/` and `backend/data/` directories contain runtime state, audit records, traces, databases and secrets. They are intentionally excluded from Git. Back them up using a private backup system; never commit their contents.

## Local key-value storage migration

New LocalKV filenames encode non-filesystem-safe keys reversibly. Existing safe-key files remain compatible, and legacy sanitized files are migrated when their original key is first accessed. If two old logical keys previously sanitized to the same filename, their distinction cannot be reconstructed from that file alone; back up any existing local store before upgrading and review known collisions.
