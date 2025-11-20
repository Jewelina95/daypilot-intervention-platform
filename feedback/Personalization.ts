import { logger } from '../utils/TraceLogger';
import {
  UserProfile,
  CommunicationStyle,
  DeliveryChannel,
  InterventionType,
  InterventionFeedback
} from '../types';

export class Personalization {
  private userProfiles: Map<string, UserProfile>;

  constructor() {
    logger.info('Personalization', 'Initializing Personalization Engine');
    this.userProfiles = new Map();
  }

  getUserProfile(userId: string): UserProfile | null {
    logger.debug('Personalization', 'Retrieving user profile', { userId });

    const profile = this.userProfiles.get(userId);
    if (!profile) {
      logger.warn('Personalization', 'User profile not found', { userId });
      return null;
    }

    logger.debug('Personalization', 'User profile retrieved', {
      userId,
      style: profile.preferredStyle,
      channelCount: profile.preferences.preferredChannels.length
    });

    return profile;
  }

  createUserProfile(userId: string, initialData?: Partial<UserProfile>): UserProfile {
    logger.info('Personalization', 'Creating new user profile', { userId });

    const defaultProfile: UserProfile = {
      userId,
      preferredStyle: CommunicationStyle.GENTLE,
      timezone: 'UTC',
      language: 'zh-CN',
      preferences: {
        quietHours: { start: '22:00', end: '07:00' },
        preferredChannels: [DeliveryChannel.APP_PUSH, DeliveryChannel.WECHAT],
        interventionFrequency: 'medium'
      },
      historicalPatterns: {
        energyPeaks: [],
        energyDips: [],
        responsiveHours: []
      },
      effectiveness: {}
    };

    const profile = { ...defaultProfile, ...initialData };
    this.userProfiles.set(userId, profile);

    logger.info('Personalization', 'User profile created', {
      userId,
      style: profile.preferredStyle,
      language: profile.language
    });

    return profile;
  }

  updateUserProfile(userId: string, updates: Partial<UserProfile>): UserProfile | null {
    logger.info('Personalization', 'Updating user profile', { userId });

    const profile = this.userProfiles.get(userId);
    if (!profile) {
      logger.error('Personalization', 'Cannot update - user profile not found', { userId });
      return null;
    }

    const updatedProfile = { ...profile, ...updates };
    this.userProfiles.set(userId, updatedProfile);

    logger.info('Personalization', 'User profile updated successfully', {
      userId,
      updatedFields: Object.keys(updates)
    });

    return updatedProfile;
  }

  adaptCommunicationStyle(
    userId: string,
    feedbackHistory: InterventionFeedback[]
  ): CommunicationStyle {
    logger.info('Personalization', 'Adapting communication style based on feedback', {
      userId,
      feedbackCount: feedbackHistory.length
    });

    if (feedbackHistory.length < 5) {
      logger.debug('Personalization', 'Insufficient feedback for style adaptation, keeping current');
      const profile = this.userProfiles.get(userId);
      return profile?.preferredStyle || CommunicationStyle.GENTLE;
    }

    // Analyze feedback patterns
    const recentFeedback = feedbackHistory.slice(-10);
    const avgEffectiveness = recentFeedback.reduce((sum, fb) => sum + fb.effectiveness, 0) / recentFeedback.length;

    logger.debug('Personalization', 'Feedback analysis', {
      userId,
      recentFeedbackCount: recentFeedback.length,
      avgEffectiveness
    });

    const profile = this.userProfiles.get(userId);
    if (!profile) {
      return CommunicationStyle.GENTLE;
    }

    // If current style is working well (>0.7), keep it
    if (avgEffectiveness > 0.7) {
      logger.info('Personalization', 'Current style is effective, maintaining', {
        userId,
        style: profile.preferredStyle,
        effectiveness: avgEffectiveness
      });
      return profile.preferredStyle;
    }

    // If effectiveness is low, try rotating style
    if (avgEffectiveness < 0.4) {
      const newStyle = this.rotateStyle(profile.preferredStyle);
      logger.info('Personalization', 'Low effectiveness detected, rotating style', {
        userId,
        oldStyle: profile.preferredStyle,
        newStyle,
        effectiveness: avgEffectiveness
      });

      this.updateUserProfile(userId, { preferredStyle: newStyle });
      return newStyle;
    }

    return profile.preferredStyle;
  }

  private rotateStyle(currentStyle: CommunicationStyle): CommunicationStyle {
    const rotation = {
      [CommunicationStyle.GENTLE]: CommunicationStyle.DIRECT,
      [CommunicationStyle.DIRECT]: CommunicationStyle.SCIENTIFIC,
      [CommunicationStyle.SCIENTIFIC]: CommunicationStyle.GENTLE
    };

    return rotation[currentStyle];
  }

  learnFromFeedback(feedback: InterventionFeedback): void {
    logger.info('Personalization', 'Learning from intervention feedback', {
      interventionId: feedback.interventionId,
      userId: feedback.userId,
      effectiveness: feedback.effectiveness,
      action: feedback.userAction
    });

    const profile = this.userProfiles.get(feedback.userId);
    if (!profile) {
      logger.warn('Personalization', 'Cannot learn - user profile not found', {
        userId: feedback.userId
      });
      return;
    }

    // Update effectiveness tracking
    // Note: In real implementation, this would extract intervention type from the intervention record
    // For now, we'll demonstrate the learning mechanism
    logger.debug('Personalization', 'Updating effectiveness metrics', {
      userId: feedback.userId,
      currentEffectiveness: profile.effectiveness
    });

    // Update historical patterns based on time of intervention
    const hour = feedback.timestamp.getHours();
    const timeStr = `${hour.toString().padStart(2, '0')}:00`;

    if (feedback.effectiveness > 0.7 && feedback.userAction === 'completed') {
      if (!profile.historicalPatterns.responsiveHours.includes(timeStr)) {
        profile.historicalPatterns.responsiveHours.push(timeStr);
        logger.info('Personalization', 'Added responsive hour to profile', {
          userId: feedback.userId,
          hour: timeStr
        });
      }
    }

    this.userProfiles.set(feedback.userId, profile);
  }

  getOptimalInterventionTime(userId: string): string[] {
    logger.debug('Personalization', 'Getting optimal intervention times', { userId });

    const profile = this.userProfiles.get(userId);
    if (!profile || profile.historicalPatterns.responsiveHours.length === 0) {
      // Default times if no historical data
      const defaultTimes = ['09:00', '14:00', '16:00'];
      logger.debug('Personalization', 'Using default intervention times', {
        userId,
        times: defaultTimes
      });
      return defaultTimes;
    }

    logger.info('Personalization', 'Returning historical optimal times', {
      userId,
      times: profile.historicalPatterns.responsiveHours
    });

    return profile.historicalPatterns.responsiveHours;
  }

  shouldSuppressIntervention(userId: string, currentTime: Date): boolean {
    logger.debug('Personalization', 'Checking if intervention should be suppressed', {
      userId,
      currentTime: currentTime.toISOString()
    });

    const profile = this.userProfiles.get(userId);
    if (!profile || !profile.preferences.quietHours) {
      return false;
    }

    const hour = currentTime.getHours();
    const minute = currentTime.getMinutes();
    const currentMinutes = hour * 60 + minute;

    const [startHour, startMin] = profile.preferences.quietHours.start.split(':').map(Number);
    const [endHour, endMin] = profile.preferences.quietHours.end.split(':').map(Number);

    const startMinutes = startHour * 60 + startMin;
    const endMinutes = endHour * 60 + endMin;

    let isQuietHour = false;

    // Handle quiet hours that span midnight
    if (startMinutes > endMinutes) {
      isQuietHour = currentMinutes >= startMinutes || currentMinutes < endMinutes;
    } else {
      isQuietHour = currentMinutes >= startMinutes && currentMinutes < endMinutes;
    }

    if (isQuietHour) {
      logger.info('Personalization', 'Intervention suppressed - quiet hours', {
        userId,
        currentTime: `${hour}:${minute}`,
        quietHours: profile.preferences.quietHours
      });
    }

    return isQuietHour;
  }
}
