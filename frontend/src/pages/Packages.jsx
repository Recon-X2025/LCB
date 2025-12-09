import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../api/client';

export default function Packages() {
  const [selectedPackage, setSelectedPackage] = useState(null);
  const [showInstallForm, setShowInstallForm] = useState(false);
  const queryClient = useQueryClient();

  // Fetch packages
  const { data: packagesData, isLoading } = useQuery({
    queryKey: ['packages'],
    queryFn: () => apiClient.getPackages(),
    refetchInterval: 5000
  });

  // Install package mutation
  const installMutation = useMutation({
    mutationFn: (path) => apiClient.installPackage(path),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['packages'] });
      setShowInstallForm(false);
    }
  });

  // Remove package mutation
  const removeMutation = useMutation({
    mutationFn: (name) => apiClient.removePackage(name),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['packages'] });
      setSelectedPackage(null);
    }
  });

  // Enable package mutation
  const enableMutation = useMutation({
    mutationFn: (name) => apiClient.enablePackage(name),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['packages'] });
    }
  });

  // Disable package mutation
  const disableMutation = useMutation({
    mutationFn: (name) => apiClient.disablePackage(name),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['packages'] });
    }
  });

  const packages = packagesData?.packages || [];

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-gray-500">Loading packages...</div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold text-gray-800">Package Manager (LC-PM)</h1>
        <button
          onClick={() => setShowInstallForm(true)}
          className="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition"
        >
          + Install Package
        </button>
      </div>

      {/* Install Package Form */}
      {showInstallForm && (
        <InstallPackageForm
          onSubmit={(path) => installMutation.mutate(path)}
          onCancel={() => setShowInstallForm(false)}
          isLoading={installMutation.isPending}
        />
      )}

      {/* Packages List */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Package List */}
        <div className="lg:col-span-1">
          <div className="bg-white rounded-lg shadow">
            <div className="p-4 border-b border-gray-200">
              <h2 className="text-lg font-semibold text-gray-800">
                Installed Packages ({packages.length})
              </h2>
            </div>
            <div className="divide-y divide-gray-200 max-h-96 overflow-y-auto">
              {packages.length === 0 ? (
                <div className="p-6 text-center text-gray-500">
                  No packages installed. Install your first package to get started.
                </div>
              ) : (
                packages.map((pkg) => (
                  <PackageItem
                    key={pkg.name}
                    pkg={pkg}
                    isSelected={selectedPackage === pkg.name}
                    onSelect={() => setSelectedPackage(pkg.name)}
                    onEnable={() => enableMutation.mutate(pkg.name)}
                    onDisable={() => disableMutation.mutate(pkg.name)}
                    onRemove={() => {
                      if (confirm(`Are you sure you want to remove package "${pkg.name}"?`)) {
                        removeMutation.mutate(pkg.name);
                      }
                    }}
                  />
                ))
              )}
            </div>
          </div>
        </div>

        {/* Package Details */}
        <div className="lg:col-span-2">
          {selectedPackage ? (
            <PackageDetails
              packageName={selectedPackage}
              onClose={() => setSelectedPackage(null)}
            />
          ) : (
            <div className="bg-white rounded-lg shadow p-6">
              <div className="text-center text-gray-500 py-12">
                Select a package to view details
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// Install Package Form Component
function InstallPackageForm({ onSubmit, onCancel, isLoading }) {
  const [path, setPath] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();
    if (path.trim()) {
      onSubmit(path.trim());
      setPath('');
    }
  };

  return (
    <div className="bg-white rounded-lg shadow p-6">
      <h2 className="text-xl font-semibold text-gray-800 mb-4">Install Package</h2>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Package Path *
          </label>
          <input
            type="text"
            value={path}
            onChange={(e) => setPath(e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            placeholder="/path/to/package or ./relative/path"
            required
          />
          <p className="text-xs text-gray-500 mt-1">
            Path to package directory containing package.json
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="submit"
            disabled={isLoading || !path.trim()}
            className="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition disabled:opacity-50"
          >
            {isLoading ? 'Installing...' : 'Install Package'}
          </button>
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition"
          >
            Cancel
          </button>
        </div>
      </form>
    </div>
  );
}

// Package Item Component
function PackageItem({ pkg, isSelected, onSelect, onEnable, onDisable, onRemove }) {
  return (
    <div
      className={`p-4 hover:bg-gray-50 transition cursor-pointer ${
        isSelected ? 'bg-blue-50 border-l-4 border-blue-500' : ''
      }`}
      onClick={onSelect}
    >
      <div className="flex items-start justify-between">
        <div className="flex-1">
          <div className="flex items-center gap-2 mb-2">
            <h3 className="font-semibold text-gray-900">{pkg.name}</h3>
            <span className={`px-2 py-1 text-xs rounded ${
              pkg.enabled ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-800'
            }`}>
              {pkg.enabled ? 'enabled' : 'disabled'}
            </span>
          </div>
          <div className="text-xs text-gray-500 space-y-1">
            <div>Version: {pkg.version}</div>
            {pkg.description && (
              <div className="text-gray-600">{pkg.description}</div>
            )}
            <div className="flex gap-2 mt-2">
              {pkg.exports.lib?.length > 0 && (
                <span className="px-2 py-1 bg-blue-100 text-blue-700 rounded text-xs">
                  {pkg.exports.lib.length} lib
                </span>
              )}
              {pkg.exports.functions?.length > 0 && (
                <span className="px-2 py-1 bg-purple-100 text-purple-700 rounded text-xs">
                  {pkg.exports.functions.length} functions
                </span>
              )}
              {pkg.exports.widgets?.length > 0 && (
                <span className="px-2 py-1 bg-green-100 text-green-700 rounded text-xs">
                  {pkg.exports.widgets.length} widgets
                </span>
              )}
              {pkg.exports.routes?.length > 0 && (
                <span className="px-2 py-1 bg-orange-100 text-orange-700 rounded text-xs">
                  {pkg.exports.routes.length} routes
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1 ml-4" onClick={(e) => e.stopPropagation()}>
          {pkg.enabled ? (
            <button
              onClick={onDisable}
              className="px-2 py-1 text-xs bg-yellow-500 text-white rounded hover:bg-yellow-600 transition"
              title="Disable"
            >
              ⏸
            </button>
          ) : (
            <button
              onClick={onEnable}
              className="px-2 py-1 text-xs bg-green-500 text-white rounded hover:bg-green-600 transition"
              title="Enable"
            >
              ▶
            </button>
          )}
          <button
            onClick={onRemove}
            className="px-2 py-1 text-xs bg-red-500 text-white rounded hover:bg-red-600 transition"
            title="Remove"
          >
            🗑
          </button>
        </div>
      </div>
    </div>
  );
}

// Package Details Component
function PackageDetails({ packageName, onClose }) {
  const { data: packageData, isLoading } = useQuery({
    queryKey: ['package', packageName],
    queryFn: () => apiClient.getPackage(packageName),
    refetchInterval: 2000
  });

  if (isLoading) {
    return (
      <div className="bg-white rounded-lg shadow p-6">
        <div className="text-gray-500">Loading package details...</div>
      </div>
    );
  }

  const pkg = packageData?.package;

  if (!pkg) {
    return (
      <div className="bg-white rounded-lg shadow p-6">
        <div className="text-red-600">Package not found</div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Package Info */}
      <div className="bg-white rounded-lg shadow p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-semibold text-gray-800">Package Details</h2>
          <button
            onClick={onClose}
            className="text-gray-600 hover:text-gray-800"
          >
            ✕
          </button>
        </div>

        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <div className="text-sm font-medium text-gray-700">Name</div>
              <div className="text-gray-900 font-semibold">{pkg.name}</div>
            </div>
            <div>
              <div className="text-sm font-medium text-gray-700">Version</div>
              <div className="text-gray-900">{pkg.version}</div>
            </div>
            <div>
              <div className="text-sm font-medium text-gray-700">Status</div>
              <div className="text-gray-900">
                <span className={`px-2 py-1 text-xs rounded ${
                  pkg.enabled ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-800'
                }`}>
                  {pkg.enabled ? 'enabled' : 'disabled'}
                </span>
              </div>
            </div>
            {pkg.author && (
              <div>
                <div className="text-sm font-medium text-gray-700">Author</div>
                <div className="text-gray-900">{pkg.author}</div>
              </div>
            )}
          </div>

          {pkg.description && (
            <div>
              <div className="text-sm font-medium text-gray-700">Description</div>
              <div className="text-gray-900">{pkg.description}</div>
            </div>
          )}

          <div>
            <div className="text-sm font-medium text-gray-700 mb-2">Exports</div>
            <div className="grid grid-cols-2 gap-4">
              <div className="p-3 bg-blue-50 rounded-lg">
                <div className="text-xs text-gray-600">Lib Modules</div>
                <div className="text-lg font-semibold text-blue-700">
                  {pkg.exports.lib?.length || 0}
                </div>
              </div>
              <div className="p-3 bg-purple-50 rounded-lg">
                <div className="text-xs text-gray-600">Functions</div>
                <div className="text-lg font-semibold text-purple-700">
                  {pkg.exports.functions?.length || 0}
                </div>
              </div>
              <div className="p-3 bg-green-50 rounded-lg">
                <div className="text-xs text-gray-600">Widgets</div>
                <div className="text-lg font-semibold text-green-700">
                  {pkg.exports.widgets?.length || 0}
                </div>
              </div>
              <div className="p-3 bg-orange-50 rounded-lg">
                <div className="text-xs text-gray-600">Routes</div>
                <div className="text-lg font-semibold text-orange-700">
                  {pkg.exports.routes?.length || 0}
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 text-sm">
            <div>
              <div className="text-gray-700">Installed</div>
              <div className="text-gray-900">
                {new Date(pkg.installedAt).toLocaleString()}
              </div>
            </div>
            <div>
              <div className="text-gray-700">Path</div>
              <div className="text-gray-900 font-mono text-xs">{pkg.path}</div>
            </div>
          </div>
        </div>
      </div>

      {/* Export Details */}
      {(pkg.exports.lib?.length > 0 || pkg.exports.functions?.length > 0 || 
        pkg.exports.widgets?.length > 0 || pkg.exports.routes?.length > 0) && (
        <div className="bg-white rounded-lg shadow p-6">
          <h3 className="text-lg font-semibold text-gray-800 mb-4">Export Details</h3>
          <div className="space-y-4">
            {pkg.exports.lib?.length > 0 && (
              <div>
                <div className="text-sm font-medium text-gray-700 mb-2">Lib Modules</div>
                <div className="space-y-1">
                  {pkg.exports.lib.slice(0, 10).map((module, index) => (
                    <div key={index} className="text-xs font-mono text-gray-600 bg-gray-50 p-2 rounded">
                      {module}
                    </div>
                  ))}
                  {pkg.exports.lib.length > 10 && (
                    <div className="text-xs text-gray-500">
                      ... and {pkg.exports.lib.length - 10} more
                    </div>
                  )}
                </div>
              </div>
            )}

            {pkg.exports.functions?.length > 0 && (
              <div>
                <div className="text-sm font-medium text-gray-700 mb-2">Functions</div>
                <div className="space-y-1">
                  {pkg.exports.functions.slice(0, 10).map((func, index) => (
                    <div key={index} className="text-xs font-mono text-gray-600 bg-gray-50 p-2 rounded">
                      {func}
                    </div>
                  ))}
                  {pkg.exports.functions.length > 10 && (
                    <div className="text-xs text-gray-500">
                      ... and {pkg.exports.functions.length - 10} more
                    </div>
                  )}
                </div>
              </div>
            )}

            {pkg.exports.widgets?.length > 0 && (
              <div>
                <div className="text-sm font-medium text-gray-700 mb-2">Widgets</div>
                <div className="space-y-1">
                  {pkg.exports.widgets.slice(0, 10).map((widget, index) => (
                    <div key={index} className="text-xs font-mono text-gray-600 bg-gray-50 p-2 rounded">
                      {widget}
                    </div>
                  ))}
                  {pkg.exports.widgets.length > 10 && (
                    <div className="text-xs text-gray-500">
                      ... and {pkg.exports.widgets.length - 10} more
                    </div>
                  )}
                </div>
              </div>
            )}

            {pkg.exports.routes?.length > 0 && (
              <div>
                <div className="text-sm font-medium text-gray-700 mb-2">Routes</div>
                <div className="space-y-1">
                  {pkg.exports.routes.slice(0, 10).map((route, index) => (
                    <div key={index} className="text-xs font-mono text-gray-600 bg-gray-50 p-2 rounded">
                      {route}
                    </div>
                  ))}
                  {pkg.exports.routes.length > 10 && (
                    <div className="text-xs text-gray-500">
                      ... and {pkg.exports.routes.length - 10} more
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

