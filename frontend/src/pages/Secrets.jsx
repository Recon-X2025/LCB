import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../api/client';

export default function Secrets() {
  const [selectedSecret, setSelectedSecret] = useState(null);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [showValue, setShowValue] = useState({});
  const [showRotationPolicy, setShowRotationPolicy] = useState({});
  const [showRotationHistory, setShowRotationHistory] = useState({});
  const [showVersions, setShowVersions] = useState({});
  const queryClient = useQueryClient();

  // Fetch secrets
  const { data: secretsData, isLoading } = useQuery({
    queryKey: ['secrets'],
    queryFn: () => apiClient.getSecrets(),
    refetchInterval: 5000
  });

  // Fetch KMS status
  const { data: kmsStatus } = useQuery({
    queryKey: ['kms-status'],
    queryFn: () => apiClient.get('/secrets/kms/status'),
    refetchInterval: 30000
  });

  // Create secret mutation
  const createMutation = useMutation({
    mutationFn: ({ key, value, description, tags, rotationPolicy }) => {
      return fetch('/api/secrets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ key, value, description, tags, rotationPolicy })
      }).then(res => res.json());
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['secrets'] });
      setShowCreateForm(false);
    }
  });

  // Set rotation policy mutation
  const setRotationPolicyMutation = useMutation({
    mutationFn: ({ key, policy }) => {
      return fetch(`/api/secrets/${key}/rotation-policy`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ policy })
      }).then(res => res.json());
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['secrets'] });
    }
  });

  // Delete secret mutation
  const deleteMutation = useMutation({
    mutationFn: (key) => {
      return fetch(`/api/secrets/${key}`, {
        method: 'DELETE',
        credentials: 'include'
      }).then(res => res.json());
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['secrets'] });
      setSelectedSecret(null);
    }
  });

  // Rotate secret mutation
  const rotateMutation = useMutation({
    mutationFn: ({ key, value }) => {
      return fetch(`/api/secrets/${key}/rotate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ value })
      }).then(res => res.json());
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['secrets'] });
    }
  });

  // Get secret value
  const getSecretValue = async (key) => {
    try {
      const response = await fetch(`/api/secrets/${key}/value`, {
        credentials: 'include'
      });
      const data = await response.json();
      return data.value;
    } catch (err) {
      console.error('Failed to get secret value:', err);
      return null;
    }
  };

  const secrets = secretsData?.secrets || [];

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-gray-500">Loading secrets...</div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-gray-800">Secrets Manager</h1>
          {kmsStatus?.status && (
            <p className="text-sm text-gray-600 mt-1">
              KMS: {kmsStatus.status.method} {kmsStatus.status.fallbackMode ? '(fallback)' : ''}
            </p>
          )}
        </div>
        <button
          onClick={() => setShowCreateForm(true)}
          className="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition"
        >
          + Create Secret
        </button>
      </div>

      {/* Create Secret Form */}
      {showCreateForm && (
        <CreateSecretForm
          onSubmit={(data) => createMutation.mutate(data)}
          onCancel={() => setShowCreateForm(false)}
          isLoading={createMutation.isPending}
        />
      )}

      {/* Secrets List */}
      <div className="bg-white rounded-lg shadow">
        <div className="p-6 border-b border-gray-200">
          <h2 className="text-xl font-semibold text-gray-800">
            Secrets ({secrets.length})
          </h2>
        </div>
        <div className="divide-y divide-gray-200">
          {secrets.length === 0 ? (
            <div className="p-6 text-center text-gray-500">
              No secrets found. Create your first secret to get started.
            </div>
          ) : (
            secrets.map((secret) => (
              <SecretItem
                key={secret.key}
                secret={secret}
                isSelected={selectedSecret === secret.key}
                onSelect={() => setSelectedSecret(secret.key)}
                onDelete={() => {
                  if (confirm(`Are you sure you want to delete secret "${secret.key}"?`)) {
                    deleteMutation.mutate(secret.key);
                  }
                }}
                onRotate={(newValue) => rotateMutation.mutate({ key: secret.key, value: newValue })}
                showValue={showValue[secret.key]}
                onToggleValue={async () => {
                  if (!showValue[secret.key]) {
                    const value = await getSecretValue(secret.key);
                    setShowValue(prev => ({ ...prev, [secret.key]: value }));
                  } else {
                    setShowValue(prev => {
                      const newState = { ...prev };
                      delete newState[secret.key];
                      return newState;
                    });
                  }
                }}
                onShowRotationPolicy={() => setShowRotationPolicy(prev => ({ ...prev, [secret.key]: true }))}
                onShowRotationHistory={() => setShowRotationHistory(prev => ({ ...prev, [secret.key]: true }))}
                onShowVersions={() => setShowVersions(prev => ({ ...prev, [secret.key]: true }))}
                rotationPolicy={secret.rotationPolicy}
              />
            ))
          )}
        </div>
      </div>

      {/* Secret Details */}
      {selectedSecret && (
        <SecretDetails
          secretKey={selectedSecret}
          onClose={() => setSelectedSecret(null)}
        />
      )}

      {/* Rotation Policy Modal */}
      {Object.keys(showRotationPolicy).map(key => (
        <RotationPolicyModal
          key={key}
          secretKey={key}
          currentPolicy={secrets.find(s => s.key === key)?.rotationPolicy}
          onClose={() => setShowRotationPolicy(prev => {
            const newState = { ...prev };
            delete newState[key];
            return newState;
          })}
          onSave={(policy) => {
            setRotationPolicyMutation.mutate({ key, policy });
            setShowRotationPolicy(prev => {
              const newState = { ...prev };
              delete newState[key];
              return newState;
            });
          }}
          isLoading={setRotationPolicyMutation.isPending}
        />
      ))}

      {/* Rotation History Modal */}
      {Object.keys(showRotationHistory).map(key => (
        <RotationHistoryModal
          key={key}
          secretKey={key}
          onClose={() => setShowRotationHistory(prev => {
            const newState = { ...prev };
            delete newState[key];
            return newState;
          })}
        />
      ))}

      {/* Versions Modal */}
      {Object.keys(showVersions).map(key => (
        <VersionsModal
          key={key}
          secretKey={key}
          onClose={() => setShowVersions(prev => {
            const newState = { ...prev };
            delete newState[key];
            return newState;
          })}
        />
      ))}
    </div>
  );
}

// Create Secret Form Component
function CreateSecretForm({ onSubmit, onCancel, isLoading }) {
  const [formData, setFormData] = useState({
    key: '',
    value: '',
    description: '',
    tags: '',
    rotationPolicy: {
      enabled: false,
      interval: '',
      schedule: ''
    }
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    const tags = formData.tags
      ? formData.tags.split(',').map(t => t.trim()).filter(t => t)
      : [];
    
    const rotationPolicy = formData.rotationPolicy.enabled ? {
      enabled: true,
      interval: formData.rotationPolicy.interval || null,
      schedule: formData.rotationPolicy.schedule || null
    } : null;
    
    onSubmit({
      key: formData.key,
      value: formData.value,
      description: formData.description,
      tags,
      rotationPolicy
    });
    
    // Reset form
    setFormData({ key: '', value: '', description: '', tags: '', rotationPolicy: { enabled: false, interval: '', schedule: '' } });
  };

  return (
    <div className="bg-white rounded-lg shadow p-6">
      <h2 className="text-xl font-semibold text-gray-800 mb-4">Create Secret</h2>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="secret-key" className="block text-sm font-medium text-gray-700 mb-1">
            Key *
          </label>
          <input
            id="secret-key"
            name="secret-key"
            type="text"
            value={formData.key}
            onChange={(e) => setFormData({ ...formData, key: e.target.value })}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            placeholder="e.g., DATABASE_PASSWORD"
            required
          />
        </div>

        <div>
          <label htmlFor="secret-value" className="block text-sm font-medium text-gray-700 mb-1">
            Value *
          </label>
          <textarea
            id="secret-value"
            name="secret-value"
            value={formData.value}
            onChange={(e) => setFormData({ ...formData, value: e.target.value })}
            className="w-full h-24 px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono text-sm"
            placeholder="Enter secret value"
            required
          />
        </div>

        <div>
          <label htmlFor="secret-description" className="block text-sm font-medium text-gray-700 mb-1">
            Description
          </label>
          <input
            id="secret-description"
            name="secret-description"
            type="text"
            value={formData.description}
            onChange={(e) => setFormData({ ...formData, description: e.target.value })}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            placeholder="Optional description"
          />
        </div>

        <div>
          <label htmlFor="secret-tags" className="block text-sm font-medium text-gray-700 mb-1">
            Tags (comma-separated)
          </label>
          <input
            id="secret-tags"
            name="secret-tags"
            type="text"
            value={formData.tags}
            onChange={(e) => setFormData({ ...formData, tags: e.target.value })}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            placeholder="e.g., database, production, api"
          />
        </div>

        <div className="border-t pt-4">
          <div className="flex items-center mb-2">
            <input
              type="checkbox"
              id="rotation-enabled"
              checked={formData.rotationPolicy.enabled}
              onChange={(e) => setFormData({
                ...formData,
                rotationPolicy: { ...formData.rotationPolicy, enabled: e.target.checked }
              })}
              className="mr-2"
            />
            <label htmlFor="rotation-enabled" className="text-sm font-medium text-gray-700">
              Enable automatic rotation
            </label>
          </div>
          {formData.rotationPolicy.enabled && (
            <div className="ml-6 space-y-2">
              <div>
                <label htmlFor="rotation-interval" className="block text-sm text-gray-600 mb-1">Interval (e.g., 30d, 1h)</label>
                <input
                  id="rotation-interval"
                  name="rotation-interval"
                  type="text"
                  value={formData.rotationPolicy.interval}
                  onChange={(e) => setFormData({
                    ...formData,
                    rotationPolicy: { ...formData.rotationPolicy, interval: e.target.value }
                  })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="30d"
                />
              </div>
              <div>
                <label htmlFor="rotation-schedule" className="block text-sm text-gray-600 mb-1">Schedule (e.g., HH:MM or */N)</label>
                <input
                  id="rotation-schedule"
                  name="rotation-schedule"
                  type="text"
                  value={formData.rotationPolicy.schedule}
                  onChange={(e) => setFormData({
                    ...formData,
                    rotationPolicy: { ...formData.rotationPolicy, schedule: e.target.value }
                  })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="12:00 or */30"
                />
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center gap-3">
          <button
            type="submit"
            disabled={isLoading}
            className="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition disabled:opacity-50"
          >
            {isLoading ? 'Creating...' : 'Create Secret'}
          </button>
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition"
          >
            Cancel
          </button>
        </div>
      </form>
    </div>
  );
}

// Secret Item Component
function SecretItem({ secret, isSelected, onSelect, onDelete, onRotate, showValue, onToggleValue, onShowRotationPolicy, onShowRotationHistory, onShowVersions, rotationPolicy }) {
  const [rotateValue, setRotateValue] = useState('');
  const [showRotateForm, setShowRotateForm] = useState(false);

  const handleRotate = () => {
    if (rotateValue && confirm(`Rotate secret "${secret.key}"?`)) {
      onRotate(rotateValue);
      setRotateValue('');
      setShowRotateForm(false);
    }
  };

  return (
    <div
      className={`p-4 hover:bg-gray-50 transition cursor-pointer ${
        isSelected ? 'bg-blue-50 border-l-4 border-blue-500' : ''
      }`}
      onClick={onSelect}
    >
      <div className="flex items-start justify-between">
        <div className="flex-1">
          <div className="flex items-center gap-2 mb-2">
            <h3 className="font-semibold text-gray-900">{secret.key}</h3>
            {secret.tags && secret.tags.length > 0 && (
              <div className="flex gap-1">
                {secret.tags.map((tag, i) => (
                  <span
                    key={i}
                    className="px-2 py-1 bg-gray-100 text-gray-600 text-xs rounded"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            )}
          </div>

          {secret.description && (
            <p className="text-sm text-gray-600 mb-2">{secret.description}</p>
          )}

          <div className="text-xs text-gray-500 space-y-1">
            <div>Version: {secret.version || 1}</div>
            <div>Created: {new Date(secret.createdAt).toLocaleString()}</div>
            {secret.updatedAt && secret.updatedAt !== secret.createdAt && (
              <div>Updated: {new Date(secret.updatedAt).toLocaleString()}</div>
            )}
            {rotationPolicy && rotationPolicy.enabled && (
              <div className="text-orange-600">🔄 Auto-rotation: {rotationPolicy.interval || rotationPolicy.schedule}</div>
            )}
          </div>

          {showValue !== undefined && (
            <div className="mt-3 p-2 bg-gray-900 text-green-400 font-mono text-sm rounded">
              {showValue || '••••••••'}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 ml-4" onClick={(e) => e.stopPropagation()}>
          <button
            onClick={onToggleValue}
            className="px-3 py-1 text-sm bg-gray-100 hover:bg-gray-200 rounded transition"
          >
            {showValue !== undefined ? 'Hide' : 'Show'} Value
          </button>
          <button
            onClick={onShowVersions}
            className="px-3 py-1 text-sm bg-blue-100 hover:bg-blue-200 rounded transition"
          >
            Versions
          </button>
          <button
            onClick={onShowRotationPolicy}
            className="px-3 py-1 text-sm bg-purple-100 hover:bg-purple-200 rounded transition"
          >
            Policy
          </button>
          <button
            onClick={onShowRotationHistory}
            className="px-3 py-1 text-sm bg-yellow-100 hover:bg-yellow-200 rounded transition"
          >
            History
          </button>
          <button
            onClick={() => setShowRotateForm(!showRotateForm)}
            className="px-3 py-1 text-sm bg-orange-500 text-white hover:bg-orange-600 rounded transition"
          >
            Rotate
          </button>
          <button
            onClick={onDelete}
            className="px-3 py-1 text-sm bg-red-500 text-white hover:bg-red-600 rounded transition"
          >
            Delete
          </button>
        </div>
      </div>

      {showRotateForm && (
        <div className="mt-4 p-4 bg-gray-50 rounded-lg" onClick={(e) => e.stopPropagation()}>
          <label htmlFor="rotate-value" className="block text-sm font-medium text-gray-700 mb-2">
            New Value
          </label>
          <textarea
            id="rotate-value"
            name="rotate-value"
            value={rotateValue}
            onChange={(e) => setRotateValue(e.target.value)}
            className="w-full h-20 px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500 font-mono text-sm mb-2"
            placeholder="Enter new secret value"
          />
          <div className="flex gap-2">
            <button
              onClick={handleRotate}
              disabled={!rotateValue}
              className="px-3 py-1 text-sm bg-orange-500 text-white rounded hover:bg-orange-600 transition disabled:opacity-50"
            >
              Confirm Rotation
            </button>
            <button
              onClick={() => {
                setShowRotateForm(false);
                setRotateValue('');
              }}
              className="px-3 py-1 text-sm bg-gray-100 text-gray-700 rounded hover:bg-gray-200 transition"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// Secret Details Component
function SecretDetails({ secretKey, onClose }) {
  const { data: secretData, isLoading } = useQuery({
    queryKey: ['secret', secretKey],
    queryFn: () => apiClient.get(`/api/secrets/${secretKey}`),
    enabled: !!secretKey
  });

  const { data: valueData } = useQuery({
    queryKey: ['secret-value', secretKey],
    queryFn: () => apiClient.get(`/api/secrets/${secretKey}/value`),
    enabled: !!secretKey
  });

  if (isLoading) {
    return (
      <div className="bg-white rounded-lg shadow p-6">
        <div className="text-gray-500">Loading secret details...</div>
      </div>
    );
  }

  const secret = secretData?.secret;
  const value = valueData?.value;

  if (!secret) {
    return (
      <div className="bg-white rounded-lg shadow p-6">
        <div className="text-red-600">Secret not found</div>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-lg shadow p-6">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-xl font-semibold text-gray-800">Secret Details</h2>
        <button
          onClick={onClose}
          className="text-gray-600 hover:text-gray-800"
        >
          ✕
        </button>
      </div>

      <div className="space-y-4">
        <div>
          <div className="text-sm font-medium text-gray-700">Key</div>
          <div className="text-gray-900 font-mono">{secret.key}</div>
        </div>

        <div>
          <div className="text-sm font-medium text-gray-700">Value</div>
          <div className="p-3 bg-gray-900 text-green-400 font-mono text-sm rounded">
            {value || '••••••••'}
          </div>
        </div>

        {secret.description && (
          <div>
            <div className="text-sm font-medium text-gray-700">Description</div>
            <div className="text-gray-900">{secret.description}</div>
          </div>
        )}

        {secret.tags && secret.tags.length > 0 && (
          <div>
            <div className="text-sm font-medium text-gray-700">Tags</div>
            <div className="flex gap-2 flex-wrap">
              {secret.tags.map((tag, i) => (
                <span
                  key={i}
                  className="px-2 py-1 bg-gray-100 text-gray-600 text-xs rounded"
                >
                  {tag}
                </span>
              ))}
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 gap-4 text-sm">
          <div>
            <div className="text-gray-700">Version</div>
            <div className="text-gray-900 font-semibold">{secret.version || 1}</div>
          </div>
          <div>
            <div className="text-gray-700">Tenant</div>
            <div className="text-gray-900">{secret.tenant || 'default'}</div>
          </div>
          <div>
            <div className="text-gray-700">Created</div>
            <div className="text-gray-900">
              {new Date(secret.createdAt).toLocaleString()}
            </div>
          </div>
          <div>
            <div className="text-gray-700">Updated</div>
            <div className="text-gray-900">
              {new Date(secret.updatedAt).toLocaleString()}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// Rotation Policy Modal Component
function RotationPolicyModal({ secretKey, currentPolicy, onClose, onSave, isLoading }) {
  const [policy, setPolicy] = useState({
    enabled: currentPolicy?.enabled || false,
    interval: currentPolicy?.interval || '',
    schedule: currentPolicy?.schedule || ''
  });

  const handleSave = () => {
    onSave(policy.enabled ? policy : { enabled: false });
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg shadow-xl p-6 max-w-md w-full">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-semibold text-gray-800">Rotation Policy: {secretKey}</h2>
          <button onClick={onClose} className="text-gray-500 hover:text-gray-700">✕</button>
        </div>
        <div className="space-y-4">
          <div className="flex items-center">
            <input
              type="checkbox"
              id="policy-enabled"
              checked={policy.enabled}
              onChange={(e) => setPolicy({ ...policy, enabled: e.target.checked })}
              className="mr-2"
            />
            <label htmlFor="policy-enabled" className="text-sm font-medium text-gray-700">
              Enable automatic rotation
            </label>
          </div>
          {policy.enabled && (
            <>
              <div>
                <label htmlFor="policy-interval" className="block text-sm font-medium text-gray-700 mb-1">Interval (e.g., 30d, 1h)</label>
                <input
                  id="policy-interval"
                  name="policy-interval"
                  type="text"
                  value={policy.interval}
                  onChange={(e) => setPolicy({ ...policy, interval: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="30d"
                />
              </div>
              <div>
                <label htmlFor="policy-schedule" className="block text-sm font-medium text-gray-700 mb-1">Schedule (e.g., HH:MM or */N)</label>
                <input
                  id="policy-schedule"
                  name="policy-schedule"
                  type="text"
                  value={policy.schedule}
                  onChange={(e) => setPolicy({ ...policy, schedule: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="12:00 or */30"
                />
              </div>
            </>
          )}
        </div>
        <div className="flex items-center gap-3 mt-6">
          <button
            onClick={handleSave}
            disabled={isLoading}
            className="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition disabled:opacity-50"
          >
            {isLoading ? 'Saving...' : 'Save Policy'}
          </button>
          <button
            onClick={onClose}
            className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}

// Rotation History Modal Component
function RotationHistoryModal({ secretKey, onClose }) {
  const { data: historyData, isLoading } = useQuery({
    queryKey: ['rotation-history', secretKey],
    queryFn: () => fetch(`/api/secrets/${secretKey}/rotation-history`, { credentials: 'include' }).then(res => res.json()),
    enabled: !!secretKey
  });

  const history = historyData?.history?.rotations || [];

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg shadow-xl p-6 max-w-2xl w-full max-h-96 overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-semibold text-gray-800">Rotation History: {secretKey}</h2>
          <button onClick={onClose} className="text-gray-500 hover:text-gray-700">✕</button>
        </div>
        {isLoading ? (
          <div className="text-gray-500">Loading history...</div>
        ) : history.length === 0 ? (
          <div className="text-gray-500 text-center py-8">No rotation history</div>
        ) : (
          <div className="space-y-3">
            {history.map((rotation, index) => (
              <div key={index} className="p-3 border border-gray-200 rounded">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="font-medium">Version {rotation.version}</div>
                    <div className="text-sm text-gray-600">{rotation.reason}</div>
                  </div>
                  <div className="text-xs text-gray-500">
                    {new Date(rotation.rotatedAt).toLocaleString()}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// Versions Modal Component
function VersionsModal({ secretKey, onClose }) {
  const { data: versionsData, isLoading } = useQuery({
    queryKey: ['secret-versions', secretKey],
    queryFn: () => fetch(`/api/secrets/${secretKey}/versions`, { credentials: 'include' }).then(res => res.json()),
    enabled: !!secretKey
  });

  const versions = versionsData?.versions?.versions || [];

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg shadow-xl p-6 max-w-2xl w-full max-h-96 overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-semibold text-gray-800">Versions: {secretKey}</h2>
          <button onClick={onClose} className="text-gray-500 hover:text-gray-700">✕</button>
        </div>
        {isLoading ? (
          <div className="text-gray-500">Loading versions...</div>
        ) : versions.length === 0 ? (
          <div className="text-gray-500 text-center py-8">No versions</div>
        ) : (
          <div className="space-y-3">
            {versions.map((version, index) => (
              <div key={index} className="p-3 border border-gray-200 rounded">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="font-medium">Version {version.version}</div>
                    {version.createdBy && (
                      <div className="text-sm text-gray-600">Created by: {version.createdBy}</div>
                    )}
                  </div>
                  <div className="text-xs text-gray-500">
                    {new Date(version.createdAt).toLocaleString()}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

