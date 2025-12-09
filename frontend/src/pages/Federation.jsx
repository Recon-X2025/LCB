import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';

export default function Federation() {
  const queryClient = useQueryClient();
  const [addUrl, setAddUrl] = useState('');
  const [addRegionId, setAddRegionId] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchType, setSearchType] = useState('');

  // Fetch federated regions
  const { data: regionsData, isLoading: regionsLoading } = useQuery({
    queryKey: ['federation-regions'],
    queryFn: () => fetch('/api/federation/regions', { credentials: 'include' }).then(res => res.json()),
    refetchInterval: 5000
  });

  // Fetch catalog
  const { data: catalogData, isLoading: catalogLoading } = useQuery({
    queryKey: ['federation-catalog', searchQuery, searchType],
    queryFn: () => {
      const params = new URLSearchParams();
      if (searchQuery) params.append('q', searchQuery);
      if (searchType) params.append('type', searchType);
      return fetch(`/api/federation/catalog/search?${params.toString()}`, {
        credentials: 'include'
      }).then(res => res.json());
    }
  });

  // Fetch relay stats
  const { data: relayStats } = useQuery({
    queryKey: ['federation-relay-stats'],
    queryFn: () => fetch('/api/federation/relay/stats', { credentials: 'include' }).then(res => res.json()),
    refetchInterval: 3000
  });

  // Add region mutation
  const addRegionMutation = useMutation({
    mutationFn: ({ url, regionId }) => {
      return fetch('/api/federation/regions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ url, regionId: regionId || null })
      }).then(res => res.json());
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['federation-regions'] });
      setAddUrl('');
      setAddRegionId('');
    }
  });

  // Remove region mutation
  const removeRegionMutation = useMutation({
    mutationFn: (regionId) => {
      return fetch(`/api/federation/regions/${regionId}`, {
        method: 'DELETE',
        credentials: 'include'
      }).then(res => res.json());
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['federation-regions'] });
    }
  });

  const regions = regionsData?.regions || [];
  const resources = catalogData?.resources || [];
  const stats = relayStats?.stats || {};

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Federation</h1>
          <p className="text-gray-600 mt-2">
            Manage multi-region federation and discover public resources
          </p>
        </div>
      </div>

      {/* Add Federated Region */}
      <div className="bg-white rounded-lg shadow p-6">
        <h2 className="text-xl font-semibold text-gray-900 mb-4">Add Federated Region</h2>
        
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Region URL
            </label>
            <input
              type="text"
              value={addUrl}
              onChange={(e) => setAddUrl(e.target.value)}
              placeholder="http://region.example.com:3001"
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Region ID (optional)
            </label>
            <input
              type="text"
              value={addRegionId}
              onChange={(e) => setAddRegionId(e.target.value)}
              placeholder="region-1"
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            />
          </div>

          <button
            onClick={() => addRegionMutation.mutate({ url: addUrl, regionId: addRegionId })}
            disabled={!addUrl || addRegionMutation.isPending}
            className="w-full bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {addRegionMutation.isPending ? 'Adding...' : 'Add Region'}
          </button>

          {addRegionMutation.isError && (
            <div className="p-4 bg-red-50 border border-red-200 rounded-lg">
              <div className="text-sm text-red-800">
                Error: {addRegionMutation.error?.message || 'Failed to add region'}
              </div>
            </div>
          )}

          {addRegionMutation.isSuccess && (
            <div className="p-4 bg-green-50 border border-green-200 rounded-lg">
              <div className="text-sm text-green-800">
                Successfully added federated region
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Federated Regions */}
      <div className="bg-white rounded-lg shadow p-6">
        <h2 className="text-xl font-semibold text-gray-900 mb-4">Federated Regions</h2>
        
        {regionsLoading ? (
          <div className="text-gray-500">Loading regions...</div>
        ) : regions.length === 0 ? (
          <div className="text-gray-500">No federated regions</div>
        ) : (
          <div className="space-y-3">
            {regions.map((region) => (
              <div
                key={region.id}
                className="border border-gray-200 rounded-lg p-4"
              >
                <div className="flex items-center justify-between">
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-gray-800">{region.id}</span>
                      <span
                        className={`px-2 py-1 rounded text-xs font-medium ${
                          region.status === 'connected'
                            ? 'bg-green-100 text-green-800'
                            : 'bg-red-100 text-red-800'
                        }`}
                      >
                        {region.status}
                      </span>
                    </div>
                    <div className="text-sm text-gray-600 mt-1">{region.url}</div>
                    {region.capabilities && region.capabilities.length > 0 && (
                      <div className="text-xs text-gray-500 mt-1">
                        Capabilities: {region.capabilities.join(', ')}
                      </div>
                    )}
                    <div className="text-xs text-gray-500 mt-1">
                      Connected: {new Date(region.connectedAt).toLocaleString()}
                    </div>
                  </div>
                  <button
                    onClick={() => removeRegionMutation.mutate(region.id)}
                    disabled={removeRegionMutation.isPending}
                    className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50"
                  >
                    Remove
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Public Resource Catalog */}
      <div className="bg-white rounded-lg shadow p-6">
        <h2 className="text-xl font-semibold text-gray-900 mb-4">Public Resource Catalog</h2>
        
        <div className="mb-4 space-y-2">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search resources..."
            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
          />
          <select
            value={searchType}
            onChange={(e) => setSearchType(e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
          >
            <option value="">All Types</option>
            <option value="function">Functions</option>
            <option value="plugin">Plugins</option>
            <option value="api">APIs</option>
          </select>
        </div>

        {catalogLoading ? (
          <div className="text-gray-500">Loading catalog...</div>
        ) : resources.length === 0 ? (
          <div className="text-gray-500">No resources found</div>
        ) : (
          <div className="space-y-3">
            {resources.map((resource) => (
              <div
                key={resource.id}
                className="border border-gray-200 rounded-lg p-4"
              >
                <div className="flex items-center justify-between">
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-gray-800">{resource.name || resource.id}</span>
                      <span className="px-2 py-1 bg-blue-100 text-blue-800 rounded text-xs">
                        {resource.type}
                      </span>
                      {resource.remoteRegion && (
                        <span className="px-2 py-1 bg-gray-100 text-gray-800 rounded text-xs">
                          {resource.remoteRegion}
                        </span>
                      )}
                    </div>
                    {resource.description && (
                      <div className="text-sm text-gray-600 mt-1">{resource.description}</div>
                    )}
                    <div className="text-xs text-gray-500 mt-1">
                      ID: {resource.id}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Message Relay Statistics */}
      <div className="bg-white rounded-lg shadow p-6">
        <h2 className="text-xl font-semibold text-gray-900 mb-4">Message Relay Statistics</h2>
        
        <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
          <div>
            <div className="text-sm text-gray-600 mb-1">Total Messages</div>
            <div className="text-2xl font-bold text-gray-800">{stats.total || 0}</div>
          </div>
          <div>
            <div className="text-sm text-gray-600 mb-1">Pending</div>
            <div className="text-2xl font-bold text-yellow-600">{stats.pending || 0}</div>
          </div>
          <div>
            <div className="text-sm text-gray-600 mb-1">Retrying</div>
            <div className="text-2xl font-bold text-orange-600">{stats.retrying || 0}</div>
          </div>
          <div>
            <div className="text-sm text-gray-600 mb-1">Delivered</div>
            <div className="text-2xl font-bold text-green-600">{stats.delivered || 0}</div>
          </div>
          <div>
            <div className="text-sm text-gray-600 mb-1">Failed</div>
            <div className="text-2xl font-bold text-red-600">{stats.failed || 0}</div>
          </div>
          <div>
            <div className="text-sm text-gray-600 mb-1">Expired</div>
            <div className="text-2xl font-bold text-gray-600">{stats.expired || 0}</div>
          </div>
        </div>
      </div>
    </div>
  );
}

