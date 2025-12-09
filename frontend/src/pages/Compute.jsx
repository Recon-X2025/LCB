import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';

export default function Compute() {
  const queryClient = useQueryClient();
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [formData, setFormData] = useState({
    id: '',
    language: 'javascript',
    code: '',
    triggers: [],
    resourceLimits: {
      cpuPercent: 50,
      memoryMB: 128
    },
    filesystemRestrictions: []
  });

  // Fetch functions
  const { data: functionsData, isLoading } = useQuery({
    queryKey: ['compute-functions'],
    queryFn: () => fetch('/api/compute/functions', { credentials: 'include' }).then(res => res.json()),
    refetchInterval: 5000
  });

  // Fetch triggers
  const { data: triggersData } = useQuery({
    queryKey: ['compute-triggers'],
    queryFn: () => fetch('/api/compute/triggers', { credentials: 'include' }).then(res => res.json()),
    refetchInterval: 5000
  });

  const createFunctionMutation = useMutation({
    mutationFn: (functionData) => {
      return fetch('/api/compute/functions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(functionData)
      }).then(res => res.json());
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['compute-functions'] });
      queryClient.invalidateQueries({ queryKey: ['compute-triggers'] });
      setShowCreateForm(false);
      setFormData({
        id: '',
        language: 'javascript',
        code: '',
        triggers: [],
        resourceLimits: { cpuPercent: 50, memoryMB: 128 },
        filesystemRestrictions: []
      });
    }
  });

  const executeFunctionMutation = useMutation({
    mutationFn: ({ functionId, params }) => {
      return fetch(`/api/compute/functions/${functionId}/execute`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ params })
      }).then(res => res.json());
    }
  });

  const handleCreateFunction = (e) => {
    e.preventDefault();
    createFunctionMutation.mutate(formData);
  };

  const handleAddTrigger = () => {
    setFormData({
      ...formData,
      triggers: [...formData.triggers, { type: 'http', path: '', method: 'POST' }]
    });
  };

  const handleTriggerChange = (index, field, value) => {
    const triggers = [...formData.triggers];
    triggers[index] = { ...triggers[index], [field]: value };
    setFormData({ ...formData, triggers });
  };

  const functions = functionsData?.functions || [];
  const triggers = triggersData?.triggers || {};

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-gray-500">Loading functions...</div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold text-gray-800">Compute Runtime</h1>
        <button
          onClick={() => setShowCreateForm(!showCreateForm)}
          className="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition"
        >
          {showCreateForm ? 'Cancel' : 'Create Function'}
        </button>
      </div>

      {/* Create Function Form */}
      {showCreateForm && (
        <div className="bg-white rounded-lg shadow p-6">
          <h2 className="text-xl font-semibold text-gray-800 mb-4">Create Function</h2>
          <form onSubmit={handleCreateFunction} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Function ID
              </label>
              <input
                type="text"
                required
                value={formData.id}
                onChange={(e) => setFormData({ ...formData, id: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="my-function"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Language
              </label>
              <select
                value={formData.language}
                onChange={(e) => setFormData({ ...formData, language: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="javascript">JavaScript</option>
                <option value="python">Python</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Code
              </label>
              <textarea
                required
                value={formData.code}
                onChange={(e) => setFormData({ ...formData, code: e.target.value })}
                rows={10}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono text-sm"
                placeholder={formData.language === 'python' ? '# Python function\nresult = params' : '// JavaScript function\nreturn params;'}
              />
            </div>

            {/* Resource Limits */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  CPU Limit (%)
                </label>
                <input
                  type="number"
                  min="1"
                  max="100"
                  value={formData.resourceLimits.cpuPercent}
                  onChange={(e) => setFormData({
                    ...formData,
                    resourceLimits: { ...formData.resourceLimits, cpuPercent: parseInt(e.target.value) }
                  })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Memory Limit (MB)
                </label>
                <input
                  type="number"
                  min="64"
                  value={formData.resourceLimits.memoryMB}
                  onChange={(e) => setFormData({
                    ...formData,
                    resourceLimits: { ...formData.resourceLimits, memoryMB: parseInt(e.target.value) }
                  })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            {/* Triggers */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="block text-sm font-medium text-gray-700">
                  Triggers
                </label>
                <button
                  type="button"
                  onClick={handleAddTrigger}
                  className="text-sm text-blue-600 hover:text-blue-800"
                >
                  + Add Trigger
                </button>
              </div>
              {formData.triggers.map((trigger, index) => (
                <div key={index} className="mb-2 p-3 bg-gray-50 rounded-lg">
                  <select
                    value={trigger.type}
                    onChange={(e) => handleTriggerChange(index, 'type', e.target.value)}
                    className="w-full mb-2 px-3 py-2 border border-gray-300 rounded-lg"
                  >
                    <option value="http">HTTP</option>
                    <option value="queue">Queue</option>
                    <option value="cron">Cron</option>
                    <option value="kv-watch">KV Watch</option>
                  </select>
                  {trigger.type === 'http' && (
                    <>
                      <input
                        type="text"
                        placeholder="/api/my-endpoint"
                        value={trigger.path}
                        onChange={(e) => handleTriggerChange(index, 'path', e.target.value)}
                        className="w-full mb-2 px-3 py-2 border border-gray-300 rounded-lg"
                      />
                      <select
                        value={trigger.method}
                        onChange={(e) => handleTriggerChange(index, 'method', e.target.value)}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                      >
                        <option value="GET">GET</option>
                        <option value="POST">POST</option>
                        <option value="PUT">PUT</option>
                        <option value="DELETE">DELETE</option>
                      </select>
                    </>
                  )}
                  {trigger.type === 'queue' && (
                    <input
                      type="text"
                      placeholder="queue-name"
                      value={trigger.queueName}
                      onChange={(e) => handleTriggerChange(index, 'queueName', e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                    />
                  )}
                  {trigger.type === 'cron' && (
                    <input
                      type="text"
                      placeholder="0 * * * *"
                      value={trigger.schedule}
                      onChange={(e) => handleTriggerChange(index, 'schedule', e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                    />
                  )}
                  {trigger.type === 'kv-watch' && (
                    <input
                      type="text"
                      placeholder="key-pattern*"
                      value={trigger.keyPattern}
                      onChange={(e) => handleTriggerChange(index, 'keyPattern', e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                    />
                  )}
                </div>
              ))}
            </div>

            <button
              type="submit"
              disabled={createFunctionMutation.isPending}
              className="w-full px-4 py-2 bg-green-500 text-white rounded-lg hover:bg-green-600 transition disabled:opacity-50"
            >
              {createFunctionMutation.isPending ? 'Creating...' : 'Create Function'}
            </button>
          </form>
        </div>
      )}

      {/* Functions List */}
      <div className="bg-white rounded-lg shadow">
        <div className="p-6 border-b border-gray-200">
          <h2 className="text-xl font-semibold text-gray-800">Functions</h2>
        </div>
        <div className="p-6">
          {functions.length === 0 ? (
            <div className="text-gray-500 text-center py-8">No functions created yet</div>
          ) : (
            <div className="space-y-4">
              {functions.map((func) => (
                <div key={func.id} className="border border-gray-200 rounded-lg p-4">
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <div className="flex items-center gap-3 mb-2">
                        <h3 className="text-lg font-semibold text-gray-800">{func.id}</h3>
                        <span className="px-2 py-1 bg-blue-100 text-blue-800 rounded text-xs">
                          {func.language}
                        </span>
                        <span className="px-2 py-1 bg-gray-100 text-gray-800 rounded text-xs">
                          CPU: {func.resourceLimits.cpuPercent}%
                        </span>
                        <span className="px-2 py-1 bg-gray-100 text-gray-800 rounded text-xs">
                          Memory: {func.resourceLimits.memoryMB}MB
                        </span>
                      </div>
                      {func.triggers && func.triggers.length > 0 && (
                        <div className="flex flex-wrap gap-2 mt-2">
                          {func.triggers.map((trigger, idx) => (
                            <span key={idx} className="px-2 py-1 bg-purple-100 text-purple-800 rounded text-xs">
                              {trigger.type}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                    <button
                      onClick={() => executeFunctionMutation.mutate({ functionId: func.id, params: {} })}
                      disabled={executeFunctionMutation.isPending}
                      className="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition disabled:opacity-50"
                    >
                      Execute
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Triggers List */}
      {triggers && Object.keys(triggers).length > 0 && (
        <div className="bg-white rounded-lg shadow p-6">
          <h2 className="text-xl font-semibold text-gray-800 mb-4">Active Triggers</h2>
          <div className="space-y-4">
            {triggers.http && triggers.http.length > 0 && (
              <div>
                <h3 className="font-semibold text-gray-700 mb-2">HTTP Triggers</h3>
                {triggers.http.map((trigger, idx) => (
                  <div key={idx} className="text-sm text-gray-600">
                    {trigger.method} {trigger.path} → {trigger.functionId}
                  </div>
                ))}
              </div>
            )}
            {triggers.queue && triggers.queue.length > 0 && (
              <div>
                <h3 className="font-semibold text-gray-700 mb-2">Queue Triggers</h3>
                {triggers.queue.map((trigger, idx) => (
                  <div key={idx} className="text-sm text-gray-600">
                    {trigger.queueName} → {trigger.functionId}
                  </div>
                ))}
              </div>
            )}
            {triggers.cron && triggers.cron.length > 0 && (
              <div>
                <h3 className="font-semibold text-gray-700 mb-2">Cron Triggers</h3>
                {triggers.cron.map((trigger, idx) => (
                  <div key={idx} className="text-sm text-gray-600">
                    {trigger.schedule} → {trigger.functionId}
                  </div>
                ))}
              </div>
            )}
            {triggers.kvWatch && triggers.kvWatch.length > 0 && (
              <div>
                <h3 className="font-semibold text-gray-700 mb-2">KV Watch Triggers</h3>
                {triggers.kvWatch.map((trigger, idx) => (
                  <div key={idx} className="text-sm text-gray-600">
                    {trigger.keyPattern} → {trigger.functionId}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

