import { logger } from '../utils/TraceLogger';
import {
  UserContext,
  EnergyState,
  UrgencyLevel,
  InterventionType
} from '../types';

interface AnalysisResult {
  urgency: UrgencyLevel;
  recommendedIntervention: InterventionType;
  contextFactors: string[];
  riskScore: number;
}

export class ContextAnalyzer {
  constructor() {
    logger.info('ContextAnalyzer', 'Initializing Context Analyzer');
  }

  analyzeContext(userContext: UserContext): AnalysisResult {
    logger.info('ContextAnalyzer', 'Analyzing user context', {
      userId: userContext.userId,
      energyLevel: userContext.currentState.energyLevel,
      stressLevel: userContext.currentState.stressLevel,
      timeOfDay: userContext.timeOfDay
    });

    const urgency = this.assessUrgency(userContext.currentState);
    const intervention = this.recommendIntervention(userContext);
    const factors = this.identifyContextFactors(userContext);
    const risk = this.calculateRiskScore(userContext.currentState);

    logger.info('ContextAnalyzer', 'Context analysis completed', {
      userId: userContext.userId,
      urgency,
      recommendedIntervention: intervention,
      riskScore: risk,
      factorCount: factors.length
    });

    return {
      urgency,
      recommendedIntervention: intervention,
      contextFactors: factors,
      riskScore: risk
    };
  }

  private assessUrgency(state: EnergyState): UrgencyLevel {
    logger.debug('ContextAnalyzer', 'Assessing urgency level', {
      energyLevel: state.energyLevel,
      stressLevel: state.stressLevel
    });

    // Critical conditions
    if (state.energyLevel < 0.2 && state.stressLevel > 0.8) {
      logger.warn('ContextAnalyzer', 'CRITICAL urgency detected - very low energy with high stress');
      return UrgencyLevel.CRITICAL;
    }

    if (state.energyLevel < 0.15) {
      logger.warn('ContextAnalyzer', 'CRITICAL urgency detected - extremely low energy');
      return UrgencyLevel.CRITICAL;
    }

    // High urgency conditions
    if (state.energyLevel < 0.3 || state.stressLevel > 0.7) {
      logger.info('ContextAnalyzer', 'HIGH urgency detected');
      return UrgencyLevel.HIGH;
    }

    // Medium urgency
    if (state.energyLevel < 0.5 || state.stressLevel > 0.5) {
      logger.debug('ContextAnalyzer', 'MEDIUM urgency detected');
      return UrgencyLevel.MEDIUM;
    }

    // Low urgency
    logger.debug('ContextAnalyzer', 'LOW urgency - preventive intervention');
    return UrgencyLevel.LOW;
  }

  private recommendIntervention(userContext: UserContext): InterventionType {
    logger.debug('ContextAnalyzer', 'Determining optimal intervention type');

    const { energyLevel, stressLevel, context } = userContext.currentState;
    const { timeOfDay, activity } = userContext;

    // High stress scenarios
    if (stressLevel > 0.7) {
      logger.info('ContextAnalyzer', 'Recommending COGNITIVE_RESET due to high stress');
      return InterventionType.COGNITIVE_RESET;
    }

    // Morning low energy
    if (timeOfDay.includes('morning') && energyLevel < 0.4) {
      logger.info('ContextAnalyzer', 'Recommending LIGHT_EXPOSURE for morning energy deficit');
      return InterventionType.LIGHT_EXPOSURE;
    }

    // Afternoon dip
    if (timeOfDay.includes('afternoon') && energyLevel < 0.5) {
      logger.info('ContextAnalyzer', 'Recommending MOVEMENT_ACTIVATION for afternoon dip');
      return InterventionType.MOVEMENT_ACTIVATION;
    }

    // Sedentary activity with low energy
    if (activity && activity.includes('sitting') && energyLevel < 0.4) {
      logger.info('ContextAnalyzer', 'Recommending MOVEMENT_ACTIVATION due to sedentary state');
      return InterventionType.MOVEMENT_ACTIVATION;
    }

    // Mental fatigue
    if (context.includes('work') || context.includes('meeting')) {
      if (stressLevel > 0.5 || energyLevel < 0.4) {
        logger.info('ContextAnalyzer', 'Recommending COGNITIVE_RESET for work-related fatigue');
        return InterventionType.COGNITIVE_RESET;
      }
    }

    // Default to light exposure for general low energy
    logger.info('ContextAnalyzer', 'Recommending LIGHT_EXPOSURE as default intervention');
    return InterventionType.LIGHT_EXPOSURE;
  }

  private identifyContextFactors(userContext: UserContext): string[] {
    logger.debug('ContextAnalyzer', 'Identifying context factors');

    const factors: string[] = [];
    const { currentState, timeOfDay, activity, weatherConditions } = userContext;

    if (currentState.energyLevel < 0.3) {
      factors.push('low_energy_state');
    }

    if (currentState.stressLevel > 0.6) {
      factors.push('elevated_stress');
    }

    if (timeOfDay.includes('morning')) {
      factors.push('morning_period');
    } else if (timeOfDay.includes('afternoon')) {
      factors.push('afternoon_period');
    } else if (timeOfDay.includes('evening')) {
      factors.push('evening_period');
    }

    if (activity) {
      if (activity.includes('sitting') || activity.includes('desk')) {
        factors.push('sedentary_activity');
      }
      if (activity.includes('meeting')) {
        factors.push('social_cognitive_demand');
      }
    }

    if (weatherConditions) {
      if (weatherConditions.includes('cloudy') || weatherConditions.includes('rainy')) {
        factors.push('limited_natural_light');
      }
    }

    if (currentState.focusLevel !== undefined && currentState.focusLevel < 0.4) {
      factors.push('poor_focus');
    }

    if (currentState.hrvData) {
      if (currentState.hrvData.rmssd < 20) {
        factors.push('low_hrv_recovery');
      }
    }

    logger.debug('ContextAnalyzer', 'Context factors identified', {
      factorCount: factors.length,
      factors
    });

    return factors;
  }

  private calculateRiskScore(state: EnergyState): number {
    logger.debug('ContextAnalyzer', 'Calculating risk score');

    let risk = 0;

    // Energy level contribution (40% weight)
    risk += (1 - state.energyLevel) * 0.4;

    // Stress level contribution (40% weight)
    risk += state.stressLevel * 0.4;

    // Focus level contribution (10% weight) if available
    if (state.focusLevel !== undefined) {
      risk += (1 - state.focusLevel) * 0.1;
    }

    // HRV contribution (10% weight) if available
    if (state.hrvData) {
      const hrvRisk = state.hrvData.rmssd < 20 ? 1 : Math.max(0, 1 - (state.hrvData.rmssd / 100));
      risk += hrvRisk * 0.1;
    }

    const finalRisk = Math.min(1, Math.max(0, risk));

    logger.info('ContextAnalyzer', 'Risk score calculated', {
      riskScore: finalRisk,
      energyContribution: (1 - state.energyLevel) * 0.4,
      stressContribution: state.stressLevel * 0.4
    });

    return finalRisk;
  }
}
