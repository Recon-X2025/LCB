import { useQuery } from '@tanstack/react-query';
import { useNavigate, useLocation } from 'react-router-dom';
import { apiClient } from '../api/client';
import { useStore } from '../store/useStore';

function SidebarLink({ to, label, icon }) {
  const location = useLocation();
  const navigate = useNavigate();
  const isActive = location.pathname === to;
  
  return (
    <button
      onClick={() => navigate(to)}
      className={`w-full text-left px-4 py-3 rounded-lg transition ${
        isActive
          ? 'bg-blue-100 text-blue-800 border border-blue-200'
          : 'bg-white hover:bg-gray-100 text-gray-700'
      }`}
    >
      <div className="flex items-center gap-2">
        {icon && <span>{icon}</span>}
        <span className="font-medium">{label}</span>
      </div>
    </button>
  );
}

export default function Sidebar() {
  const navigate = useNavigate();
  const location = useLocation();
  const { sidebarOpen, setSelectedServiceId } = useStore();
  
  // Auto-refresh services every 3 seconds
  const { data, isLoading } = useQuery({
    queryKey: ['services'],
    queryFn: () => apiClient.getServices(),
    refetchInterval: 3000
  });
  
  const services = data?.services || [];
  
  const handleServiceClick = (serviceId) => {
    setSelectedServiceId(serviceId);
    navigate(`/services/${serviceId}`);
  };
  
  if (!sidebarOpen) return null;
  
  return (
    <aside className="w-64 bg-gray-50 border-r border-gray-200 h-full overflow-y-auto">
      <div className="p-4">
        <div className="mb-4 space-y-2">
          <SidebarLink to="/dashboard" label="Dashboard" icon="📊" />
          <SidebarLink to="/functions" label="Functions" icon="⚡" />
          <SidebarLink to="/storage" label="Storage" icon="💾" />
          <SidebarLink to="/cluster" label="Cluster" icon="🌐" />
          <SidebarLink to="/cluster/federation" label="Federation" icon="🌍" />
          <SidebarLink to="/edge/dashboard" label="Edge Dashboard" icon="📡" />
          <SidebarLink to="/models/audit" label="Model Audit" icon="📊" />
          <SidebarLink to="/notebook" label="Notebook" icon="📓" />
          <SidebarLink to="/tenants" label="Tenants" icon="🏢" />
          <SidebarLink to="/mesh" label="Service Mesh" icon="🕸️" />
          <SidebarLink to="/search" label="Search" icon="🔍" />
          <SidebarLink to="/analytics" label="Analytics" icon="📊" />
          <SidebarLink to="/policy" label="Policy" icon="🛡️" />
          <SidebarLink to="/plugins" label="Plugins" icon="🔌" />
          <SidebarLink to="/users" label="Users" icon="👥" />
          <SidebarLink to="/compute" label="Compute" icon="⚙️" />
          <SidebarLink to="/monitoring" label="Monitoring" icon="📈" />
          <SidebarLink to="/secrets" label="Secrets" icon="🔐" />
          <SidebarLink to="/containers" label="Containers" icon="📦" />
          <SidebarLink to="/packages" label="Packages" icon="📚" />
          <SidebarLink to="/billing" label="Billing" icon="💰" />
          <SidebarLink to="/automations" label="Automations" icon="🤖" />
          <SidebarLink to="/sync" label="Sync & Snapshots" icon="💾" />
          <SidebarLink to="/compliance" label="Compliance" icon="📋" />
          <SidebarLink to="/alerts" label="Alerts" icon="🚨" />
          <SidebarLink to="/audit-log" label="Audit Log" icon="📜" />
          <SidebarLink to="/settings/regions" label="Region Migration" icon="🌍" />
        </div>
        
        <h2 className="text-lg font-semibold text-gray-800 mb-4 mt-6">Services</h2>
        
        {isLoading ? (
          <div className="text-sm text-gray-500">Loading services...</div>
        ) : services.length === 0 ? (
          <div className="text-sm text-gray-500">No services available</div>
        ) : (
          <div className="space-y-2">
            {services.map((service) => {
              const isActive = location.pathname === `/services/${service.id}`;
              return (
                <button
                  key={service.id}
                  onClick={() => handleServiceClick(service.id)}
                  className={`w-full text-left px-4 py-3 rounded-lg transition ${
                    isActive
                      ? 'bg-blue-100 text-blue-800 border border-blue-200'
                      : 'bg-white hover:bg-gray-100 text-gray-700'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="font-medium">{service.name}</div>
                      <div className="text-xs text-gray-500 mt-1">{service.description}</div>
                    </div>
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
                </button>
              );
            })}
          </div>
        )}
      </div>
    </aside>
  );
}

