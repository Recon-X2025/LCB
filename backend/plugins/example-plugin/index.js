/**
 * Example Plugin Implementation
 */

let cronCounter = 0;

/**
 * Hello handler for GET /api/plugins/example/hello
 */
export async function helloHandler(request, reply) {
  return {
    message: 'Hello from example plugin!',
    timestamp: new Date().toISOString()
  };
}

/**
 * Echo handler for POST /api/plugins/example/echo
 */
export async function echoHandler(request, reply) {
  const { message } = request.body;
  return {
    echo: message || 'No message provided',
    timestamp: new Date().toISOString()
  };
}

/**
 * Cron job handler
 */
export async function cronHandler() {
  cronCounter++;
  console.log(`[Example Plugin] Cron job executed ${cronCounter} times`);
}

/**
 * Plugin lifecycle hooks
 */
export async function onEnable() {
  console.log('Example plugin enabled!');
}

export async function onDisable() {
  console.log('Example plugin disabled!');
}

