import { useEffect, useRef } from 'react';
import { useStore } from '../store/useStore';

export default function LogsWindow({ serviceId }) {
  const { serviceLogs } = useStore();
  const logs = serviceLogs[serviceId] || [];
  const logsEndRef = useRef(null);
  
  const scrollToBottom = () => {
    logsEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };
  
  useEffect(() => {
    scrollToBottom();
  }, [logs]);
  
  return (
    <div className="bg-gray-900 text-green-400 font-mono text-sm p-4 rounded-lg h-64 overflow-y-auto">
      {logs.length === 0 ? (
        <div className="text-gray-500">No logs yet...</div>
      ) : (
        logs.map((log, index) => (
          <div key={index} className="mb-1">
            <span className="text-gray-500">[{new Date(log.timestamp).toLocaleTimeString()}]</span>{' '}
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

