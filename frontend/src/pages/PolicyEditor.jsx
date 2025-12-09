import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';

export default function PolicyEditor() {
  const queryClient = useQueryClient();
  const [newPolicy, setNewPolicy] = useState({ id: '', source: '', tenant: '' });
  const [selectedPolicy, setSelectedPolicy] = useState(null);
  const [testInput, setTestInput] = useState('{}');
  const [testResults, setTestResults] = useState(null);
  const [validationResult, setValidationResult] = useState(null);

  // Fetch policies
  const { data: policiesData } = useQuery({
    queryKey: ['policies'],
    queryFn: () => fetch('/api/policy/policies', { credentials: 'include' }).then(res => res.json()),
    refetchInterval: 5000
  });

  // Create policy mutation
  const createPolicyMutation = useMutation({
    mutationFn: (policy) => {
      return fetch('/api/policy/policies', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(policy)
      }).then(res => res.json());
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['policies'] });
      setNewPolicy({ id: '', source: '', tenant: '' });
    }
  });

  // Validate policy mutation
  const validatePolicyMutation = useMutation({
    mutationFn: (source) => {
      return fetch('/api/policy/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ source })
      }).then(res => res.json());
    },
    onSuccess: (data) => {
      setValidationResult(data);
    }
  });

  // Evaluate policy mutation
  const evaluatePolicyMutation = useMutation({
    mutationFn: ({ policyId, input, data }) => {
      return fetch(`/api/policy/policies/${policyId}/evaluate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ input, data })
      }).then(res => res.json());
    },
    onSuccess: (data) => {
      setTestResults(data);
    }
  });

  // Delete policy mutation
  const deletePolicyMutation = useMutation({
    mutationFn: (policyId) => {
      return fetch(`/api/policy/policies/${policyId}`, {
        method: 'DELETE',
        credentials: 'include'
      }).then(res => res.json());
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['policies'] });
      if (selectedPolicy?.id) {
        setSelectedPolicy(null);
      }
    }
  });

  const policies = policiesData?.policies || [];

  const handleValidate = () => {
    if (!newPolicy.source.trim()) return;
    validatePolicyMutation.mutate(newPolicy.source);
  };

  const handleTest = () => {
    if (!selectedPolicy?.id) return;
    try {
      const input = JSON.parse(testInput);
      evaluatePolicyMutation.mutate({ policyId: selectedPolicy.id, input });
    } catch (err) {
      alert('Invalid JSON input');
    }
  };

  const examplePolicy = `package policy

# Allow admin users
allow = true {
    input.user.role == "admin"
}

# Deny access to admin paths for non-admins
deny = true {
    contains(input.request.path, "/admin")
    input.user.role != "admin"
}

# Allow function execution for dev role
allow = true {
    input.action == "execute"
    input.resource.type == "function"
    input.user.role == "dev"
}`;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Policy Editor</h1>
          <p className="text-gray-600 mt-2">
            Create and manage LC-Policy rules for enterprise policy enforcement
          </p>
        </div>
      </div>

      {/* Create Policy */}
      <div className="bg-white rounded-lg shadow p-6">
        <h2 className="text-xl font-semibold text-gray-900 mb-4">Create Policy</h2>
        
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <input
              type="text"
              placeholder="Policy ID"
              value={newPolicy.id}
              onChange={(e) => setNewPolicy({ ...newPolicy, id: e.target.value })}
              className="px-3 py-2 border border-gray-300 rounded-lg"
            />
            <input
              type="text"
              placeholder="Tenant (optional)"
              value={newPolicy.tenant}
              onChange={(e) => setNewPolicy({ ...newPolicy, tenant: e.target.value })}
              className="px-3 py-2 border border-gray-300 rounded-lg"
            />
          </div>
          <textarea
            value={newPolicy.source}
            onChange={(e) => setNewPolicy({ ...newPolicy, source: e.target.value })}
            placeholder="Enter LC-Policy source code"
            className="w-full px-3 py-2 border border-gray-300 rounded-lg font-mono text-sm"
            rows={15}
          />
          <div className="flex gap-2">
            <button
              onClick={handleValidate}
              disabled={!newPolicy.source.trim() || validatePolicyMutation.isPending}
              className="bg-yellow-600 text-white px-4 py-2 rounded-lg hover:bg-yellow-700 disabled:opacity-50"
            >
              {validatePolicyMutation.isPending ? 'Validating...' : 'Validate'}
            </button>
            <button
              onClick={() => setNewPolicy({ ...newPolicy, source: examplePolicy })}
              className="bg-gray-600 text-white px-4 py-2 rounded-lg hover:bg-gray-700"
            >
              Load Example
            </button>
            <button
              onClick={() => createPolicyMutation.mutate(newPolicy)}
              disabled={!newPolicy.id || !newPolicy.source || createPolicyMutation.isPending}
              className="flex-1 bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 disabled:opacity-50"
            >
              {createPolicyMutation.isPending ? 'Creating...' : 'Create Policy'}
            </button>
          </div>
          {validationResult && (
            <div className={`p-3 rounded-lg ${validationResult.valid ? 'bg-green-50 text-green-800' : 'bg-red-50 text-red-800'}`}>
              {validationResult.valid ? '✓ Policy is valid' : `✗ Policy validation failed: ${validationResult.error}`}
            </div>
          )}
        </div>
      </div>

      {/* Policies List */}
      <div className="bg-white rounded-lg shadow p-6">
        <h2 className="text-xl font-semibold text-gray-900 mb-4">Policies</h2>
        
        {policies.length === 0 ? (
          <div className="text-gray-500">No policies created</div>
        ) : (
          <div className="space-y-3">
            {policies.map((policy) => (
              <div
                key={policy.id}
                className="border border-gray-200 rounded-lg p-4"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <div className="font-semibold text-gray-800">{policy.id}</div>
                    <div className="text-sm text-gray-600 mt-1">
                      Tenant: {policy.tenant || 'default'} • Created: {new Date(policy.createdAt).toLocaleString()}
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => {
                        // Load policy source
                        fetch(`/api/policy/policies/${policy.id}`, { credentials: 'include' })
                          .then(res => res.json())
                          .then(data => {
                            setSelectedPolicy(data.policy);
                            setNewPolicy({ id: data.policy.id, source: data.policy.source, tenant: data.policy.tenant || '' });
                          });
                      }}
                      className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm"
                    >
                      Edit
                    </button>
                    <button
                      onClick={() => deletePolicyMutation.mutate(policy.id)}
                      disabled={deletePolicyMutation.isPending}
                      className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 text-sm"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Policy Testing */}
      {selectedPolicy && (
        <div className="bg-white rounded-lg shadow p-6">
          <h2 className="text-xl font-semibold text-gray-900 mb-4">Test Policy: {selectedPolicy.id}</h2>
          
          <div className="space-y-3">
            <textarea
              value={testInput}
              onChange={(e) => setTestInput(e.target.value)}
              placeholder='{"user": {"role": "admin"}, "action": "get", "resource": {"type": "api"}}'
              className="w-full px-3 py-2 border border-gray-300 rounded-lg font-mono text-sm"
              rows={8}
            />
            <button
              onClick={handleTest}
              disabled={!testInput.trim() || evaluatePolicyMutation.isPending}
              className="w-full bg-green-600 text-white px-4 py-2 rounded-lg hover:bg-green-700 disabled:opacity-50"
            >
              {evaluatePolicyMutation.isPending ? 'Evaluating...' : 'Evaluate Policy'}
            </button>

            {testResults && (
              <div className="mt-4 p-4 bg-gray-50 rounded-lg">
                <div className="font-semibold mb-2">Evaluation Results:</div>
                <pre className="text-sm overflow-auto">
                  {JSON.stringify(testResults.results, null, 2)}
                </pre>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

