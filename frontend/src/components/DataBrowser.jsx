import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../api/client';
import { useStore } from '../store/useStore';

export default function DataBrowser({ serviceId, serviceType }) {
  const { addLog } = useStore();
  const queryClient = useQueryClient();
  
  // KV Store Browser
  if (serviceType === 'kv-store' || serviceId === 'kv-store') {
    return <KVStoreBrowser serviceId={serviceId} addLog={addLog} />;
  }
  
  // Queue Browser
  if (serviceType === 'queue' || serviceId === 'queue') {
    return <QueueBrowser serviceId={serviceId} addLog={addLog} />;
  }
  
  // File Storage Browser
  if (serviceType === 'file-storage' || serviceId === 'file-storage') {
    return <FileStorageBrowser serviceId={serviceId} addLog={addLog} />;
  }
  
  // Event Bus Browser
  if (serviceType === 'event-bus' || serviceId === 'event-bus') {
    return <EventBusBrowser serviceId={serviceId} addLog={addLog} />;
  }
  
  // Function Runner Browser
  if (serviceType === 'function-runner' || serviceId === 'function-runner') {
    return <FunctionRunnerBrowser serviceId={serviceId} addLog={addLog} />;
  }
  
  return <div className="text-gray-500">No data browser available for this service type</div>;
}

// KV Store Browser
function KVStoreBrowser({ serviceId, addLog }) {
  const [key, setKey] = useState('');
  const [value, setValue] = useState('');
  const queryClient = useQueryClient();
  
  const { data, isLoading } = useQuery({
    queryKey: ['kv', key],
    queryFn: () => apiClient.kvGet(key),
    enabled: !!key,
    retry: false
  });
  
  const setMutation = useMutation({
    mutationFn: () => apiClient.kvSet(key, value),
    onSuccess: () => {
      addLog(serviceId, { type: 'info', message: `Set key: ${key}`, timestamp: new Date() });
      queryClient.invalidateQueries({ queryKey: ['kv', key] });
      setValue('');
    },
    onError: (err) => {
      addLog(serviceId, { type: 'error', message: `Failed to set key: ${err.message}`, timestamp: new Date() });
    }
  });
  
  const deleteMutation = useMutation({
    mutationFn: () => apiClient.kvDelete(key),
    onSuccess: () => {
      addLog(serviceId, { type: 'info', message: `Deleted key: ${key}`, timestamp: new Date() });
      queryClient.invalidateQueries({ queryKey: ['kv', key] });
      setKey('');
      setValue('');
    },
    onError: (err) => {
      addLog(serviceId, { type: 'error', message: `Failed to delete key: ${err.message}`, timestamp: new Date() });
    }
  });
  
  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        <input
          type="text"
          placeholder="Key"
          value={key}
          onChange={(e) => setKey(e.target.value)}
          className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
        <button
          onClick={() => queryClient.invalidateQueries({ queryKey: ['kv', key] })}
          className="px-4 py-2 bg-gray-100 hover:bg-gray-200 rounded-lg transition"
        >
          Get
        </button>
      </div>
      
      {data && !data.error && (
        <div className="bg-gray-50 p-3 rounded-lg">
          <div className="text-sm text-gray-600 mb-1">Value:</div>
          <div className="font-mono text-sm">{JSON.stringify(data.value, null, 2)}</div>
        </div>
      )}
      
      <div className="flex gap-2">
        <input
          type="text"
          placeholder="Value (JSON)"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
        <button
          onClick={() => setMutation.mutate()}
          disabled={!key || !value}
          className="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition disabled:opacity-50"
        >
          Set
        </button>
        <button
          onClick={() => deleteMutation.mutate()}
          disabled={!key}
          className="px-4 py-2 bg-red-500 text-white rounded-lg hover:bg-red-600 transition disabled:opacity-50"
        >
          Delete
        </button>
      </div>
    </div>
  );
}

// Queue Browser
function QueueBrowser({ serviceId, addLog }) {
  const [queueName, setQueueName] = useState('default');
  const [message, setMessage] = useState('');
  const queryClient = useQueryClient();
  
  const { data: sizeData } = useQuery({
    queryKey: ['queue-size', queueName],
    queryFn: () => apiClient.queueSize(queueName),
    refetchInterval: 2000
  });
  
  const enqueueMutation = useMutation({
    mutationFn: () => apiClient.queueEnqueue(queueName, message),
    onSuccess: () => {
      addLog(serviceId, { type: 'info', message: `Enqueued message to ${queueName}`, timestamp: new Date() });
      queryClient.invalidateQueries({ queryKey: ['queue-size', queueName] });
      setMessage('');
    }
  });
  
  const dequeueMutation = useMutation({
    mutationFn: () => apiClient.queueDequeue(queueName),
    onSuccess: (data) => {
      addLog(serviceId, { type: 'info', message: `Dequeued: ${JSON.stringify(data.item)}`, timestamp: new Date() });
      queryClient.invalidateQueries({ queryKey: ['queue-size', queueName] });
    }
  });
  
  return (
    <div className="space-y-4">
      <div>
        <input
          type="text"
          placeholder="Queue Name"
          value={queueName}
          onChange={(e) => setQueueName(e.target.value)}
          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
      </div>
      
      <div className="bg-gray-50 p-3 rounded-lg">
        <div className="text-sm text-gray-600">Queue Size: <span className="font-semibold">{sizeData?.size || 0}</span></div>
      </div>
      
      <div className="flex gap-2">
        <input
          type="text"
          placeholder="Message"
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
        <button
          onClick={() => enqueueMutation.mutate()}
          disabled={!message}
          className="px-4 py-2 bg-green-500 text-white rounded-lg hover:bg-green-600 transition disabled:opacity-50"
        >
          Enqueue
        </button>
        <button
          onClick={() => dequeueMutation.mutate()}
          className="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition"
        >
          Dequeue
        </button>
      </div>
    </div>
  );
}

// File Storage Browser
function FileStorageBrowser({ serviceId, addLog }) {
  const [filename, setFilename] = useState('');
  const [content, setContent] = useState('');
  const queryClient = useQueryClient();
  
  const { data } = useQuery({
    queryKey: ['file', filename],
    queryFn: () => apiClient.fileGet(filename),
    enabled: !!filename,
    retry: false
  });
  
  const uploadMutation = useMutation({
    mutationFn: () => apiClient.fileUpload(filename, content),
    onSuccess: () => {
      addLog(serviceId, { type: 'info', message: `Uploaded file: ${filename}`, timestamp: new Date() });
      setFilename('');
      setContent('');
    }
  });
  
  const deleteMutation = useMutation({
    mutationFn: () => apiClient.fileDelete(filename),
    onSuccess: () => {
      addLog(serviceId, { type: 'info', message: `Deleted file: ${filename}`, timestamp: new Date() });
      queryClient.invalidateQueries({ queryKey: ['file', filename] });
      setFilename('');
      setContent('');
    }
  });
  
  return (
    <div className="space-y-4">
      <div>
        <input
          type="text"
          placeholder="Filename"
          value={filename}
          onChange={(e) => setFilename(e.target.value)}
          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
      </div>
      
      {data && !data.error && (
        <div className="bg-gray-50 p-3 rounded-lg">
          <div className="text-sm text-gray-600 mb-2">Content:</div>
          <textarea
            readOnly
            value={data.content || ''}
            className="w-full h-32 px-3 py-2 border border-gray-300 rounded-lg font-mono text-sm"
          />
        </div>
      )}
      
      <div>
        <textarea
          placeholder="File Content"
          value={content}
          onChange={(e) => setContent(e.target.value)}
          className="w-full h-32 px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono text-sm"
        />
      </div>
      
      <div className="flex gap-2">
        <button
          onClick={() => uploadMutation.mutate()}
          disabled={!filename || !content}
          className="px-4 py-2 bg-green-500 text-white rounded-lg hover:bg-green-600 transition disabled:opacity-50"
        >
          Upload
        </button>
        <button
          onClick={() => deleteMutation.mutate()}
          disabled={!filename}
          className="px-4 py-2 bg-red-500 text-white rounded-lg hover:bg-red-600 transition disabled:opacity-50"
        >
          Delete
        </button>
      </div>
    </div>
  );
}

// Event Bus Browser
function EventBusBrowser({ serviceId, addLog }) {
  const [topic, setTopic] = useState('default');
  const [event, setEvent] = useState('');
  const [eventData, setEventData] = useState('{}');
  const queryClient = useQueryClient();
  
  const { data: history } = useQuery({
    queryKey: ['event-history', topic],
    queryFn: () => apiClient.eventHistory(topic, 20),
    refetchInterval: 3000
  });
  
  const publishMutation = useMutation({
    mutationFn: () => {
      const data = JSON.parse(eventData || '{}');
      return apiClient.eventPublish(topic, event, data);
    },
    onSuccess: () => {
      addLog(serviceId, { type: 'info', message: `Published event ${event} to ${topic}`, timestamp: new Date() });
      queryClient.invalidateQueries({ queryKey: ['event-history', topic] });
      setEvent('');
      setEventData('{}');
    }
  });
  
  return (
    <div className="space-y-4">
      <div>
        <input
          type="text"
          placeholder="Topic"
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
      </div>
      
      <div className="flex gap-2">
        <input
          type="text"
          placeholder="Event Name"
          value={event}
          onChange={(e) => setEvent(e.target.value)}
          className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
        <button
          onClick={() => publishMutation.mutate()}
          disabled={!event}
          className="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition disabled:opacity-50"
        >
          Publish
        </button>
      </div>
      
      <div>
        <textarea
          placeholder="Event Data (JSON)"
          value={eventData}
          onChange={(e) => setEventData(e.target.value)}
          className="w-full h-24 px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono text-sm"
        />
      </div>
      
      <div className="bg-gray-50 p-3 rounded-lg max-h-64 overflow-y-auto">
        <div className="text-sm font-semibold text-gray-700 mb-2">Recent Events:</div>
        {history?.events?.length > 0 ? (
          <div className="space-y-2">
            {history.events.slice().reverse().map((evt, idx) => (
              <div key={idx} className="text-xs bg-white p-2 rounded border">
                <div className="font-semibold">{evt.event}</div>
                <div className="text-gray-500">{new Date(evt.timestamp).toLocaleString()}</div>
                <div className="mt-1 font-mono">{JSON.stringify(evt.data)}</div>
              </div>
            ))}
          </div>
        ) : (
          <div className="text-sm text-gray-500">No events yet</div>
        )}
      </div>
    </div>
  );
}

// Function Runner Browser
function FunctionRunnerBrowser({ serviceId, addLog }) {
  const [functionName, setFunctionName] = useState('');
  const [code, setCode] = useState('return params;');
  const [params, setParams] = useState('{}');
  const queryClient = useQueryClient();
  
  const { data: funcData } = useQuery({
    queryKey: ['function', functionName],
    queryFn: () => apiClient.functionGet(functionName),
    enabled: !!functionName,
    retry: false
  });
  
  const registerMutation = useMutation({
    mutationFn: () => apiClient.functionRegister(functionName, code),
    onSuccess: () => {
      addLog(serviceId, { type: 'info', message: `Registered function: ${functionName}`, timestamp: new Date() });
      queryClient.invalidateQueries({ queryKey: ['function', functionName] });
    }
  });
  
  const executeMutation = useMutation({
    mutationFn: () => {
      const paramsObj = JSON.parse(params || '{}');
      return apiClient.functionExecute(functionName, paramsObj);
    },
    onSuccess: (data) => {
      addLog(serviceId, { type: 'info', message: `Executed function: ${functionName}, result: ${JSON.stringify(data.result)}`, timestamp: new Date() });
    }
  });
  
  return (
    <div className="space-y-4">
      <div>
        <input
          type="text"
          placeholder="Function Name"
          value={functionName}
          onChange={(e) => setFunctionName(e.target.value)}
          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
      </div>
      
      <div>
        <textarea
          placeholder="Function Code (JavaScript)"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          className="w-full h-40 px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono text-sm"
        />
      </div>
      
      <div className="flex gap-2">
        <button
          onClick={() => registerMutation.mutate()}
          disabled={!functionName || !code}
          className="px-4 py-2 bg-green-500 text-white rounded-lg hover:bg-green-600 transition disabled:opacity-50"
        >
          Register
        </button>
        <button
          onClick={() => executeMutation.mutate()}
          disabled={!functionName}
          className="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition disabled:opacity-50"
        >
          Execute
        </button>
      </div>
      
      <div>
        <textarea
          placeholder="Parameters (JSON)"
          value={params}
          onChange={(e) => setParams(e.target.value)}
          className="w-full h-20 px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono text-sm"
        />
      </div>
      
      {executeMutation.data && (
        <div className="bg-gray-50 p-3 rounded-lg">
          <div className="text-sm text-gray-600 mb-1">Result:</div>
          <div className="font-mono text-sm">{JSON.stringify(executeMutation.data.result, null, 2)}</div>
        </div>
      )}
    </div>
  );
}

