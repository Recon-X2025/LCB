# App Setup Guide

## 🔐 Apps Requiring Initial Setup

These apps show login screens without sign-up options - this is **normal behavior** for self-hosted applications. They require initial admin setup.

### 1. **PocketBase** 
**URL:** http://localhost:3001/pocketbase/_/

**Setup Steps:**
1. Visit the admin panel at `/_/` path
2. On first visit, you'll see a setup wizard
3. Create your admin account (email + password)
4. After setup, you can create collections and manage your database

**Note:** The admin panel is at `/_/` not the root path.

---

### 2. **n8n**
**URL:** http://localhost:3001/n8n/

**Setup Steps:**
1. Visit the n8n URL
2. On first visit, you'll be prompted to create an owner account
3. Enter your email and password
4. This becomes your admin account for managing workflows

**Note:** No sign-up option is normal - the first user becomes the owner.

---

### 3. **Filebrowser**
**URL:** http://localhost:3001/filebrowser/

**Default Credentials:**
- **Username:** `admin`
- **Password:** `admin`

**Setup Steps:**
1. Login with default credentials
2. **IMPORTANT:** Change the password immediately
3. Configure your file paths and settings
4. Create additional users if needed (admin can create accounts)

**Note:** Sign-up is disabled by default for security. Only admins can create accounts.

---

### 4. **Audiobookshelf**
**URL:** http://localhost:3001/audiobookshelf/

**Setup Steps:**
1. Visit the URL
2. On first visit, you'll see a setup wizard
3. Create your admin account
4. Configure library paths and settings

**Note:** May take a few minutes to fully initialize on first run.

---

## 🌐 Apps with No Login Required

These apps are public or have default credentials:

### **Homepage**
- **URL:** http://localhost:3001/homepage
- **Auth:** None required
- **Note:** Customize via config files

### **Uptime Kuma**
- **URL:** http://localhost:3001/uptime-kuma
- **Default:** `admin` / `admin` (change on first login)
- **Note:** Change password immediately

### **Changedetection**
- **URL:** http://localhost:3001/changedetection
- **Auth:** None required (or admin/admin)
- **Note:** Public by default

---

## 📝 Quick Setup Checklist

- [ ] **PocketBase:** Visit `/_/` to create admin account
- [ ] **n8n:** Create owner account on first visit
- [ ] **Filebrowser:** Login with `admin/admin` and change password
- [ ] **Audiobookshelf:** Complete first-time setup wizard
- [ ] **Uptime Kuma:** Login with `admin/admin` and change password

---

## 🔒 Security Best Practices

1. **Change Default Passwords Immediately**
   - Filebrowser: `admin/admin`
   - Uptime Kuma: `admin/admin`

2. **Use Strong Passwords**
   - Minimum 12 characters
   - Mix of letters, numbers, symbols

3. **Keep Apps Updated**
   - Docker images auto-update on restart (if using `:latest` tags)

---

## ❓ Why No Sign-Up?

This is **intentional** and **normal** for self-hosted apps:

- **Security:** Prevents unauthorized account creation
- **Control:** Admin manages who has access
- **Privacy:** No public registration reduces spam/abuse
- **Enterprise:** Common pattern in enterprise software

If you need to add users later:
- **PocketBase:** Admin can create users via admin panel
- **n8n:** Owner can invite users
- **Filebrowser:** Admin creates accounts in settings
- **Audiobookshelf:** Admin manages users in settings

---

## 🆘 Troubleshooting

**Can't access admin panel?**
- Check container is running: `docker ps | grep lcb-`
- Check logs: `docker logs lcb-[appname]`
- Wait a few minutes for apps to fully initialize

**Forgot password?**
- Filebrowser: Reset via Docker volume or recreate container
- Others: Check app-specific reset procedures

**App not loading?**
- Check if container is healthy: `docker ps`
- View logs: `docker logs lcb-[appname]`
- Restart container: `docker restart lcb-[appname]`

