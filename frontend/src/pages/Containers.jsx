import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../api/client';

export default function Containers() {
  const [selectedContainer, setSelectedContainer] = useState(null);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const queryClient = useQueryClient();

  // Fetch containers
  const { data: containersData, isLoading } = useQuery({
    queryKey: ['containers'],
    queryFn: () => apiClient.getContainers(),
    refetchInterval: 3000
  });

  // Create container mutation
  const createMutation = useMutation({
    mutationFn: (data) => apiClient.createContainer(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['containers'] });
      setShowCreateForm(false);
    }
  });

  // Start container mutation
  const startMutation = useMutation({
    mutationFn: (id) => apiClient.startContainer(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['containers'] });
      queryClient.invalidateQueries({ queryKey: ['container', selectedContainer] });
    }
  });

  // Stop container mutation
  const stopMutation = useMutation({
    mutationFn: (id) => apiClient.stopContainer(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['containers'] });
      queryClient.invalidateQueries({ queryKey: ['container', selectedContainer] });
    }
  });

  // Restart container mutation
  const restartMutation = useMutation({
    mutationFn: (id) => apiClient.restartContainer(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['containers'] });
      queryClient.invalidateQueries({ queryKey: ['container', selectedContainer] });
    }
  });

  // Delete container mutation
  const deleteMutation = useMutation({
    mutationFn: (id) => apiClient.deleteContainer(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['containers'] });
      setSelectedContainer(null);
    }
  });

  const containers = containersData?.containers || [];

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-gray-500">Loading containers...</div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold text-gray-800">Containers</h1>
        <button
          onClick={() => setShowCreateForm(true)}
          className="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition"
        >
          + Create Container
        </button>
      </div>

      {/* Create Container Form */}
      {showCreateForm && (
        <CreateContainerForm
          onSubmit={(data) => createMutation.mutate(data)}
          onCancel={() => setShowCreateForm(false)}
          isLoading={createMutation.isPending}
        />
      )}

      {/* Containers List */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Container List */}
        <div className="lg:col-span-1">
          <div className="bg-white rounded-lg shadow">
            <div className="p-4 border-b border-gray-200">
              <h2 className="text-lg font-semibold text-gray-800">
                Containers ({containers.length})
              </h2>
            </div>
            <div className="divide-y divide-gray-200 max-h-96 overflow-y-auto">
              {containers.length === 0 ? (
                <div className="p-6 text-center text-gray-500">
                  No containers found. Create your first container to get started.
                </div>
              ) : (
                containers.map((container) => (
                  <ContainerItem
                    key={container.id}
                    container={container}
                    isSelected={selectedContainer === container.id}
                    onSelect={() => setSelectedContainer(container.id)}
                    onStart={() => startMutation.mutate(container.id)}
                    onStop={() => stopMutation.mutate(container.id)}
                    onRestart={() => restartMutation.mutate(container.id)}
                    onDelete={() => {
                      if (confirm(`Are you sure you want to delete container "${container.name}"?`)) {
                        deleteMutation.mutate(container.id);
                      }
                    }}
                  />
                ))
              )}
            </div>
          </div>
        </div>

        {/* Container Details */}
        <div className="lg:col-span-2">
          {selectedContainer ? (
            <ContainerDetails
              containerId={selectedContainer}
              onClose={() => setSelectedContainer(null)}
            />
          ) : (
            <div className="bg-white rounded-lg shadow p-6">
              <div className="text-center text-gray-500 py-12">
                Select a container to view details
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// Create Container Form Component
function CreateContainerForm({ onSubmit, onCancel, isLoading }) {
  const [formData, setFormData] = useState({
    name: '',
    image: '',
    command: '',
    workingDir: '',
    cpuPercent: '100',
    memoryMB: '512',
    env: ''
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    
    // Parse environment variables
    const env = {};
    if (formData.env) {
      formData.env.split('\n').forEach(line => {
        const [key, ...valueParts] = line.split('=');
        if (key && valueParts.length > 0) {
          env[key.trim()] = valueParts.join('=').trim();
        }
      });
    }
    
    onSubmit({
      name: formData.name,
      image: formData.image || undefined,
      command: formData.command || undefined,
      workingDir: formData.workingDir || undefined,
      env,
      resourceLimits: {
        cpuPercent: parseInt(formData.cpuPercent) || 100,
        memoryMB: parseInt(formData.memoryMB) || 512
      }
    });
    
    // Reset form
    setFormData({
      name: '',
      image: '',
      command: '',
      workingDir: '',
      cpuPercent: '100',
      memoryMB: '512',
      env: ''
    });
  };

  return (
    <div className="bg-white rounded-lg shadow p-6">
      <h2 className="text-xl font-semibold text-gray-800 mb-4">Create Container</h2>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="container-name" className="block text-sm font-medium text-gray-700 mb-1">
            Name *
          </label>
          <input
            id="container-name"
            name="container-name"
            type="text"
            value={formData.name}
            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            placeholder="my-container"
            required
          />
        </div>

        <div>
          <label htmlFor="container-image" className="block text-sm font-medium text-gray-700 mb-1">
            Image/Script Path
          </label>
          <input
            id="container-image"
            name="container-image"
            type="text"
            value={formData.image}
            onChange={(e) => setFormData({ ...formData, image: e.target.value })}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            placeholder="e.g., /path/to/script.js or script.py"
          />
        </div>

        <div>
          <label htmlFor="container-command" className="block text-sm font-medium text-gray-700 mb-1">
            Command (alternative to image)
          </label>
          <input
            id="container-command"
            name="container-command"
            type="text"
            value={formData.command}
            onChange={(e) => setFormData({ ...formData, command: e.target.value })}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            placeholder="e.g., node server.js"
          />
        </div>

        <div>
          <label htmlFor="container-working-dir" className="block text-sm font-medium text-gray-700 mb-1">
            Working Directory
          </label>
          <input
            id="container-working-dir"
            name="container-working-dir"
            type="text"
            value={formData.workingDir}
            onChange={(e) => setFormData({ ...formData, workingDir: e.target.value })}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            placeholder="/app"
          />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label htmlFor="container-cpu" className="block text-sm font-medium text-gray-700 mb-1">
              CPU Limit (%)
            </label>
            <input
              id="container-cpu"
              name="container-cpu"
              type="number"
              min="1"
              max="100"
              value={formData.cpuPercent}
              onChange={(e) => setFormData({ ...formData, cpuPercent: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label htmlFor="container-memory" className="block text-sm font-medium text-gray-700 mb-1">
              Memory Limit (MB)
            </label>
            <input
              id="container-memory"
              name="container-memory"
              type="number"
              min="64"
              value={formData.memoryMB}
              onChange={(e) => setFormData({ ...formData, memoryMB: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        </div>

        <div>
          <label htmlFor="container-env" className="block text-sm font-medium text-gray-700 mb-1">
            Environment Variables (one per line, KEY=VALUE)
          </label>
          <textarea
            id="container-env"
            name="container-env"
            value={formData.env}
            onChange={(e) => setFormData({ ...formData, env: e.target.value })}
            className="w-full h-24 px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono text-sm"
            placeholder="NODE_ENV=production&#10;PORT=3000"
          />
        </div>

        <div className="flex items-center gap-3">
          <button
            type="submit"
            disabled={isLoading}
            className="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition disabled:opacity-50"
          >
            {isLoading ? 'Creating...' : 'Create Container'}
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

// Container Item Component
function ContainerItem({ container, isSelected, onSelect, onStart, onStop, onRestart, onDelete }) {
  const statusColors = {
    running: 'bg-green-100 text-green-800',
    stopped: 'bg-gray-100 text-gray-800',
    created: 'bg-blue-100 text-blue-800',
    error: 'bg-red-100 text-red-800'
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
            <h3 className="font-semibold text-gray-900">{container.name}</h3>
            <span className={`px-2 py-1 text-xs rounded ${statusColors[container.status] || statusColors.stopped}`}>
              {container.status || 'stopped'}
            </span>
          </div>
          <div className="text-xs text-gray-500 space-y-1">
            <div>ID: {container.id.substring(0, 12)}...</div>
            {container.pid && <div>PID: {container.pid}</div>}
            {container.resourceLimits && (
              <>
                <div>CPU: {container.resourceLimits.cpuPercent}%</div>
                <div>Memory: {container.resourceLimits.memoryMB}MB</div>
              </>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1 ml-4" onClick={(e) => e.stopPropagation()}>
          {container.status === 'running' ? (
            <>
              <button
                onClick={onStop}
                className="px-2 py-1 text-xs bg-red-500 text-white rounded hover:bg-red-600 transition"
                title="Stop"
              >
                ⏹
              </button>
              <button
                onClick={onRestart}
                className="px-2 py-1 text-xs bg-orange-500 text-white rounded hover:bg-orange-600 transition"
                title="Restart"
              >
                🔄
              </button>
            </>
          ) : (
            <button
              onClick={onStart}
              className="px-2 py-1 text-xs bg-green-500 text-white rounded hover:bg-green-600 transition"
              title="Start"
            >
              ▶
            </button>
          )}
          <button
            onClick={onDelete}
            className="px-2 py-1 text-xs bg-gray-500 text-white rounded hover:bg-gray-600 transition"
            title="Delete"
          >
            🗑
          </button>
        </div>
      </div>
    </div>
  );
}

// Container Details Component
function ContainerDetails({ containerId, onClose }) {
  const { data: containerData, isLoading } = useQuery({
    queryKey: ['container', containerId],
    queryFn: () => apiClient.getContainer(containerId),
    refetchInterval: 2000
  });

  const { data: logsData } = useQuery({
    queryKey: ['container-logs', containerId],
    queryFn: () => apiClient.getContainerLogs(containerId),
    refetchInterval: 3000,
    enabled: containerData?.container?.status === 'running'
  });

  const { data: statsData } = useQuery({
    queryKey: ['container-stats', containerId],
    queryFn: () => apiClient.getContainerStats(containerId),
    refetchInterval: 2000,
    enabled: containerData?.container?.status === 'running'
  });

  if (isLoading) {
    return (
      <div className="bg-white rounded-lg shadow p-6">
        <div className="text-gray-500">Loading container details...</div>
      </div>
    );
  }

  const container = containerData?.container;
  const logs = logsData?.logs || [];
  const stats = statsData?.stats;

  if (!container) {
    return (
      <div className="bg-white rounded-lg shadow p-6">
        <div className="text-red-600">Container not found</div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Container Info */}
      <div className="bg-white rounded-lg shadow p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-semibold text-gray-800">Container Details</h2>
          <button
            onClick={onClose}
            className="text-gray-600 hover:text-gray-800"
          >
            ✕
          </button>
        </div>

        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <div className="text-sm font-medium text-gray-700">Name</div>
              <div className="text-gray-900">{container.name}</div>
            </div>
            <div>
              <div className="text-sm font-medium text-gray-700">Status</div>
              <div className="text-gray-900">
                <span className={`px-2 py-1 text-xs rounded ${
                  container.status === 'running' ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-800'
                }`}>
                  {container.status}
                </span>
              </div>
            </div>
            <div>
              <div className="text-sm font-medium text-gray-700">ID</div>
              <div className="text-gray-900 font-mono text-sm">{container.id}</div>
            </div>
            {container.pid && (
              <div>
                <div className="text-sm font-medium text-gray-700">PID</div>
                <div className="text-gray-900">{container.pid}</div>
              </div>
            )}
          </div>

          {container.image && (
            <div>
              <div className="text-sm font-medium text-gray-700">Image/Script</div>
              <div className="text-gray-900 font-mono text-sm">{container.image}</div>
            </div>
          )}

          {container.command && (
            <div>
              <div className="text-sm font-medium text-gray-700">Command</div>
              <div className="text-gray-900 font-mono text-sm">{container.command}</div>
            </div>
          )}

          {container.resourceLimits && (
            <div>
              <div className="text-sm font-medium text-gray-700 mb-2">Resource Limits</div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <div className="text-xs text-gray-600">CPU</div>
                  <div className="text-gray-900">{container.resourceLimits.cpuPercent}%</div>
                </div>
                <div>
                  <div className="text-xs text-gray-600">Memory</div>
                  <div className="text-gray-900">{container.resourceLimits.memoryMB}MB</div>
                </div>
              </div>
            </div>
          )}

          {stats && (
            <div>
              <div className="text-sm font-medium text-gray-700 mb-2">Statistics</div>
              <div className="grid grid-cols-2 gap-4 text-sm">
                {stats.uptime !== null && (
                  <div>
                    <div className="text-xs text-gray-600">Uptime</div>
                    <div className="text-gray-900">{stats.uptime}s</div>
                  </div>
                )}
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-4 text-sm">
            <div>
              <div className="text-gray-700">Created</div>
              <div className="text-gray-900">
                {new Date(container.createdAt).toLocaleString()}
              </div>
            </div>
            {container.startedAt && (
              <div>
                <div className="text-gray-700">Started</div>
                <div className="text-gray-900">
                  {new Date(container.startedAt).toLocaleString()}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Container Logs */}
      {container.status === 'running' && (
        <div className="bg-white rounded-lg shadow p-6">
          <h3 className="text-lg font-semibold text-gray-800 mb-4">Logs</h3>
          <div className="bg-gray-900 text-green-400 font-mono text-sm p-4 rounded-lg h-64 overflow-y-auto">
            {logs.length === 0 ? (
              <div className="text-gray-500">No logs yet...</div>
            ) : (
              logs.map((log, index) => (
                <div key={index} className="mb-1">
                  <span className="text-gray-500">
                    [{log.timestamp ? new Date(log.timestamp).toLocaleTimeString() : 'now'}]
                  </span>{' '}
                  <span className={log.type === 'stderr' ? 'text-red-400' : 'text-green-400'}>
                    {log.message}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

