# Bash Completion Installation

## Installation

### macOS / Linux

```bash
# Copy completion script to system location
sudo cp backend/src/cli/completions/bash-completion.sh /etc/bash_completion.d/localcloud

# Or add to your ~/.bashrc or ~/.zshrc
echo 'source /path/to/backend/src/cli/completions/bash-completion.sh' >> ~/.bashrc
source ~/.bashrc
```

### Manual Installation

Add to your `~/.bashrc` or `~/.zshrc`:

```bash
# Local Cloud in a Box CLI completion
if [ -f /path/to/backend/src/cli/completions/bash-completion.sh ]; then
  source /path/to/backend/src/cli/completions/bash-completion.sh
fi
```

## Usage

After installation, you can use tab completion:

```bash
localcloud <TAB>
# Shows: start stop status join leave plugin snapshot backup audit encrypt decrypt secret support license bench

localcloud plugin <TAB>
# Shows: install list enable disable

localcloud snapshot <TAB>
# Shows: create list restore
```

## Verification

Test completion:

```bash
# Start typing and press TAB
localcloud sta<TAB>  # Completes to "start" or "status"
```

