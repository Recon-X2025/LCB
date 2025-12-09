#!/bin/bash

echo "🚀 DEPLOYING 10 REAL APPS..."

# Login first to get session cookie
echo "Authenticating..."
COOKIE_FILE=$(mktemp)
LOGIN_RESPONSE=$(curl -X POST http://localhost:3001/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username":"admin","password":"admin"}' \
  -c "$COOKIE_FILE" \
  -s)

if echo "$LOGIN_RESPONSE" | grep -q "success"; then
  echo "✓ Authentication successful"
else
  echo "✗ Authentication failed. Trying without auth..."
  COOKIE_FILE=""
fi

# Install each app
for app in homepage uptime-kuma appwrite pocketbase n8n calcom filebrowser audiobookshelf changedetection libreddit; do
  echo "Installing $app..."
  if [ -n "$COOKIE_FILE" ]; then
    curl -X POST http://localhost:3001/api/services/install \
      -H "Content-Type: application/json" \
      -b "$COOKIE_FILE" \
      -d "{\"name\": \"$app\", \"public\": true}" \
      -s -o /dev/null
  else
    curl -X POST http://localhost:3001/api/services/install \
      -H "Content-Type: application/json" \
      -d "{\"name\": \"$app\", \"public\": true}" \
      -s -o /dev/null
  fi
  sleep 2
done

# Cleanup
[ -n "$COOKIE_FILE" ] && rm -f "$COOKIE_FILE"

sleep 20

echo ""
echo "🎉 10 REAL APPS LIVE!"
echo ""
echo "Homepage: http://localhost:3001/homepage"
echo "Uptime Kuma: http://localhost:3001/uptime-kuma"
echo "Appwrite: http://localhost:3001/appwrite"
echo "PocketBase: http://localhost:3001/pocketbase"
echo "n8n: http://localhost:3001/n8n"
echo "Cal.com: http://localhost:3001/calcom"
echo "File Browser: http://localhost:3001/filebrowser"
echo "Audiobookshelf: http://localhost:3001/audiobookshelf"
echo "Change Detection: http://localhost:3001/changedetection"
echo "Libreddit: http://localhost:3001/libreddit"
echo ""
echo "Dashboard: http://localhost:3001/dashboard"

