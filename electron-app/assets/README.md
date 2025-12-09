# App Icons

Place your app icons in this directory:

## Required Icons

- **icon.png** (512x512) - Main icon for Linux and fallback
- **icon.icns** - macOS icon bundle (can be generated from icon.png)
- **icon.ico** - Windows icon (can be generated from icon.png)
- **tray-icon.png** (32x32) - System tray icon (optional)

## Generating Icons

You can use online tools or command-line tools to generate icons:

### macOS (.icns)
```bash
# Using iconutil (macOS only)
mkdir icon.iconset
# Copy icon.png at various sizes to icon.iconset/
iconutil -c icns icon.iconset
```

### Windows (.ico)
Use online converters or tools like ImageMagick:
```bash
convert icon.png -define icon:auto-resize=256,128,64,48,32,16 icon.ico
```

### Linux (.png)
Use a 512x512 PNG file.

## Temporary Solution

For development, you can use any PNG file as a placeholder. The app will work without proper icons, but they're required for distribution.

