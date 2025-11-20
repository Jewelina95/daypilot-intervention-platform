import { Router, Request, Response } from 'express';
import { logger } from '../utils/TraceLogger';
import { InterventionOrchestrator } from '../services/InterventionOrchestrator';
import {
  UserContext,
  InterventionFeedback,
  UrgencyLevel
} from '../types';

const router = Router();

// Initialize orchestrator (will be injected via dependency injection in production)
let orchestrator: InterventionOrchestrator;

export function initializeRoutes(orchestratorInstance: InterventionOrchestrator) {
  orchestrator = orchestratorInstance;
  logger.info('InterventionRoutes', 'Routes initialized with orchestrator');
}

/**
 * POST /api/interventions/generate
 * Generate and deliver a personalized intervention
 */
router.post('/generate', async (req: Request, res: Response) => {
  const requestId = Math.random().toString(36).substring(7);

  logger.info('InterventionRoutes', 'Received intervention generation request', {
    requestId,
    userId: req.body.user_id,
    urgency: req.body.urgency
  });

  try {
    const { user_id, current_state, urgency } = req.body;

    // Validate required fields
    if (!user_id || !current_state) {
      logger.warn('InterventionRoutes', 'Missing required fields', {
        requestId,
        hasUserId: !!user_id,
        hasCurrentState: !!current_state
      });

      return res.status(400).json({
        error: 'Missing required fields',
        required: ['user_id', 'current_state']
      });
    }

    // Build user context
    const userContext: UserContext = {
      userId: user_id,
      currentState: {
        energyLevel: current_state.energy_level,
        stressLevel: current_state.stress_level,
        focusLevel: current_state.focus_level,
        moodScore: current_state.mood_score,
        hrvData: current_state.hrv_data,
        context: current_state.context || 'general'
      },
      location: req.body.location,
      activity: req.body.activity,
      timeOfDay: new Date().getHours() < 12 ? 'morning' :
                 new Date().getHours() < 17 ? 'afternoon' : 'evening',
      dayOfWeek: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][new Date().getDay()],
      weatherConditions: req.body.weather_conditions
    };

    const urgencyLevel: UrgencyLevel = urgency || UrgencyLevel.MEDIUM;

    logger.debug('InterventionRoutes', 'Processing intervention request', {
      requestId,
      userId: user_id,
      energyLevel: userContext.currentState.energyLevel,
      stressLevel: userContext.currentState.stressLevel
    });

    // Generate and deliver intervention
    const result = await orchestrator.orchestrateIntervention(userContext, urgencyLevel);

    logger.info('InterventionRoutes', 'Intervention generated successfully', {
      requestId,
      interventionId: result.intervention.interventionId,
      deliverySuccess: result.deliveryResult.success,
      deliveredChannels: result.deliveryResult.deliveredChannels.length
    });

    res.status(200).json({
      success: true,
      intervention_id: result.intervention.interventionId,
      message: result.intervention.content.message,
      title: result.intervention.content.title,
      actions: result.intervention.content.actions,
      delivery_status: result.deliveryResult.success ? 'delivered' : 'failed',
      delivered_channels: result.deliveryResult.deliveredChannels,
      scheduled_time: result.deliveryPlan.scheduledTime
    });

  } catch (error) {
    logger.error('InterventionRoutes', 'Failed to generate intervention', {
      requestId,
      error
    });

    res.status(500).json({
      error: 'Failed to generate intervention',
      message: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

/**
 * GET /api/interventions/:intervention_id/status
 * Get the delivery status of an intervention
 */
router.get('/:intervention_id/status', (req: Request, res: Response) => {
  const { intervention_id } = req.params;

  logger.info('InterventionRoutes', 'Status check requested', {
    interventionId: intervention_id
  });

  try {
    const status = orchestrator.getInterventionStatus(intervention_id);

    logger.debug('InterventionRoutes', 'Status retrieved', {
      interventionId: intervention_id,
      status
    });

    res.status(200).json({
      intervention_id,
      status
    });

  } catch (error) {
    logger.error('InterventionRoutes', 'Failed to get status', {
      interventionId: intervention_id,
      error
    });

    res.status(500).json({
      error: 'Failed to retrieve status',
      message: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

/**
 * POST /api/interventions/:intervention_id/feedback
 * Submit feedback for an intervention
 */
router.post('/:intervention_id/feedback', async (req: Request, res: Response) => {
  const { intervention_id } = req.params;

  logger.info('InterventionRoutes', 'Feedback received', {
    interventionId: intervention_id,
    userAction: req.body.user_action
  });

  try {
    const { effectiveness, user_action, notes, outcome_data } = req.body;

    // Validate required fields
    if (effectiveness === undefined || !user_action) {
      logger.warn('InterventionRoutes', 'Missing required feedback fields', {
        interventionId: intervention_id,
        hasEffectiveness: effectiveness !== undefined,
        hasUserAction: !!user_action
      });

      return res.status(400).json({
        error: 'Missing required fields',
        required: ['effectiveness', 'user_action']
      });
    }

    const feedback: InterventionFeedback = {
      interventionId: intervention_id,
      userId: req.body.user_id || 'unknown',
      timestamp: new Date(),
      effectiveness,
      userAction: user_action,
      notes,
      outcomeData: outcome_data ? {
        energyLevelAfter: outcome_data.energy_level_after,
        stressLevelAfter: outcome_data.stress_level_after,
        timeTaken: outcome_data.time_taken
      } : undefined
    };

    logger.debug('InterventionRoutes', 'Processing feedback', {
      interventionId: intervention_id,
      effectiveness,
      userAction: user_action
    });

    await orchestrator.processFeedback(feedback);

    logger.info('InterventionRoutes', 'Feedback processed successfully', {
      interventionId: intervention_id
    });

    res.status(200).json({
      success: true,
      message: 'Feedback recorded successfully'
    });

  } catch (error) {
    logger.error('InterventionRoutes', 'Failed to process feedback', {
      interventionId: intervention_id,
      error
    });

    res.status(500).json({
      error: 'Failed to process feedback',
      message: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

/**
 * GET /api/interventions/user/:user_id/effectiveness
 * Get effectiveness report for a user
 */
router.get('/user/:user_id/effectiveness', (req: Request, res: Response) => {
  const { user_id } = req.params;

  logger.info('InterventionRoutes', 'Effectiveness report requested', {
    userId: user_id
  });

  try {
    const report = orchestrator.getEffectivenessReport(user_id);

    logger.info('InterventionRoutes', 'Effectiveness report generated', {
      userId: user_id,
      interventionTypeCount: report.size
    });

    // Convert Map to object for JSON response
    const reportObj: any = {};
    report.forEach((metrics, type) => {
      reportObj[type] = metrics;
    });

    res.status(200).json({
      user_id,
      effectiveness_report: reportObj
    });

  } catch (error) {
    logger.error('InterventionRoutes', 'Failed to generate effectiveness report', {
      userId: user_id,
      error
    });

    res.status(500).json({
      error: 'Failed to generate report',
      message: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

/**
 * GET /api/interventions/user/:user_id/habits
 * Get habit formation report for a user
 */
router.get('/user/:user_id/habits', (req: Request, res: Response) => {
  const { user_id } = req.params;

  logger.info('InterventionRoutes', 'Habit report requested', {
    userId: user_id
  });

  try {
    const report = orchestrator.getHabitReport(user_id);

    logger.info('InterventionRoutes', 'Habit report generated', {
      userId: user_id,
      habitCount: report.size
    });

    // Convert Map to object for JSON response
    const reportObj: any = {};
    report.forEach((metrics, type) => {
      reportObj[type] = metrics;
    });

    res.status(200).json({
      user_id,
      habit_report: reportObj
    });

  } catch (error) {
    logger.error('InterventionRoutes', 'Failed to generate habit report', {
      userId: user_id,
      error
    });

    res.status(500).json({
      error: 'Failed to generate report',
      message: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

export default router;
