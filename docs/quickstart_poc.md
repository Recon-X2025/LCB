# 15-Minute POC Quickstart

Get Cloud in a Box up and running in 15 minutes for a proof of concept.

---

## Prerequisites

- Docker installed
- 4GB RAM available
- 10GB disk space

---

## Step 1: Install (2 minutes)

### Option A: Docker

```bash
docker pull ghcr.io/karthik-iyer/cloud-in-a-box:latest
docker run -d -p 3001:3001 \
  --name cloud-in-a-box \
  ghcr.io/karthik-iyer/cloud-in-a-box:latest
```

### Option B: KIND Cluster

```bash
kind create cluster --name localcloud-staging
kubectl apply -f deployment.yaml
```

---

## Step 2: Verify Installation (1 minute)

```bash
# Check health
curl http://localhost:3001/health

# Should return:
# {"status":"ok","version":"1.0.0"}
```

---

## Step 3: Create Admin Account (2 minutes)

```bash
# Via API
curl -X POST http://localhost:3001/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "username": "admin",
    "email": "admin@example.com",
    "password": "SecurePassword123!"
  }'

# Login
curl -X POST http://localhost:3001/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "username": "admin",
    "password": "SecurePassword123!"
  }'
```

---

## Step 4: Use KV Store (3 minutes)

```bash
# Set a value
curl -X POST http://localhost:3001/api/kv-store/my-key \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -d '{"value": {"data": "Hello Cloud in a Box"}}'

# Get the value
curl http://localhost:3001/api/kv-store/my-key \
  -H "Authorization: Bearer YOUR_TOKEN"
```

---

## Step 5: Deploy a Function (4 minutes)

```bash
# Deploy function
curl -X POST http://localhost:3001/api/functions \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -d '{
    "name": "hello-function",
    "runtime": "nodejs",
    "code": "module.exports = async (event) => ({ message: `Hello ${event.name || \"World\"}!` });",
    "handler": "index"
  }'

# Invoke function
curl -X POST http://localhost:3001/api/functions/hello-function/invoke \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -d '{"payload": {"name": "POC User"}}'
```

---

## Step 6: Upload a File (2 minutes)

```bash
# Upload file
curl -X POST http://localhost:3001/api/files/upload \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -F "file=@/path/to/your/file.txt"

# Download file
curl http://localhost:3001/api/files/{file-id}/download \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -o downloaded-file.txt
```

---

## Step 7: View Dashboard (1 minute)

Open in browser:
```
http://localhost:3001
```

Login with your admin credentials.

---

## Next Steps

1. **Explore API Documentation:**
   - Swagger UI: `http://localhost:3001/docs`
   - API Reference: `docs/API_COMPLETE.md`

2. **Try SDK Examples:**
   - Node.js: `examples/sdk/node/`
   - Python: `examples/sdk/python/`
   - Web: `examples/sdk/web/`

3. **Read Full Documentation:**
   - Setup Guide: `APP_SETUP_GUIDE.md`
   - CLI Guide: `CLI_GUIDE.md`
   - Architecture: `MASTER_BLUEPRINT.md`

---

## Troubleshooting

### Port Already in Use

```bash
# Use different port
docker run -d -p 3002:3001 \
  --name cloud-in-a-box \
  ghcr.io/karthik-iyer/cloud-in-a-box:latest
```

### Cannot Connect

```bash
# Check if container is running
docker ps | grep cloud-in-a-box

# View logs
docker logs cloud-in-a-box
```

---

## POC Evaluation Checklist

- [ ] Installation successful
- [ ] Health check passing
- [ ] Admin account created
- [ ] KV store working
- [ ] Function deployed and invoked
- [ ] File upload/download working
- [ ] Dashboard accessible

---

## Support

- Documentation: `docs/`
- Examples: `examples/`
- Issues: [GitHub Issues]

---

**Time Remaining:** ~1 minute - Explore the dashboard and API!

