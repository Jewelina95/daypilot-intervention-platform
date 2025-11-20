import { logger } from '../utils/TraceLogger';
import {
  UserContext,
  UserProfile,
  UrgencyLevel,
  DeliveryPlan,
  InterventionMessage
} from '../types';

interface TimingScore {
  time: Date;
  score: number;
  factors: string[];
}

export class TimingOptimizer {
  constructor() {
    logger.info('TimingOptimizer', 'Initializing Timing Optimizer');
  }

  determineOptimalTiming(
    message: InterventionMessage,
    userContext: UserContext,
    userProfile: UserProfile
  ): DeliveryPlan {
    logger.info('TimingOptimizer', 'Determining optimal delivery timing', {
      interventionId: message.interventionId,
      userId: message.userId,
      urgency: message.urgency
    });

    const scheduledTime = this.calculateOptimalTime(
      message.urgency,
      userContext,
      userProfile
    );

    const priority = this.calculatePriority(message.urgency);
    const retryPolicy = this.getRetryPolicy(message.urgency);

    const plan: DeliveryPlan = {
      interventionId: message.interventionId,
      scheduledTime,
      channels: userProfile.preferences.preferredChannels,
      priority,
      retryPolicy
    };

    logger.info('TimingOptimizer', 'Delivery plan created', {
      interventionId: message.interventionId,
      scheduledTime: scheduledTime.toISOString(),
      priority,
      channels: plan.channels.length
    });

    return plan;
  }

  private calculateOptimalTime(
    urgency: UrgencyLevel,
    userContext: UserContext,
    userProfile: UserProfile
  ): Date {
    logger.debug('TimingOptimizer', 'Calculating optimal delivery time', {
      urgency,
      userId: userProfile.userId
    });

    const now = new Date();

    // For critical and high urgency, deliver immediately
    if (urgency === UrgencyLevel.CRITICAL || urgency === UrgencyLevel.HIGH) {
      logger.info('TimingOptimizer', 'Immediate delivery for high urgency', {
        urgency,
        scheduledTime: now.toISOString()
      });
      return now;
    }

    // For medium urgency, check if we're in quiet hours
    if (urgency === UrgencyLevel.MEDIUM) {
      const isQuietHour = this.isQuietHour(now, userProfile);

      if (isQuietHour) {
        const nextAvailableTime = this.getNextAvailableTime(now, userProfile);
        logger.info('TimingOptimizer', 'Delaying delivery due to quiet hours', {
          urgency,
          originalTime: now.toISOString(),
          scheduledTime: nextAvailableTime.toISOString()
        });
        return nextAvailableTime;
      }

      return now;
    }

    // For low urgency, find the optimal time based on user patterns
    const optimalTime = this.findOptimalTimeWindow(now, userProfile);

    logger.info('TimingOptimizer', 'Scheduled for optimal time window', {
      urgency,
      scheduledTime: optimalTime.toISOString()
    });

    return optimalTime;
  }

  private isQuietHour(time: Date, userProfile: UserProfile): boolean {
    if (!userProfile.preferences.quietHours) {
      return false;
    }

    const hour = time.getHours();
    const minute = time.getMinutes();
    const currentMinutes = hour * 60 + minute;

    const [startHour, startMin] = userProfile.preferences.quietHours.start.split(':').map(Number);
    const [endHour, endMin] = userProfile.preferences.quietHours.end.split(':').map(Number);

    const startMinutes = startHour * 60 + startMin;
    const endMinutes = endHour * 60 + endMin;

    // Handle quiet hours that span midnight
    if (startMinutes > endMinutes) {
      return currentMinutes >= startMinutes || currentMinutes < endMinutes;
    } else {
      return currentMinutes >= startMinutes && currentMinutes < endMinutes;
    }
  }

  private getNextAvailableTime(currentTime: Date, userProfile: UserProfile): Date {
    logger.debug('TimingOptimizer', 'Finding next available time after quiet hours');

    if (!userProfile.preferences.quietHours) {
      return currentTime;
    }

    const [endHour, endMin] = userProfile.preferences.quietHours.end.split(':').map(Number);
    const nextTime = new Date(currentTime);

    // If we're currently in quiet hours, schedule for when they end
    if (this.isQuietHour(currentTime, userProfile)) {
      nextTime.setHours(endHour, endMin, 0, 0);

      // If the end time is earlier in the day than current time, it means it's tomorrow
      if (nextTime <= currentTime) {
        nextTime.setDate(nextTime.getDate() + 1);
      }

      logger.debug('TimingOptimizer', 'Next available time calculated', {
        nextTime: nextTime.toISOString()
      });
    }

    return nextTime;
  }

  private findOptimalTimeWindow(baseTime: Date, userProfile: UserProfile): Date {
    logger.debug('TimingOptimizer', 'Finding optimal time window based on user patterns');

    // If we have historical responsive hours, use those
    if (userProfile.historicalPatterns.responsiveHours.length > 0) {
      const candidates: TimingScore[] = [];

      for (const hourStr of userProfile.historicalPatterns.responsiveHours) {
        const [targetHour] = hourStr.split(':').map(Number);
        const candidateTime = new Date(baseTime);
        candidateTime.setHours(targetHour, 0, 0, 0);

        // If the time has passed today, schedule for tomorrow
        if (candidateTime <= baseTime) {
          candidateTime.setDate(candidateTime.getDate() + 1);
        }

        // Skip if in quiet hours
        if (!this.isQuietHour(candidateTime, userProfile)) {
          candidates.push({
            time: candidateTime,
            score: this.scoreTimeSlot(candidateTime, userProfile),
            factors: ['historical_pattern']
          });
        }
      }

      if (candidates.length > 0) {
        // Sort by score and pick the best
        candidates.sort((a, b) => b.score - a.score);
        const optimal = candidates[0];

        logger.info('TimingOptimizer', 'Optimal time selected from patterns', {
          selectedTime: optimal.time.toISOString(),
          score: optimal.score,
          factors: optimal.factors
        });

        return optimal.time;
      }
    }

    // Default: schedule for next available morning slot (9 AM)
    const defaultTime = new Date(baseTime);
    defaultTime.setHours(9, 0, 0, 0);

    if (defaultTime <= baseTime) {
      defaultTime.setDate(defaultTime.getDate() + 1);
    }

    logger.info('TimingOptimizer', 'Using default optimal time', {
      time: defaultTime.toISOString()
    });

    return defaultTime;
  }

  private scoreTimeSlot(time: Date, userProfile: UserProfile): number {
    let score = 0.5; // Base score

    const hour = time.getHours();

    // Prefer morning hours (7-10 AM) - higher energy
    if (hour >= 7 && hour <= 10) {
      score += 0.3;
    }

    // Also good: mid-afternoon (2-4 PM)
    if (hour >= 14 && hour <= 16) {
      score += 0.2;
    }

    // Avoid very early morning or late evening
    if (hour < 7 || hour > 21) {
      score -= 0.3;
    }

    // Check if in historical responsive hours
    const hourStr = `${hour.toString().padStart(2, '0')}:00`;
    if (userProfile.historicalPatterns.responsiveHours.includes(hourStr)) {
      score += 0.4;
    }

    return Math.max(0, Math.min(1, score));
  }

  private calculatePriority(urgency: UrgencyLevel): number {
    const priorityMap = {
      [UrgencyLevel.CRITICAL]: 1,
      [UrgencyLevel.HIGH]: 2,
      [UrgencyLevel.MEDIUM]: 3,
      [UrgencyLevel.LOW]: 4
    };

    return priorityMap[urgency];
  }

  private getRetryPolicy(urgency: UrgencyLevel): { maxRetries: number; retryInterval: number } {
    const policies = {
      [UrgencyLevel.CRITICAL]: { maxRetries: 5, retryInterval: 1000 }, // Retry every 1s
      [UrgencyLevel.HIGH]: { maxRetries: 3, retryInterval: 2000 },      // Retry every 2s
      [UrgencyLevel.MEDIUM]: { maxRetries: 2, retryInterval: 5000 },    // Retry every 5s
      [UrgencyLevel.LOW]: { maxRetries: 1, retryInterval: 10000 }       // Retry every 10s
    };

    return policies[urgency];
  }

  shouldDeliverNow(plan: DeliveryPlan): boolean {
    const now = new Date();
    const shouldDeliver = plan.scheduledTime <= now;

    logger.debug('TimingOptimizer', 'Checking if should deliver now', {
      interventionId: plan.interventionId,
      scheduledTime: plan.scheduledTime.toISOString(),
      currentTime: now.toISOString(),
      shouldDeliver
    });

    return shouldDeliver;
  }

  getDelayMs(plan: DeliveryPlan): number {
    const now = new Date();
    const delay = Math.max(0, plan.scheduledTime.getTime() - now.getTime());

    logger.debug('TimingOptimizer', 'Calculated delivery delay', {
      interventionId: plan.interventionId,
      delayMs: delay
    });

    return delay;
  }
}
