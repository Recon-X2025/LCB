/**
 * Example React Widget Plugin
 */

import React from 'react';
import { useStorage, useQueue, createWidget } from '@localcloud/sdk-widget';

function ExampleWidget() {
  const { value, set, isLoading } = useStorage('example:counter');
  const { size, enqueue, dequeue } = useQueue('example-queue');

  const handleIncrement = () => {
    const current = value || 0;
    set(current + 1);
  };

  const handleEnqueue = () => {
    enqueue({ message: `Message at ${new Date().toISOString()}` });
  };

  return (
    <div className="p-4 bg-white rounded-lg shadow">
      <h2 className="text-xl font-semibold mb-4">Example Widget</h2>
      
      <div className="space-y-4">
        <div>
          <h3 className="font-medium mb-2">Storage Counter</h3>
          <p className="text-2xl font-bold">{isLoading ? '...' : (value || 0)}</p>
          <button
            onClick={handleIncrement}
            className="mt-2 px-4 py-2 bg-blue-500 text-white rounded hover:bg-blue-600"
          >
            Increment
          </button>
        </div>

        <div>
          <h3 className="font-medium mb-2">Queue</h3>
          <p className="text-lg">Size: {size}</p>
          <div className="mt-2 space-x-2">
            <button
              onClick={handleEnqueue}
              className="px-4 py-2 bg-green-500 text-white rounded hover:bg-green-600"
            >
              Enqueue
            </button>
            <button
              onClick={() => dequeue()}
              className="px-4 py-2 bg-orange-500 text-white rounded hover:bg-orange-600"
            >
              Dequeue
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default createWidget(ExampleWidget);

