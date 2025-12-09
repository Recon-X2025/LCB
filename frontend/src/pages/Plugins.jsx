import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';

export default function Plugins() {
  const queryClient = useQueryClient();
  const [selectedPlugin, setSelectedPlugin] = useState(null);
  
  // Fetch plugins
  const { data: pluginsData, isLoading } = useQuery({
    queryKey: ['plugins'],
    queryFn: () => fetch('/api/plugins').then(res => res.json()),
    refetchInterval: 5000
  });
  
  // Fetch widgets
  const { data: widgetsData } = useQuery({
    queryKey: ['plugin-widgets'],
    queryFn: () => fetch('/api/plugins/widgets').then(res => res.json()),
    refetchInterval: 5000
  });
  
  // Fetch namespaces
  const { data: namespacesData } = useQuery({
    queryKey: ['plugin-namespaces'],
    queryFn: () => fetch('/api/plugins/namespaces').then(res => res.json()),
    refetchInterval: 5000
  });
  
  // Fetch cron jobs
  const { data: cronJobsData } = useQuery({
    queryKey: ['plugin-cron-jobs'],
    queryFn: () => fetch('/api/plugins/cron-jobs').then(res => res.json()),
    refetchInterval: 5000
  });
  
  const enableMutation = useMutation({
    mutationFn: (pluginId) => {
      return fetch(`/api/plugins/${pluginId}/enable`, {
        method: 'POST'
      }).then(res => res.json());
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['plugins'] });
    }
  });
  
  const disableMutation = useMutation({
    mutationFn: (pluginId) => {
      return fetch(`/api/plugins/${pluginId}/disable`, {
        method: 'POST'
      }).then(res => res.json());
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['plugins'] });
    }
  });
  
  const plugins = pluginsData?.plugins || [];
  const widgets = widgetsData?.widgets || [];
  const namespaces = namespacesData?.namespaces || [];
  const cronJobs = cronJobsData?.cronJobs || [];
  
  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-gray-500">Loading plugins...</div>
      </div>
    );
  }
  
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold text-gray-800">Plugin Catalog</h1>
        <button
          onClick={() => queryClient.invalidateQueries({ queryKey: ['plugins'] })}
          className="px-4 py-2 bg-gray-100 hover:bg-gray-200 rounded-lg transition"
        >
          Refresh
        </button>
      </div>
      
      {/* Statistics */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-white rounded-lg shadow p-4">
          <div className="text-sm text-gray-600 mb-1">Total Plugins</div>
          <div className="text-2xl font-bold text-gray-800">{plugins.length}</div>
        </div>
        <div className="bg-white rounded-lg shadow p-4">
          <div className="text-sm text-gray-600 mb-1">Enabled</div>
          <div className="text-2xl font-bold text-green-600">
            {plugins.filter(p => p.enabled).length}
          </div>
        </div>
        <div className="bg-white rounded-lg shadow p-4">
          <div className="text-sm text-gray-600 mb-1">Widgets</div>
          <div className="text-2xl font-bold text-blue-600">{widgets.length}</div>
        </div>
        <div className="bg-white rounded-lg shadow p-4">
          <div className="text-sm text-gray-600 mb-1">Cron Jobs</div>
          <div className="text-2xl font-bold text-purple-600">{cronJobs.length}</div>
        </div>
      </div>
      
      {/* Plugins List */}
      <div className="bg-white rounded-lg shadow">
        <div className="p-6 border-b border-gray-200">
          <h2 className="text-xl font-semibold text-gray-800">Installed Plugins</h2>
        </div>
        <div className="p-6">
          {plugins.length === 0 ? (
            <div className="text-gray-500 text-center py-8">
              No plugins installed. Add plugins to the /plugins directory.
            </div>
          ) : (
            <div className="space-y-4">
              {plugins.map((plugin) => (
                <div
                  key={plugin.id}
                  className="border border-gray-200 rounded-lg p-4 hover:shadow-md transition"
                >
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <div className="flex items-center gap-3 mb-2">
                        <h3 className="text-lg font-semibold text-gray-800">
                          {plugin.name}
                        </h3>
                        <span className="px-2 py-1 bg-gray-100 text-gray-700 rounded text-xs font-mono">
                          v{plugin.version}
                        </span>
                        <span
                          className={`px-2 py-1 rounded text-xs font-medium ${
                            plugin.enabled
                              ? 'bg-green-100 text-green-800'
                              : 'bg-gray-100 text-gray-800'
                          }`}
                        >
                          {plugin.enabled ? 'Enabled' : 'Disabled'}
                        </span>
                      </div>
                      
                      {plugin.description && (
                        <p className="text-sm text-gray-600 mb-3">{plugin.description}</p>
                      )}
                      
                      {plugin.author && (
                        <p className="text-xs text-gray-500 mb-3">By {plugin.author}</p>
                      )}
                      
                      {/* Contributions */}
                      <div className="flex flex-wrap gap-2 mt-3">
                        {plugin.contributions.routes > 0 && (
                          <span className="px-2 py-1 bg-blue-100 text-blue-800 rounded text-xs">
                            {plugin.contributions.routes} Route{plugin.contributions.routes !== 1 ? 's' : ''}
                          </span>
                        )}
                        {plugin.contributions.widgets > 0 && (
                          <span className="px-2 py-1 bg-purple-100 text-purple-800 rounded text-xs">
                            {plugin.contributions.widgets} Widget{plugin.contributions.widgets !== 1 ? 's' : ''}
                          </span>
                        )}
                        {plugin.contributions.namespaces > 0 && (
                          <span className="px-2 py-1 bg-yellow-100 text-yellow-800 rounded text-xs">
                            {plugin.contributions.namespaces} Namespace{plugin.contributions.namespaces !== 1 ? 's' : ''}
                          </span>
                        )}
                        {plugin.contributions.cronJobs > 0 && (
                          <span className="px-2 py-1 bg-pink-100 text-pink-800 rounded text-xs">
                            {plugin.contributions.cronJobs} Cron Job{plugin.contributions.cronJobs !== 1 ? 's' : ''}
                          </span>
                        )}
                      </div>
                    </div>
                    
                    <div className="flex gap-2 ml-4">
                      {plugin.enabled ? (
                        <button
                          onClick={() => disableMutation.mutate(plugin.id)}
                          disabled={disableMutation.isPending}
                          className="px-4 py-2 bg-red-500 text-white rounded-lg hover:bg-red-600 transition disabled:opacity-50"
                        >
                          Disable
                        </button>
                      ) : (
                        <button
                          onClick={() => enableMutation.mutate(plugin.id)}
                          disabled={enableMutation.isPending}
                          className="px-4 py-2 bg-green-500 text-white rounded-lg hover:bg-green-600 transition disabled:opacity-50"
                        >
                          Enable
                        </button>
                      )}
                      <button
                        onClick={() => setSelectedPlugin(selectedPlugin === plugin.id ? null : plugin.id)}
                        className="px-4 py-2 bg-gray-100 hover:bg-gray-200 rounded-lg transition"
                      >
                        {selectedPlugin === plugin.id ? 'Hide' : 'Details'}
                      </button>
                    </div>
                  </div>
                  
                  {/* Plugin Details */}
                  {selectedPlugin === plugin.id && (
                    <div className="mt-4 pt-4 border-t border-gray-200">
                      <PluginDetails pluginId={plugin.id} />
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
      
      {/* Widgets List */}
      {widgets.length > 0 && (
        <div className="bg-white rounded-lg shadow p-6">
          <h2 className="text-xl font-semibold text-gray-800 mb-4">Available Widgets</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {widgets.map((widget, index) => (
              <div key={index} className="border border-gray-200 rounded-lg p-4">
                <div className="font-semibold text-gray-800">{widget.title}</div>
                <div className="text-sm text-gray-600 mt-1">From: {widget.pluginName}</div>
                <div className="text-xs text-gray-500 mt-2">Component: {widget.component}</div>
              </div>
            ))}
          </div>
        </div>
      )}
      
      {/* Installation Instructions */}
      <div className="bg-blue-50 border border-blue-200 rounded-lg p-6">
        <h2 className="text-lg font-semibold text-blue-800 mb-2">Install Plugins</h2>
        <p className="text-sm text-blue-700 mb-3">
          To install a plugin, use the CLI command:
        </p>
        <code className="block bg-blue-100 p-3 rounded font-mono text-sm">
          node src/cli.js plugin install ./plugin.zip
        </code>
        <p className="text-sm text-blue-700 mt-3">
          Or manually place plugin folders in the <code className="bg-blue-100 px-1 rounded">/plugins</code> directory.
        </p>
      </div>
    </div>
  );
}

// Plugin Details Component
function PluginDetails({ pluginId }) {
  const { data, isLoading } = useQuery({
    queryKey: ['plugin-details', pluginId],
    queryFn: () => fetch(`/api/plugins/${pluginId}`).then(res => res.json())
  });
  
  if (isLoading) {
    return <div className="text-sm text-gray-500">Loading details...</div>;
  }
  
  if (!data) {
    return <div className="text-sm text-gray-500">No details available</div>;
  }
  
  return (
    <div className="space-y-4">
      {/* Routes */}
      {data.routes && data.routes.length > 0 && (
        <div>
          <div className="text-sm font-semibold text-gray-700 mb-2">Routes:</div>
          <div className="space-y-1">
            {data.routes.map((route, idx) => (
              <div key={idx} className="text-xs font-mono bg-gray-50 p-2 rounded">
                {route.method} {route.path}
              </div>
            ))}
          </div>
        </div>
      )}
      
      {/* Widgets */}
      {data.widgets && data.widgets.length > 0 && (
        <div>
          <div className="text-sm font-semibold text-gray-700 mb-2">Widgets:</div>
          <div className="space-y-1">
            {data.widgets.map((widget, idx) => (
              <div key={idx} className="text-xs bg-gray-50 p-2 rounded">
                {widget.title} ({widget.component})
              </div>
            ))}
          </div>
        </div>
      )}
      
      {/* Namespaces */}
      {data.namespaces && data.namespaces.length > 0 && (
        <div>
          <div className="text-sm font-semibold text-gray-700 mb-2">Namespaces:</div>
          <div className="flex flex-wrap gap-2">
            {data.namespaces.map((ns, idx) => (
              <span key={idx} className="px-2 py-1 bg-yellow-100 text-yellow-800 rounded text-xs">
                {ns}
              </span>
            ))}
          </div>
        </div>
      )}
      
      {/* Cron Jobs */}
      {data.cronJobs && data.cronJobs.length > 0 && (
        <div>
          <div className="text-sm font-semibold text-gray-700 mb-2">Cron Jobs:</div>
          <div className="space-y-1">
            {data.cronJobs.map((job, idx) => (
              <div key={idx} className="text-xs bg-gray-50 p-2 rounded">
                {job.id} - Every {job.interval}s
                {job.description && ` (${job.description})`}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

