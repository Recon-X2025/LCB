import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { apiClient } from '../api/client';
import PublicApps from '../components/PublicApps';

export default function Dashboard() {
  const navigate = useNavigate();
  
  const { data, isLoading } = useQuery({
    queryKey: ['services'],
    queryFn: () => apiClient.getServices(),
    refetchInterval: 3000
  });

  // Fetch active alerts
  const { data: alertsData } = useQuery({
    queryKey: ['active-alerts'],
    queryFn: () => apiClient.getActiveAlerts(),
    refetchInterval: 5000
  });
  
  const services = data?.services || [];
  const runningServices = services.filter(s => s.status === 'running').length;
  const stoppedServices = services.filter(s => s.status === 'stopped').length;
  const activeAlerts = alertsData?.alerts || [];
  const criticalAlerts = activeAlerts.filter(a => a.severity === 'critical').length;
  const errorAlerts = activeAlerts.filter(a => a.severity === 'error').length;
  const warningAlerts = activeAlerts.filter(a => a.severity === 'warning').length;
  
  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-gray-500">Loading services...</div>
      </div>
    );
  }
  
  return (
    <div>
      <h1 className="text-3xl font-bold text-gray-800 mb-6">Dashboard</h1>
      
      <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-6 mb-8">
        <div className="bg-white rounded-lg shadow p-6">
          <div className="text-sm text-gray-600 mb-2">Total Services</div>
          <div className="text-3xl font-bold text-gray-800">{services.length}</div>
        </div>
        <div className="bg-white rounded-lg shadow p-6">
          <div className="text-sm text-gray-600 mb-2">Running</div>
          <div className="text-3xl font-bold text-green-600">{runningServices}</div>
        </div>
        <div className="bg-white rounded-lg shadow p-6">
          <div className="text-sm text-gray-600 mb-2">Stopped</div>
          <div className="text-3xl font-bold text-gray-600">{stoppedServices}</div>
        </div>
        <div className="bg-white rounded-lg shadow p-6">
          <div className="text-sm text-gray-600 mb-2">Active Alerts</div>
          <div className="text-3xl font-bold text-orange-600">{activeAlerts.length}</div>
        </div>
        <div className="bg-white rounded-lg shadow p-6">
          <div className="text-sm text-gray-600 mb-2">Critical</div>
          <div className="text-3xl font-bold text-red-600">{criticalAlerts}</div>
        </div>
        <div className="bg-white rounded-lg shadow p-6">
          <div className="text-sm text-gray-600 mb-2">Warnings</div>
          <div className="text-3xl font-bold text-yellow-600">{warningAlerts}</div>
        </div>
      </div>

      {/* Active Alerts Section */}
      {activeAlerts.length > 0 && (
        <div className="bg-white rounded-lg shadow mb-8">
          <div className="p-6 border-b border-gray-200">
            <h2 className="text-xl font-semibold text-gray-800">Active Alerts</h2>
          </div>
          <div className="p-6">
            <div className="space-y-3">
              {activeAlerts.slice(0, 5).map((alert) => (
                <div
                  key={alert.ruleId}
                  className={`p-4 border-l-4 rounded ${
                    alert.severity === 'critical' ? 'bg-red-50 border-red-500' :
                    alert.severity === 'error' ? 'bg-orange-50 border-orange-500' :
                    alert.severity === 'warning' ? 'bg-yellow-50 border-yellow-500' :
                    'bg-blue-50 border-blue-500'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="font-semibold text-gray-800">{alert.ruleName}</h3>
                      <p className="text-sm text-gray-600 mt-1">{alert.message}</p>
                    </div>
                    <span className={`px-2 py-1 rounded text-xs font-medium ${
                      alert.severity === 'critical' ? 'bg-red-100 text-red-800' :
                      alert.severity === 'error' ? 'bg-orange-100 text-orange-800' :
                      alert.severity === 'warning' ? 'bg-yellow-100 text-yellow-800' :
                      'bg-blue-100 text-blue-800'
                    }`}>
                      {alert.severity}
                    </span>
                  </div>
                  <p className="text-xs text-gray-500 mt-2">
                    Triggered {new Date(alert.triggeredAt).toLocaleString()}
                  </p>
                </div>
              ))}
            </div>
            {activeAlerts.length > 5 && (
              <button
                onClick={() => navigate('/alerts')}
                className="mt-4 text-blue-600 hover:text-blue-800 text-sm font-medium"
              >
                View all {activeAlerts.length} alerts →
              </button>
            )}
          </div>
        </div>
      )}

      {/* Public Apps Section */}
      <div className="mb-8">
        <PublicApps />
      </div>
      
      <div className="bg-white rounded-lg shadow">
        <div className="p-6 border-b border-gray-200">
          <h2 className="text-xl font-semibold text-gray-800">Services</h2>
        </div>
        <div className="p-6">
          {services.length === 0 ? (
            <div className="text-gray-500 text-center py-8">No services available</div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {services.map((service) => (
                <div
                  key={service.id}
                  onClick={() => navigate(`/services/${service.id}`)}
                  className="border border-gray-200 rounded-lg p-4 hover:shadow-md transition cursor-pointer"
                >
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="font-semibold text-gray-800">{service.name}</h3>
                    <span
                      className={`px-2 py-1 rounded text-xs font-medium ${
                        service.status === 'running'
                          ? 'bg-green-100 text-green-800'
                          : 'bg-gray-100 text-gray-800'
                      }`}
                    >
                      {service.status}
                    </span>
                  </div>
                  <p className="text-sm text-gray-600 mb-3">{service.description}</p>
                  <div className="text-xs text-gray-500">Version: {service.version}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

