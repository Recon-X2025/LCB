import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';

export default function ServiceMesh() {
  const queryClient = useQueryClient();
  const [newRoute, setNewRoute] = useState({
    id: '',
    source: '',
    destination: '',
    method: '*',
    path: '*',
    priority: 0
  });
  const [newACL, setNewACL] = useState({
    serviceId: '',
    type: 'allow',
    target: ''
  });

  // Fetch mesh status
  const { data: meshStatus } = useQuery({
    queryKey: ['mesh-status'],
    queryFn: () => fetch('/api/mesh/status', { credentials: 'include' }).then(res => res.json()),
    refetchInterval: 5000
  });

  // Fetch services
  const { data: servicesData } = useQuery({
    queryKey: ['mesh-services'],
    queryFn: () => fetch('/api/mesh/services', { credentials: 'include' }).then(res => res.json()),
    refetchInterval: 5000
  });

  // Fetch routes
  const { data: routesData } = useQuery({
    queryKey: ['mesh-routes'],
    queryFn: () => fetch('/api/mesh/routes', { credentials: 'include' }).then(res => res.json()),
    refetchInterval: 5000
  });

  // Add route mutation
  const addRouteMutation = useMutation({
    mutationFn: (route) => {
      return fetch('/api/mesh/routes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(route)
      }).then(res => res.json());
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['mesh-routes'] });
      setNewRoute({ id: '', source: '', destination: '', method: '*', path: '*', priority: 0 });
    }
  });

  // Remove route mutation
  const removeRouteMutation = useMutation({
    mutationFn: (routeId) => {
      return fetch(`/api/mesh/routes/${routeId}`, {
        method: 'DELETE',
        credentials: 'include'
      }).then(res => res.json());
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['mesh-routes'] });
    }
  });

  // Add ACL rule mutation
  const addACLMutation = useMutation({
    mutationFn: ({ serviceId, rule }) => {
      return fetch(`/api/mesh/services/${serviceId}/acl`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(rule)
      }).then(res => res.json());
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['mesh-services'] });
      setNewACL({ serviceId: '', type: 'allow', target: '' });
    }
  });

  const services = servicesData?.services || [];
  const routes = routesData?.routes || [];
  const status = meshStatus || {};

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Service Mesh</h1>
          <p className="text-gray-600 mt-2">
            Internal DNS, mTLS, ACL, and routing management
          </p>
        </div>
      </div>

      {/* Mesh Status */}
      <div className="bg-white rounded-lg shadow p-6">
        <h2 className="text-xl font-semibold text-gray-900 mb-4">Mesh Status</h2>
        
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div>
            <div className="text-sm text-gray-600 mb-1">Services</div>
            <div className="text-2xl font-bold text-blue-600">{status.services || 0}</div>
          </div>
          <div>
            <div className="text-sm text-gray-600 mb-1">Routes</div>
            <div className="text-2xl font-bold text-green-600">{status.routes || 0}</div>
          </div>
          <div>
            <div className="text-sm text-gray-600 mb-1">ACL Rules</div>
            <div className="text-2xl font-bold text-purple-600">{status.aclRules || 0}</div>
          </div>
          <div>
            <div className="text-sm text-gray-600 mb-1">Certificates</div>
            <div className="text-2xl font-bold text-orange-600">{status.certificates || 0}</div>
          </div>
        </div>
      </div>

      {/* Services */}
      <div className="bg-white rounded-lg shadow p-6">
        <h2 className="text-xl font-semibold text-gray-900 mb-4">Registered Services</h2>
        
        {services.length === 0 ? (
          <div className="text-gray-500">No services registered</div>
        ) : (
          <div className="space-y-3">
            {services.map((service) => (
              <div
                key={service.fqdn}
                className="border border-gray-200 rounded-lg p-4"
              >
                <div className="flex items-center justify-between">
                  <div className="flex-1">
                    <div className="font-semibold text-gray-800">{service.fqdn}</div>
                    <div className="text-sm text-gray-600 mt-1">
                      {service.serviceId} • {service.tenant} • {service.address}:{service.port}
                    </div>
                  </div>
                  <div className="text-xs text-gray-500">
                    {new Date(service.registeredAt).toLocaleString()}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Routing Table */}
      <div className="bg-white rounded-lg shadow p-6">
        <h2 className="text-xl font-semibold text-gray-900 mb-4">Routing Table</h2>
        
        <div className="mb-4 space-y-2">
          <input
            type="text"
            placeholder="Route ID"
            value={newRoute.id}
            onChange={(e) => setNewRoute({ ...newRoute, id: e.target.value })}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              placeholder="Source service"
              value={newRoute.source}
              onChange={(e) => setNewRoute({ ...newRoute, source: e.target.value })}
              className="px-3 py-2 border border-gray-300 rounded-lg"
            />
            <input
              type="text"
              placeholder="Destination service"
              value={newRoute.destination}
              onChange={(e) => setNewRoute({ ...newRoute, destination: e.target.value })}
              className="px-3 py-2 border border-gray-300 rounded-lg"
            />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <input
              type="text"
              placeholder="Method (*)"
              value={newRoute.method}
              onChange={(e) => setNewRoute({ ...newRoute, method: e.target.value })}
              className="px-3 py-2 border border-gray-300 rounded-lg"
            />
            <input
              type="text"
              placeholder="Path (*)"
              value={newRoute.path}
              onChange={(e) => setNewRoute({ ...newRoute, path: e.target.value })}
              className="px-3 py-2 border border-gray-300 rounded-lg"
            />
            <input
              type="number"
              placeholder="Priority"
              value={newRoute.priority}
              onChange={(e) => setNewRoute({ ...newRoute, priority: parseInt(e.target.value) || 0 })}
              className="px-3 py-2 border border-gray-300 rounded-lg"
            />
          </div>
          <button
            onClick={() => addRouteMutation.mutate(newRoute)}
            disabled={!newRoute.id || !newRoute.source || !newRoute.destination || addRouteMutation.isPending}
            className="w-full bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 disabled:opacity-50"
          >
            {addRouteMutation.isPending ? 'Adding...' : 'Add Route'}
          </button>
        </div>

        {routes.length === 0 ? (
          <div className="text-gray-500">No routes configured</div>
        ) : (
          <div className="space-y-3">
            {routes.map((route) => (
              <div
                key={route.id}
                className="border border-gray-200 rounded-lg p-4"
              >
                <div className="flex items-center justify-between">
                  <div className="flex-1">
                    <div className="font-semibold text-gray-800">{route.id}</div>
                    <div className="text-sm text-gray-600 mt-1">
                      {route.source} → {route.destination} ({route.method} {route.path})
                    </div>
                    <div className="text-xs text-gray-500 mt-1">
                      Priority: {route.priority} • {route.enabled ? 'Enabled' : 'Disabled'}
                    </div>
                  </div>
                  <button
                    onClick={() => removeRouteMutation.mutate(route.id)}
                    disabled={removeRouteMutation.isPending}
                    className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700"
                  >
                    Remove
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ACL Rules */}
      <div className="bg-white rounded-lg shadow p-6">
        <h2 className="text-xl font-semibold text-gray-900 mb-4">ACL Rules</h2>
        
        <div className="mb-4 space-y-2">
          <input
            type="text"
            placeholder="Service ID"
            value={newACL.serviceId}
            onChange={(e) => setNewACL({ ...newACL, serviceId: e.target.value })}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg"
          />
          <div className="grid grid-cols-2 gap-2">
            <select
              value={newACL.type}
              onChange={(e) => setNewACL({ ...newACL, type: e.target.value })}
              className="px-3 py-2 border border-gray-300 rounded-lg"
            >
              <option value="allow">Allow</option>
              <option value="block">Block</option>
            </select>
            <input
              type="text"
              placeholder="Target service (or pattern)"
              value={newACL.target}
              onChange={(e) => setNewACL({ ...newACL, target: e.target.value })}
              className="px-3 py-2 border border-gray-300 rounded-lg"
            />
          </div>
          <button
            onClick={() => addACLMutation.mutate({ serviceId: newACL.serviceId, rule: { type: newACL.type, target: newACL.target } })}
            disabled={!newACL.serviceId || !newACL.target || addACLMutation.isPending}
            className="w-full bg-green-600 text-white px-4 py-2 rounded-lg hover:bg-green-700 disabled:opacity-50"
          >
            {addACLMutation.isPending ? 'Adding...' : 'Add ACL Rule'}
          </button>
        </div>

        {/* Show ACL rules for each service */}
        {services.map((service) => (
          <ServiceACLRules key={service.serviceId} serviceId={service.serviceId} />
        ))}
      </div>
    </div>
  );
}

function ServiceACLRules({ serviceId }) {
  const queryClient = useQueryClient();
  
  const { data: aclData } = useQuery({
    queryKey: ['mesh-acl', serviceId],
    queryFn: () => fetch(`/api/mesh/services/${serviceId}/acl`, { credentials: 'include' }).then(res => res.json())
  });

  const removeACLMutation = useMutation({
    mutationFn: (ruleId) => {
      return fetch(`/api/mesh/services/${serviceId}/acl/${ruleId}`, {
        method: 'DELETE',
        credentials: 'include'
      }).then(res => res.json());
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['mesh-acl', serviceId] });
      queryClient.invalidateQueries({ queryKey: ['mesh-services'] });
    }
  });

  const acl = aclData?.acl || { allow: [], block: [] };

  if (acl.allow.length === 0 && acl.block.length === 0) {
    return null;
  }

  return (
    <div className="mb-4 p-3 bg-gray-50 rounded-lg">
      <div className="font-semibold text-gray-800 mb-2">{serviceId}</div>
      {acl.allow.length > 0 && (
        <div className="mb-2">
          <div className="text-sm font-medium text-green-700 mb-1">Allow:</div>
          {acl.allow.map((rule) => (
            <div key={rule.id} className="flex items-center justify-between text-sm text-gray-700">
              <span>{rule.target}</span>
              <button
                onClick={() => removeACLMutation.mutate(rule.id)}
                className="text-red-600 hover:text-red-800"
              >
                Remove
              </button>
            </div>
          ))}
        </div>
      )}
      {acl.block.length > 0 && (
        <div>
          <div className="text-sm font-medium text-red-700 mb-1">Block:</div>
          {acl.block.map((rule) => (
            <div key={rule.id} className="flex items-center justify-between text-sm text-gray-700">
              <span>{rule.target}</span>
              <button
                onClick={() => removeACLMutation.mutate(rule.id)}
                className="text-red-600 hover:text-red-800"
              >
                Remove
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

