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

## Licensing (deferred)

License issuance and validation are not initialized by the Internal V1 startup profile. Do not rely on license enforcement until that subsystem is separately reviewed and re-enabled.

Any previously committed private signing key must be considered compromised and replaced before licensing is used again. Replace the corresponding public key and reissue affected licenses as required.

## Runtime data

The root `data/` and `backend/data/` directories contain runtime state, uploaded files, audit records, traces and databases. They are intentionally excluded from Git. Internal V1 local backups include shared storage data and the configured file-storage directory. Set `LCB_FILES_PATH` before startup if uploaded files should live outside the default root `data/files/` directory. Keep a separate off-host copy; scheduled backups and replication are deferred. Never commit runtime data.

## Local key-value storage migration

New LocalKV filenames encode non-filesystem-safe keys reversibly. Existing safe-key files remain compatible, and legacy sanitized files are migrated when their original key is first accessed. If two old logical keys previously sanitized to the same filename, their distinction cannot be reconstructed from that file alone; back up any existing local store before upgrading and review known collisions.
