import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../api/client';

export default function Sync() {
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [showRestoreForm, setShowRestoreForm] = useState(false);
  const queryClient = useQueryClient();

  // Fetch snapshots
  const { data: snapshotsData, isLoading } = useQuery({
    queryKey: ['snapshots'],
    queryFn: () => apiClient.getSnapshots(),
    refetchInterval: 5000
  });

  // Create snapshot mutation
  const createMutation = useMutation({
    mutationFn: (data) => apiClient.createSnapshot(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['snapshots'] });
      setShowCreateForm(false);
    }
  });

  // Restore snapshot mutation
  const restoreMutation = useMutation({
    mutationFn: ({ snapshotId, options }) => apiClient.restoreSnapshot(snapshotId, options),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['snapshots'] });
      setShowRestoreForm(false);
      alert('Snapshot restored successfully!');
    }
  });

  // Delete snapshot mutation
  const deleteMutation = useMutation({
    mutationFn: (id) => apiClient.deleteSnapshot(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['snapshots'] });
    }
  });

  const snapshots = snapshotsData?.snapshots || [];

  const handleDownload = (snapshotId, name) => {
    const url = `/api/sync/snapshots/${snapshotId}/download`;
    const link = document.createElement('a');
    link.href = url;
    link.download = `${name || snapshotId}.lcbox`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleUpload = async (event) => {
    const file = event.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (e) => {
      const base64 = e.target.result.split(',')[1];
      try {
        await apiClient.uploadSnapshot(base64);
        alert('Snapshot uploaded and restored successfully!');
        queryClient.invalidateQueries({ queryKey: ['snapshots'] });
      } catch (err) {
        alert(`Failed to upload snapshot: ${err.message}`);
      }
    };
    reader.readAsDataURL(file);
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-gray-500">Loading snapshots...</div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold text-gray-800">Offline Sync & Snapshots</h1>
        <div className="flex items-center gap-3">
          <label className="px-4 py-2 bg-green-500 text-white rounded-lg hover:bg-green-600 transition cursor-pointer">
            📤 Upload Snapshot
            <input
              type="file"
              accept=".lcbox"
              onChange={handleUpload}
              className="hidden"
            />
          </label>
          <button
            onClick={() => setShowCreateForm(true)}
            className="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition"
          >
            + Create Snapshot
          </button>
        </div>
      </div>

      {/* Create Snapshot Form */}
      {showCreateForm && (
        <CreateSnapshotForm
          onSubmit={(data) => createMutation.mutate(data)}
          onCancel={() => setShowCreateForm(false)}
          isLoading={createMutation.isPending}
        />
      )}

      {/* Restore Snapshot Form */}
      {showRestoreForm && (
        <RestoreSnapshotForm
          snapshots={snapshots}
          onSubmit={(data) => restoreMutation.mutate(data)}
          onCancel={() => setShowRestoreForm(false)}
          isLoading={restoreMutation.isPending}
        />
      )}

      {/* Snapshots Table */}
      <div className="bg-white rounded-lg shadow">
        <div className="p-6 border-b border-gray-200 flex items-center justify-between">
          <h2 className="text-xl font-semibold text-gray-800">
            Snapshot History ({snapshots.length})
          </h2>
          <button
            onClick={() => setShowRestoreForm(true)}
            className="px-4 py-2 bg-orange-500 text-white rounded-lg hover:bg-orange-600 transition"
          >
            🔄 Restore Snapshot
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Name
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Created
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Size
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Includes
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {snapshots.length === 0 ? (
                <tr>
                  <td colSpan="5" className="px-6 py-12 text-center text-gray-500">
                    No snapshots found. Create your first snapshot to get started.
                  </td>
                </tr>
              ) : (
                snapshots.map((snapshot) => (
                  <tr key={snapshot.id}>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="font-medium text-gray-900">{snapshot.name}</div>
                      {snapshot.description && (
                        <div className="text-sm text-gray-500">{snapshot.description}</div>
                      )}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {new Date(snapshot.createdAt).toLocaleString()}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {formatBytes(snapshot.size || 0)}
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-500">
                      <div className="flex flex-wrap gap-1">
                        {snapshot.includes.kv && (
                          <span className="px-2 py-1 bg-blue-100 text-blue-700 rounded text-xs">KV</span>
                        )}
                        {snapshot.includes.queue && (
                          <span className="px-2 py-1 bg-purple-100 text-purple-700 rounded text-xs">Queue</span>
                        )}
                        {snapshot.includes.functions && (
                          <span className="px-2 py-1 bg-green-100 text-green-700 rounded text-xs">Functions</span>
                        )}
                        {snapshot.includes.plugins && (
                          <span className="px-2 py-1 bg-orange-100 text-orange-700 rounded text-xs">Plugins</span>
                        )}
                        {snapshot.includes.users && (
                          <span className="px-2 py-1 bg-pink-100 text-pink-700 rounded text-xs">Users</span>
                        )}
                        {snapshot.includes.containers && (
                          <span className="px-2 py-1 bg-yellow-100 text-yellow-700 rounded text-xs">Containers</span>
                        )}
                        {snapshot.includes.packages && (
                          <span className="px-2 py-1 bg-indigo-100 text-indigo-700 rounded text-xs">Packages</span>
                        )}
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm">
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => handleDownload(snapshot.id, snapshot.name)}
                          className="px-3 py-1 bg-blue-500 text-white rounded hover:bg-blue-600 transition"
                          title="Download"
                        >
                          📥
                        </button>
                        <button
                          onClick={() => {
                            if (confirm(`Are you sure you want to delete snapshot "${snapshot.name}"?`)) {
                              deleteMutation.mutate(snapshot.id);
                            }
                          }}
                          className="px-3 py-1 bg-red-500 text-white rounded hover:bg-red-600 transition"
                          title="Delete"
                        >
                          🗑
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// Create Snapshot Form Component
function CreateSnapshotForm({ onSubmit, onCancel, isLoading }) {
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    includes: {
      kv: true,
      queue: true,
      functions: true,
      plugins: true,
      users: true,
      cluster: false,
      containers: true,
      packages: true
    }
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    onSubmit(formData);
    setFormData({
      name: '',
      description: '',
      includes: {
        kv: true,
        queue: true,
        functions: true,
        plugins: true,
        users: true,
        cluster: false,
        containers: true,
        packages: true
      }
    });
  };

  const toggleInclude = (key) => {
    setFormData({
      ...formData,
      includes: {
        ...formData.includes,
        [key]: !formData.includes[key]
      }
    });
  };

  return (
    <div className="bg-white rounded-lg shadow p-6">
      <h2 className="text-xl font-semibold text-gray-800 mb-4">Create Snapshot</h2>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Name *
          </label>
          <input
            type="text"
            value={formData.name}
            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            placeholder="My Snapshot"
            required
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Description
          </label>
          <input
            type="text"
            value={formData.description}
            onChange={(e) => setFormData({ ...formData, description: e.target.value })}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            placeholder="Snapshot description"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Include in Snapshot
          </label>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {Object.entries(formData.includes).map(([key, value]) => (
              <label key={key} className="flex items-center">
                <input
                  type="checkbox"
                  checked={value}
                  onChange={() => toggleInclude(key)}
                  className="mr-2"
                />
                <span className="text-sm text-gray-700 capitalize">{key}</span>
              </label>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="submit"
            disabled={isLoading}
            className="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition disabled:opacity-50"
          >
            {isLoading ? 'Creating...' : 'Create Snapshot'}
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

// Restore Snapshot Form Component
function RestoreSnapshotForm({ snapshots, onSubmit, onCancel, isLoading }) {
  const [selectedSnapshot, setSelectedSnapshot] = useState('');
  const [restoreOptions, setRestoreOptions] = useState({
    restoreKv: true,
    restoreQueue: true,
    restoreFunctions: true,
    restorePlugins: true,
    restoreUsers: false, // Default false for safety
    restoreCluster: false,
    restoreContainers: true,
    restorePackages: true
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!selectedSnapshot) {
      alert('Please select a snapshot');
      return;
    }
    onSubmit({
      snapshotId: selectedSnapshot,
      options: restoreOptions
    });
  };

  const toggleOption = (key) => {
    setRestoreOptions({
      ...restoreOptions,
      [key]: !restoreOptions[key]
    });
  };

  return (
    <div className="bg-white rounded-lg shadow p-6">
      <h2 className="text-xl font-semibold text-gray-800 mb-4">Restore Snapshot</h2>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Select Snapshot *
          </label>
          <select
            value={selectedSnapshot}
            onChange={(e) => setSelectedSnapshot(e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            required
          >
            <option value="">Choose a snapshot...</option>
            {snapshots.map((snapshot) => (
              <option key={snapshot.id} value={snapshot.id}>
                {snapshot.name} ({new Date(snapshot.createdAt).toLocaleDateString()})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Restore Options
          </label>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {Object.entries(restoreOptions).map(([key, value]) => (
              <label key={key} className="flex items-center">
                <input
                  type="checkbox"
                  checked={value}
                  onChange={() => toggleOption(key)}
                  className="mr-2"
                />
                <span className="text-sm text-gray-700">
                  {key.replace('restore', '').replace(/([A-Z])/g, ' $1').trim()}
                </span>
              </label>
            ))}
          </div>
          <p className="text-xs text-gray-500 mt-2">
            ⚠️ Warning: Restoring will overwrite existing data for selected components.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="submit"
            disabled={isLoading || !selectedSnapshot}
            className="px-4 py-2 bg-orange-500 text-white rounded-lg hover:bg-orange-600 transition disabled:opacity-50"
          >
            {isLoading ? 'Restoring...' : 'Restore Snapshot'}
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

// Format bytes helper
function formatBytes(bytes) {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return Math.round(bytes / Math.pow(k, i) * 100) / 100 + ' ' + sizes[i];
}

