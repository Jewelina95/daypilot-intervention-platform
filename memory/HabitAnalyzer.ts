import { logger } from '../utils/TraceLogger';
import {
  InterventionFeedback,
  InterventionType
} from '../types';

interface HabitFormationMetrics {
  interventionType: InterventionType;
  consistencyScore: number; // 0-1, how consistently user completes
  retentionRate: number; // Long-term adherence
  automaticity: number; // How habitual the behavior has become
  streakDays: number;
  lastActionDate: Date | null;
}

interface BehaviorChange {
  metric: string;
  beforeAverage: number;
  afterAverage: number;
  changePercent: number;
  significance: 'low' | 'medium' | 'high';
}

interface Trend {
  direction: 'improving' | 'declining' | 'stable';
  velocity: number; // Rate of change
  confidence: number;
}

export class HabitAnalyzer {
  private habitMetrics: Map<string, Map<InterventionType, HabitFormationMetrics>>;
  private behaviorHistory: Map<string, InterventionFeedback[]>;

  constructor() {
    logger.info('HabitAnalyzer', 'Initializing Habit Analyzer');
    this.habitMetrics = new Map();
    this.behaviorHistory = new Map();
  }

  recordBehavior(userId: string, feedback: InterventionFeedback, interventionType: InterventionType): void {
    logger.info('HabitAnalyzer', 'Recording behavior', {
      userId,
      interventionId: feedback.interventionId,
      action: feedback.userAction,
      type: interventionType
    });

    // Store in behavior history
    const history = this.behaviorHistory.get(userId) || [];
    history.push(feedback);
    this.behaviorHistory.set(userId, history);

    // Update habit metrics
    this.updateHabitMetrics(userId, interventionType, feedback);
  }

  private updateHabitMetrics(
    userId: string,
    type: InterventionType,
    feedback: InterventionFeedback
  ): void {
    logger.debug('HabitAnalyzer', 'Updating habit metrics', {
      userId,
      type,
      action: feedback.userAction
    });

    let userMetrics = this.habitMetrics.get(userId);

    if (!userMetrics) {
      userMetrics = new Map();
      this.habitMetrics.set(userId, userMetrics);
    }

    let metrics = userMetrics.get(type);

    if (!metrics) {
      metrics = {
        interventionType: type,
        consistencyScore: 0,
        retentionRate: 0,
        automaticity: 0,
        streakDays: 0,
        lastActionDate: null
      };
    }

    // Update consistency score based on completion
    const history = this.behaviorHistory.get(userId) || [];
    const typeHistory = history.filter(h => {
      // In real implementation, would link feedback to intervention type
      // For now, we'll assume we can track this
      return true;
    });

    const recentHistory = typeHistory.slice(-10); // Last 10 interactions
    const completions = recentHistory.filter(
      h => h.userAction === 'completed' || h.userAction === 'partial'
    ).length;

    metrics.consistencyScore = recentHistory.length > 0
      ? completions / recentHistory.length
      : 0;

    // Update streak
    if (feedback.userAction === 'completed') {
      const today = new Date();
      today.setHours(0, 0, 0, 0);

      if (metrics.lastActionDate) {
        const lastDate = new Date(metrics.lastActionDate);
        lastDate.setHours(0, 0, 0, 0);

        const daysDiff = Math.floor((today.getTime() - lastDate.getTime()) / (1000 * 60 * 60 * 24));

        if (daysDiff === 1) {
          metrics.streakDays += 1;
        } else if (daysDiff === 0) {
          // Same day, don't change streak
        } else {
          metrics.streakDays = 1; // Reset streak
        }
      } else {
        metrics.streakDays = 1;
      }

      metrics.lastActionDate = feedback.timestamp;

      logger.info('HabitAnalyzer', 'Streak updated', {
        userId,
        type,
        streakDays: metrics.streakDays
      });
    } else if (feedback.userAction === 'ignored' || feedback.userAction === 'dismissed') {
      // Check if streak should be broken
      if (metrics.lastActionDate) {
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const lastDate = new Date(metrics.lastActionDate);
        lastDate.setHours(0, 0, 0, 0);

        const daysDiff = Math.floor((today.getTime() - lastDate.getTime()) / (1000 * 60 * 60 * 24));

        if (daysDiff > 1) {
          logger.info('HabitAnalyzer', 'Streak broken', {
            userId,
            type,
            previousStreak: metrics.streakDays
          });
          metrics.streakDays = 0;
        }
      }
    }

    // Calculate automaticity (how habitual behavior has become)
    // Based on consistency and streak
    metrics.automaticity = (metrics.consistencyScore * 0.6) + (Math.min(metrics.streakDays / 30, 1) * 0.4);

    // Calculate retention rate (long-term adherence)
    if (typeHistory.length >= 20) {
      const recent = typeHistory.slice(-20);
      const older = typeHistory.slice(-40, -20);

      if (older.length > 0) {
        const recentCompletionRate = recent.filter(
          h => h.userAction === 'completed'
        ).length / recent.length;

        const olderCompletionRate = older.filter(
          h => h.userAction === 'completed'
        ).length / older.length;

        // Retention rate: are they maintaining or improving completion rate?
        metrics.retentionRate = recentCompletionRate >= olderCompletionRate ? 1 : 0.5;
      }
    }

    userMetrics.set(type, metrics);

    logger.info('HabitAnalyzer', 'Habit metrics updated', {
      userId,
      type,
      consistencyScore: metrics.consistencyScore,
      streakDays: metrics.streakDays,
      automaticity: metrics.automaticity
    });
  }

  analyzeHabitFormation(userId: string, interventionType: InterventionType): HabitFormationMetrics | null {
    logger.info('HabitAnalyzer', 'Analyzing habit formation', {
      userId,
      interventionType
    });

    const userMetrics = this.habitMetrics.get(userId);

    if (!userMetrics) {
      logger.warn('HabitAnalyzer', 'No metrics found for user', { userId });
      return null;
    }

    const metrics = userMetrics.get(interventionType);

    if (!metrics) {
      logger.warn('HabitAnalyzer', 'No metrics found for intervention type', {
        userId,
        interventionType
      });
      return null;
    }

    logger.info('HabitAnalyzer', 'Habit formation analysis complete', {
      userId,
      interventionType,
      consistency: metrics.consistencyScore,
      automaticity: metrics.automaticity
    });

    return metrics;
  }

  detectBehaviorChange(userId: string): BehaviorChange[] {
    logger.info('HabitAnalyzer', 'Detecting behavior changes', { userId });

    const history = this.behaviorHistory.get(userId);

    if (!history || history.length < 20) {
      logger.warn('HabitAnalyzer', 'Insufficient data for behavior change detection', {
        userId,
        historyLength: history?.length || 0
      });
      return [];
    }

    const changes: BehaviorChange[] = [];

    // Split history into before (first half) and after (second half)
    const midpoint = Math.floor(history.length / 2);
    const before = history.slice(0, midpoint);
    const after = history.slice(midpoint);

    // Analyze effectiveness change
    const avgEffectivenessBefore = before.reduce((sum, f) => sum + f.effectiveness, 0) / before.length;
    const avgEffectivenessAfter = after.reduce((sum, f) => sum + f.effectiveness, 0) / after.length;
    const effectivenessChange = ((avgEffectivenessAfter - avgEffectivenessBefore) / avgEffectivenessBefore) * 100;

    changes.push({
      metric: 'intervention_effectiveness',
      beforeAverage: avgEffectivenessBefore,
      afterAverage: avgEffectivenessAfter,
      changePercent: effectivenessChange,
      significance: Math.abs(effectivenessChange) > 20 ? 'high' : Math.abs(effectivenessChange) > 10 ? 'medium' : 'low'
    });

    // Analyze completion rate change
    const completionRateBefore = before.filter(f => f.userAction === 'completed').length / before.length;
    const completionRateAfter = after.filter(f => f.userAction === 'completed').length / after.length;
    const completionChange = ((completionRateAfter - completionRateBefore) / completionRateBefore) * 100;

    changes.push({
      metric: 'completion_rate',
      beforeAverage: completionRateBefore,
      afterAverage: completionRateAfter,
      changePercent: completionChange,
      significance: Math.abs(completionChange) > 25 ? 'high' : Math.abs(completionChange) > 10 ? 'medium' : 'low'
    });

    logger.info('HabitAnalyzer', 'Behavior changes detected', {
      userId,
      changeCount: changes.length,
      significantChanges: changes.filter(c => c.significance === 'high').length
    });

    return changes;
  }

  predictLongTermTrend(userId: string): Trend {
    logger.info('HabitAnalyzer', 'Predicting long-term trend', { userId });

    const history = this.behaviorHistory.get(userId);

    if (!history || history.length < 10) {
      logger.warn('HabitAnalyzer', 'Insufficient data for trend prediction', {
        userId,
        historyLength: history?.length || 0
      });

      return {
        direction: 'stable',
        velocity: 0,
        confidence: 0
      };
    }

    // Use linear regression on effectiveness over time
    const dataPoints = history.map((f, index) => ({
      x: index,
      y: f.effectiveness
    }));

    const n = dataPoints.length;
    const sumX = dataPoints.reduce((sum, p) => sum + p.x, 0);
    const sumY = dataPoints.reduce((sum, p) => sum + p.y, 0);
    const sumXY = dataPoints.reduce((sum, p) => sum + p.x * p.y, 0);
    const sumX2 = dataPoints.reduce((sum, p) => sum + p.x * p.x, 0);

    const slope = (n * sumXY - sumX * sumY) / (n * sumX2 - sumX * sumX);

    let direction: 'improving' | 'declining' | 'stable';
    if (slope > 0.01) {
      direction = 'improving';
    } else if (slope < -0.01) {
      direction = 'declining';
    } else {
      direction = 'stable';
    }

    const velocity = Math.abs(slope);
    const confidence = Math.min(n / 30, 1); // Full confidence at 30+ data points

    logger.info('HabitAnalyzer', 'Trend prediction complete', {
      userId,
      direction,
      velocity,
      confidence,
      dataPoints: n
    });

    return {
      direction,
      velocity,
      confidence
    };
  }

  getHabitReport(userId: string): Map<InterventionType, HabitFormationMetrics> {
    logger.info('HabitAnalyzer', 'Generating habit report', { userId });

    const metrics = this.habitMetrics.get(userId);

    if (!metrics) {
      logger.warn('HabitAnalyzer', 'No habit metrics found for user', { userId });
      return new Map();
    }

    return metrics;
  }
}
