import React, { useState } from 'react';
import { LocalCloud } from '@localcloud/sdk-frontend';

const API_URL = process.env.REACT_APP_API_URL || 'http://localhost:3001/api';
const API_KEY = process.env.REACT_APP_API_KEY || '';

const client = new LocalCloud({ apiUrl: API_URL, apiKey: API_KEY });

function App() {
  const [key, setKey] = useState('');
  const [value, setValue] = useState('');
  const [result, setResult] = useState('');

  const handleKvSet = async () => {
    try {
      const kv = client.kvStore();
      await kv.set(key, { data: value });
      setResult('✅ Value set successfully');
    } catch (error) {
      setResult(`❌ Error: ${error.message}`);
    }
  };

  const handleKvGet = async () => {
    try {
      const kv = client.kvStore();
      const retrieved = await kv.get(key);
      setResult(`✅ Retrieved: ${JSON.stringify(retrieved)}`);
    } catch (error) {
      setResult(`❌ Error: ${error.message}`);
    }
  };

  return (
    <div style={{ padding: '20px' }}>
      <h1>Cloud in a Box Web SDK Example</h1>
      
      <div style={{ marginBottom: '20px' }}>
        <input
          type="text"
          placeholder="Key"
          value={key}
          onChange={(e) => setKey(e.target.value)}
          style={{ marginRight: '10px', padding: '5px' }}
        />
        <input
          type="text"
          placeholder="Value"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          style={{ marginRight: '10px', padding: '5px' }}
        />
        <button onClick={handleKvSet} style={{ marginRight: '10px', padding: '5px 10px' }}>
          Set
        </button>
        <button onClick={handleKvGet} style={{ padding: '5px 10px' }}>
          Get
        </button>
      </div>
      
      {result && <div style={{ padding: '10px', background: '#f0f0f0' }}>{result}</div>}
    </div>
  );
}

export default App;

