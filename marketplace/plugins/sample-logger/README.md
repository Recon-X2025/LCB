# Sample Logger Plugin

A sample plugin demonstrating Cloud in a Box plugin capabilities.

## Installation

### Via CLI

```bash
localcloud plugin install sample-logger
```

### Manual Installation

1. Copy plugin files to `backend/plugins/sample-logger/`
2. Restart Cloud in a Box
3. Enable plugin via API or dashboard

## Usage

The plugin intercepts log messages and stores them in KV store:

```javascript
// Logs are automatically captured and stored
console.log('This will be captured by sample-logger');
```

## API

### Get Logs

```bash
curl http://localhost:3001/api/plugins/sample-logger/logs
```

## Configuration

No configuration required.

## Uninstallation

```bash
localcloud plugin uninstall sample-logger
```

## License

MIT

