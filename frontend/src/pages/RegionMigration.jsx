import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';

const API_BASE = '/api';

export default function RegionMigration() {
  const [exportTenant, setExportTenant] = useState('default');
  const [exportStatus, setExportStatus] = useState(null);
  const [importFile, setImportFile] = useState(null);
  const [importStatus, setImportStatus] = useState(null);
  const [dryRun, setDryRun] = useState(false);
  const [overwrite, setOverwrite] = useState(false);

  const handleExport = async () => {
    setExportStatus({ loading: true, message: 'Exporting region...' });
    
    try {
      const response = await fetch(`${API_BASE}/region/export`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({ tenant: exportTenant })
      });

      const data = await response.json();

      if (data.success) {
        // Download the file
        const downloadUrl = `${API_BASE}${data.downloadUrl}`;
        const fileResponse = await fetch(downloadUrl, {
          credentials: 'include'
        });
        const blob = await fileResponse.blob();
        
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `region-${exportTenant}-${Date.now()}.lcregion`;
        document.body.appendChild(a);
        a.click();
        window.URL.revokeObjectURL(url);
        document.body.removeChild(a);

        setExportStatus({
          success: true,
          message: 'Region exported successfully',
          details: {
            tenant: data.tenant,
            size: `${(data.size / 1024 / 1024).toFixed(2)} MB`,
            exportedAt: new Date(data.exportedAt).toLocaleString()
          }
        });
      } else {
        setExportStatus({
          error: true,
          message: data.error || 'Export failed'
        });
      }
    } catch (err) {
      setExportStatus({
        error: true,
        message: err.message || 'Export failed'
      });
    }
  };

  const handleImport = async () => {
    if (!importFile) {
      setImportStatus({ error: true, message: 'Please select a file' });
      return;
    }

    setImportStatus({ loading: true, message: 'Importing region...' });

    try {
      // Read file as base64
      const reader = new FileReader();
      const fileContent = await new Promise((resolve, reject) => {
        reader.onload = (e) => resolve(e.target.result.split(',')[1]); // Remove data:application/json;base64, prefix
        reader.onerror = reject;
        reader.readAsDataURL(importFile);
      });

      const response = await fetch(`${API_BASE}/region/import`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          file: fileContent,
          dryRun,
          overwrite
        })
      });

      const data = await response.json();

      if (data.success) {
        setImportStatus({
          success: true,
          message: dryRun ? 'Import preview completed' : 'Region imported successfully',
          details: {
            tenant: data.tenant,
            itemsImported: data.itemsImported,
            importedAt: new Date(data.importedAt).toLocaleString()
          }
        });
      } else {
        setImportStatus({
          error: true,
          message: data.error || 'Import failed'
        });
      }
    } catch (err) {
      setImportStatus({
        error: true,
        message: err.message || 'Import failed'
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Region Migration</h1>
          <p className="text-gray-600 mt-2">
            Export and import tenant regions for multi-region deployment
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Export Section */}
        <div className="bg-white rounded-lg shadow p-6">
          <h2 className="text-xl font-semibold text-gray-900 mb-4">Export Region</h2>
          
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Tenant
              </label>
              <input
                type="text"
                value={exportTenant}
                onChange={(e) => setExportTenant(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                placeholder="default"
              />
            </div>

            <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
              <h3 className="text-sm font-semibold text-blue-900 mb-2">Export Includes:</h3>
              <ul className="text-sm text-blue-800 space-y-1">
                <li>✓ Storage engine data</li>
                <li>✓ Secrets</li>
                <li>✓ Functions</li>
                <li>✓ Triggers</li>
                <li>✓ Plugins</li>
                <li>✓ RBAC (users, roles)</li>
                <li>✓ Audit logs</li>
              </ul>
            </div>

            <button
              onClick={handleExport}
              disabled={exportStatus?.loading}
              className="w-full bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {exportStatus?.loading ? 'Exporting...' : 'Export Region'}
            </button>

            {exportStatus && (
              <div className={`p-4 rounded-lg ${
                exportStatus.success
                  ? 'bg-green-50 border border-green-200'
                  : exportStatus.error
                  ? 'bg-red-50 border border-red-200'
                  : 'bg-blue-50 border border-blue-200'
              }`}>
                <p className={`text-sm font-medium ${
                  exportStatus.success
                    ? 'text-green-800'
                    : exportStatus.error
                    ? 'text-red-800'
                    : 'text-blue-800'
                }`}>
                  {exportStatus.message}
                </p>
                {exportStatus.details && (
                  <div className="mt-2 text-sm text-gray-700">
                    <p>Tenant: {exportStatus.details.tenant}</p>
                    <p>Size: {exportStatus.details.size}</p>
                    <p>Exported: {exportStatus.details.exportedAt}</p>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Import Section */}
        <div className="bg-white rounded-lg shadow p-6">
          <h2 className="text-xl font-semibold text-gray-900 mb-4">Import Region</h2>
          
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Region File (.lcregion)
              </label>
              <input
                type="file"
                accept=".lcregion"
                onChange={(e) => setImportFile(e.target.files[0])}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>

            <div className="space-y-2">
              <label className="flex items-center">
                <input
                  type="checkbox"
                  checked={dryRun}
                  onChange={(e) => setDryRun(e.target.checked)}
                  className="mr-2"
                />
                <span className="text-sm text-gray-700">Dry run (preview only)</span>
              </label>
              <label className="flex items-center">
                <input
                  type="checkbox"
                  checked={overwrite}
                  onChange={(e) => setOverwrite(e.target.checked)}
                  className="mr-2"
                />
                <span className="text-sm text-gray-700">Overwrite existing data</span>
              </label>
            </div>

            <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
              <h3 className="text-sm font-semibold text-yellow-900 mb-2">Security Features:</h3>
              <ul className="text-sm text-yellow-800 space-y-1">
                <li>✓ AES-256-GCM encryption</li>
                <li>✓ Integrity hash verification</li>
                <li>✓ Signature verification</li>
              </ul>
            </div>

            <button
              onClick={handleImport}
              disabled={importStatus?.loading || !importFile}
              className="w-full bg-green-600 text-white px-4 py-2 rounded-lg hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {importStatus?.loading ? 'Importing...' : 'Import Region'}
            </button>

            {importStatus && (
              <div className={`p-4 rounded-lg ${
                importStatus.success
                  ? 'bg-green-50 border border-green-200'
                  : importStatus.error
                  ? 'bg-red-50 border border-red-200'
                  : 'bg-blue-50 border border-blue-200'
              }`}>
                <p className={`text-sm font-medium ${
                  importStatus.success
                    ? 'text-green-800'
                    : importStatus.error
                    ? 'text-red-800'
                    : 'text-blue-800'
                }`}>
                  {importStatus.message}
                </p>
                {importStatus.details && (
                  <div className="mt-2 text-sm text-gray-700">
                    <p>Tenant: {importStatus.details.tenant}</p>
                    <p>Items: {importStatus.details.itemsImported}</p>
                    <p>Imported: {importStatus.details.importedAt}</p>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Information Section */}
      <div className="bg-white rounded-lg shadow p-6">
        <h2 className="text-xl font-semibold text-gray-900 mb-4">About Region Migration</h2>
        <div className="prose text-gray-700">
          <p>
            Region migration allows you to export a complete tenant region including all data,
            configurations, and settings. The exported file is encrypted with AES-256-GCM and
            includes integrity verification and digital signatures.
          </p>
          <h3 className="text-lg font-semibold mt-4 mb-2">Export Process</h3>
          <ul className="list-disc list-inside space-y-1">
            <li>All tenant data is collected and serialized</li>
            <li>Data is encrypted with AES-256-GCM</li>
            <li>Integrity hash is calculated for verification</li>
            <li>Digital signature is generated for authenticity</li>
            <li>File is saved in .lcregion format</li>
          </ul>
          <h3 className="text-lg font-semibold mt-4 mb-2">Import Process</h3>
          <ul className="list-disc list-inside space-y-1">
            <li>File format and structure are validated</li>
            <li>Data is decrypted using the encryption key</li>
            <li>Integrity hash is verified</li>
            <li>Digital signature is verified</li>
            <li>Data is imported into the target region</li>
          </ul>
        </div>
      </div>
    </div>
  );
}

