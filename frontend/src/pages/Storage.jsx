import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';

export default function Storage() {
  const queryClient = useQueryClient();
  const [swapEngine, setSwapEngine] = useState('');
  const [swapOptions, setSwapOptions] = useState('{}');
  
  // Fetch storage info
  const { data: storageInfo, isLoading } = useQuery({
    queryKey: ['storage-info'],
    queryFn: () => fetch('/api/storage/info').then(res => res.json()),
    refetchInterval: 3000
  });
  
  // Fetch storage keys
  const { data: keysData } = useQuery({
    queryKey: ['storage-keys'],
    queryFn: () => fetch('/api/storage/keys').then(res => res.json()),
    refetchInterval: 5000
  });
  
  const swapMutation = useMutation({
    mutationFn: ({ engine, options }) => {
      return fetch('/api/storage/swap', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ engine, options })
      }).then(res => res.json());
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['storage-info'] });
      queryClient.invalidateQueries({ queryKey: ['storage-keys'] });
      setSwapEngine('');
      setSwapOptions('{}');
    }
  });
  
  const handleSwap = () => {
    try {
      const options = JSON.parse(swapOptions || '{}');
      swapMutation.mutate({ engine: swapEngine, options });
    } catch (err) {
      alert('Invalid JSON in options');
    }
  };
  
  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-gray-500">Loading storage info...</div>
      </div>
    );
  }
  
  const stats = storageInfo?.stats || {};
  const engineInfo = storageInfo || {};
  
  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold text-gray-800">Storage Engine</h1>
      
      {/* Current Engine Info */}
      <div className="bg-white rounded-lg shadow p-6">
        <h2 className="text-xl font-semibold text-gray-800 mb-4">Current Engine</h2>
        
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
          <div>
            <div className="text-sm text-gray-600 mb-1">Engine Type</div>
            <div className="text-lg font-semibold text-blue-600">
              {engineInfo.type || 'Unknown'}
            </div>
          </div>
          
          <div>
            <div className="text-sm text-gray-600 mb-1">Engine Class</div>
            <div className="text-lg font-mono text-gray-800">
              {engineInfo.engine || 'None'}
            </div>
          </div>
        </div>
        
        {/* Stats */}
        <div className="border-t border-gray-200 pt-4 mt-4">
          <h3 className="text-lg font-semibold text-gray-800 mb-3">Statistics</h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-gray-50 p-4 rounded-lg">
              <div className="text-sm text-gray-600 mb-1">Total Keys</div>
              <div className="text-2xl font-bold text-gray-800">
                {stats.totalKeys || 0}
              </div>
            </div>
            
            <div className="bg-gray-50 p-4 rounded-lg">
              <div className="text-sm text-gray-600 mb-1">Total Size</div>
              <div className="text-2xl font-bold text-gray-800">
                {formatBytes(stats.totalSize || 0)}
              </div>
            </div>
            
            <div className="bg-gray-50 p-4 rounded-lg">
              <div className="text-sm text-gray-600 mb-1">Storage Path</div>
              <div className="text-sm font-mono text-gray-700 truncate">
                {stats.basePath || stats.dbPath || 'N/A'}
              </div>
            </div>
          </div>
        </div>
      </div>
      
      {/* Hot-Swap Engine */}
      <div className="bg-white rounded-lg shadow p-6">
        <h2 className="text-xl font-semibold text-gray-800 mb-4">Hot-Swap Engine</h2>
        
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Select Engine
            </label>
            <select
              value={swapEngine}
              onChange={(e) => setSwapEngine(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">-- Select Engine --</option>
              <option value="sqlite">SQLite Engine</option>
              <option value="local-kv">Local KV Engine (File-based)</option>
            </select>
          </div>
          
          {swapEngine && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Options (JSON)
              </label>
              <textarea
                value={swapOptions}
                onChange={(e) => setSwapOptions(e.target.value)}
                placeholder={swapEngine === 'sqlite' 
                  ? '{"dbPath": "./data/storage.db"}'
                  : '{"basePath": "./data/kv-storage", "binaryMode": false}'
                }
                className="w-full h-24 px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono text-sm"
              />
            </div>
          )}
          
          <button
            onClick={handleSwap}
            disabled={!swapEngine || swapMutation.isPending}
            className="px-6 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition disabled:opacity-50"
          >
            {swapMutation.isPending ? 'Swapping...' : 'Swap Engine'}
          </button>
          
          {swapMutation.data && (
            <div className="p-4 bg-green-50 border border-green-200 rounded-lg">
              <div className="text-sm text-green-800">
                {swapMutation.data.message}
              </div>
            </div>
          )}
          
          {swapMutation.error && (
            <div className="p-4 bg-red-50 border border-red-200 rounded-lg">
              <div className="text-sm text-red-800">
                Error: {swapMutation.error.message}
              </div>
            </div>
          )}
        </div>
      </div>
      
      {/* Storage Keys */}
      <div className="bg-white rounded-lg shadow p-6">
        <h2 className="text-xl font-semibold text-gray-800 mb-4">Storage Keys</h2>
        
        {keysData ? (
          <div>
            <div className="text-sm text-gray-600 mb-3">
              Total: {keysData.count} keys
            </div>
            
            {keysData.keys && keysData.keys.length > 0 ? (
              <div className="max-h-96 overflow-y-auto">
                <div className="space-y-2">
                  {keysData.keys.map((key, index) => (
                    <div
                      key={index}
                      className="px-3 py-2 bg-gray-50 rounded border border-gray-200 font-mono text-sm"
                    >
                      {key}
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="text-gray-500 text-center py-8">
                No keys stored yet
              </div>
            )}
          </div>
        ) : (
          <div className="text-gray-500">Loading keys...</div>
        )}
      </div>
    </div>
  );
}

function formatBytes(bytes) {
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return Math.round(bytes / Math.pow(k, i) * 100) / 100 + ' ' + sizes[i];
}

