import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../api/client';

export default function Compliance() {
  const queryClient = useQueryClient();
  const [selectedProfile, setSelectedProfile] = useState(null);
  const [showDryRun, setShowDryRun] = useState(false);
  const [dryRunResults, setDryRunResults] = useState(null);

  // Fetch current profile
  const { data: profileData, isLoading: isLoadingProfile } = useQuery({
    queryKey: ['compliance-profile'],
    queryFn: () => apiClient.getComplianceProfile(),
    refetchInterval: 5000
  });

  // Fetch all profiles
  const { data: profilesData, isLoading: isLoadingProfiles } = useQuery({
    queryKey: ['compliance-profiles'],
    queryFn: () => apiClient.getComplianceProfiles()
  });

  // Switch profile mutation
  const switchProfileMutation = useMutation({
    mutationFn: (profileName) => apiClient.switchComplianceProfile(profileName),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['compliance-profile'] });
      alert('Compliance profile switched successfully!');
    },
    onError: (error) => {
      alert(`Error switching profile: ${error.message}`);
    }
  });

  // Dry-run mutation
  const dryRunMutation = useMutation({
    mutationFn: (resourceType) => apiClient.runRetentionDryRun(resourceType),
    onSuccess: (data) => {
      setDryRunResults(data.results);
      setShowDryRun(true);
    },
    onError: (error) => {
      alert(`Error running dry-run: ${error.message}`);
    }
  });

  // Execute retention mutation
  const executeRetentionMutation = useMutation({
    mutationFn: (resourceType) => apiClient.executeRetention(resourceType),
    onSuccess: (data) => {
      alert(`Retention job completed: ${data.results.purgedItems.length} items purged`);
      queryClient.invalidateQueries({ queryKey: ['compliance-profile'] });
    },
    onError: (error) => {
      alert(`Error executing retention: ${error.message}`);
    }
  });

  // Generate report mutation
  const generateReportMutation = useMutation({
    mutationFn: (format) => apiClient.generateComplianceReport(format),
    onSuccess: (data, format) => {
      if (format === 'pdf' || format === 'html') {
        // Open in new window
        const newWindow = window.open();
        newWindow.document.write(data);
        newWindow.document.close();
      } else {
        // Download JSON
        const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `compliance-report-${new Date().toISOString()}.json`;
        link.click();
        URL.revokeObjectURL(url);
      }
    },
    onError: (error) => {
      alert(`Error generating report: ${error.message}`);
    }
  });

  const currentProfile = profileData?.profile;
  const profiles = profilesData?.profiles || [];

  if (isLoadingProfile || isLoadingProfiles) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-gray-500">Loading compliance information...</div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold text-gray-800">Compliance & Policy Engine</h1>
        <div className="flex items-center gap-3">
          <button
            onClick={() => generateReportMutation.mutate('json')}
            disabled={generateReportMutation.isPending}
            className="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition disabled:opacity-50"
          >
            📄 Export JSON
          </button>
          <button
            onClick={() => generateReportMutation.mutate('pdf')}
            disabled={generateReportMutation.isPending}
            className="px-4 py-2 bg-green-500 text-white rounded-lg hover:bg-green-600 transition disabled:opacity-50"
          >
            📊 Export PDF
          </button>
        </div>
      </div>

      {/* Current Profile */}
      <div className="bg-white rounded-lg shadow p-6">
        <h2 className="text-xl font-semibold text-gray-800 mb-4">Current Compliance Profile</h2>
        {currentProfile ? (
          <div className="space-y-3">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div>
                <p className="text-sm text-gray-600">Profile</p>
                <p className="font-semibold">{currentProfile.displayName}</p>
              </div>
              <div>
                <p className="text-sm text-gray-600">Retention Days</p>
                <p className="font-semibold">{currentProfile.retentionDays}</p>
              </div>
              <div>
                <p className="text-sm text-gray-600">Encryption</p>
                <p className="font-semibold">{currentProfile.encryptionOfMetadata ? 'Yes' : 'No'}</p>
              </div>
              <div>
                <p className="text-sm text-gray-600">Logging Level</p>
                <p className="font-semibold uppercase">{currentProfile.accessLoggingLevel}</p>
              </div>
            </div>
            <p className="text-sm text-gray-600 mt-4">{currentProfile.description}</p>
          </div>
        ) : (
          <p className="text-gray-500">No profile selected</p>
        )}
      </div>

      {/* Switch Profile */}
      <div className="bg-white rounded-lg shadow p-6">
        <h2 className="text-xl font-semibold text-gray-800 mb-4">Switch Compliance Profile</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {profiles.map((profile) => (
            <div
              key={profile.name}
              className={`p-4 border rounded-lg cursor-pointer transition ${
                currentProfile?.name === profile.name
                  ? 'bg-blue-50 border-blue-300'
                  : 'bg-gray-50 hover:bg-gray-100'
              }`}
              onClick={() => setSelectedProfile(profile.name)}
            >
              <div className="flex items-center justify-between mb-2">
                <h3 className="font-semibold">{profile.displayName}</h3>
                {currentProfile?.name === profile.name && (
                  <span className="px-2 py-1 bg-blue-500 text-white text-xs rounded">Active</span>
                )}
              </div>
              <p className="text-sm text-gray-600 mb-2">{profile.description}</p>
              <div className="text-xs text-gray-500 space-y-1">
                <p>Retention: {profile.retentionDays} days</p>
                <p>Encryption: {profile.encryptionOfMetadata ? 'Yes' : 'No'}</p>
                <p>Rules: {profile.ruleCount}</p>
              </div>
              {selectedProfile === profile.name && currentProfile?.name !== profile.name && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    if (confirm(`Switch to ${profile.displayName} profile?`)) {
                      switchProfileMutation.mutate(profile.name);
                    }
                  }}
                  disabled={switchProfileMutation.isPending}
                  className="mt-3 w-full px-3 py-1 bg-blue-500 text-white rounded hover:bg-blue-600 transition disabled:opacity-50"
                >
                  {switchProfileMutation.isPending ? 'Switching...' : 'Switch to this profile'}
                </button>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Effective Rules */}
      {profileData?.effectiveRules && (
        <div className="bg-white rounded-lg shadow p-6">
          <h2 className="text-xl font-semibold text-gray-800 mb-4">Effective Rules</h2>
          <div className="space-y-2">
            {profileData.effectiveRules.map((rule, index) => (
              <div
                key={index}
                className={`p-3 border-l-4 rounded ${
                  rule.enabled
                    ? 'bg-green-50 border-green-500'
                    : 'bg-gray-50 border-gray-300'
                }`}
              >
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-semibold">{rule.name}</h3>
                    <p className="text-sm text-gray-600">
                      Type: {rule.type} | Category: {rule.category}
                    </p>
                  </div>
                  <span
                    className={`px-2 py-1 rounded text-xs ${
                      rule.enabled
                        ? 'bg-green-100 text-green-800'
                        : 'bg-gray-100 text-gray-800'
                    }`}
                  >
                    {rule.enabled ? 'Enabled' : 'Disabled'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Retention Management */}
      <div className="bg-white rounded-lg shadow p-6">
        <h2 className="text-xl font-semibold text-gray-800 mb-4">Data Retention</h2>
        <div className="flex items-center gap-3 mb-4">
          <button
            onClick={() => dryRunMutation.mutate(null)}
            disabled={dryRunMutation.isPending}
            className="px-4 py-2 bg-yellow-500 text-white rounded-lg hover:bg-yellow-600 transition disabled:opacity-50"
          >
            🔍 Run Dry-Run
          </button>
          <button
            onClick={() => {
              if (confirm('Are you sure you want to execute the retention job? This will permanently delete data.')) {
                executeRetentionMutation.mutate(null);
              }
            }}
            disabled={executeRetentionMutation.isPending || !dryRunResults}
            className="px-4 py-2 bg-red-500 text-white rounded-lg hover:bg-red-600 transition disabled:opacity-50"
          >
            🗑️ Execute Retention
          </button>
        </div>

        {showDryRun && dryRunResults && (
          <div className="mt-4 p-4 bg-gray-50 rounded-lg">
            <h3 className="font-semibold mb-2">Dry-Run Results</h3>
            <div className="space-y-2 text-sm">
              <p><strong>Total Items:</strong> {dryRunResults.totalItems}</p>
              <p><strong>Items to Purge:</strong> {dryRunResults.itemsToPurge.length}</p>
              <p><strong>Items to Keep:</strong> {dryRunResults.itemsToKeep}</p>
              <p><strong>Violations:</strong> {dryRunResults.violations.length}</p>

              {dryRunResults.itemsToPurge.length > 0 && (
                <div className="mt-4">
                  <h4 className="font-semibold mb-2">Items to be Purged:</h4>
                  <div className="max-h-64 overflow-y-auto">
                    <table className="min-w-full text-xs">
                      <thead>
                        <tr className="bg-gray-200">
                          <th className="px-2 py-1">Key</th>
                          <th className="px-2 py-1">Type</th>
                          <th className="px-2 py-1">Age (days)</th>
                          <th className="px-2 py-1">Rule</th>
                        </tr>
                      </thead>
                      <tbody>
                        {dryRunResults.itemsToPurge.slice(0, 50).map((item, idx) => (
                          <tr key={idx} className="border-b">
                            <td className="px-2 py-1">{item.key}</td>
                            <td className="px-2 py-1">{item.type}</td>
                            <td className="px-2 py-1">{item.age}</td>
                            <td className="px-2 py-1">{item.rule}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {dryRunResults.itemsToPurge.length > 50 && (
                      <p className="text-xs text-gray-500 mt-2">
                        Showing first 50 of {dryRunResults.itemsToPurge.length} items
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

