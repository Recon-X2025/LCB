import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../api/client';

export default function PublicApps() {
  const { data, isLoading, refetch } = useQuery({
    queryKey: ['public-apps'],
    queryFn: () => apiClient.getPublicApps(),
    refetchInterval: 5000
  });

  const apps = data?.apps || [];

  const getStatusBadge = (status) => {
    if (status === 'running') {
      return <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-green-100 text-green-800">🟢 Running</span>;
    } else if (status === 'stopped') {
      return <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-gray-100 text-gray-800">⚫ Stopped</span>;
    } else {
      return <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-yellow-100 text-yellow-800">🔴 Not Installed</span>;
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-gray-500">Loading apps...</div>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-lg shadow">
      <div className="p-6 border-b border-gray-200">
        <h2 className="text-xl font-semibold text-gray-800">Public Apps</h2>
        <p className="text-sm text-gray-600 mt-1">Access your deployed applications</p>
      </div>
      <div className="p-6">
        {apps.length === 0 ? (
          <div className="text-gray-500 text-center py-8">No public apps available</div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {apps.map((app) => (
              <div
                key={app.id}
                className="border border-gray-200 rounded-lg p-4 hover:shadow-md transition"
              >
                <div className="flex items-center justify-between mb-2">
                  <h3 className="font-semibold text-gray-800 capitalize">{app.name}</h3>
                  {getStatusBadge(app.status)}
                </div>
                <p className="text-sm text-gray-600 mb-3">{app.description}</p>
                <div className="flex items-center justify-between">
                  <a
                    href={`http://localhost:3001${app.url}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-blue-600 hover:text-blue-800 text-sm font-medium"
                  >
                    Open App →
                  </a>
                  <span className="text-xs text-gray-500">{app.url}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

