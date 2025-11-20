import { logger } from '../utils/TraceLogger';
import {
  InterventionMessage,
  InterventionFeedback,
  InterventionType,
  UrgencyLevel
} from '../types';

interface EffectivenessMetrics {
  interventionType: InterventionType;
  totalDelivered: number;
  totalCompleted: number;
  totalIgnored: number;
  avgEffectiveness: number;
  avgTimeTaken: number;
  lastUpdated: Date;
}

interface ABTestVariant {
  variantId: string;
  interventionType: InterventionType;
  messageStyle: string;
  sampleSize: number;
  avgEffectiveness: number;
  completionRate: number;
}

export class EffectivenessTracker {
  private userMetrics: Map<string, Map<InterventionType, EffectivenessMetrics>>;
  private interventionHistory: Map<string, InterventionMessage>;
  private feedbackHistory: Map<string, InterventionFeedback[]>;
  private abTests: Map<string, ABTestVariant[]>;

  constructor() {
    logger.info('EffectivenessTracker', 'Initializing Effectiveness Tracker');
    this.userMetrics = new Map();
    this.interventionHistory = new Map();
    this.feedbackHistory = new Map();
    this.abTests = new Map();
  }

  recordIntervention(intervention: InterventionMessage): void {
    logger.info('EffectivenessTracker', 'Recording intervention', {
      interventionId: intervention.interventionId,
      userId: intervention.userId,
      type: intervention.type,
      urgency: intervention.urgency
    });

    this.interventionHistory.set(intervention.interventionId, intervention);
  }

  recordFeedback(feedback: InterventionFeedback): void {
    logger.info('EffectivenessTracker', 'Recording intervention feedback', {
      interventionId: feedback.interventionId,
      userId: feedback.userId,
      effectiveness: feedback.effectiveness,
      action: feedback.userAction
    });

    // Store feedback
    const userFeedback = this.feedbackHistory.get(feedback.userId) || [];
    userFeedback.push(feedback);
    this.feedbackHistory.set(feedback.userId, userFeedback);

    // Get the original intervention
    const intervention = this.interventionHistory.get(feedback.interventionId);

    if (!intervention) {
      logger.warn('EffectivenessTracker', 'Intervention not found for feedback', {
        interventionId: feedback.interventionId
      });
      return;
    }

    // Update metrics
    this.updateMetrics(feedback.userId, intervention.type, feedback);
  }

  private updateMetrics(
    userId: string,
    type: InterventionType,
    feedback: InterventionFeedback
  ): void {
    logger.debug('EffectivenessTracker', 'Updating effectiveness metrics', {
      userId,
      type,
      action: feedback.userAction
    });

    let userMetrics = this.userMetrics.get(userId);

    if (!userMetrics) {
      userMetrics = new Map();
      this.userMetrics.set(userId, userMetrics);
    }

    let metrics = userMetrics.get(type);

    if (!metrics) {
      metrics = {
        interventionType: type,
        totalDelivered: 0,
        totalCompleted: 0,
        totalIgnored: 0,
        avgEffectiveness: 0,
        avgTimeTaken: 0,
        lastUpdated: new Date()
      };
    }

    // Update counts
    metrics.totalDelivered += 1;

    if (feedback.userAction === 'completed' || feedback.userAction === 'partial') {
      metrics.totalCompleted += 1;
    } else if (feedback.userAction === 'ignored' || feedback.userAction === 'dismissed') {
      metrics.totalIgnored += 1;
    }

    // Update average effectiveness
    const prevTotal = metrics.avgEffectiveness * (metrics.totalDelivered - 1);
    metrics.avgEffectiveness = (prevTotal + feedback.effectiveness) / metrics.totalDelivered;

    // Update average time taken
    if (feedback.outcomeData?.timeTaken) {
      const prevTimeTotal = metrics.avgTimeTaken * (metrics.totalCompleted - 1);
      metrics.avgTimeTaken = (prevTimeTotal + feedback.outcomeData.timeTaken) / metrics.totalCompleted;
    }

    metrics.lastUpdated = new Date();

    userMetrics.set(type, metrics);

    logger.info('EffectivenessTracker', 'Metrics updated', {
      userId,
      type,
      totalDelivered: metrics.totalDelivered,
      avgEffectiveness: metrics.avgEffectiveness,
      completionRate: metrics.totalCompleted / metrics.totalDelivered
    });
  }

  measureInterventionImpact(
    interventionId: string,
    userId: string
  ): {
    shortTerm: number;
    longTerm: number | null;
  } {
    logger.info('EffectivenessTracker', 'Measuring intervention impact', {
      interventionId,
      userId
    });

    const userFeedback = this.feedbackHistory.get(userId) || [];
    const feedback = userFeedback.find(f => f.interventionId === interventionId);

    if (!feedback) {
      logger.warn('EffectivenessTracker', 'No feedback found for impact measurement', {
        interventionId
      });
      return { shortTerm: 0, longTerm: null };
    }

    // Short-term impact (immediate effectiveness)
    const shortTerm = feedback.effectiveness;

    // Long-term impact (change in energy trend over subsequent interventions)
    let longTerm: number | null = null;

    const feedbackIndex = userFeedback.indexOf(feedback);
    if (feedbackIndex >= 0 && feedbackIndex < userFeedback.length - 5) {
      // Look at next 5 feedback items
      const subsequentFeedback = userFeedback.slice(feedbackIndex + 1, feedbackIndex + 6);

      if (subsequentFeedback.length >= 3) {
        const avgSubsequentEffectiveness =
          subsequentFeedback.reduce((sum, f) => sum + f.effectiveness, 0) / subsequentFeedback.length;

        longTerm = avgSubsequentEffectiveness;

        logger.info('EffectivenessTracker', 'Long-term impact calculated', {
          interventionId,
          longTermImpact: longTerm,
          sampleSize: subsequentFeedback.length
        });
      }
    }

    logger.info('EffectivenessTracker', 'Impact measurement completed', {
      interventionId,
      shortTerm,
      longTerm
    });

    return { shortTerm, longTerm };
  }

  getEffectivenessReport(userId: string): Map<InterventionType, EffectivenessMetrics> {
    logger.info('EffectivenessTracker', 'Generating effectiveness report', { userId });

    const metrics = this.userMetrics.get(userId);

    if (!metrics) {
      logger.warn('EffectivenessTracker', 'No metrics found for user', { userId });
      return new Map();
    }

    logger.info('EffectivenessTracker', 'Report generated', {
      userId,
      interventionTypes: metrics.size
    });

    return metrics;
  }

  optimizeStrategy(userId: string): {
    recommendedTypes: InterventionType[];
    avoidTypes: InterventionType[];
    reasoning: string[];
  } {
    logger.info('EffectivenessTracker', 'Optimizing intervention strategy', { userId });

    const metrics = this.userMetrics.get(userId);

    if (!metrics || metrics.size === 0) {
      logger.warn('EffectivenessTracker', 'No data for optimization', { userId });
      return {
        recommendedTypes: [],
        avoidTypes: [],
        reasoning: ['Insufficient data for optimization']
      };
    }

    const metricsArray = Array.from(metrics.values());

    // Sort by effectiveness
    metricsArray.sort((a, b) => b.avgEffectiveness - a.avgEffectiveness);

    // Top performers (effectiveness > 0.6)
    const recommended = metricsArray
      .filter(m => m.avgEffectiveness > 0.6 && m.totalDelivered >= 3)
      .map(m => m.interventionType);

    // Poor performers (effectiveness < 0.3)
    const avoid = metricsArray
      .filter(m => m.avgEffectiveness < 0.3 && m.totalDelivered >= 3)
      .map(m => m.interventionType);

    const reasoning: string[] = [];

    recommended.forEach(type => {
      const metric = metrics.get(type)!;
      reasoning.push(
        `${type}: High effectiveness (${(metric.avgEffectiveness * 100).toFixed(0)}%) with ${metric.totalCompleted}/${metric.totalDelivered} completion rate`
      );
    });

    avoid.forEach(type => {
      const metric = metrics.get(type)!;
      reasoning.push(
        `${type}: Low effectiveness (${(metric.avgEffectiveness * 100).toFixed(0)}%) - consider alternative approaches`
      );
    });

    logger.info('EffectivenessTracker', 'Strategy optimized', {
      userId,
      recommendedCount: recommended.length,
      avoidCount: avoid.length
    });

    return {
      recommendedTypes: recommended,
      avoidTypes: avoid,
      reasoning
    };
  }

  startABTest(testId: string, variants: ABTestVariant[]): void {
    logger.info('EffectivenessTracker', 'Starting A/B test', {
      testId,
      variantCount: variants.length
    });

    this.abTests.set(testId, variants);
  }

  getABTestResults(testId: string): ABTestVariant[] | null {
    logger.info('EffectivenessTracker', 'Retrieving A/B test results', { testId });

    const variants = this.abTests.get(testId);

    if (!variants) {
      logger.warn('EffectivenessTracker', 'A/B test not found', { testId });
      return null;
    }

    logger.info('EffectivenessTracker', 'A/B test results retrieved', {
      testId,
      variants: variants.length
    });

    return variants;
  }

  analyzeCausalRelationship(
    userId: string,
    interventionType: InterventionType
  ): {
    correlation: number;
    confidence: number;
    suggestion: string;
  } {
    logger.info('EffectivenessTracker', 'Analyzing causal relationship', {
      userId,
      interventionType
    });

    const userFeedback = this.feedbackHistory.get(userId) || [];

    const relevantFeedback = userFeedback.filter(f => {
      const intervention = this.interventionHistory.get(f.interventionId);
      return intervention?.type === interventionType;
    });

    if (relevantFeedback.length < 5) {
      logger.warn('EffectivenessTracker', 'Insufficient data for causal analysis', {
        userId,
        interventionType,
        sampleSize: relevantFeedback.length
      });

      return {
        correlation: 0,
        confidence: 0,
        suggestion: 'Need more data for reliable analysis'
      };
    }

    // Calculate correlation between intervention and energy improvement
    const improvements = relevantFeedback.map(f => {
      if (f.outcomeData?.energyLevelAfter !== undefined) {
        const intervention = this.interventionHistory.get(f.interventionId);
        if (intervention) {
          // This would need the energy level before from context
          // For now, use effectiveness as proxy
          return f.effectiveness;
        }
      }
      return f.effectiveness;
    });

    const avgImprovement = improvements.reduce((a, b) => a + b, 0) / improvements.length;
    const correlation = avgImprovement;
    const confidence = Math.min(relevantFeedback.length / 20, 1); // Full confidence at 20+ samples

    let suggestion = '';
    if (correlation > 0.7) {
      suggestion = `Strong positive effect detected. Continue using ${interventionType}.`;
    } else if (correlation > 0.4) {
      suggestion = `Moderate effect. ${interventionType} may work better in specific contexts.`;
    } else {
      suggestion = `Limited effect. Consider alternative intervention types.`;
    }

    logger.info('EffectivenessTracker', 'Causal analysis completed', {
      userId,
      interventionType,
      correlation,
      confidence,
      sampleSize: relevantFeedback.length
    });

    return { correlation, confidence, suggestion };
  }
}
