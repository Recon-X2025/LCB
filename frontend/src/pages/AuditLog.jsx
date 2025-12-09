import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../api/client';

export default function AuditLog() {
  const queryClient = useQueryClient();
  const [selectedSegment, setSelectedSegment] = useState(null);
  const [verificationResult, setVerificationResult] = useState(null);

  // Fetch segments
  const { data: segmentsData, isLoading: isLoadingSegments } = useQuery({
    queryKey: ['immutable-segments'],
    queryFn: () => apiClient.getImmutableSegments(),
    refetchInterval: 10000
  });

  // Fetch segment details
  const { data: segmentData, isLoading: isLoadingSegment } = useQuery({
    queryKey: ['immutable-segment', selectedSegment],
    queryFn: () => apiClient.getImmutableSegment(selectedSegment),
    enabled: selectedSegment !== null
  });

  // Verify mutation
  const verifyMutation = useMutation({
    mutationFn: (segmentNumber) => apiClient.verifyImmutableLog(segmentNumber),
    onSuccess: (data) => {
      setVerificationResult(data.results);
      if (data.results.valid) {
        alert('✓ Log verification passed!');
      } else {
        alert(`✗ Log verification failed! ${data.results.errors.length} errors found.`);
      }
    }
  });

  const segments = segmentsData?.segments || [];

  if (isLoadingSegments) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-gray-500">Loading audit log segments...</div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold text-gray-800">Immutable Audit Log</h1>
        <div className="flex items-center gap-3">
          <button
            onClick={() => verifyMutation.mutate(null)}
            disabled={verifyMutation.isPending}
            className="px-4 py-2 bg-green-500 text-white rounded-lg hover:bg-green-600 transition disabled:opacity-50"
          >
            {verifyMutation.isPending ? 'Verifying...' : 'Verify All Segments'}
          </button>
        </div>
      </div>

      {/* Verification Result */}
      {verificationResult && (
        <div className={`p-4 rounded-lg ${
          verificationResult.valid ? 'bg-green-50 border border-green-200' : 'bg-red-50 border border-red-200'
        }`}>
          <h3 className={`font-semibold mb-2 ${
            verificationResult.valid ? 'text-green-800' : 'text-red-800'
          }`}>
            {verificationResult.valid ? '✓ Verification Passed' : '✗ Verification Failed'}
          </h3>
          <div className="text-sm text-gray-700 space-y-1">
            <p>Verified entries: {verificationResult.verifiedEntries}</p>
            <p>Errors: {verificationResult.errors.length}</p>
            {verificationResult.tamperedEntries.length > 0 && (
              <p className="text-red-600">Tampered entries: {verificationResult.tamperedEntries.length}</p>
            )}
          </div>
          {verificationResult.errors.length > 0 && (
            <div className="mt-3">
              <h4 className="font-medium text-gray-800 mb-2">Errors:</h4>
              <div className="space-y-1 max-h-40 overflow-y-auto">
                {verificationResult.errors.slice(0, 10).map((error, index) => (
                  <div key={index} className="text-xs text-red-600">
                    Segment {error.segment}, Sequence {error.sequence}: {error.error}
                  </div>
                ))}
                {verificationResult.errors.length > 10 && (
                  <div className="text-xs text-gray-500">
                    ... and {verificationResult.errors.length - 10} more errors
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Segments List */}
      <div className="bg-white rounded-lg shadow">
        <div className="p-6 border-b border-gray-200">
          <h2 className="text-xl font-semibold text-gray-800">
            Log Segments ({segments.length})
          </h2>
          <p className="text-sm text-gray-600 mt-1">
            Total entries: {segmentsData?.totalEntries || 0}
          </p>
        </div>
        <div className="p-6">
          {segments.length === 0 ? (
            <div className="text-gray-500 text-center py-8">No log segments found.</div>
          ) : (
            <div className="space-y-3">
              {segments.map((segment) => (
                <div
                  key={segment.number}
                  className={`p-4 border rounded-lg cursor-pointer transition ${
                    selectedSegment === segment.number
                      ? 'border-blue-500 bg-blue-50'
                      : 'border-gray-200 hover:border-gray-300'
                  }`}
                  onClick={() => setSelectedSegment(segment.number)}
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="font-semibold text-gray-800">Segment {segment.number}</h3>
                      <p className="text-sm text-gray-600 mt-1">
                        File: {segment.file} • Size: {(segment.size / 1024).toFixed(2)} KB
                      </p>
                      <p className="text-xs text-gray-500 mt-1">
                        Modified: {new Date(segment.modified).toLocaleString()}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          verifyMutation.mutate(segment.number);
                        }}
                        disabled={verifyMutation.isPending}
                        className="px-3 py-1 text-sm bg-green-500 text-white rounded hover:bg-green-600 disabled:opacity-50"
                      >
                        Verify
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Segment Details */}
      {selectedSegment !== null && (
        <div className="bg-white rounded-lg shadow">
          <div className="p-6 border-b border-gray-200">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-semibold text-gray-800">
                Segment {selectedSegment} Details
              </h2>
              <button
                onClick={() => setSelectedSegment(null)}
                className="text-gray-500 hover:text-gray-700"
              >
                ✕
              </button>
            </div>
          </div>
          <div className="p-6">
            {isLoadingSegment ? (
              <div className="text-gray-500">Loading segment details...</div>
            ) : segmentData?.segment ? (
              <div className="space-y-4">
                <div className="text-sm text-gray-600">
                  <p>Entries: {segmentData.segment.entries.length}</p>
                  <p>Last Hash: {segmentData.segment.lastHash ? segmentData.segment.lastHash.substring(0, 32) + '...' : 'N/A'}</p>
                </div>
                <div className="max-h-96 overflow-y-auto space-y-3">
                  {segmentData.segment.entries.map((entry, index) => (
                    <div
                      key={index}
                      className="p-3 border border-gray-200 rounded bg-gray-50"
                    >
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-xs font-medium text-gray-600">
                          Sequence {entry.sequence}
                        </span>
                        <span className="text-xs text-gray-500">
                          {new Date(entry.timestamp).toLocaleString()}
                        </span>
                      </div>
                      <div className="text-sm text-gray-700 space-y-1">
                        <p><strong>Tenant:</strong> {entry.tenant}</p>
                        <p><strong>Hash:</strong> <code className="text-xs">{entry.hash.substring(0, 32)}...</code></p>
                        <p><strong>Previous Hash:</strong> {entry.previousHash ? <code className="text-xs">{entry.previousHash.substring(0, 32)}...</code> : 'null'}</p>
                        <p><strong>Entry:</strong></p>
                        <pre className="text-xs bg-white p-2 rounded border overflow-x-auto">
                          {JSON.stringify(entry.entry, null, 2)}
                        </pre>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="text-gray-500">Segment not found or empty.</div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

