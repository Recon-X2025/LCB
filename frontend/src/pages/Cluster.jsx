import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';

export default function Cluster() {
  const queryClient = useQueryClient();
  const [joinAddress, setJoinAddress] = useState('');
  
  // Fetch cluster status
  const { data: clusterStatus, isLoading } = useQuery({
    queryKey: ['cluster-status'],
    queryFn: () => fetch('/api/cluster/status').then(res => res.json()),
    refetchInterval: 3000
  });
  
  const joinMutation = useMutation({
    mutationFn: (address) => {
      return fetch('/api/cluster/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ address })
      }).then(res => res.json());
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cluster-status'] });
      setJoinAddress('');
    }
  });
  
  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-gray-500">Loading cluster status...</div>
      </div>
    );
  }
  
  if (!clusterStatus?.enabled && clusterStatus?.enabled !== undefined) {
    return (
      <div className="space-y-6">
        <h1 className="text-3xl font-bold text-gray-800">Cluster Mode</h1>
        <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-6">
          <div className="text-yellow-800">
            <strong>Cluster mode is disabled.</strong>
            <p className="mt-2">Enable it in config.json by setting:</p>
            <pre className="mt-2 bg-yellow-100 p-3 rounded font-mono text-sm">
{`"cluster": {
  "enabled": true,
  "replicationFactor": 3
}`}
            </pre>
          </div>
        </div>
      </div>
    );
  }
  
  const status = clusterStatus || {};
  const nodes = status.discoveredNodes || [];
  
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold text-gray-800">Cluster</h1>
        <a
          href="/cluster/federation"
          className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition"
        >
          Federation
        </a>
      </div>
      
      {/* Cluster Status */}
      <div className="bg-white rounded-lg shadow p-6">
        <h2 className="text-xl font-semibold text-gray-800 mb-4">Cluster Status</h2>
        
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
          <div>
            <div className="text-sm text-gray-600 mb-1">Node ID</div>
            <div className="font-mono text-sm text-gray-800">{status.nodeId || 'N/A'}</div>
          </div>
          
          <div>
            <div className="text-sm text-gray-600 mb-1">Total Nodes</div>
            <div className="text-2xl font-bold text-blue-600">{status.nodes || 0}</div>
          </div>
          
          <div>
            <div className="text-sm text-gray-600 mb-1">Leader</div>
            <div className={`font-semibold ${status.isLeader ? 'text-green-600' : 'text-gray-800'}`}>
              {status.leader || 'None'}
              {status.isLeader && ' (This Node)'}
            </div>
          </div>
          
          <div>
            <div className="text-sm text-gray-600 mb-1">Term</div>
            <div className="text-lg font-semibold text-gray-800">{status.term || 0}</div>
          </div>
          
          <div>
            <div className="text-sm text-gray-600 mb-1">State</div>
            <div className="text-sm font-semibold text-gray-800">{status.state || 'unknown'}</div>
          </div>
          
          <div>
            <div className="text-sm text-gray-600 mb-1">Replication Factor</div>
            <div className="text-lg font-semibold text-gray-800">{status.replicationFactor || 1}</div>
          </div>
        </div>
      </div>
      
      {/* Join Cluster */}
      <div className="bg-white rounded-lg shadow p-6">
        <h2 className="text-xl font-semibold text-gray-800 mb-4">Join Cluster</h2>
        
        <div className="flex gap-2">
          <input
            id="join-address"
            name="join-address"
            type="text"
            placeholder="192.168.1.100 or 192.168.1.100:8889"
            value={joinAddress}
            onChange={(e) => setJoinAddress(e.target.value)}
            className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <button
            onClick={() => joinMutation.mutate(joinAddress)}
            disabled={!joinAddress || joinMutation.isPending}
            className="px-6 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition disabled:opacity-50"
          >
            {joinMutation.isPending ? 'Joining...' : 'Join'}
          </button>
        </div>
        
        {joinMutation.data && (
          <div className="mt-4 p-4 bg-green-50 border border-green-200 rounded-lg">
            <div className="text-sm text-green-800">{joinMutation.data.message}</div>
          </div>
        )}
        
        {joinMutation.error && (
          <div className="mt-4 p-4 bg-red-50 border border-red-200 rounded-lg">
            <div className="text-sm text-red-800">Error: {joinMutation.error.message}</div>
          </div>
        )}
      </div>
      
      {/* Discovered Nodes */}
      <div className="bg-white rounded-lg shadow p-6">
        <h2 className="text-xl font-semibold text-gray-800 mb-4">Discovered Nodes</h2>
        
        {nodes.length === 0 ? (
          <div className="text-gray-500">No other nodes discovered yet</div>
        ) : (
          <div className="space-y-3">
            {nodes.map((node, index) => (
              <div
                key={index}
                className="border border-gray-200 rounded-lg p-4"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <div className="font-semibold text-gray-800">{node.nodeId}</div>
                    <div className="text-sm text-gray-600 mt-1">
                      {node.address}:{node.port || 3001}
                    </div>
                  </div>
                  <div className="text-xs text-gray-500">
                    Last seen: {new Date(node.lastSeen).toLocaleTimeString()}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      
      {/* Gossip Status */}
      {status.gossipStatus && (
        <div className="bg-white rounded-lg shadow p-6">
          <h2 className="text-xl font-semibold text-gray-800 mb-4">Gossip Status</h2>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <div className="text-sm text-gray-600 mb-1">Metadata Entries</div>
              <div className="text-lg font-semibold text-gray-800">
                {status.gossipStatus.metadataCount || 0}
              </div>
            </div>
            
            <div>
              <div className="text-sm text-gray-600 mb-1">Vector Clock</div>
              <div className="text-xs font-mono text-gray-700">
                {JSON.stringify(status.gossipStatus.vectorClock || {}, null, 2)}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

