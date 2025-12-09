import { useParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../api/client';
import { useStore } from '../store/useStore';
import LogsWindow from '../components/LogsWindow';
import DataBrowser from '../components/DataBrowser';
import { useEffect } from 'react';

export default function ServiceDetail() {
  const { serviceId } = useParams();
  const { addLog } = useStore();
  const queryClient = useQueryClient();
  
  // Fetch services list (auto-refresh every 3 seconds)
  const { data: servicesData } = useQuery({
    queryKey: ['services'],
    queryFn: () => apiClient.getServices(),
    refetchInterval: 3000
  });
  
  const service = servicesData?.services?.find(s => s.id === serviceId);
  
  const startMutation = useMutation({
    mutationFn: () => apiClient.startService(serviceId),
    onSuccess: () => {
      addLog(serviceId, { type: 'info', message: 'Service started successfully', timestamp: new Date() });
      queryClient.invalidateQueries({ queryKey: ['services'] });
    },
    onError: (err) => {
      addLog(serviceId, { type: 'error', message: `Failed to start service: ${err.message}`, timestamp: new Date() });
    }
  });
  
  const stopMutation = useMutation({
    mutationFn: () => apiClient.stopService(serviceId),
    onSuccess: () => {
      addLog(serviceId, { type: 'info', message: 'Service stopped successfully', timestamp: new Date() });
      queryClient.invalidateQueries({ queryKey: ['services'] });
    },
    onError: (err) => {
      addLog(serviceId, { type: 'error', message: `Failed to stop service: ${err.message}`, timestamp: new Date() });
    }
  });
  
  useEffect(() => {
    if (service) {
      addLog(serviceId, { type: 'info', message: `Viewing service: ${service.name}`, timestamp: new Date() });
    }
  }, [serviceId, service, addLog]);
  
  if (!service) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-gray-500">Service not found</div>
      </div>
    );
  }
  
  const handleStart = () => {
    startMutation.mutate();
  };
  
  const handleStop = () => {
    stopMutation.mutate();
  };
  
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-gray-800">{service.name}</h1>
          <p className="text-gray-600 mt-1">{service.description}</p>
        </div>
        <div className="flex items-center gap-4">
          <span
            className={`px-4 py-2 rounded-lg text-sm font-medium ${
              service.status === 'running'
                ? 'bg-green-100 text-green-800'
                : 'bg-gray-100 text-gray-800'
            }`}
          >
            {service.status}
          </span>
          {service.status === 'running' ? (
            <button
              onClick={handleStop}
              disabled={stopMutation.isPending}
              className="px-6 py-2 bg-red-500 text-white rounded-lg hover:bg-red-600 transition disabled:opacity-50"
            >
              {stopMutation.isPending ? 'Stopping...' : 'Stop'}
            </button>
          ) : (
            <button
              onClick={handleStart}
              disabled={startMutation.isPending}
              className="px-6 py-2 bg-green-500 text-white rounded-lg hover:bg-green-600 transition disabled:opacity-50"
            >
              {startMutation.isPending ? 'Starting...' : 'Start'}
            </button>
          )}
        </div>
      </div>
      
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-lg shadow p-6">
          <h2 className="text-xl font-semibold text-gray-800 mb-4">Logs</h2>
          <LogsWindow serviceId={serviceId} />
        </div>
        
        <div className="bg-white rounded-lg shadow p-6">
          <h2 className="text-xl font-semibold text-gray-800 mb-4">Data Browser</h2>
          <DataBrowser serviceId={serviceId} serviceType={service.type} />
        </div>
      </div>
      
      <div className="bg-white rounded-lg shadow p-6">
        <h2 className="text-xl font-semibold text-gray-800 mb-4">Service Information</h2>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <div className="text-sm text-gray-600">ID</div>
            <div className="font-mono text-sm">{service.id}</div>
          </div>
          <div>
            <div className="text-sm text-gray-600">Version</div>
            <div className="text-sm">{service.version}</div>
          </div>
          <div>
            <div className="text-sm text-gray-600">Status</div>
            <div className="text-sm">{service.status}</div>
          </div>
          <div>
            <div className="text-sm text-gray-600">Type</div>
            <div className="text-sm">{service.type || 'N/A'}</div>
          </div>
        </div>
      </div>
    </div>
  );
}

