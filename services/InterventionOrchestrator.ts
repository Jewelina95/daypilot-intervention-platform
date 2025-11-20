import { logger } from '../utils/TraceLogger';
import { NarratorEngine } from '../feedback/NarratorEngine';
import { ContextAnalyzer } from '../feedback/ContextAnalyzer';
import { Personalization } from '../feedback/Personalization';
import { NotificationHub } from '../delivery/NotificationHub';
import { TimingOptimizer } from '../delivery/TimingOptimizer';
import { ChannelManager } from '../delivery/ChannelManager';
import { UserProfiler } from '../memory/UserProfiler';
import { EffectivenessTracker } from '../memory/EffectivenessTracker';
import { HabitAnalyzer } from '../memory/HabitAnalyzer';
import {
  UserContext,
  UserProfile,
  UrgencyLevel,
  InterventionMessage,
  DeliveryPlan,
  InterventionFeedback,
  InterventionStatus,
  DeliveryChannel
} from '../types';

/**
 * InterventionOrchestrator Agent
 *
 * Prompt: "You are a behavioral intervention coordinator. Your responsibilities:
 * - Determine optimal timing and delivery method for interventions
 * - Manage multi-channel notification delivery (app/vibration/voice)
 * - Prioritize urgent vs. routine recommendations
 * - Track intervention effectiveness and user response patterns
 * - Output: Coordinated, well-timed intervention delivery
 * Goal: Maximize intervention impact through strategic timing and delivery."
 */
export class InterventionOrchestrator {
  private narrator: NarratorEngine;
  private contextAnalyzer: ContextAnalyzer;
  private personalization: Personalization;
  private notificationHub: NotificationHub;
  private timingOptimizer: TimingOptimizer;
  private channelManager: ChannelManager;
  private userProfiler: UserProfiler;
  private effectivenessTracker: EffectivenessTracker;
  private habitAnalyzer: HabitAnalyzer;

  constructor(openaiApiKey: string) {
    logger.info('InterventionOrchestrator', 'Initializing Intervention Orchestrator Agent');

    // Initialize all components
    this.narrator = new NarratorEngine(openaiApiKey);
    this.contextAnalyzer = new ContextAnalyzer();
    this.personalization = new Personalization();
    this.notificationHub = new NotificationHub();
    this.timingOptimizer = new TimingOptimizer();
    this.channelManager = new ChannelManager();
    this.userProfiler = new UserProfiler();
    this.effectivenessTracker = new EffectivenessTracker();
    this.habitAnalyzer = new HabitAnalyzer();

    logger.info('InterventionOrchestrator', 'All components initialized successfully');
  }

  /**
   * Main orchestration method - coordinates the entire intervention pipeline
   */
  async orchestrateIntervention(
    userContext: UserContext,
    urgency?: UrgencyLevel
  ): Promise<{
    intervention: InterventionMessage;
    deliveryPlan: DeliveryPlan;
    deliveryResult: { success: boolean; deliveredChannels: DeliveryChannel[] };
  }> {
    logger.info('InterventionOrchestrator', 'Starting intervention orchestration', {
      userId: userContext.userId,
      requestedUrgency: urgency
    });

    try {
      // Step 1: Get or create user profile
      let userProfile = this.userProfiler.getProfile(userContext.userId);

      if (!userProfile) {
        logger.info('InterventionOrchestrator', 'Creating new user profile', {
          userId: userContext.userId
        });
        userProfile = this.userProfiler.createProfile(userContext.userId);
      }

      // Step 2: Record current energy state for learning
      this.userProfiler.recordEnergyState(userContext.userId, userContext);

      // Step 3: Check if intervention should be suppressed (quiet hours)
      if (this.personalization.shouldSuppressIntervention(userContext.userId, new Date())) {
        logger.info('InterventionOrchestrator', 'Intervention suppressed due to quiet hours', {
          userId: userContext.userId
        });

        // Return a scheduled intervention for later
        throw new Error('Intervention suppressed - quiet hours');
      }

      // Step 4: Analyze context and determine urgency/intervention type
      const analysis = this.contextAnalyzer.analyzeContext(userContext);

      const finalUrgency = urgency || analysis.urgency;
      const interventionType = analysis.recommendedIntervention;

      logger.info('InterventionOrchestrator', 'Context analyzed', {
        userId: userContext.userId,
        urgency: finalUrgency,
        interventionType,
        riskScore: analysis.riskScore
      });

      // Step 5: Generate personalized intervention message
      const intervention = await this.narrator.generatePersonalizedAdvice(
        userContext,
        userProfile,
        interventionType,
        finalUrgency
      );

      logger.info('InterventionOrchestrator', 'Intervention message generated', {
        interventionId: intervention.interventionId,
        userId: userContext.userId
      });

      // Step 6: Record intervention for tracking
      this.effectivenessTracker.recordIntervention(intervention);

      // Step 7: Determine optimal delivery channels
      const optimalChannels = this.channelManager.selectOptimalChannels(
        finalUrgency,
        userProfile,
        userContext
      );

      logger.info('InterventionOrchestrator', 'Delivery channels selected', {
        interventionId: intervention.interventionId,
        channels: optimalChannels
      });

      // Step 8: Create delivery plan with optimal timing
      const deliveryPlan = this.timingOptimizer.determineOptimalTiming(
        intervention,
        userContext,
        userProfile
      );

      // Override channels with optimal selection
      deliveryPlan.channels = optimalChannels;

      logger.info('InterventionOrchestrator', 'Delivery plan created', {
        interventionId: intervention.interventionId,
        scheduledTime: deliveryPlan.scheduledTime.toISOString(),
        channels: deliveryPlan.channels.length,
        priority: deliveryPlan.priority
      });

      // Step 9: Execute delivery
      let deliveryResult: { success: boolean; deliveredChannels: DeliveryChannel[] };

      if (this.timingOptimizer.shouldDeliverNow(deliveryPlan)) {
        logger.info('InterventionOrchestrator', 'Delivering intervention immediately', {
          interventionId: intervention.interventionId
        });

        deliveryResult = await this.notificationHub.deliverIntervention(
          intervention,
          deliveryPlan
        );
      } else {
        // Schedule for later delivery
        const delayMs = this.timingOptimizer.getDelayMs(deliveryPlan);

        logger.info('InterventionOrchestrator', 'Scheduling intervention for later', {
          interventionId: intervention.interventionId,
          delayMs,
          scheduledTime: deliveryPlan.scheduledTime.toISOString()
        });

        setTimeout(async () => {
          logger.info('InterventionOrchestrator', 'Executing scheduled delivery', {
            interventionId: intervention.interventionId
          });

          await this.notificationHub.deliverIntervention(intervention, deliveryPlan);
        }, delayMs);

        deliveryResult = { success: true, deliveredChannels: [] };
      }

      logger.info('InterventionOrchestrator', 'Intervention orchestration completed', {
        interventionId: intervention.interventionId,
        deliverySuccess: deliveryResult.success,
        deliveredChannels: deliveryResult.deliveredChannels.length
      });

      return {
        intervention,
        deliveryPlan,
        deliveryResult
      };

    } catch (error) {
      logger.error('InterventionOrchestrator', 'Intervention orchestration failed', {
        userId: userContext.userId,
        error
      });
      throw error;
    }
  }

  /**
   * Process user feedback and update all learning systems
   */
  async processFeedback(feedback: InterventionFeedback): Promise<void> {
    logger.info('InterventionOrchestrator', 'Processing intervention feedback', {
      interventionId: feedback.interventionId,
      userId: feedback.userId,
      effectiveness: feedback.effectiveness
    });

    try {
      // Get the original intervention to extract type
      const intervention = this.effectivenessTracker['interventionHistory'].get(feedback.interventionId);

      if (!intervention) {
        logger.warn('InterventionOrchestrator', 'Original intervention not found', {
          interventionId: feedback.interventionId
        });
        return;
      }

      // Update effectiveness tracker
      this.effectivenessTracker.recordFeedback(feedback);

      // Update habit analyzer
      this.habitAnalyzer.recordBehavior(feedback.userId, feedback, intervention.type);

      // Update personalization
      this.personalization.learnFromFeedback(feedback);

      // Adapt communication style if needed
      const userFeedback = this.effectivenessTracker['feedbackHistory'].get(feedback.userId) || [];
      if (userFeedback.length % 10 === 0 && userFeedback.length > 0) {
        logger.info('InterventionOrchestrator', 'Checking if communication style needs adaptation', {
          userId: feedback.userId,
          feedbackCount: userFeedback.length
        });

        this.personalization.adaptCommunicationStyle(feedback.userId, userFeedback);
      }

      logger.info('InterventionOrchestrator', 'Feedback processing completed', {
        interventionId: feedback.interventionId,
        userId: feedback.userId
      });

    } catch (error) {
      logger.error('InterventionOrchestrator', 'Failed to process feedback', {
        interventionId: feedback.interventionId,
        error
      });
      throw error;
    }
  }

  /**
   * Get intervention delivery status
   */
  getInterventionStatus(interventionId: string): InterventionStatus {
    logger.debug('InterventionOrchestrator', 'Getting intervention status', {
      interventionId
    });

    return this.notificationHub.getDeliveryStatus(interventionId);
  }

  /**
   * Get effectiveness report for a user
   */
  getEffectivenessReport(userId: string) {
    logger.info('InterventionOrchestrator', 'Generating effectiveness report', {
      userId
    });

    return this.effectivenessTracker.getEffectivenessReport(userId);
  }

  /**
   * Get habit formation report for a user
   */
  getHabitReport(userId: string) {
    logger.info('InterventionOrchestrator', 'Generating habit report', {
      userId
    });

    return this.habitAnalyzer.getHabitReport(userId);
  }

  /**
   * Create a new user profile
   */
  createUserProfile(userId: string, initialData?: Partial<UserProfile>): UserProfile {
    logger.info('InterventionOrchestrator', 'Creating user profile via orchestrator', {
      userId
    });

    return this.userProfiler.createProfile(userId, initialData);
  }

  /**
   * Update user profile
   */
  updateUserProfile(userId: string, updates: Partial<UserProfile>): UserProfile | null {
    logger.info('InterventionOrchestrator', 'Updating user profile via orchestrator', {
      userId
    });

    return this.userProfiler.updateProfile(userId, updates);
  }
}
