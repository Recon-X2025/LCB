import { useState, useEffect, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../api/client';
import FunctionVersions from '../components/FunctionVersions';

export default function Functions() {
  const [selectedFunction, setSelectedFunction] = useState(null);
  const [params, setParams] = useState('{}');
  const [executionLogs, setExecutionLogs] = useState([]);
  const [activeTab, setActiveTab] = useState('execute'); // 'execute' or 'versions'
  
  const queryClient = useQueryClient();
  
  // Fetch all functions
  const { data: functionsData, isLoading } = useQuery({
    queryKey: ['functions'],
    queryFn: () => fetch('/api/functions').then(res => res.json()),
    refetchInterval: 5000
  });
  
  // Fetch execution logs
  const { data: logsData } = useQuery({
    queryKey: ['function-logs', selectedFunction],
    queryFn: () => fetch(`/api/functions/logs${selectedFunction ? `?functionName=${selectedFunction}` : ''}`).then(res => res.json()),
    refetchInterval: 3000
  });
  
  const runFunctionMutation = useMutation({
    mutationFn: ({ functionName, params: funcParams }) => {
      const parsedParams = JSON.parse(params || '{}');
      return fetch('/api/functions/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ functionName, params: parsedParams })
      }).then(res => res.json());
    },
    onSuccess: (data, variables) => {
      // Add execution logs
      if (data.logs) {
        setExecutionLogs(prev => [...data.logs, ...prev]);
      }
      queryClient.invalidateQueries({ queryKey: ['function-logs'] });
    },
    onError: (error) => {
      setExecutionLogs(prev => [{
        type: 'error',
        message: `Execution failed: ${error.message}`,
        timestamp: new Date()
      }, ...prev]);
    }
  });
  
  const functions = functionsData?.functions || [];
  const logs = logsData?.logs || [];
  
  const handleRunFunction = (functionName) => {
    runFunctionMutation.mutate({ functionName, params });
  };
  
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold text-gray-800">Functions</h1>
        <button
          onClick={() => queryClient.invalidateQueries({ queryKey: ['functions'] })}
          className="px-4 py-2 bg-gray-100 hover:bg-gray-200 rounded-lg transition"
        >
          Refresh
        </button>
      </div>
      
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Functions List */}
        <div className="lg:col-span-1">
          <div className="bg-white rounded-lg shadow p-6">
            <h2 className="text-xl font-semibold text-gray-800 mb-4">Available Functions</h2>
            
            {isLoading ? (
              <div className="text-gray-500">Loading functions...</div>
            ) : functions.length === 0 ? (
              <div className="text-gray-500">No functions available</div>
            ) : (
              <div className="space-y-2">
                {functions.map((func) => (
                  <button
                    key={func.name}
                    onClick={() => setSelectedFunction(func.name)}
                    className={`w-full text-left px-4 py-3 rounded-lg transition ${
                      selectedFunction === func.name
                        ? 'bg-blue-100 text-blue-800 border border-blue-200'
                        : 'bg-gray-50 hover:bg-gray-100 text-gray-700'
                    }`}
                  >
                    <div className="font-medium">{func.name}</div>
                    <div className="text-xs text-gray-500 mt-1">
                      Loaded: {new Date(func.loadedAt).toLocaleString()}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
        
        {/* Function Execution */}
        <div className="lg:col-span-2 space-y-6">
          {selectedFunction ? (
            <>
              {/* Tabs */}
              <div className="bg-white rounded-lg shadow">
                <div className="flex border-b border-gray-200">
                  <button
                    onClick={() => setActiveTab('execute')}
                    className={`px-6 py-3 font-medium text-sm ${
                      activeTab === 'execute'
                        ? 'border-b-2 border-blue-500 text-blue-600'
                        : 'text-gray-600 hover:text-gray-900'
                    }`}
                  >
                    Execute
                  </button>
                  <button
                    onClick={() => setActiveTab('versions')}
                    className={`px-6 py-3 font-medium text-sm ${
                      activeTab === 'versions'
                        ? 'border-b-2 border-blue-500 text-blue-600'
                        : 'text-gray-600 hover:text-gray-900'
                    }`}
                  >
                    Versions
                  </button>
                </div>
              </div>

              {activeTab === 'execute' ? (
                <>
                  <div className="bg-white rounded-lg shadow p-6">
                    <h2 className="text-xl font-semibold text-gray-800 mb-4">
                      Run Function: {selectedFunction}
                    </h2>
                    
                    <div className="space-y-4">
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-2">
                          Parameters (JSON)
                        </label>
                        <textarea
                          value={params}
                          onChange={(e) => setParams(e.target.value)}
                          className="w-full h-32 px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono text-sm"
                          placeholder='{"key": "value"}'
                        />
                      </div>
                      
                      <button
                        onClick={() => handleRunFunction(selectedFunction)}
                        disabled={runFunctionMutation.isPending}
                        className="px-6 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition disabled:opacity-50"
                      >
                        {runFunctionMutation.isPending ? 'Running...' : 'Run Function'}
                      </button>
                      
                      {runFunctionMutation.data && (
                        <div className="mt-4 p-4 bg-gray-50 rounded-lg">
                          <div className="text-sm font-semibold text-gray-700 mb-2">Result:</div>
                          <pre className="text-sm font-mono overflow-x-auto">
                            {JSON.stringify(runFunctionMutation.data.result, null, 2)}
                          </pre>
                          {runFunctionMutation.data.error && (
                            <div className="mt-2 text-sm text-red-600">
                              Error: {JSON.stringify(runFunctionMutation.data.error, null, 2)}
                            </div>
                          )}
                          <div className="mt-2 text-xs text-gray-500">
                            Execution time: {runFunctionMutation.data.executionTime}ms
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                  
                  {/* Execution Logs */}
                  <div className="bg-white rounded-lg shadow p-6">
                    <h2 className="text-xl font-semibold text-gray-800 mb-4">Execution Logs</h2>
                    <FunctionLogsView logs={executionLogs} />
                  </div>
                </>
              ) : (
                <div className="bg-white rounded-lg shadow p-6">
                  <FunctionVersions functionId={selectedFunction} />
                </div>
              )}
            </>
          ) : (
            <div className="bg-white rounded-lg shadow p-6">
              <div className="text-center text-gray-500 py-12">
                Select a function to run it
              </div>
            </div>
          )}
        </div>
      </div>
      
      {/* Execution History */}
      <div className="bg-white rounded-lg shadow p-6">
        <h2 className="text-xl font-semibold text-gray-800 mb-4">Execution History</h2>
        
        {logs.length === 0 ? (
          <div className="text-gray-500">No execution history yet</div>
        ) : (
          <div className="space-y-4">
            {logs.slice(0, 20).map((log, index) => (
              <div key={index} className="border border-gray-200 rounded-lg p-4">
                <div className="flex items-center justify-between mb-2">
                  <div className="font-semibold text-gray-800">{log.functionName}</div>
                  <div className="text-xs text-gray-500">
                    {new Date(log.timestamp).toLocaleString()}
                  </div>
                </div>
                
                <div className="text-sm text-gray-600 mb-2">
                  Params: <code className="bg-gray-100 px-2 py-1 rounded">{JSON.stringify(log.params)}</code>
                </div>
                
                {log.error ? (
                  <div className="text-sm text-red-600">
                    Error: {log.error.message}
                  </div>
                ) : (
                  <div className="text-sm text-gray-700">
                    Result: <code className="bg-gray-100 px-2 py-1 rounded">{JSON.stringify(log.result)}</code>
                  </div>
                )}
                
                <div className="text-xs text-gray-500 mt-2">
                  Execution time: {log.executionTime}ms | Logs: {log.logs?.length || 0} entries
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// Function Logs View Component
function FunctionLogsView({ logs }) {
  const logsEndRef = useRef(null);
  
  useEffect(() => {
    logsEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [logs]);
  
  return (
    <div className="bg-gray-900 text-green-400 font-mono text-sm p-4 rounded-lg h-64 overflow-y-auto">
      {logs.length === 0 ? (
        <div className="text-gray-500">No logs yet. Run a function to see logs here.</div>
      ) : (
        logs.map((log, index) => (
          <div key={index} className="mb-1">
            <span className="text-gray-500">
              [{log.timestamp ? new Date(log.timestamp).toLocaleTimeString() : 'now'}]
            </span>{' '}
            <span className={log.type === 'error' ? 'text-red-400' : 'text-green-400'}>
              {log.message}
            </span>
          </div>
        ))
      )}
      <div ref={logsEndRef} />
    </div>
  );
}

