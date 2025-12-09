import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';

export default function AnalyticsDashboard() {
  const queryClient = useQueryClient();
  const [query, setQuery] = useState('');
  const [queryResults, setQueryResults] = useState(null);
  const [newTable, setNewTable] = useState({ name: '', schema: '' });
  const [insertData, setInsertData] = useState({ tableName: '', rows: '' });

  // Fetch tables
  const { data: tablesData } = useQuery({
    queryKey: ['analytics-tables'],
    queryFn: () => fetch('/api/analytics/tables', { credentials: 'include' }).then(res => res.json()),
    refetchInterval: 5000
  });

  // Execute query mutation
  const executeQueryMutation = useMutation({
    mutationFn: (queryText) => {
      return fetch('/api/analytics/query', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ query: queryText })
      }).then(res => res.json());
    },
    onSuccess: (data) => {
      setQueryResults(data);
    }
  });

  // Create table mutation
  const createTableMutation = useMutation({
    mutationFn: (tableData) => {
      // Parse schema from text
      const columns = tableData.schema.split(',').map(col => {
        const parts = col.trim().split(/\s+/);
        return {
          name: parts[0],
          type: parts[1] || 'string',
          nullable: !col.toUpperCase().includes('NOT NULL')
        };
      });

      return fetch('/api/analytics/tables', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          name: tableData.name,
          schema: { columns }
        })
      }).then(res => res.json());
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['analytics-tables'] });
      setNewTable({ name: '', schema: '' });
    }
  });

  // Insert data mutation
  const insertDataMutation = useMutation({
    mutationFn: ({ tableName, rowsText }) => {
      // Parse rows from JSON or CSV-like format
      let rows;
      try {
        rows = JSON.parse(rowsText);
      } catch {
        // Try CSV-like format
        const lines = rowsText.split('\n').filter(l => l.trim());
        const headers = lines[0].split(',').map(h => h.trim());
        rows = lines.slice(1).map(line => {
          const values = line.split(',').map(v => v.trim());
          const row = {};
          headers.forEach((h, i) => {
            row[h] = values[i] || null;
          });
          return row;
        });
      }

      return fetch(`/api/analytics/tables/${tableName}/insert`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ rows })
      }).then(res => res.json());
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['analytics-tables'] });
      setInsertData({ tableName: '', rows: '' });
    }
  });

  const tables = tablesData?.tables || [];

  const handleExecuteQuery = () => {
    if (!query.trim()) return;
    executeQueryMutation.mutate(query);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Analytics Dashboard</h1>
          <p className="text-gray-600 mt-2">
            Columnar storage with SQL-like queries and analytics
          </p>
        </div>
      </div>

      {/* Query Console */}
      <div className="bg-white rounded-lg shadow p-6">
        <h2 className="text-xl font-semibold text-gray-900 mb-4">Query Console</h2>
        
        <div className="space-y-3">
          <textarea
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Enter SQL query (e.g., SELECT * FROM table WHERE column = 'value')"
            className="w-full px-3 py-2 border border-gray-300 rounded-lg font-mono text-sm"
            rows={5}
          />
          <button
            onClick={handleExecuteQuery}
            disabled={!query.trim() || executeQueryMutation.isPending}
            className="bg-blue-600 text-white px-6 py-2 rounded-lg hover:bg-blue-700 disabled:opacity-50"
          >
            {executeQueryMutation.isPending ? 'Executing...' : 'Execute Query'}
          </button>
        </div>

        {/* Query Results */}
        {queryResults && (
          <div className="mt-6">
            <div className="text-sm text-gray-600 mb-4">
              Results: {queryResults.count || queryResults.rows?.length || 0} rows
            </div>
            
            {queryResults.rows && queryResults.rows.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="min-w-full border border-gray-200">
                  <thead className="bg-gray-50">
                    <tr>
                      {queryResults.columns?.map((col) => (
                        <th key={col} className="px-4 py-2 text-left border-b border-gray-200">
                          {col}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {queryResults.rows.slice(0, 100).map((row, idx) => (
                      <tr key={idx} className="border-b border-gray-100">
                        {queryResults.columns?.map((col) => (
                          <td key={col} className="px-4 py-2">
                            {row[col] !== null && row[col] !== undefined ? String(row[col]) : 'NULL'}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
                {queryResults.rows.length > 100 && (
                  <div className="text-sm text-gray-500 mt-2">
                    Showing first 100 of {queryResults.rows.length} rows
                  </div>
                )}
              </div>
            ) : (
              <div className="text-gray-500">No results</div>
            )}
          </div>
        )}
      </div>

      {/* Create Table */}
      <div className="bg-white rounded-lg shadow p-6">
        <h2 className="text-xl font-semibold text-gray-900 mb-4">Create Table</h2>
        
        <div className="space-y-3">
          <input
            type="text"
            placeholder="Table name"
            value={newTable.name}
            onChange={(e) => setNewTable({ ...newTable, name: e.target.value })}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg"
          />
          <input
            type="text"
            placeholder="Schema (e.g., id number, name string, email string)"
            value={newTable.schema}
            onChange={(e) => setNewTable({ ...newTable, schema: e.target.value })}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg"
          />
          <button
            onClick={() => createTableMutation.mutate(newTable)}
            disabled={!newTable.name || !newTable.schema || createTableMutation.isPending}
            className="w-full bg-green-600 text-white px-4 py-2 rounded-lg hover:bg-green-700 disabled:opacity-50"
          >
            {createTableMutation.isPending ? 'Creating...' : 'Create Table'}
          </button>
        </div>
      </div>

      {/* Insert Data */}
      <div className="bg-white rounded-lg shadow p-6">
        <h2 className="text-xl font-semibold text-gray-900 mb-4">Insert Data</h2>
        
        <div className="space-y-3">
          <select
            value={insertData.tableName}
            onChange={(e) => setInsertData({ ...insertData, tableName: e.target.value })}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg"
          >
            <option value="">Select table</option>
            {tables.map((table) => (
              <option key={table.name} value={table.name}>
                {table.name}
              </option>
            ))}
          </select>
          <textarea
            value={insertData.rows}
            onChange={(e) => setInsertData({ ...insertData, rows: e.target.value })}
            placeholder='JSON array: [{"col1": "val1", "col2": "val2"}] or CSV format'
            className="w-full px-3 py-2 border border-gray-300 rounded-lg font-mono text-sm"
            rows={5}
          />
          <button
            onClick={() => insertDataMutation.mutate(insertData)}
            disabled={!insertData.tableName || !insertData.rows || insertDataMutation.isPending}
            className="w-full bg-purple-600 text-white px-4 py-2 rounded-lg hover:bg-purple-700 disabled:opacity-50"
          >
            {insertDataMutation.isPending ? 'Inserting...' : 'Insert Data'}
          </button>
        </div>
      </div>

      {/* Tables List */}
      <div className="bg-white rounded-lg shadow p-6">
        <h2 className="text-xl font-semibold text-gray-900 mb-4">Tables</h2>
        
        {tables.length === 0 ? (
          <div className="text-gray-500">No tables created</div>
        ) : (
          <div className="space-y-3">
            {tables.map((table) => (
              <div
                key={table.name}
                className="border border-gray-200 rounded-lg p-4"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <div className="font-semibold text-gray-800">{table.name}</div>
                    <div className="text-sm text-gray-600 mt-1">
                      {table.rowCount} rows • {table.columnCount} columns
                    </div>
                  </div>
                  <button
                    onClick={() => {
                      setQuery(`SELECT * FROM ${table.name} LIMIT 10`);
                    }}
                    className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm"
                  >
                    Query
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

