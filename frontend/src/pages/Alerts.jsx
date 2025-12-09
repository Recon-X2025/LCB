import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../api/client';

export default function Alerts() {
  const queryClient = useQueryClient();
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [editingRule, setEditingRule] = useState(null);

  // Fetch alert rules
  const { data: rulesData, isLoading: isLoadingRules } = useQuery({
    queryKey: ['alert-rules'],
    queryFn: () => apiClient.getAlertRules(),
    refetchInterval: 5000
  });

  // Fetch active alerts
  const { data: alertsData, isLoading: isLoadingAlerts } = useQuery({
    queryKey: ['active-alerts'],
    queryFn: () => apiClient.getActiveAlerts(),
    refetchInterval: 3000
  });

  // Create rule mutation
  const createRuleMutation = useMutation({
    mutationFn: (rule) => apiClient.createAlertRule(rule),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['alert-rules'] });
      setShowCreateForm(false);
    }
  });

  // Update rule mutation
  const updateRuleMutation = useMutation({
    mutationFn: ({ id, updates }) => apiClient.updateAlertRule(id, updates),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['alert-rules'] });
      setEditingRule(null);
    }
  });

  // Delete rule mutation
  const deleteRuleMutation = useMutation({
    mutationFn: (id) => apiClient.deleteAlertRule(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['alert-rules'] });
    }
  });

  // Test rule mutation
  const testRuleMutation = useMutation({
    mutationFn: (id) => apiClient.testAlertRule(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['active-alerts'] });
      alert('Alert triggered successfully!');
    }
  });

  const rules = rulesData?.rules || [];
  const activeAlerts = alertsData?.alerts || [];

  if (isLoadingRules || isLoadingAlerts) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-gray-500">Loading alerts...</div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold text-gray-800">Alerts & Monitoring</h1>
        <button
          onClick={() => setShowCreateForm(true)}
          className="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition"
        >
          + Create Alert Rule
        </button>
      </div>

      {/* Active Alerts */}
      <div className="bg-white rounded-lg shadow">
        <div className="p-6 border-b border-gray-200">
          <h2 className="text-xl font-semibold text-gray-800">
            Active Alerts ({activeAlerts.length})
          </h2>
        </div>
        <div className="p-6">
          {activeAlerts.length === 0 ? (
            <div className="text-gray-500 text-center py-8">No active alerts</div>
          ) : (
            <div className="space-y-3">
              {activeAlerts.map((alert) => (
                <div
                  key={alert.ruleId}
                  className={`p-4 border-l-4 rounded ${
                    alert.severity === 'critical' ? 'bg-red-50 border-red-500' :
                    alert.severity === 'error' ? 'bg-orange-50 border-orange-500' :
                    alert.severity === 'warning' ? 'bg-yellow-50 border-yellow-500' :
                    'bg-blue-50 border-blue-500'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex-1">
                      <h3 className="font-semibold text-gray-800">{alert.ruleName}</h3>
                      <p className="text-sm text-gray-600 mt-1">{alert.message}</p>
                      <p className="text-xs text-gray-500 mt-2">
                        Triggered {new Date(alert.triggeredAt).toLocaleString()} • Count: {alert.count}
                      </p>
                    </div>
                    <span className={`px-3 py-1 rounded text-sm font-medium ml-4 ${
                      alert.severity === 'critical' ? 'bg-red-100 text-red-800' :
                      alert.severity === 'error' ? 'bg-orange-100 text-orange-800' :
                      alert.severity === 'warning' ? 'bg-yellow-100 text-yellow-800' :
                      'bg-blue-100 text-blue-800'
                    }`}>
                      {alert.severity.toUpperCase()}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Alert Rules */}
      <div className="bg-white rounded-lg shadow">
        <div className="p-6 border-b border-gray-200">
          <h2 className="text-xl font-semibold text-gray-800">
            Alert Rules ({rules.length})
          </h2>
        </div>
        <div className="p-6">
          {rules.length === 0 ? (
            <div className="text-gray-500 text-center py-8">No alert rules. Create one to get started.</div>
          ) : (
            <div className="space-y-4">
              {rules.map((rule) => (
                <div
                  key={rule.id}
                  className={`p-4 border rounded-lg ${
                    rule.enabled ? 'bg-gray-50' : 'bg-gray-100 opacity-60'
                  }`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-3">
                      <h3 className="font-semibold text-gray-800">{rule.name}</h3>
                      <span className={`px-2 py-1 rounded text-xs font-medium ${
                        rule.enabled ? 'bg-green-100 text-green-800' : 'bg-gray-200 text-gray-600'
                      }`}>
                        {rule.enabled ? 'Enabled' : 'Disabled'}
                      </span>
                      <span className={`px-2 py-1 rounded text-xs font-medium ${
                        rule.severity === 'critical' ? 'bg-red-100 text-red-800' :
                        rule.severity === 'error' ? 'bg-orange-100 text-orange-800' :
                        rule.severity === 'warning' ? 'bg-yellow-100 text-yellow-800' :
                        'bg-blue-100 text-blue-800'
                      }`}>
                        {rule.severity}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => testRuleMutation.mutate(rule.id)}
                        disabled={testRuleMutation.isPending}
                        className="px-3 py-1 text-sm bg-blue-500 text-white rounded hover:bg-blue-600 disabled:opacity-50"
                      >
                        Test
                      </button>
                      <button
                        onClick={() => setEditingRule(rule)}
                        className="px-3 py-1 text-sm bg-gray-500 text-white rounded hover:bg-gray-600"
                      >
                        Edit
                      </button>
                      <button
                        onClick={() => {
                          if (confirm(`Delete alert rule "${rule.name}"?`)) {
                            deleteRuleMutation.mutate(rule.id);
                          }
                        }}
                        disabled={deleteRuleMutation.isPending}
                        className="px-3 py-1 text-sm bg-red-500 text-white rounded hover:bg-red-600 disabled:opacity-50"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                  {rule.description && (
                    <p className="text-sm text-gray-600 mb-2">{rule.description}</p>
                  )}
                  <div className="text-xs text-gray-500 space-y-1">
                    <p><strong>Condition:</strong> {rule.condition.metric} {rule.condition.operator} {rule.condition.threshold}</p>
                    <p><strong>Window:</strong> {rule.window} seconds</p>
                    <p><strong>Action:</strong> {rule.action.type}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Create/Edit Form */}
      {(showCreateForm || editingRule) && (
        <AlertRuleForm
          rule={editingRule}
          onSubmit={(ruleData) => {
            if (editingRule) {
              updateRuleMutation.mutate({ id: editingRule.id, updates: ruleData });
            } else {
              createRuleMutation.mutate(ruleData);
            }
          }}
          onCancel={() => {
            setShowCreateForm(false);
            setEditingRule(null);
          }}
          isLoading={createRuleMutation.isPending || updateRuleMutation.isPending}
        />
      )}
    </div>
  );
}

// Alert Rule Form Component
function AlertRuleForm({ rule, onSubmit, onCancel, isLoading }) {
  const [formData, setFormData] = useState({
    name: rule?.name || '',
    description: rule?.description || '',
    condition: {
      metric: rule?.condition?.metric || 'system.cpu',
      operator: rule?.condition?.operator || 'gt',
      threshold: rule?.condition?.threshold || 80,
      metricPath: rule?.condition?.metricPath || ''
    },
    window: rule?.window || 60,
    severity: rule?.severity || 'warning',
    action: {
      type: rule?.action?.type || 'log'
    },
    enabled: rule?.enabled !== false
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    onSubmit(formData);
    setFormData({
      name: '',
      description: '',
      condition: { metric: 'system.cpu', operator: 'gt', threshold: 80, metricPath: '' },
      window: 60,
      severity: 'warning',
      action: { type: 'log' },
      enabled: true
    });
  };

  return (
    <div className="bg-white rounded-lg shadow p-6">
      <h2 className="text-xl font-semibold text-gray-800 mb-4">
        {rule ? 'Edit Alert Rule' : 'Create Alert Rule'}
      </h2>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Name *</label>
          <input
            type="text"
            value={formData.name}
            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            required
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
          <input
            type="text"
            value={formData.description}
            onChange={(e) => setFormData({ ...formData, description: e.target.value })}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Metric *</label>
            <select
              value={formData.condition.metric}
              onChange={(e) => setFormData({
                ...formData,
                condition: { ...formData.condition, metric: e.target.value }
              })}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              required
            >
              <option value="system.cpu">System CPU</option>
              <option value="system.memory">System Memory</option>
              <option value="queue.depth">Queue Depth</option>
              <option value="function.execution_time">Function Execution Time</option>
              <option value="service.errors">Service Errors</option>
              <option value="custom">Custom Metric</option>
            </select>
          </div>

          <div>
            <label htmlFor="alert-operator" className="block text-sm font-medium text-gray-700 mb-1">Operator *</label>
            <select
              id="alert-operator"
              name="alert-operator"
              value={formData.condition.operator}
              onChange={(e) => setFormData({
                ...formData,
                condition: { ...formData.condition, operator: e.target.value }
              })}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              required
            >
              <option value="gt">Greater Than (&gt;)</option>
              <option value="gte">Greater Than or Equal (&gt;=)</option>
              <option value="lt">Less Than (&lt;)</option>
              <option value="lte">Less Than or Equal (&lt;=)</option>
              <option value="eq">Equal (==)</option>
              <option value="ne">Not Equal (!=)</option>
            </select>
          </div>

          <div>
            <label htmlFor="alert-threshold" className="block text-sm font-medium text-gray-700 mb-1">Threshold *</label>
            <input
              id="alert-threshold"
              name="alert-threshold"
              type="number"
              value={formData.condition.threshold}
              onChange={(e) => setFormData({
                ...formData,
                condition: { ...formData.condition, threshold: parseFloat(e.target.value) }
              })}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              required
            />
          </div>

          <div>
            <label htmlFor="alert-metric-path" className="block text-sm font-medium text-gray-700 mb-1">Metric Path (optional)</label>
            <input
              id="alert-metric-path"
              name="alert-metric-path"
              type="text"
              value={formData.condition.metricPath}
              onChange={(e) => setFormData({
                ...formData,
                condition: { ...formData.condition, metricPath: e.target.value }
              })}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="e.g., queue-name, function-id"
            />
          </div>

          <div>
            <label htmlFor="alert-window" className="block text-sm font-medium text-gray-700 mb-1">Window (seconds) *</label>
            <input
              id="alert-window"
              name="alert-window"
              type="number"
              value={formData.window}
              onChange={(e) => setFormData({ ...formData, window: parseInt(e.target.value) })}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              required
              min="1"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Severity *</label>
            <select
              value={formData.severity}
              onChange={(e) => setFormData({ ...formData, severity: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              required
            >
              <option value="info">Info</option>
              <option value="warning">Warning</option>
              <option value="error">Error</option>
              <option value="critical">Critical</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Action *</label>
            <select
              value={formData.action.type}
              onChange={(e) => setFormData({
                ...formData,
                action: { type: e.target.value }
              })}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              required
            >
              <option value="log">Log</option>
              <option value="audit">Audit Log</option>
              <option value="notification">Notification</option>
            </select>
          </div>
        </div>

        <div className="flex items-center">
          <input
            type="checkbox"
            id="enabled"
            checked={formData.enabled}
            onChange={(e) => setFormData({ ...formData, enabled: e.target.checked })}
            className="mr-2"
          />
          <label htmlFor="enabled" className="text-sm text-gray-700">Enabled</label>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="submit"
            disabled={isLoading}
            className="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition disabled:opacity-50"
          >
            {isLoading ? 'Saving...' : rule ? 'Update Rule' : 'Create Rule'}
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

