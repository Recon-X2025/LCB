// Example function that uses the context
// This function demonstrates how to use storage, queue, eventBus, and logs
// Note: params and context are available in the sandbox, no need to extract from arguments

// Use context.logs to log messages
context.logs.info('Function started');
context.logs.info(`Received params: ${JSON.stringify(params)}`);

// Use context.storage to store/retrieve data
await context.storage.set('lastRun', new Date().toISOString());
const lastRun = await context.storage.get('lastRun');
context.logs.info(`Last run was: ${lastRun}`);

// Use context.queue to enqueue messages
await context.queue.enqueue('default', { message: 'Hello from function', timestamp: new Date().toISOString() });

// Use context.eventBus to publish events
await context.eventBus.publish('function-events', 'function-executed', {
  functionName: 'example',
  params: params
});

// Return a result
return {
  success: true,
  message: 'Function executed successfully',
  params: params,
  timestamp: new Date().toISOString()
};

