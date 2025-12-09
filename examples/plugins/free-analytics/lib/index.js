/**
 * Free Analytics Plugin
 * Main entry point
 */

export class AnalyticsPlugin {
  constructor(context) {
    this.kv = context.kv;
    this.logger = context.logger;
  }

  async initialize() {
    this.logger.info('Free Analytics plugin initialized');
    
    // Initialize analytics data structure
    await this.kv.put('analytics-data', 'initialized', {
      timestamp: new Date().toISOString(),
      version: '1.0.0'
    });
  }

  async track(event, data) {
    const key = `event:${Date.now()}`;
    await this.kv.put('analytics-data', key, {
      event,
      data,
      timestamp: new Date().toISOString()
    });
    
    this.logger.info(`Tracked event: ${event}`);
  }

  async getStats() {
    // Get all analytics data
    const keys = await this.kv.list('analytics-data', 'event:');
    const events = [];
    
    for (const key of keys) {
      const data = await this.kv.get('analytics-data', key);
      if (data) {
        events.push(data);
      }
    }
    
    return {
      totalEvents: events.length,
      events: events.slice(-10) // Last 10 events
    };
  }
}

export default AnalyticsPlugin;

