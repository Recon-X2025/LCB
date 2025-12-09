import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../api/client';

export default function FunctionVersions({ functionId }) {
  const [selectedVersion, setSelectedVersion] = useState(null);
  const [diffFrom, setDiffFrom] = useState(null);
  const [diffTo, setDiffTo] = useState(null);
  const queryClient = useQueryClient();

  // Fetch versions
  const { data: versionsData, isLoading } = useQuery({
    queryKey: ['function-versions', functionId],
    queryFn: () => apiClient.get(`/functions/${functionId}/versions`),
    enabled: !!functionId
  });

  // Fetch diff
  const { data: diffData } = useQuery({
    queryKey: ['function-diff', functionId, diffFrom, diffTo],
    queryFn: () => {
      const params = new URLSearchParams({ from: diffFrom });
      if (diffTo) params.append('to', diffTo);
      return apiClient.get(`/functions/${functionId}/diff?${params.toString()}`);
    },
    enabled: !!functionId && !!diffFrom
  });

  // Publish version mutation
  const publishMutation = useMutation({
    mutationFn: (version) => {
      return fetch(`/api/functions/${functionId}/publishVersion`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ version })
      }).then(res => res.json());
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['function-versions', functionId] });
      queryClient.invalidateQueries({ queryKey: ['functions'] });
    }
  });

  // Rollback mutation
  const rollbackMutation = useMutation({
    mutationFn: (version) => {
      return fetch(`/api/functions/${functionId}/rollback/${version}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include'
      }).then(res => res.json());
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['function-versions', functionId] });
      queryClient.invalidateQueries({ queryKey: ['functions'] });
    }
  });

  const versions = versionsData?.versions || [];
  const currentVersion = versionsData?.currentVersion;

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-gray-500">Loading versions...</div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-semibold text-gray-800">Function Versions</h2>
        {currentVersion && (
          <div className="text-sm text-gray-600">
            Current: <span className="font-semibold text-blue-600">v{currentVersion}</span>
          </div>
        )}
      </div>

      {/* Version List */}
      <div className="bg-white rounded-lg shadow">
        <div className="p-4 border-b border-gray-200">
          <h3 className="font-semibold text-gray-800">Version History</h3>
        </div>
        <div className="divide-y divide-gray-200">
          {versions.length === 0 ? (
            <div className="p-6 text-center text-gray-500">
              No versions found. Create a new version by updating the function.
            </div>
          ) : (
            versions.map((version) => (
              <VersionItem
                key={version.version}
                version={version}
                isCurrent={version.version === currentVersion}
                onSelect={() => setSelectedVersion(version.version)}
                onPublish={() => publishMutation.mutate(version.version)}
                onRollback={() => rollbackMutation.mutate(version.version)}
                onDiff={() => {
                  setDiffFrom(version.version);
                  setDiffTo(currentVersion);
                }}
              />
            ))
          )}
        </div>
      </div>

      {/* Diff Viewer */}
      {diffFrom && diffData && (
        <div className="bg-white rounded-lg shadow">
          <div className="p-4 border-b border-gray-200 flex items-center justify-between">
            <h3 className="font-semibold text-gray-800">
              Diff: v{diffFrom} → v{diffTo || 'current'}
            </h3>
            <button
              onClick={() => {
                setDiffFrom(null);
                setDiffTo(null);
              }}
              className="text-sm text-gray-600 hover:text-gray-800"
            >
              Close
            </button>
          </div>
          <DiffViewer diff={diffData} />
        </div>
      )}

      {/* Version Details */}
      {selectedVersion && (
        <div className="bg-white rounded-lg shadow">
          <div className="p-4 border-b border-gray-200 flex items-center justify-between">
            <h3 className="font-semibold text-gray-800">Version {selectedVersion} Details</h3>
            <button
              onClick={() => setSelectedVersion(null)}
              className="text-sm text-gray-600 hover:text-gray-800"
            >
              Close
            </button>
          </div>
          <VersionDetails
            functionId={functionId}
            version={selectedVersion}
            onClose={() => setSelectedVersion(null)}
          />
        </div>
      )}
    </div>
  );
}

// Version Item Component
function VersionItem({ version, isCurrent, onSelect, onPublish, onRollback, onDiff }) {
  return (
    <div className="p-4 hover:bg-gray-50 transition">
      <div className="flex items-start justify-between">
        <div className="flex-1">
          <div className="flex items-center gap-2 mb-2">
            <span className="font-semibold text-gray-900">v{version.version}</span>
            {isCurrent && (
              <span className="px-2 py-1 bg-blue-100 text-blue-800 text-xs rounded font-medium">
                Current
              </span>
            )}
            <span className="text-xs text-gray-500">
              {new Date(version.createdAt).toLocaleString()}
            </span>
          </div>
          
          <div className="text-sm text-gray-600 mb-2">
            <div>Author: <span className="font-medium">{version.author}</span></div>
            <div className="mt-1">Checksum: <code className="text-xs bg-gray-100 px-1 rounded">{version.checksum?.substring(0, 16)}...</code></div>
            <div className="mt-1">Size: {version.codeSize || 0} bytes</div>
          </div>
          
          {version.changelog && (
            <div className="text-sm text-gray-700 bg-gray-50 p-2 rounded mt-2">
              {version.changelog}
            </div>
          )}
        </div>
        
        <div className="flex items-center gap-2 ml-4">
          <button
            onClick={onDiff}
            className="px-3 py-1 text-sm bg-gray-100 hover:bg-gray-200 rounded transition"
          >
            View Diff
          </button>
          {!isCurrent && (
            <>
              <button
                onClick={onPublish}
                className="px-3 py-1 text-sm bg-blue-500 text-white hover:bg-blue-600 rounded transition"
              >
                Publish
              </button>
              <button
                onClick={onRollback}
                className="px-3 py-1 text-sm bg-orange-500 text-white hover:bg-orange-600 rounded transition"
              >
                Rollback
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

// Diff Viewer Component
function DiffViewer({ diff }) {
  if (!diff || !diff.diff) {
    return (
      <div className="p-6 text-center text-gray-500">
        No differences found
      </div>
    );
  }

  const { added, removed, modified } = diff.diff;

  return (
    <div className="p-4">
      <div className="mb-4 text-sm text-gray-600">
        <div>From: v{diff.from.version} ({new Date(diff.from.createdAt).toLocaleString()})</div>
        <div>To: v{diff.to.version} ({new Date(diff.to.createdAt).toLocaleString()})</div>
      </div>

      <div className="bg-gray-900 rounded-lg p-4 font-mono text-sm overflow-x-auto">
        {/* Removed lines */}
        {removed.length > 0 && (
          <div className="mb-4">
            <div className="text-red-400 mb-2">Removed ({removed.length} lines):</div>
            {removed.map((line, i) => (
              <div key={i} className="text-red-300 bg-red-900/20 px-2 py-1">
                <span className="text-gray-500">-{line.line}:</span> {line.content}
              </div>
            ))}
          </div>
        )}

        {/* Added lines */}
        {added.length > 0 && (
          <div className="mb-4">
            <div className="text-green-400 mb-2">Added ({added.length} lines):</div>
            {added.map((line, i) => (
              <div key={i} className="text-green-300 bg-green-900/20 px-2 py-1">
                <span className="text-gray-500">+{line.line}:</span> {line.content}
              </div>
            ))}
          </div>
        )}

        {/* Modified lines */}
        {modified.length > 0 && (
          <div>
            <div className="text-yellow-400 mb-2">Modified ({modified.length} lines):</div>
            {modified.map((line, i) => (
              <div key={i} className="space-y-1">
                <div className="text-red-300 bg-red-900/20 px-2 py-1">
                  <span className="text-gray-500">-{line.line}:</span> {line.old}
                </div>
                <div className="text-green-300 bg-green-900/20 px-2 py-1">
                  <span className="text-gray-500">+{line.line}:</span> {line.new}
                </div>
              </div>
            ))}
          </div>
        )}

        {removed.length === 0 && added.length === 0 && modified.length === 0 && (
          <div className="text-gray-400">No changes detected</div>
        )}
      </div>
    </div>
  );
}

// Version Details Component
function VersionDetails({ functionId, version, onClose }) {
  const { data: versionData, isLoading } = useQuery({
    queryKey: ['function-version', functionId, version],
    queryFn: () => apiClient.get(`/functions/${functionId}/versions`).then(data => {
      const v = data.versions.find(v => v.version === version);
      return v;
    }),
    enabled: !!functionId && !!version
  });

  if (isLoading) {
    return <div className="p-6 text-center text-gray-500">Loading version details...</div>;
  }

  if (!versionData) {
    return <div className="p-6 text-center text-gray-500">Version not found</div>;
  }

  return (
    <div className="p-6">
      <div className="space-y-4">
        <div>
          <div className="text-sm font-medium text-gray-700">Metadata</div>
          <div className="mt-2 space-y-1 text-sm text-gray-600">
            <div>Version: <span className="font-mono">{versionData.version}</span></div>
            <div>Created: {new Date(versionData.createdAt).toLocaleString()}</div>
            <div>Author: {versionData.author}</div>
            <div>Language: {versionData.language}</div>
            <div>Code Size: {versionData.codeSize} bytes</div>
            <div>Checksum: <code className="text-xs bg-gray-100 px-1 rounded">{versionData.checksum}</code></div>
          </div>
        </div>

        {versionData.changelog && (
          <div>
            <div className="text-sm font-medium text-gray-700 mb-2">Changelog</div>
            <div className="text-sm text-gray-600 bg-gray-50 p-3 rounded">
              {versionData.changelog}
            </div>
          </div>
        )}

        {versionData.code && (
          <div>
            <div className="text-sm font-medium text-gray-700 mb-2">Code</div>
            <pre className="bg-gray-900 text-green-400 p-4 rounded-lg overflow-x-auto text-xs">
              {versionData.code}
            </pre>
          </div>
        )}
      </div>
    </div>
  );
}

