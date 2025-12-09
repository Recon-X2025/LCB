/**
 * Automation Scheduler - Schedules automation scripts (cron-like)
 */

import { getAutomationScripts } from './automationScripts.js';
import { getAutomationEngine } from './automationEngine.js';
import { EventEmitter } from 'events';

export class AutomationScheduler extends EventEmitter {
  constructor() {
    super();
    this.scripts = getAutomationScripts();
    this.engine = getAutomationEngine();
    this.scheduledJobs = new Map(); // scriptId -> interval/timer
  }

  /**
   * Initialize scheduler
   */
  async initialize() {
    // Load all enabled scripts with schedules
    const allScripts = await this.scripts.listScripts();
    
    for (const script of allScripts) {
      if (script.enabled && script.schedule) {
        await this.scheduleScript(script.id, script.schedule);
      }
    }

    console.log(`✓ Automation scheduler initialized: ${this.scheduledJobs.size} scripts scheduled`);
  }

  /**
   * Parse cron-like schedule
   * Format: "*/5 * * * *" (minute hour day month weekday)
   * Simplified: supports */N format for minutes and hours
   * @param {string} schedule - Cron-like schedule string
   * @returns {number} - Interval in milliseconds
   */
  parseSchedule(schedule) {
    if (!schedule) {
      return null;
    }

    // Simple interval format: "5m", "1h", "30s"
    const intervalMatch = schedule.match(/^(\d+)([smhd])$/);
    if (intervalMatch) {
      const value = parseInt(intervalMatch[1]);
      const unit = intervalMatch[2];
      const multipliers = { s: 1000, m: 60000, h: 3600000, d: 86400000 };
      return value * multipliers[unit];
    }

    // Cron format: "*/5 * * * *" (every 5 minutes)
    const cronMatch = schedule.match(/^\*\/(\d+)\s+\*\s+\*\s+\*\s+\*$/);
    if (cronMatch) {
      const minutes = parseInt(cronMatch[1]);
      return minutes * 60000;
    }

    // Default: treat as minutes
    const minutes = parseInt(schedule);
    if (!isNaN(minutes)) {
      return minutes * 60000;
    }

    throw new Error(`Invalid schedule format: ${schedule}`);
  }

  /**
   * Schedule a script
   * @param {string} scriptId - Script ID
   * @param {string} schedule - Schedule string
   */
  async scheduleScript(scriptId, schedule) {
    // Unschedule if already scheduled
    this.unscheduleScript(scriptId);

    const interval = this.parseSchedule(schedule);
    if (!interval) {
      throw new Error(`Invalid schedule: ${schedule}`);
    }

    const timer = setInterval(async () => {
      try {
        const script = await this.scripts.getScript(scriptId);
        if (script && script.enabled) {
          console.log(`[Automation] Executing scheduled script: ${scriptId}`);
          const result = await this.engine.executeScript(scriptId, {});
          this.emit('script-executed', { scriptId, result });
        } else {
          // Script disabled, unschedule
          this.unscheduleScript(scriptId);
        }
      } catch (err) {
        console.error(`[Automation] Error executing scheduled script ${scriptId}:`, err);
        this.emit('script-error', { scriptId, error: err });
      }
    }, interval);

    this.scheduledJobs.set(scriptId, { timer, schedule, interval });
    console.log(`✓ Scheduled script ${scriptId}: ${schedule} (${interval}ms)`);
  }

  /**
   * Unschedule a script
   * @param {string} scriptId - Script ID
   */
  unscheduleScript(scriptId) {
    const job = this.scheduledJobs.get(scriptId);
    if (job) {
      clearInterval(job.timer);
      this.scheduledJobs.delete(scriptId);
      console.log(`✓ Unscheduled script ${scriptId}`);
    }
  }

  /**
   * Reschedule a script (update schedule)
   * @param {string} scriptId - Script ID
   * @param {string} schedule - New schedule
   */
  async rescheduleScript(scriptId, schedule) {
    await this.scheduleScript(scriptId, schedule);
  }

  /**
   * Get all scheduled scripts
   * @returns {Array} - Array of scheduled script info
   */
  getScheduledScripts() {
    return Array.from(this.scheduledJobs.entries()).map(([scriptId, job]) => ({
      scriptId,
      schedule: job.schedule,
      interval: job.interval
    }));
  }
}

// Singleton instance
let schedulerInstance = null;

/**
 * Get the global automation scheduler instance
 * @returns {AutomationScheduler}
 */
export function getAutomationScheduler() {
  if (!schedulerInstance) {
    schedulerInstance = new AutomationScheduler();
  }
  return schedulerInstance;
}

