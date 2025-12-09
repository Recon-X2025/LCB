# Notebook Runtime

## Overview

The Notebook Runtime provides optional local notebook integration using Jupyter-lite for offline data exploration. The notebook service is **disabled by default** and must be explicitly enabled.

## Features

- **Optional**: Disabled by default, must be enabled explicitly
- **Local**: Runs entirely offline, no network required
- **Jupyter-lite**: Lightweight Jupyter implementation
- **Data Exploration**: Explore local data without external services
- **Enable/Disable**: Easy enable/disable via CLI or API

## Installation

The notebook runtime is included but disabled by default. No additional installation is required.

## Enabling the Notebook

### Via CLI

```bash
# Enable notebook
localcloud notebook enable

# Enable with custom port
localcloud notebook enable --port 8888

# Check status
localcloud notebook status

# Disable notebook
localcloud notebook disable
```

### Via API

```bash
# Enable notebook
POST /api/notebook/enable

# Disable notebook
POST /api/notebook/disable

# Get status
GET /api/notebook/status
```

### Via UI

1. Navigate to `/notebook` page
2. Click "Enable Notebook" button
3. Notebook will be available at the displayed URL

## Usage

### Accessing the Notebook

Once enabled, the notebook is available at:

```
http://localhost:8888/notebook
```

Or access via the UI at `/notebook` page.

### Creating a Notebook

1. Open the notebook interface
2. Click "New" → "Notebook"
3. Start writing code in cells

### Example: Exploring Local Data

```python
# Access local storage
import json

# Example: Read from KV store
# (Integration with Local Cloud storage would be implemented)
data = {"key": "value"}
print(data)
```

### Example: Data Analysis

```python
# Example notebook cell
import pandas as pd

# Load data
data = pd.DataFrame({
    'x': [1, 2, 3, 4, 5],
    'y': [2, 4, 6, 8, 10]
})

# Plot
import matplotlib.pyplot as plt
plt.plot(data['x'], data['y'])
plt.show()
```

## Configuration

### Get Configuration

```bash
# Via CLI
localcloud notebook config

# Via API
GET /api/notebook/config
```

**Response:**
```json
{
  "success": true,
  "config": {
    "enabled": true,
    "port": 8888,
    "basePath": "./data/notebooks"
  }
}
```

### Update Configuration

```bash
# Via API
PUT /api/notebook/config
Content-Type: application/json

{
  "port": 9999,
  "basePath": "./custom/notebooks"
}
```

## API Reference

### Get Status

```bash
GET /api/notebook/status
```

**Response:**
```json
{
  "success": true,
  "enabled": true,
  "running": true,
  "port": 8888,
  "basePath": "./data/notebooks",
  "url": "http://localhost:8888/notebook"
}
```

### Enable Notebook

```bash
POST /api/notebook/enable
```

**Response:**
```json
{
  "success": true,
  "message": "Notebook service enabled",
  "url": "http://localhost:8888/notebook"
}
```

### Disable Notebook

```bash
POST /api/notebook/disable
```

**Response:**
```json
{
  "success": true,
  "message": "Notebook service disabled"
}
```

### List Notebooks

```bash
GET /api/notebook/notebooks
```

**Note**: Only available when notebook is enabled.

**Response:**
```json
{
  "success": true,
  "notebooks": []
}
```

## CLI Commands

### Status

```bash
# Get status
localcloud notebook status

# JSON output
localcloud notebook status --json
```

### Enable

```bash
# Enable notebook
localcloud notebook enable

# Enable with custom port
localcloud notebook enable --port 8888

# JSON output
localcloud notebook enable --json
```

### Disable

```bash
# Disable notebook
localcloud notebook disable

# JSON output
localcloud notebook disable --json
```

### Configuration

```bash
# Get configuration
localcloud notebook config

# JSON output
localcloud notebook config --json
```

## UI Usage

### Accessing Notebook Page

Navigate to `/notebook` in the web interface.

### Enabling Notebook

1. Click "Enable Notebook" button
2. Wait for service to start
3. Click "Open Notebook" link or use iframe

### Disabling Notebook

1. Click "Disable Notebook" button
2. Confirm the action
3. Notebook service stops

## Offline Operation

### No Network Required

The notebook runtime works entirely offline:

- No external Jupyter server required
- No network calls for notebook execution
- All data stays local
- Jupyter-lite runs in browser

### Local Data Access

Notebooks can access local data:

- KV store data
- Feature store data
- Local files
- Storage data

## Best Practices

### 1. Enable Only When Needed

Keep notebook disabled when not in use:

```bash
# Enable when needed
localcloud notebook enable

# Disable when done
localcloud notebook disable
```

### 2. Use Appropriate Port

Choose a port that doesn't conflict:

```bash
localcloud notebook enable --port 8888
```

### 3. Secure Access

Notebook access requires authentication:

- User must be logged in
- Permission `notebook:read` required
- Permission `notebook:write` required for enable/disable

### 4. Save Notebooks

Save notebooks regularly:

- Notebooks saved to `./data/notebooks/`
- Use descriptive names
- Version control notebooks

## Troubleshooting

### Issue: Notebook Not Starting

**Solution**: 
- Check if port is available
- Verify permissions
- Check logs for errors

### Issue: Cannot Access Notebook

**Solution**: 
- Verify notebook is enabled
- Check URL is correct
- Verify authentication

### Issue: Notebook Disabled by Default

**Solution**: 
- This is expected behavior
- Enable notebook explicitly
- Check status with `localcloud notebook status`

## Security Considerations

### Authentication Required

- All notebook operations require authentication
- Permission-based access control
- Notebooks isolated per user/tenant

### Local Only

- No external network access
- All data stays local
- No telemetry or external calls

### Sandboxed Execution

- Notebook code runs in sandbox
- Resource limits apply
- Isolated from system

## Additional Resources

- [Jupyter-lite Documentation](https://jupyterlite.readthedocs.io/)
- [Notebook Best Practices](https://jupyter-notebook.readthedocs.io/)
- [Data Exploration Guide](../data/EXPLORATION.md)

---

**Note**: The notebook runtime is optional and disabled by default. Enable it only when needed for data exploration.

