#!/usr/bin/env bash
# Setup KIND Cluster Port-Forwarding for E2E Tests
# Port-forwards the localcloud service to localhost:8080

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"

KIND_CLUSTER="${KIND_CLUSTER_NAME:-localcloud-staging}"
SERVICE_NAME="${SERVICE_NAME:-localcloud}"
LOCAL_PORT="${LOCAL_PORT:-8080}"
REMOTE_PORT="${REMOTE_PORT:-80}"
CONTEXT="kind-${KIND_CLUSTER}"

cd "$REPO_ROOT"

echo "🔌 Setting up KIND cluster port-forwarding..."
echo "Cluster: $KIND_CLUSTER"
echo "Service: $SERVICE_NAME"
echo "Port: $LOCAL_PORT:$REMOTE_PORT"

# Check if context exists
if ! kubectl config get-contexts "$CONTEXT" >/dev/null 2>&1; then
    echo "❌ Context '$CONTEXT' not found"
    echo "   Create cluster with: kind create cluster --name $KIND_CLUSTER"
    exit 1
fi

# Set context
kubectl config use-context "$CONTEXT"

# Check if service exists
if ! kubectl get svc "$SERVICE_NAME" >/dev/null 2>&1; then
    echo "⚠️  Service '$SERVICE_NAME' not found"
    echo "   Available services:"
    kubectl get svc
    echo ""
    echo "   You may need to deploy the application first"
    exit 1
fi

# Kill existing port-forward if running
pkill -f "kubectl port-forward.*$SERVICE_NAME.*$LOCAL_PORT" 2>/dev/null || true
sleep 1

# Start port-forward in background
echo "🚀 Starting port-forward..."
kubectl port-forward "svc/$SERVICE_NAME" "$LOCAL_PORT:$REMOTE_PORT" --context "$CONTEXT" > /tmp/portforward.log 2>&1 &
PF_PID=$!

# Wait a moment and check if it's still running
sleep 2
if ! kill -0 $PF_PID 2>/dev/null; then
    echo "❌ Port-forward failed. Check logs:"
    cat /tmp/portforward.log
    exit 1
fi

echo "✅ Port-forward running (PID: $PF_PID)"
echo "   Service accessible at: http://localhost:$LOCAL_PORT"
echo ""
echo "Set BASE_URL:"
echo "   export BASE_URL=http://localhost:$LOCAL_PORT"
echo ""
echo "To stop port-forward:"
echo "   pkill -f 'kubectl port-forward.*$SERVICE_NAME.*$LOCAL_PORT'"
echo "   or: kill $PF_PID"
echo ""
echo "Port-forward PID saved to: /tmp/portforward_${SERVICE_NAME}_${LOCAL_PORT}.pid"
echo $PF_PID > "/tmp/portforward_${SERVICE_NAME}_${LOCAL_PORT}.pid"

