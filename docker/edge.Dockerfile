# Edge Runtime Dockerfile - Optimized for minimal image size
# Uses Alpine Linux and Node.js slim for smallest footprint

FROM node:20-slim AS base

# Install minimal dependencies for edge runtime
RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates \
    && rm -rf /var/lib/apt/lists/*

# Set working directory
WORKDIR /app

# Copy package files
COPY backend/package.json backend/package-lock.json* ./

# Install production dependencies only (edge profile)
RUN npm ci --production --no-optional --ignore-scripts

# Copy application code
COPY backend/src ./src

# Create data directories
RUN mkdir -p /app/data/edge/runtime

# Set environment variables for edge runtime
ENV NODE_ENV=production
ENV EDGE_RUNTIME=true
ENV MAX_MEMORY_MB=128
ENV MAX_CPU_PERCENT=50
ENV MAX_WORKERS=2

# Expose edge runtime port
EXPOSE 3001

# Run as non-root user
RUN useradd -m -u 1000 edgeuser && chown -R edgeuser:edgeuser /app
USER edgeuser

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD node -e "require('http').get('http://localhost:3001/health', (r) => {process.exit(r.statusCode === 200 ? 0 : 1)})"

# Start edge runtime
CMD ["node", "src/index.js"]

