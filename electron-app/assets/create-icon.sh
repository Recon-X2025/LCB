#!/bin/bash
# Simple script to create a placeholder icon using ImageMagick or sips (macOS)

if command -v convert &> /dev/null; then
  # Using ImageMagick
  convert -size 512x512 xc:'#3B82F6' -pointsize 200 -fill white -gravity center -annotate +0+0 '☁️' icon.png
  echo "Created icon.png using ImageMagick"
elif command -v sips &> /dev/null; then
  # Using macOS sips - create a simple blue square
  sips -c 512 512 -s format png /System/Library/CoreServices/CoreTypes.bundle/Contents/Resources/GenericApplicationIcon.icns --out icon.png 2>/dev/null || \
  echo "Please create a 512x512 PNG icon manually and save it as icon.png"
else
  echo "Please install ImageMagick or create a 512x512 PNG icon manually"
  echo "Save it as: icon.png"
fi
