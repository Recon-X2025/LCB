import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';

export default function SearchConsole() {
  const queryClient = useQueryClient();
  const [selectedIndex, setSelectedIndex] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState(null);
  const [newIndex, setNewIndex] = useState({ name: '', fields: '*', analyzer: 'standard', encrypted: true });

  // Fetch indexes
  const { data: indexesData } = useQuery({
    queryKey: ['search-indexes'],
    queryFn: () => fetch('/api/search/indexes', { credentials: 'include' }).then(res => res.json()),
    refetchInterval: 5000
  });

  // Create index mutation
  const createIndexMutation = useMutation({
    mutationFn: (index) => {
      return fetch('/api/search/index/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(index)
      }).then(res => res.json());
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['search-indexes'] });
      setNewIndex({ name: '', fields: '*', analyzer: 'standard', encrypted: true });
    }
  });

  // Search mutation
  const searchMutation = useMutation({
    mutationFn: ({ indexName, query, limit, offset, minScore }) => {
      return fetch(`/api/search/index/${indexName}/search`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ query, limit, offset, minScore })
      }).then(res => res.json());
    },
    onSuccess: (data) => {
      setSearchResults(data);
    }
  });

  const indexes = indexesData?.indexes || [];

  const handleSearch = () => {
    if (!selectedIndex || !searchQuery.trim()) {
      return;
    }

    searchMutation.mutate({
      indexName: selectedIndex,
      query: searchQuery,
      limit: 10,
      offset: 0,
      minScore: 0.0
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Search Console</h1>
          <p className="text-gray-600 mt-2">
            Create indexes, index documents, and search with relevance scoring
          </p>
        </div>
      </div>

      {/* Create Index */}
      <div className="bg-white rounded-lg shadow p-6">
        <h2 className="text-xl font-semibold text-gray-900 mb-4">Create Index</h2>
        
        <div className="space-y-3">
          <input
            type="text"
            placeholder="Index name"
            value={newIndex.name}
            onChange={(e) => setNewIndex({ ...newIndex, name: e.target.value })}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg"
          />
          <div className="grid grid-cols-2 gap-3">
            <input
              type="text"
              placeholder="Fields (comma-separated, * for all)"
              value={newIndex.fields}
              onChange={(e) => setNewIndex({ ...newIndex, fields: e.target.value })}
              className="px-3 py-2 border border-gray-300 rounded-lg"
            />
            <select
              value={newIndex.analyzer}
              onChange={(e) => setNewIndex({ ...newIndex, analyzer: e.target.value })}
              className="px-3 py-2 border border-gray-300 rounded-lg"
            >
              <option value="standard">Standard</option>
              <option value="keyword">Keyword</option>
              <option value="whitespace">Whitespace</option>
            </select>
          </div>
          <div className="flex items-center">
            <input
              type="checkbox"
              checked={newIndex.encrypted}
              onChange={(e) => setNewIndex({ ...newIndex, encrypted: e.target.checked })}
              className="mr-2"
            />
            <label>Encrypt index segments</label>
          </div>
          <button
            onClick={() => createIndexMutation.mutate(newIndex)}
            disabled={!newIndex.name || createIndexMutation.isPending}
            className="w-full bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 disabled:opacity-50"
          >
            {createIndexMutation.isPending ? 'Creating...' : 'Create Index'}
          </button>
        </div>
      </div>

      {/* Indexes List */}
      <div className="bg-white rounded-lg shadow p-6">
        <h2 className="text-xl font-semibold text-gray-900 mb-4">Indexes</h2>
        
        {indexes.length === 0 ? (
          <div className="text-gray-500">No indexes created</div>
        ) : (
          <div className="space-y-3">
            {indexes.map((index) => (
              <div
                key={index.name}
                className="border border-gray-200 rounded-lg p-4 cursor-pointer hover:bg-gray-50"
                onClick={() => setSelectedIndex(index.name)}
              >
                <div className="flex items-center justify-between">
                  <div>
                    <div className="font-semibold text-gray-800">{index.name}</div>
                    <div className="text-sm text-gray-600 mt-1">
                      {index.documentCount} documents • {index.termCount} terms
                    </div>
                  </div>
                  {selectedIndex === index.name && (
                    <div className="text-blue-600">✓ Selected</div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Search */}
      <div className="bg-white rounded-lg shadow p-6">
        <h2 className="text-xl font-semibold text-gray-900 mb-4">Search</h2>
        
        <div className="space-y-3">
          <select
            value={selectedIndex}
            onChange={(e) => setSelectedIndex(e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg"
          >
            <option value="">Select an index</option>
            {indexes.map((index) => (
              <option key={index.name} value={index.name}>
                {index.name}
              </option>
            ))}
          </select>
          
          <div className="flex gap-2">
            <input
              type="text"
              placeholder="Enter search query"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyPress={(e) => e.key === 'Enter' && handleSearch()}
              className="flex-1 px-3 py-2 border border-gray-300 rounded-lg"
            />
            <button
              onClick={handleSearch}
              disabled={!selectedIndex || !searchQuery.trim() || searchMutation.isPending}
              className="bg-green-600 text-white px-6 py-2 rounded-lg hover:bg-green-700 disabled:opacity-50"
            >
              {searchMutation.isPending ? 'Searching...' : 'Search'}
            </button>
          </div>
        </div>

        {/* Search Results */}
        {searchResults && (
          <div className="mt-6">
            <div className="text-sm text-gray-600 mb-4">
              Found {searchResults.total} results (showing {searchResults.results.length})
            </div>
            
            {searchResults.results.length === 0 ? (
              <div className="text-gray-500">No results found</div>
            ) : (
              <div className="space-y-4">
                {searchResults.results.map((result, idx) => (
                  <div
                    key={result.documentId}
                    className="border border-gray-200 rounded-lg p-4"
                  >
                    <div className="flex items-center justify-between mb-2">
                      <div className="font-semibold text-gray-800">
                        Document: {result.documentId}
                      </div>
                      <div className="text-sm text-gray-600">
                        Score: {result.score.toFixed(4)} • Relevance: {(result.relevance * 100).toFixed(2)}%
                      </div>
                    </div>
                    
                    {result.matches && result.matches.length > 0 && (
                      <div className="text-sm text-gray-600">
                        <div className="font-medium mb-1">Matches:</div>
                        <div className="space-y-1">
                          {result.matches.map((match, matchIdx) => (
                            <div key={matchIdx} className="pl-2">
                              <span className="font-medium">{match.term}</span>
                              {' '}
                              <span className="text-gray-500">
                                (TF: {match.tf}, IDF: {match.idf.toFixed(4)}, Fields: {match.fields.join(', ')})
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

