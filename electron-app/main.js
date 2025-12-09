const { app, BrowserWindow, Tray, Menu, shell, nativeImage } = require('electron');
const path = require('path');
const { spawn } = require('child_process');
const fs = require('fs');

let mainWindow = null;
let tray = null;
let backendProcess = null;
const isDev = process.env.NODE_ENV === 'development' || !app.isPackaged;

// Backend server configuration
const BACKEND_PORT = 3001;
const BACKEND_URL = `http://localhost:${BACKEND_PORT}`;

// Paths
const getBackendPath = () => {
  if (isDev) {
    return path.join(__dirname, '..', 'backend');
  }
  return path.join(process.resourcesPath, 'backend');
};

const getFrontendPath = () => {
  if (isDev) {
    return path.join(__dirname, '..', 'frontend', 'dist');
  }
  return path.join(__dirname, '..', 'frontend', 'dist');
};

// Start backend server
function startBackend() {
  const backendPath = getBackendPath();
  const backendIndex = path.join(backendPath, 'src', 'index.js');
  
  // Check if backend exists
  if (!fs.existsSync(backendIndex)) {
    console.error('Backend not found at:', backendIndex);
    return;
  }
  
  console.log('Starting backend server from:', backendPath);
  
  // Start backend process
  backendProcess = spawn('node', [backendIndex], {
    cwd: backendPath,
    env: {
      ...process.env,
      NODE_ENV: isDev ? 'development' : 'production'
    },
    stdio: 'pipe'
  });
  
  backendProcess.stdout.on('data', (data) => {
    console.log(`Backend: ${data}`);
  });
  
  backendProcess.stderr.on('data', (data) => {
    console.error(`Backend Error: ${data}`);
  });
  
  backendProcess.on('close', (code) => {
    console.log(`Backend process exited with code ${code}`);
    if (code !== 0 && code !== null) {
      // Restart backend if it crashes
      setTimeout(() => {
        console.log('Restarting backend...');
        startBackend();
      }, 2000);
    }
  });
  
  // Wait for backend to be ready
  waitForBackend();
}

// Wait for backend to be ready
function waitForBackend() {
  const http = require('http');
  const checkBackend = () => {
    const req = http.get(`${BACKEND_URL}/health`, (res) => {
      if (res.statusCode === 200) {
        console.log('Backend is ready!');
        if (mainWindow) {
          mainWindow.loadURL(`${BACKEND_URL}`);
        }
      } else {
        setTimeout(checkBackend, 500);
      }
    });
    
    req.on('error', () => {
      setTimeout(checkBackend, 500);
    });
    
    req.setTimeout(1000, () => {
      req.destroy();
      setTimeout(checkBackend, 500);
    });
  };
  
  setTimeout(checkBackend, 1000);
}

// Create system tray
function createTray() {
  const iconPath = path.join(__dirname, 'assets', 'tray-icon.png');
  const defaultIcon = path.join(__dirname, 'assets', 'icon.png');
  
  // Use tray icon if available, otherwise use main icon
  let icon = null;
  if (fs.existsSync(iconPath)) {
    icon = iconPath;
  } else if (fs.existsSync(defaultIcon)) {
    icon = defaultIcon;
  }
  
  // Create tray with icon or empty icon as fallback
  try {
    if (icon) {
      tray = new Tray(icon);
    } else {
      // Use a minimal empty icon as fallback
      const emptyIcon = nativeImage.createEmpty();
      tray = new Tray(emptyIcon);
    }
  } catch (err) {
    console.error('Failed to create tray icon:', err);
    // Create tray with empty icon as fallback
    tray = new Tray(nativeImage.createEmpty());
  }
  
  const contextMenu = Menu.buildFromTemplate([
    {
      label: 'Show Window',
      click: () => {
        if (mainWindow) {
          mainWindow.show();
          mainWindow.focus();
        }
      }
    },
    {
      label: 'Hide Window',
      click: () => {
        if (mainWindow) {
          mainWindow.hide();
        }
      }
    },
    { type: 'separator' },
    {
      label: 'Open Backend',
      click: () => {
        shell.openExternal(BACKEND_URL);
      }
    },
    { type: 'separator' },
    {
      label: 'Quit',
      click: () => {
        app.quit();
      }
    }
  ]);
  
  tray.setToolTip('Local Cloud in a Box');
  tray.setContextMenu(contextMenu);
  
  // Double-click to show window
  tray.on('double-click', () => {
    if (mainWindow) {
      mainWindow.show();
      mainWindow.focus();
    }
  });
}

// Create main window
function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 800,
    minHeight: 600,
    icon: path.join(__dirname, 'assets', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true
    },
    show: false // Don't show until backend is ready
  });
  
  // Load frontend
  if (isDev) {
    // In development, try Vite dev server first
    mainWindow.loadURL('http://localhost:3002').catch(() => {
      // Fallback to backend if Vite is not running
      waitForBackend();
    });
  } else {
    // In production, load frontend files directly
    const frontendPath = getFrontendPath();
    const indexPath = path.join(frontendPath, 'index.html');
    
    if (fs.existsSync(indexPath)) {
      mainWindow.loadFile(indexPath);
    } else {
      // Fallback to backend URL
      waitForBackend();
    }
  }
  
  // Show window when ready
  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
    
    // Focus window
    if (isDev) {
      mainWindow.webContents.openDevTools();
    }
  });
  
  // Handle window close
  mainWindow.on('close', (event) => {
    if (!app.isQuitting) {
      event.preventDefault();
      mainWindow.hide();
      
      // Show notification on first hide
      if (tray) {
        tray.displayBalloon({
          icon: path.join(__dirname, 'assets', 'icon.png'),
          title: 'Local Cloud in a Box',
          content: 'Application is still running in the system tray.'
        });
      }
    }
  });
  
  // Handle external links
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });
}

// App lifecycle
app.whenReady().then(() => {
  // Start backend first
  startBackend();
  
  // Create tray
  createTray();
  
  // Create window
  createWindow();
  
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    } else if (mainWindow) {
      mainWindow.show();
      mainWindow.focus();
    }
  });
});

// Quit when all windows are closed (except on macOS)
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

// Cleanup on quit
app.on('before-quit', () => {
  app.isQuitting = true;
  
  // Kill backend process
  if (backendProcess) {
    console.log('Stopping backend server...');
    backendProcess.kill();
  }
  
  // Destroy tray
  if (tray) {
    tray.destroy();
  }
});

// Handle app termination
process.on('SIGTERM', () => {
  if (backendProcess) {
    backendProcess.kill();
  }
  app.quit();
});

