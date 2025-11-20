import { logger } from '../utils/TraceLogger';
import {
  UserProfile,
  UserContext,
  CommunicationStyle,
  DeliveryChannel,
  EnergyState
} from '../types';

interface EnergyPattern {
  timeOfDay: string;
  dayOfWeek: string;
  avgEnergyLevel: number;
  sampleCount: number;
}

export class UserProfiler {
  private profiles: Map<string, UserProfile>;
  private energyHistory: Map<string, EnergyPattern[]>;

  constructor() {
    logger.info('UserProfiler', 'Initializing User Profiler');
    this.profiles = new Map();
    this.energyHistory = new Map();
  }

  createProfile(userId: string, initialData?: Partial<UserProfile>): UserProfile {
    logger.info('UserProfiler', 'Creating new user profile', { userId });

    const profile: UserProfile = {
      userId,
      preferredStyle: initialData?.preferredStyle || CommunicationStyle.GENTLE,
      timezone: initialData?.timezone || 'Asia/Shanghai',
      language: initialData?.language || 'zh-CN',
      preferences: initialData?.preferences || {
        quietHours: { start: '22:00', end: '07:00' },
        preferredChannels: [DeliveryChannel.APP_PUSH, DeliveryChannel.WECHAT],
        interventionFrequency: 'medium'
      },
      historicalPatterns: initialData?.historicalPatterns || {
        energyPeaks: [],
        energyDips: [],
        responsiveHours: []
      },
      effectiveness: initialData?.effectiveness || {}
    };

    this.profiles.set(userId, profile);

    logger.info('UserProfiler', 'User profile created', {
      userId,
      style: profile.preferredStyle,
      timezone: profile.timezone,
      language: profile.language
    });

    return profile;
  }

  getProfile(userId: string): UserProfile | null {
    logger.debug('UserProfiler', 'Retrieving user profile', { userId });

    const profile = this.profiles.get(userId);

    if (!profile) {
      logger.warn('UserProfiler', 'Profile not found', { userId });
      return null;
    }

    return profile;
  }

  updateProfile(userId: string, updates: Partial<UserProfile>): UserProfile | null {
    logger.info('UserProfiler', 'Updating user profile', {
      userId,
      updateFields: Object.keys(updates)
    });

    const profile = this.profiles.get(userId);

    if (!profile) {
      logger.error('UserProfiler', 'Cannot update - profile not found', { userId });
      return null;
    }

    const updatedProfile = { ...profile, ...updates };
    this.profiles.set(userId, updatedProfile);

    logger.info('UserProfiler', 'Profile updated successfully', { userId });

    return updatedProfile;
  }

  recordEnergyState(userId: string, context: UserContext): void {
    logger.debug('UserProfiler', 'Recording energy state', {
      userId,
      energyLevel: context.currentState.energyLevel,
      timeOfDay: context.timeOfDay
    });

    let patterns = this.energyHistory.get(userId) || [];

    const pattern: EnergyPattern = {
      timeOfDay: context.timeOfDay,
      dayOfWeek: context.dayOfWeek,
      avgEnergyLevel: context.currentState.energyLevel,
      sampleCount: 1
    };

    // Check if we already have a pattern for this time/day
    const existingIndex = patterns.findIndex(
      p => p.timeOfDay === pattern.timeOfDay && p.dayOfWeek === pattern.dayOfWeek
    );

    if (existingIndex >= 0) {
      const existing = patterns[existingIndex];
      const totalSamples = existing.sampleCount + 1;
      const newAvg = (existing.avgEnergyLevel * existing.sampleCount + pattern.avgEnergyLevel) / totalSamples;

      patterns[existingIndex] = {
        ...existing,
        avgEnergyLevel: newAvg,
        sampleCount: totalSamples
      };

      logger.debug('UserProfiler', 'Updated existing energy pattern', {
        userId,
        timeOfDay: pattern.timeOfDay,
        dayOfWeek: pattern.dayOfWeek,
        newAverage: newAvg,
        sampleCount: totalSamples
      });
    } else {
      patterns.push(pattern);

      logger.debug('UserProfiler', 'Added new energy pattern', {
        userId,
        timeOfDay: pattern.timeOfDay,
        dayOfWeek: pattern.dayOfWeek
      });
    }

    this.energyHistory.set(userId, patterns);

    // Update profile with identified peaks and dips
    this.updateEnergyPatterns(userId);
  }

  private updateEnergyPatterns(userId: string): void {
    logger.debug('UserProfiler', 'Updating energy patterns in profile', { userId });

    const patterns = this.energyHistory.get(userId);
    const profile = this.profiles.get(userId);

    if (!patterns || !profile) {
      return;
    }

    // Identify energy peaks (high energy times)
    const peaks = patterns
      .filter(p => p.avgEnergyLevel >= 0.7 && p.sampleCount >= 3)
      .map(p => `${p.dayOfWeek}_${p.timeOfDay}`)
      .slice(0, 5); // Keep top 5

    // Identify energy dips (low energy times)
    const dips = patterns
      .filter(p => p.avgEnergyLevel <= 0.3 && p.sampleCount >= 3)
      .map(p => `${p.dayOfWeek}_${p.timeOfDay}`)
      .slice(0, 5); // Keep top 5

    profile.historicalPatterns.energyPeaks = peaks;
    profile.historicalPatterns.energyDips = dips;

    this.profiles.set(userId, profile);

    logger.info('UserProfiler', 'Energy patterns updated', {
      userId,
      peakCount: peaks.length,
      dipCount: dips.length
    });
  }

  identifyBehaviorPatterns(userId: string): {
    morningPerson: boolean;
    nightOwl: boolean;
    consistentRhythm: boolean;
  } {
    logger.info('UserProfiler', 'Identifying behavior patterns', { userId });

    const patterns = this.energyHistory.get(userId) || [];

    if (patterns.length < 10) {
      logger.warn('UserProfiler', 'Insufficient data for pattern identification', {
        userId,
        patternCount: patterns.length
      });

      return {
        morningPerson: false,
        nightOwl: false,
        consistentRhythm: false
      };
    }

    // Check morning energy levels
    const morningPatterns = patterns.filter(p =>
      p.timeOfDay.includes('morning') && p.sampleCount >= 2
    );
    const avgMorningEnergy = morningPatterns.length > 0
      ? morningPatterns.reduce((sum, p) => sum + p.avgEnergyLevel, 0) / morningPatterns.length
      : 0;

    // Check evening energy levels
    const eveningPatterns = patterns.filter(p =>
      p.timeOfDay.includes('evening') && p.sampleCount >= 2
    );
    const avgEveningEnergy = eveningPatterns.length > 0
      ? eveningPatterns.reduce((sum, p) => sum + p.avgEnergyLevel, 0) / eveningPatterns.length
      : 0;

    const morningPerson = avgMorningEnergy > 0.6 && avgMorningEnergy > avgEveningEnergy;
    const nightOwl = avgEveningEnergy > 0.6 && avgEveningEnergy > avgMorningEnergy;

    // Check rhythm consistency (variance in energy levels)
    const energyLevels = patterns.map(p => p.avgEnergyLevel);
    const mean = energyLevels.reduce((a, b) => a + b, 0) / energyLevels.length;
    const variance = energyLevels.reduce((sum, val) => sum + Math.pow(val - mean, 2), 0) / energyLevels.length;
    const consistentRhythm = variance < 0.1; // Low variance indicates consistency

    logger.info('UserProfiler', 'Behavior patterns identified', {
      userId,
      morningPerson,
      nightOwl,
      consistentRhythm,
      avgMorningEnergy,
      avgEveningEnergy,
      variance
    });

    return {
      morningPerson,
      nightOwl,
      consistentRhythm
    };
  }

  predictEnergyLevel(userId: string, timeOfDay: string, dayOfWeek: string): number | null {
    logger.debug('UserProfiler', 'Predicting energy level', {
      userId,
      timeOfDay,
      dayOfWeek
    });

    const patterns = this.energyHistory.get(userId);

    if (!patterns) {
      logger.warn('UserProfiler', 'No patterns available for prediction', { userId });
      return null;
    }

    // Find matching pattern
    const match = patterns.find(p =>
      p.timeOfDay === timeOfDay && p.dayOfWeek === dayOfWeek && p.sampleCount >= 2
    );

    if (match) {
      logger.info('UserProfiler', 'Energy level predicted from pattern', {
        userId,
        predictedLevel: match.avgEnergyLevel,
        basedOnSamples: match.sampleCount
      });
      return match.avgEnergyLevel;
    }

    // Fallback: use average for time of day across all days
    const timeMatches = patterns.filter(p => p.timeOfDay === timeOfDay && p.sampleCount >= 2);

    if (timeMatches.length > 0) {
      const avgEnergy = timeMatches.reduce((sum, p) => sum + p.avgEnergyLevel, 0) / timeMatches.length;

      logger.info('UserProfiler', 'Energy level predicted from time average', {
        userId,
        predictedLevel: avgEnergy,
        matchCount: timeMatches.length
      });

      return avgEnergy;
    }

    logger.warn('UserProfiler', 'Could not predict energy level', {
      userId,
      timeOfDay,
      dayOfWeek
    });

    return null;
  }

  getAllProfiles(): UserProfile[] {
    return Array.from(this.profiles.values());
  }
}
