// Core Types and Interfaces for DayPilot Intervention Platform

export enum CommunicationStyle {
  GENTLE = 'gentle',
  DIRECT = 'direct',
  SCIENTIFIC = 'scientific'
}

export enum UrgencyLevel {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical'
}

export enum InterventionType {
  LIGHT_EXPOSURE = 'light_exposure',
  MOVEMENT_ACTIVATION = 'movement_activation',
  COGNITIVE_RESET = 'cognitive_reset',
  HYDRATION = 'hydration',
  NUTRITION = 'nutrition',
  SOCIAL_INTERACTION = 'social_interaction'
}

export enum DeliveryChannel {
  WECHAT = 'wechat',
  APP_PUSH = 'app_push',
  VIBRATION = 'vibration',
  VOICE = 'voice',
  EMAIL = 'email',
  SMS = 'sms'
}

export enum InterventionStatus {
  PENDING = 'pending',
  SCHEDULED = 'scheduled',
  DELIVERED = 'delivered',
  ACKNOWLEDGED = 'acknowledged',
  COMPLETED = 'completed',
  IGNORED = 'ignored',
  FAILED = 'failed'
}

export interface UserContext {
  userId: string;
  currentState: EnergyState;
  location?: string;
  activity?: string;
  timeOfDay: string;
  dayOfWeek: string;
  weatherConditions?: string;
}

export interface EnergyState {
  energyLevel: number; // 0-1
  stressLevel: number; // 0-1
  focusLevel?: number; // 0-1
  moodScore?: number; // 0-1
  hrvData?: {
    rmssd: number;
    sdnn: number;
  };
  context: string;
}

export interface UserProfile {
  userId: string;
  preferredStyle: CommunicationStyle;
  timezone: string;
  language: string;
  preferences: {
    quietHours?: { start: string; end: string };
    preferredChannels: DeliveryChannel[];
    interventionFrequency: 'low' | 'medium' | 'high';
  };
  historicalPatterns: {
    energyPeaks: string[];
    energyDips: string[];
    responsiveHours: string[];
  };
  effectiveness: {
    [key in InterventionType]?: number;
  };
}

export interface InterventionStrategy {
  type: InterventionType;
  description: string;
  actions: string[];
  timing: string;
  duration: string;
  expectedImpact: number;
}

export interface InterventionMessage {
  interventionId: string;
  userId: string;
  timestamp: Date;
  urgency: UrgencyLevel;
  type: InterventionType;
  content: {
    title: string;
    message: string;
    actions: Array<{
      label: string;
      actionId: string;
    }>;
    reasoning?: string;
  };
  metadata: {
    generatedBy: string;
    contextHash: string;
    modelVersion: string;
  };
}

export interface DeliveryPlan {
  interventionId: string;
  scheduledTime: Date;
  channels: DeliveryChannel[];
  priority: number;
  retryPolicy: {
    maxRetries: number;
    retryInterval: number;
  };
}

export interface InterventionFeedback {
  interventionId: string;
  userId: string;
  timestamp: Date;
  effectiveness: number; // 0-1
  userAction: 'completed' | 'partial' | 'ignored' | 'dismissed';
  notes?: string;
  outcomeData?: {
    energyLevelAfter?: number;
    stressLevelAfter?: number;
    timeTaken?: number;
  };
}

export interface AIAgentConfig {
  model: string;
  temperature: number;
  maxTokens: number;
  systemPrompt: string;
}
