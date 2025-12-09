# Local Cloud in a Box - CLI Guide

## Installation

First, install the CLI dependencies:

```bash
cd backend
pnpm install
```

## Usage

Run CLI commands from the project root:

```bash
# Using npm script
cd backend
pnpm lcb <command>

# Or directly
node backend/src/cli/lcb.js <command>
```

## Commands

### Initialization

#### `lcb init`
Initialize the local cloud environment.

```bash
lcb init
```

Creates:
- `config.json` with default configuration
- `data/` directory for storage
- `functions/` directory for user functions
- `plugins/` directory for plugins
- Subdirectories for sandbox, KV storage, and keystore

### Service Management

#### `lcb status`
Show running services, ports, and health.

```bash
lcb status
```

Displays:
- Backend server status
- Running services
- Configuration summary

#### `lcb start`
Start all core services.

```bash
lcb start              # Start in foreground
lcb start --daemon     # Start in background
```

#### `lcb stop`
Gracefully shut down all services.

```bash
lcb stop
```

### Storage Operations

#### `lcb storage create-bucket <name>`
Create a new storage bucket.

```bash
lcb storage create-bucket my-bucket
```

#### `lcb storage list-buckets`
List all storage buckets.

```bash
lcb storage list-buckets
```

#### `lcb storage put <bucket> <file>`
Upload a file to a bucket.

```bash
lcb storage put my-bucket ./myfile.txt
```

#### `lcb storage get <bucket> <file>`
Download a file from a bucket.

```bash
lcb storage get my-bucket myfile.txt
lcb storage get my-bucket myfile.txt -o ./downloads/
```

### Function Operations

#### `lcb fn create <name>`
Create a new function.

```bash
lcb fn create my-function -l javascript -f ./my-function.js
lcb fn create my-function -l python -f ./my-function.py
```

Options:
- `-l, --language <lang>` - Language (javascript|python)
- `-f, --file <path>` - Function code file path

#### `lcb fn list`
List all functions.

```bash
lcb fn list
```

#### `lcb fn deploy <name>`
Deploy a function from the functions directory.

```bash
lcb fn deploy my-function
```

#### `lcb fn logs <name>`
View function execution logs.

```bash
lcb fn logs my-function
lcb fn logs my-function -n 50    # Show last 50 lines
```

### Route Management

#### `lcb route add <path> <fn-name>`
Add a route to a function.

```bash
lcb route add /api/users my-function
lcb route add /api/users my-function -m GET
```

Options:
- `-m, --method <method>` - HTTP method (GET|POST|PUT|DELETE)

#### `lcb route list`
List all routes.

```bash
lcb route list
```

### Queue Operations

#### `lcb queue create <queue-name>`
Create a new queue.

```bash
lcb queue create my-queue
```

#### `lcb queue send <queue-name> <payload>`
Send a message to a queue.

```bash
lcb queue send my-queue '{"message": "hello"}'
lcb queue send my-queue ./message.json -f    # From file
```

Options:
- `-f, --file` - Payload is a file path

#### `lcb queue receive <queue-name>`
Receive a message from a queue.

```bash
lcb queue receive my-queue
lcb queue receive my-queue -w    # Wait for message
```

Options:
- `-w, --wait` - Wait for message if queue is empty

### User Management

#### `lcb user add <username>`
Add a new user.

```bash
lcb user add john
lcb user add john -r dev -t tenant1
```

Options:
- `-r, --role <role>` - User role (admin|dev|ops|readonly)
- `-t, --tenant <tenant>` - Tenant name
- `-p, --password <password>` - Password (will prompt if not provided)

#### `lcb user list`
List all users.

```bash
lcb user list
```

#### `lcb user token <username>`
Generate an access token for a user.

```bash
lcb user token john
lcb user token john -t tenant1
```

Options:
- `-t, --tenant <tenant>` - Tenant name

### Logs

#### `lcb logs tail`
Tail logs from all services.

```bash
lcb logs tail
lcb logs tail -n 200              # Show last 200 lines
lcb logs tail -s kv-store          # Filter by service
lcb logs tail -f                   # Follow mode (future)
```

Options:
- `-f, --follow` - Follow log output
- `-n, --lines <number>` - Number of lines to show
- `-s, --service <name>` - Filter by service name

## Examples

### Complete Workflow

```bash
# 1. Initialize
lcb init

# 2. Start services
lcb start

# 3. Create a bucket
lcb storage create-bucket my-bucket

# 4. Upload a file
lcb storage put my-bucket ./myfile.txt

# 5. Create a function
lcb fn create hello -l javascript -f ./hello.js

# 6. Add a route
lcb route add /api/hello hello

# 7. Check status
lcb status

# 8. View logs
lcb logs tail -n 50
```

### Function Example

Create `hello.js`:
```javascript
module.exports = (params, context) => {
  return {
    message: `Hello, ${params.name || 'World'}!`,
    timestamp: new Date().toISOString()
  };
};
```

Deploy:
```bash
lcb fn create hello -l javascript -f ./hello.js
lcb route add /api/hello hello
```

### Queue Example

```bash
# Create queue
lcb queue create tasks

# Send message
lcb queue send tasks '{"task": "process-data", "id": 123}'

# Receive message
lcb queue receive tasks
```

## Authentication

Most CLI commands require authentication. For commands that need auth:

1. Login via web UI at `http://localhost:3001/login`
2. Or use `lcb user token <username>` to generate a token
3. Set token in environment: `export LCB_TOKEN=<token>`

## Error Handling

The CLI provides clear error messages:

- ✅ Success: Green checkmarks
- ⚠️ Warnings: Yellow messages
- ✗ Errors: Red error messages with details

## Help

Get help for any command:

```bash
lcb --help
lcb <command> --help
lcb storage --help
```

## Notes

- All commands require the backend server to be running (except `init`)
- Use `lcb status` to check if server is running
- File paths are relative to current working directory
- JSON payloads can be provided as strings or file paths

