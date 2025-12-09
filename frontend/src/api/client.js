// Detect if running in Electron
const isElectron = typeof window !== 'undefined' && window.electronAPI;
const API_BASE = isElectron ? 'http://localhost:3001/api' : '/api';

export const apiClient = {
  // Services
  getServices: () => fetch(`${API_BASE}/services`).then(res => res.json()),
  
  startService: (serviceId) => 
    fetch(`${API_BASE}/services/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ serviceId })
    }).then(res => res.json()),
  
  stopService: (serviceId) =>
    fetch(`${API_BASE}/services/stop`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ serviceId })
    }).then(res => res.json()),

  installService: (name, isPublic = true) =>
    fetch(`${API_BASE}/services/install`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, public: isPublic })
    }).then(res => res.json()),

  getPublicApps: () => fetch(`${API_BASE}/public-apps`).then(res => res.json()),
  
  // KV Store
  kvGet: (key) => fetch(`${API_BASE}/kv-store/${key}`).then(res => res.json()),
  kvSet: (key, value) =>
    fetch(`${API_BASE}/kv-store/${key}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ value })
    }).then(res => res.json()),
  kvDelete: (key) =>
    fetch(`${API_BASE}/kv-store/${key}`, {
      method: 'DELETE'
    }).then(res => res.json()),
  
  // Queue
  queueEnqueue: (queueName, message, priority = 0) =>
    fetch(`${API_BASE}/queue/${queueName}/enqueue`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message, priority })
    }).then(res => res.json()),
  queueDequeue: (queueName) =>
    fetch(`${API_BASE}/queue/${queueName}/dequeue`, {
      method: 'POST'
    }).then(res => res.json()),
  queuePeek: (queueName) =>
    fetch(`${API_BASE}/queue/${queueName}/peek`).then(res => res.json()),
  queueSize: (queueName) =>
    fetch(`${API_BASE}/queue/${queueName}/size`).then(res => res.json()),
  
  // File Storage
  fileUpload: (filename, content, metadata = {}) =>
    fetch(`${API_BASE}/file-storage/upload`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ filename, content, metadata })
    }).then(res => res.json()),
  fileGet: (filename) =>
    fetch(`${API_BASE}/file-storage/${filename}`).then(res => res.json()),
  fileDelete: (filename) =>
    fetch(`${API_BASE}/file-storage/${filename}`, {
      method: 'DELETE'
    }).then(res => res.json()),
  
  // Event Bus
  eventPublish: (topic, event, data = {}) =>
    fetch(`${API_BASE}/event-bus/${topic}/publish`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ event, data })
    }).then(res => res.json()),
  eventSubscribe: (topic, since) =>
    fetch(`${API_BASE}/event-bus/${topic}/subscribe${since ? `?since=${since}` : ''}`).then(res => res.json()),
  eventHistory: (topic, limit = 100) =>
    fetch(`${API_BASE}/event-bus/${topic}/history?limit=${limit}`).then(res => res.json()),
  
  // Function Runner
  functionRegister: (name, code, runtime = 'nodejs') =>
    fetch(`${API_BASE}/function-runner/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, code, runtime })
    }).then(res => res.json()),
  functionExecute: (name, params = {}) =>
    fetch(`${API_BASE}/function-runner/${name}/execute`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ params })
    }).then(res => res.json()),
  functionGet: (name) =>
    fetch(`${API_BASE}/function-runner/${name}`).then(res => res.json()),
  functionDelete: (name) =>
    fetch(`${API_BASE}/function-runner/${name}`, {
      method: 'DELETE'
    }).then(res => res.json()),
  
  // Storage
  storageInfo: () => fetch(`${API_BASE}/storage/info`).then(res => res.json()),
  storageSwap: (engine, options = {}) =>
    fetch(`${API_BASE}/storage/swap`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ engine, options })
    }).then(res => res.json()),
  storageKeys: (prefix = '') =>
    fetch(`${API_BASE}/storage/keys${prefix ? `?prefix=${prefix}` : ''}`).then(res => res.json()),
  
  // Cluster
  clusterStatus: () => fetch(`${API_BASE}/cluster/status`).then(res => res.json()),
  clusterJoin: (address) =>
    fetch(`${API_BASE}/cluster/join`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ address })
    }).then(res => res.json()),
  
  // Generic GET method for API calls
  get: (path) => fetch(`${API_BASE}${path}`, { credentials: 'include' }).then(res => res.json()),
  
  // Function versions
  getFunctionVersions: (functionId) => 
    fetch(`${API_BASE}/functions/${functionId}/versions`, { credentials: 'include' }).then(res => res.json()),
  
  publishVersion: (functionId, version) =>
    fetch(`${API_BASE}/functions/${functionId}/publishVersion`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ version })
    }).then(res => res.json()),
  
  rollbackVersion: (functionId, version) =>
    fetch(`${API_BASE}/functions/${functionId}/rollback/${version}`, {
      method: 'POST',
      credentials: 'include'
    }).then(res => res.json()),
  
  getFunctionDiff: (functionId, from, to = null) => {
    const params = new URLSearchParams({ from });
    if (to) params.append('to', to);
    return fetch(`${API_BASE}/functions/${functionId}/diff?${params.toString()}`, {
      credentials: 'include'
    }).then(res => res.json());
  },
  
  // Secrets
  getSecrets: () => fetch(`${API_BASE}/secrets`, { credentials: 'include' }).then(res => res.json()),
  getSecret: (key) => fetch(`${API_BASE}/secrets/${key}`, { credentials: 'include' }).then(res => res.json()),
  getSecretValue: (key) => fetch(`${API_BASE}/secrets/${key}/value`, { credentials: 'include' }).then(res => res.json()),
  createSecret: (key, value, description, tags) =>
    fetch(`${API_BASE}/secrets`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ key, value, description, tags })
    }).then(res => res.json()),
  deleteSecret: (key) =>
    fetch(`${API_BASE}/secrets/${key}`, {
      method: 'DELETE',
      credentials: 'include'
    }).then(res => res.json()),
  rotateSecret: (key, value) =>
    fetch(`${API_BASE}/secrets/${key}/rotate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ value })
    }).then(res => res.json()),
  
  // Containers
  getContainers: () => fetch(`${API_BASE}/containers`, { credentials: 'include' }).then(res => res.json()),
  getContainer: (id) => fetch(`${API_BASE}/containers/${id}`, { credentials: 'include' }).then(res => res.json()),
  createContainer: (data) =>
    fetch(`${API_BASE}/containers/create`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(data)
    }).then(res => res.json()),
  startContainer: (id) =>
    fetch(`${API_BASE}/containers/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ id })
    }).then(res => res.json()),
  stopContainer: (id) =>
    fetch(`${API_BASE}/containers/stop`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ id })
    }).then(res => res.json()),
  restartContainer: (id) =>
    fetch(`${API_BASE}/containers/restart`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ id })
    }).then(res => res.json()),
  deleteContainer: (id) =>
    fetch(`${API_BASE}/containers/${id}`, {
      method: 'DELETE',
      credentials: 'include'
    }).then(res => res.json()),
  getContainerLogs: (id, limit = 1000) =>
    fetch(`${API_BASE}/containers/${id}/logs?limit=${limit}`, { credentials: 'include' }).then(res => res.json()),
  getContainerStats: (id) =>
    fetch(`${API_BASE}/containers/${id}/stats`, { credentials: 'include' }).then(res => res.json()),
  
  // Packages
  getPackages: () => fetch(`${API_BASE}/packages`, { credentials: 'include' }).then(res => res.json()),
  getPackage: (name) => fetch(`${API_BASE}/packages/${name}`, { credentials: 'include' }).then(res => res.json()),
  installPackage: (path) =>
    fetch(`${API_BASE}/packages/install`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ path })
    }).then(res => res.json()),
  removePackage: (name) =>
    fetch(`${API_BASE}/packages/remove`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ name })
    }).then(res => res.json()),
  enablePackage: (name) =>
    fetch(`${API_BASE}/packages/${name}/enable`, {
      method: 'POST',
      credentials: 'include'
    }).then(res => res.json()),
  disablePackage: (name) =>
    fetch(`${API_BASE}/packages/${name}/disable`, {
      method: 'POST',
      credentials: 'include'
    }).then(res => res.json()),
  
  // Billing
  getBillingSummary: (startDate, endDate) => {
    const params = new URLSearchParams();
    if (startDate) params.append('startDate', startDate);
    if (endDate) params.append('endDate', endDate);
    return fetch(`${API_BASE}/billing/summary?${params.toString()}`, {
      credentials: 'include'
    }).then(res => res.json());
  },
  getBillingUsage: (startDate, endDate, limit = 1000) => {
    const params = new URLSearchParams();
    if (startDate) params.append('startDate', startDate);
    if (endDate) params.append('endDate', endDate);
    params.append('limit', limit);
    return fetch(`${API_BASE}/billing/usage?${params.toString()}`, {
      credentials: 'include'
    }).then(res => res.json());
  },
  getTenantBilling: (tenantId, startDate, endDate) => {
    const params = new URLSearchParams();
    if (startDate) params.append('startDate', startDate);
    if (endDate) params.append('endDate', endDate);
    return fetch(`${API_BASE}/billing/tenant/${tenantId}?${params.toString()}`, {
      credentials: 'include'
    }).then(res => res.json());
  },
  
  // Automations
  getAutomations: () => fetch(`${API_BASE}/automations`, { credentials: 'include' }).then(res => res.json()),
  getAutomation: (id) => fetch(`${API_BASE}/automations/${id}`, { credentials: 'include' }).then(res => res.json()),
  createAutomation: (data) =>
    fetch(`${API_BASE}/automations/create`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(data)
    }).then(res => res.json()),
  updateAutomation: (id, data) =>
    fetch(`${API_BASE}/automations/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(data)
    }).then(res => res.json()),
  runAutomation: (id, params = {}) =>
    fetch(`${API_BASE}/automations/${id}/run`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ params })
    }).then(res => res.json()),
  enableAutomation: (id) =>
    fetch(`${API_BASE}/automations/${id}/enable`, {
      method: 'POST',
      credentials: 'include'
    }).then(res => res.json()),
  disableAutomation: (id) =>
    fetch(`${API_BASE}/automations/${id}/disable`, {
      method: 'POST',
      credentials: 'include'
    }).then(res => res.json()),
  deleteAutomation: (id) =>
    fetch(`${API_BASE}/automations/${id}`, {
      method: 'DELETE',
      credentials: 'include'
    }).then(res => res.json()),
  
  // Snapshots
  getSnapshots: () => fetch(`${API_BASE}/sync/snapshots`, { credentials: 'include' }).then(res => res.json()),
  getSnapshot: (id) => fetch(`${API_BASE}/sync/snapshots/${id}`, { credentials: 'include' }).then(res => res.json()),
  createSnapshot: (data) =>
    fetch(`${API_BASE}/sync/snapshots/create`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(data)
    }).then(res => res.json()),
  restoreSnapshot: (snapshotId, options = {}) =>
    fetch(`${API_BASE}/sync/snapshots/restore`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ snapshotId, options })
    }).then(res => res.json()),
  uploadSnapshot: (fileData) =>
    fetch(`${API_BASE}/sync/snapshots/upload`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ file: fileData })
    }).then(res => res.json()),
  deleteSnapshot: (id) =>
    fetch(`${API_BASE}/sync/snapshots/${id}`, {
      method: 'DELETE',
      credentials: 'include'
    }).then(res => res.json()),
  
  // TOTP / 2FA
  enrollTOTP: () =>
    fetch(`${API_BASE}/auth/totp/enroll`, {
      method: 'POST',
      credentials: 'include'
    }).then(res => res.json()),
  enableTOTP: (secret, token) =>
    fetch(`${API_BASE}/auth/totp/enable`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ secret, token })
    }).then(res => res.json()),
  disableTOTP: () =>
    fetch(`${API_BASE}/auth/totp/disable`, {
      method: 'POST',
      credentials: 'include'
    }).then(res => res.json()),
  getTOTPStatus: () =>
    fetch(`${API_BASE}/auth/totp/status`, {
      credentials: 'include'
    }).then(res => res.json()),
  
  // Audit logs
  getAuditLogs: (filters = {}) => {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => {
      if (value !== null && value !== undefined) {
        params.append(key, value);
      }
    });
    return fetch(`${API_BASE}/audit/logs?${params.toString()}`, {
      credentials: 'include'
    }).then(res => res.json());
  },
  
  // Compliance
  getComplianceProfile: () =>
    fetch(`${API_BASE}/compliance/profile`, {
      credentials: 'include'
    }).then(res => res.json()),
  getComplianceProfiles: () =>
    fetch(`${API_BASE}/compliance/profiles`, {
      credentials: 'include'
    }).then(res => res.json()),
  switchComplianceProfile: (profileName) =>
    fetch(`${API_BASE}/compliance/profile/switch`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ profileName })
    }).then(res => res.json()),
  previewComplianceRules: (profileName = null) => {
    const params = profileName ? `?profileName=${profileName}` : '';
    return fetch(`${API_BASE}/compliance/rules/preview${params}`, {
      credentials: 'include'
    }).then(res => res.json());
  },
  runRetentionDryRun: (resourceType = null) =>
    fetch(`${API_BASE}/compliance/retention/dry-run`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ resourceType })
    }).then(res => res.json()),
  executeRetention: (resourceType = null) =>
    fetch(`${API_BASE}/compliance/retention/execute`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ resourceType })
    }).then(res => res.json()),
  generateComplianceReport: (format = 'json') =>
    fetch(`${API_BASE}/compliance/report?format=${format}`, {
      credentials: 'include'
    }).then(res => format === 'json' ? res.json() : res.text()),
  checkCompliance: (resourceType, context = {}) =>
    fetch(`${API_BASE}/compliance/check`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ resourceType, context })
    }).then(res => res.json()),
  
  // Alerts
  getAlertRules: () =>
    fetch(`${API_BASE}/alerts/rules`, {
      credentials: 'include'
    }).then(res => res.json()),
  getAlertRule: (id) =>
    fetch(`${API_BASE}/alerts/rules/${id}`, {
      credentials: 'include'
    }).then(res => res.json()),
  createAlertRule: (rule) =>
    fetch(`${API_BASE}/alerts/rules`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(rule)
    }).then(res => res.json()),
  updateAlertRule: (id, updates) =>
    fetch(`${API_BASE}/alerts/rules/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(updates)
    }).then(res => res.json()),
  deleteAlertRule: (id) =>
    fetch(`${API_BASE}/alerts/rules/${id}`, {
      method: 'DELETE',
      credentials: 'include'
    }).then(res => res.json()),
  getActiveAlerts: () =>
    fetch(`${API_BASE}/alerts/active`, {
      credentials: 'include'
    }).then(res => res.json()),
  testAlertRule: (id) =>
    fetch(`${API_BASE}/alerts/rules/${id}/test`, {
      method: 'POST',
      credentials: 'include'
    }).then(res => res.json()),
  
  // Tracing
  getTrace: (traceId) =>
    fetch(`${API_BASE}/traces/${traceId}`, {
      credentials: 'include'
    }).then(res => res.json()),
  
  // Immutable Audit Log
  getImmutableSegments: () =>
    fetch(`${API_BASE}/audit/immutable/segments`, {
      credentials: 'include'
    }).then(res => res.json()),
  getImmutableSegment: (segmentNumber) =>
    fetch(`${API_BASE}/audit/immutable/segments/${segmentNumber}`, {
      credentials: 'include'
    }).then(res => res.json()),
  verifyImmutableLog: (segmentNumber) =>
    fetch(`${API_BASE}/audit/immutable/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ segmentNumber })
    }).then(res => res.json()),
  getTenantImmutableEntries: (tenant, limit = 100, offset = 0) => {
    const params = new URLSearchParams({ limit, offset });
    return fetch(`${API_BASE}/audit/immutable/tenant/${tenant}?${params.toString()}`, {
      credentials: 'include'
    }).then(res => res.json());
  },
  setTenantImmutable: (tenant, enabled) =>
    fetch(`${API_BASE}/audit/immutable/tenant/${tenant}/immutable`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ enabled })
    }).then(res => res.json()),
  getTenantImmutableStatus: (tenant) =>
    fetch(`${API_BASE}/audit/immutable/tenant/${tenant}/immutable`, {
      credentials: 'include'
    }).then(res => res.json())
};

