# Electron App

This is the Electron desktop application for Local Cloud in a Box.

## Development

```bash
# Install dependencies
pnpm install

# Start Electron app (development)
pnpm start
```

## Building

```bash
# Build for current platform
pnpm build

# Build for specific platform
pnpm build:mac    # macOS (dmg)
pnpm build:win     # Windows (exe)
pnpm build:linux   # Linux (AppImage)
```

## Assets

Place app icons in the `assets/` folder:
- `icon.png` - Main app icon (Linux)
- `icon.icns` - macOS icon
- `icon.ico` - Windows icon
- `tray-icon.png` - System tray icon (optional)

## Notes

- The backend server starts automatically when the app launches
- The frontend is loaded from the compiled `dist` folder
- The app runs in the system tray when minimized
- Backend runs on port 3001 by default

