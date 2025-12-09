import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../api/client';

export default function Automations() {
  const [selectedAutomation, setSelectedAutomation] = useState(null);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const queryClient = useQueryClient();

  // Fetch automations
  const { data: automationsData, isLoading } = useQuery({
    queryKey: ['automations'],
    queryFn: () => apiClient.getAutomations(),
    refetchInterval: 5000
  });

  // Create automation mutation
  const createMutation = useMutation({
    mutationFn: (data) => apiClient.createAutomation(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['automations'] });
      setShowCreateForm(false);
    }
  });

  // Update automation mutation
  const updateMutation = useMutation({
    mutationFn: ({ id, data }) => apiClient.updateAutomation(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['automations'] });
      queryClient.invalidateQueries({ queryKey: ['automation', selectedAutomation] });
    }
  });

  // Run automation mutation
  const runMutation = useMutation({
    mutationFn: ({ id, params }) => apiClient.runAutomation(id, params),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['automation', selectedAutomation] });
    }
  });

  // Enable/disable mutations
  const enableMutation = useMutation({
    mutationFn: (id) => apiClient.enableAutomation(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['automations'] });
    }
  });

  const disableMutation = useMutation({
    mutationFn: (id) => apiClient.disableAutomation(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['automations'] });
    }
  });

  // Delete mutation
  const deleteMutation = useMutation({
    mutationFn: (id) => apiClient.deleteAutomation(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['automations'] });
      setSelectedAutomation(null);
    }
  });

  const automations = automationsData?.automations || [];

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-gray-500">Loading automations...</div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold text-gray-800">Automation Engine</h1>
        <button
          onClick={() => setShowCreateForm(true)}
          className="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition"
        >
          + Create Automation
        </button>
      </div>

      {/* Create Automation Form */}
      {showCreateForm && (
        <CreateAutomationForm
          onSubmit={(data) => createMutation.mutate(data)}
          onCancel={() => setShowCreateForm(false)}
          isLoading={createMutation.isPending}
        />
      )}

      {/* Automations List and Editor */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Automation List */}
        <div className="lg:col-span-1">
          <div className="bg-white rounded-lg shadow">
            <div className="p-4 border-b border-gray-200">
              <h2 className="text-lg font-semibold text-gray-800">
                Automations ({automations.length})
              </h2>
            </div>
            <div className="divide-y divide-gray-200 max-h-96 overflow-y-auto">
              {automations.length === 0 ? (
                <div className="p-6 text-center text-gray-500">
                  No automations found. Create your first automation to get started.
                </div>
              ) : (
                automations.map((automation) => (
                  <AutomationItem
                    key={automation.id}
                    automation={automation}
                    isSelected={selectedAutomation === automation.id}
                    onSelect={() => setSelectedAutomation(automation.id)}
                    onEnable={() => enableMutation.mutate(automation.id)}
                    onDisable={() => disableMutation.mutate(automation.id)}
                    onDelete={() => {
                      if (confirm(`Are you sure you want to delete automation "${automation.name}"?`)) {
                        deleteMutation.mutate(automation.id);
                      }
                    }}
                  />
                ))
              )}
            </div>
          </div>
        </div>

        {/* Automation Editor */}
        <div className="lg:col-span-2">
          {selectedAutomation ? (
            <AutomationEditor
              automationId={selectedAutomation}
              onSave={(data) => updateMutation.mutate({ id: selectedAutomation, data })}
              onRun={(params) => runMutation.mutate({ id: selectedAutomation, params })}
              runResult={runMutation.data}
              isRunning={runMutation.isPending}
              isSaving={updateMutation.isPending}
            />
          ) : (
            <div className="bg-white rounded-lg shadow p-6">
              <div className="text-center text-gray-500 py-12">
                Select an automation to edit
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// Create Automation Form Component
function CreateAutomationForm({ onSubmit, onCancel, isLoading }) {
  const [formData, setFormData] = useState({
    id: '',
    name: '',
    description: '',
    code: '// Your automation script\nlog("Hello from automation!");\n',
    schedule: '',
    enabled: false
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    onSubmit(formData);
    setFormData({
      id: '',
      name: '',
      description: '',
      code: '// Your automation script\nlog("Hello from automation!");\n',
      schedule: '',
      enabled: false
    });
  };

  return (
    <div className="bg-white rounded-lg shadow p-6">
      <h2 className="text-xl font-semibold text-gray-800 mb-4">Create Automation</h2>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label htmlFor="automation-id" className="block text-sm font-medium text-gray-700 mb-1">
              ID *
            </label>
            <input
              id="automation-id"
              name="automation-id"
              type="text"
              value={formData.id}
              onChange={(e) => setFormData({ ...formData, id: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="my-automation"
              required
            />
          </div>
          <div>
            <label htmlFor="automation-name" className="block text-sm font-medium text-gray-700 mb-1">
              Name *
            </label>
            <input
              id="automation-name"
              name="automation-name"
              type="text"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="My Automation"
              required
            />
          </div>
        </div>

        <div>
          <label htmlFor="automation-description" className="block text-sm font-medium text-gray-700 mb-1">
            Description
          </label>
          <input
            id="automation-description"
            name="automation-description"
            type="text"
            value={formData.description}
            onChange={(e) => setFormData({ ...formData, description: e.target.value })}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            placeholder="Automation description"
          />
        </div>

        <div>
          <label htmlFor="automation-schedule" className="block text-sm font-medium text-gray-700 mb-1">
            Schedule (e.g., "5m", "1h", "*/5 * * * *")
          </label>
          <input
            id="automation-schedule"
            name="automation-schedule"
            type="text"
            value={formData.schedule}
            onChange={(e) => setFormData({ ...formData, schedule: e.target.value })}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            placeholder="5m"
          />
          <p className="text-xs text-gray-500 mt-1">
            Examples: "5m" (every 5 minutes), "1h" (every hour), "*/5 * * * *" (cron format)
          </p>
        </div>

        <div>
          <label htmlFor="automation-code" className="block text-sm font-medium text-gray-700 mb-1">
            Code *
          </label>
          <textarea
            id="automation-code"
            name="automation-code"
            value={formData.code}
            onChange={(e) => setFormData({ ...formData, code: e.target.value })}
            className="w-full h-64 px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono text-sm"
            required
          />
        </div>

        <div className="flex items-center gap-3">
          <label className="flex items-center">
            <input
              type="checkbox"
              checked={formData.enabled}
              onChange={(e) => setFormData({ ...formData, enabled: e.target.checked })}
              className="mr-2"
            />
            <span className="text-sm text-gray-700">Enable automation</span>
          </label>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="submit"
            disabled={isLoading}
            className="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition disabled:opacity-50"
          >
            {isLoading ? 'Creating...' : 'Create Automation'}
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

// Automation Item Component
function AutomationItem({ automation, isSelected, onSelect, onEnable, onDisable, onDelete }) {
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
            <h3 className="font-semibold text-gray-900">{automation.name}</h3>
            <span className={`px-2 py-1 text-xs rounded ${
              automation.enabled ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-800'
            }`}>
              {automation.enabled ? 'enabled' : 'disabled'}
            </span>
          </div>
          {automation.description && (
            <p className="text-xs text-gray-600 mb-2">{automation.description}</p>
          )}
          {automation.schedule && (
            <div className="text-xs text-gray-500">
              Schedule: {automation.schedule}
            </div>
          )}
        </div>

        <div className="flex items-center gap-1 ml-4" onClick={(e) => e.stopPropagation()}>
          {automation.enabled ? (
            <button
              onClick={onDisable}
              className="px-2 py-1 text-xs bg-yellow-500 text-white rounded hover:bg-yellow-600 transition"
              title="Disable"
            >
              ⏸
            </button>
          ) : (
            <button
              onClick={onEnable}
              className="px-2 py-1 text-xs bg-green-500 text-white rounded hover:bg-green-600 transition"
              title="Enable"
            >
              ▶
            </button>
          )}
          <button
            onClick={onDelete}
            className="px-2 py-1 text-xs bg-red-500 text-white rounded hover:bg-red-600 transition"
            title="Delete"
          >
            🗑
          </button>
        </div>
      </div>
    </div>
  );
}

// Automation Editor Component
function AutomationEditor({ automationId, onSave, onRun, runResult, isRunning, isSaving }) {
  const { data: automationData, isLoading } = useQuery({
    queryKey: ['automation', automationId],
    queryFn: () => apiClient.getAutomation(automationId),
    refetchInterval: 5000
  });

  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [schedule, setSchedule] = useState('');
  const [enabled, setEnabled] = useState(false);
  const [params, setParams] = useState('{}');

  // Update local state when data loads
  if (automationData?.automation && code === '') {
    const automation = automationData.automation;
    setCode(automation.code || '');
    setName(automation.name || '');
    setDescription(automation.description || '');
    setSchedule(automation.schedule || '');
    setEnabled(automation.enabled || false);
  }

  const handleSave = () => {
    onSave({
      name,
      description,
      code,
      schedule,
      enabled
    });
  };

  const handleRun = () => {
    try {
      const parsedParams = JSON.parse(params || '{}');
      onRun(parsedParams);
    } catch (err) {
      alert('Invalid JSON parameters');
    }
  };

  if (isLoading) {
    return (
      <div className="bg-white rounded-lg shadow p-6">
        <div className="text-gray-500">Loading automation...</div>
      </div>
    );
  }

  const automation = automationData?.automation;
  if (!automation) {
    return (
      <div className="bg-white rounded-lg shadow p-6">
        <div className="text-red-600">Automation not found</div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Automation Info */}
      <div className="bg-white rounded-lg shadow p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-semibold text-gray-800">Edit Automation</h2>
          <div className="flex items-center gap-2">
            <button
              onClick={handleRun}
              disabled={isRunning}
              className="px-4 py-2 bg-green-500 text-white rounded-lg hover:bg-green-600 transition disabled:opacity-50"
            >
              {isRunning ? 'Running...' : '▶ Run'}
            </button>
            <button
              onClick={handleSave}
              disabled={isSaving}
              className="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition disabled:opacity-50"
            >
              {isSaving ? 'Saving...' : '💾 Save'}
            </button>
          </div>
        </div>

        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Schedule</label>
              <input
                type="text"
                value={schedule}
                onChange={(e) => setSchedule(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                placeholder="5m"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg"
            />
          </div>

          <div className="flex items-center">
            <label className="flex items-center">
              <input
                type="checkbox"
                checked={enabled}
                onChange={(e) => setEnabled(e.target.checked)}
                className="mr-2"
              />
              <span className="text-sm text-gray-700">Enabled</span>
            </label>
          </div>
        </div>
      </div>

      {/* Code Editor */}
      <div className="bg-white rounded-lg shadow p-6">
        <h3 className="text-lg font-semibold text-gray-800 mb-4">Script Code</h3>
        <textarea
          value={code}
          onChange={(e) => setCode(e.target.value)}
          className="w-full h-96 px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono text-sm"
          placeholder="// Your automation script"
        />
        <div className="mt-4 text-xs text-gray-500">
          <p>Available APIs:</p>
          <ul className="list-disc list-inside mt-1 space-y-1">
            <li><code>kv.get(key)</code>, <code>kv.put(key, value)</code>, <code>kv.delete(key)</code>, <code>kv.list(prefix)</code></li>
            <li><code>queue.push(queueName, message)</code>, <code>queue.pop(queueName)</code></li>
            <li><code>executeFunction(functionId, params)</code></li>
            <li><code>callService(serviceName, method, params)</code></li>
            <li><code>log(...args)</code> - Log messages</li>
          </ul>
        </div>
      </div>

      {/* Run Parameters */}
      <div className="bg-white rounded-lg shadow p-6">
        <h3 className="text-lg font-semibold text-gray-800 mb-4">Run Parameters (JSON)</h3>
        <textarea
          value={params}
          onChange={(e) => setParams(e.target.value)}
          className="w-full h-24 px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono text-sm"
          placeholder='{"key": "value"}'
        />
      </div>

      {/* Run Result */}
      {runResult && (
        <div className="bg-white rounded-lg shadow p-6">
          <h3 className="text-lg font-semibold text-gray-800 mb-4">Execution Result</h3>
          {runResult.success ? (
            <div className="space-y-2">
              {runResult.result.stdout && (
                <div>
                  <div className="text-sm font-medium text-gray-700 mb-1">Output:</div>
                  <pre className="bg-gray-900 text-green-400 p-4 rounded-lg font-mono text-sm overflow-x-auto">
                    {runResult.result.stdout}
                  </pre>
                </div>
              )}
              {runResult.result.stderr && (
                <div>
                  <div className="text-sm font-medium text-gray-700 mb-1">Errors:</div>
                  <pre className="bg-gray-900 text-red-400 p-4 rounded-lg font-mono text-sm overflow-x-auto">
                    {runResult.result.stderr}
                  </pre>
                </div>
              )}
            </div>
          ) : (
            <div className="bg-red-50 border border-red-200 rounded-lg p-4">
              <div className="text-red-800 font-medium">Execution Failed</div>
              <div className="text-red-600 text-sm mt-1">{runResult.error || runResult.result?.error}</div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

