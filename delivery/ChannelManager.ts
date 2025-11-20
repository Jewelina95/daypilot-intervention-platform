import { logger } from '../utils/TraceLogger';
import {
  DeliveryChannel,
  UserProfile,
  UrgencyLevel,
  UserContext
} from '../types';

interface ChannelCapability {
  channel: DeliveryChannel;
  reliability: number;
  latency: number; // in milliseconds
  intrusiveness: number; // 0-1, higher = more intrusive
  costPerMessage: number;
}

export class ChannelManager {
  private channelCapabilities: Map<DeliveryChannel, ChannelCapability>;

  constructor() {
    logger.info('ChannelManager', 'Initializing Channel Manager');
    this.initializeChannelCapabilities();
  }

  private initializeChannelCapabilities(): void {
    logger.debug('ChannelManager', 'Setting up channel capabilities');

    this.channelCapabilities = new Map([
      [DeliveryChannel.APP_PUSH, {
        channel: DeliveryChannel.APP_PUSH,
        reliability: 0.95,
        latency: 1000,
        intrusiveness: 0.6,
        costPerMessage: 0.001
      }],
      [DeliveryChannel.WECHAT, {
        channel: DeliveryChannel.WECHAT,
        reliability: 0.98,
        latency: 1500,
        intrusiveness: 0.5,
        costPerMessage: 0.002
      }],
      [DeliveryChannel.VIBRATION, {
        channel: DeliveryChannel.VIBRATION,
        reliability: 0.99,
        latency: 500,
        intrusiveness: 0.4,
        costPerMessage: 0.0005
      }],
      [DeliveryChannel.VOICE, {
        channel: DeliveryChannel.VOICE,
        reliability: 0.90,
        latency: 2000,
        intrusiveness: 0.9,
        costPerMessage: 0.05
      }],
      [DeliveryChannel.EMAIL, {
        channel: DeliveryChannel.EMAIL,
        reliability: 0.99,
        latency: 5000,
        intrusiveness: 0.2,
        costPerMessage: 0.0001
      }],
      [DeliveryChannel.SMS, {
        channel: DeliveryChannel.SMS,
        reliability: 0.97,
        latency: 3000,
        intrusiveness: 0.7,
        costPerMessage: 0.02
      }]
    ]);

    logger.info('ChannelManager', 'Channel capabilities initialized', {
      channelCount: this.channelCapabilities.size
    });
  }

  selectOptimalChannels(
    urgency: UrgencyLevel,
    userProfile: UserProfile,
    userContext: UserContext
  ): DeliveryChannel[] {
    logger.info('ChannelManager', 'Selecting optimal channels', {
      userId: userProfile.userId,
      urgency,
      preferredChannels: userProfile.preferences.preferredChannels.length
    });

    const preferredChannels = userProfile.preferences.preferredChannels;

    // Filter based on urgency and user preferences
    let selectedChannels: DeliveryChannel[] = [];

    switch (urgency) {
      case UrgencyLevel.CRITICAL:
        // Use all available channels for critical interventions
        selectedChannels = this.selectMultiChannelStrategy(preferredChannels, 3);
        logger.info('ChannelManager', 'CRITICAL urgency - using multi-channel strategy', {
          selectedChannels: selectedChannels.length
        });
        break;

      case UrgencyLevel.HIGH:
        // Use 2 most reliable channels
        selectedChannels = this.selectMultiChannelStrategy(preferredChannels, 2);
        logger.info('ChannelManager', 'HIGH urgency - using dual-channel strategy', {
          selectedChannels: selectedChannels.length
        });
        break;

      case UrgencyLevel.MEDIUM:
        // Use primary preferred channel
        selectedChannels = [this.selectPrimaryChannel(preferredChannels)];
        logger.info('ChannelManager', 'MEDIUM urgency - using single preferred channel', {
          selectedChannel: selectedChannels[0]
        });
        break;

      case UrgencyLevel.LOW:
        // Use least intrusive channel
        selectedChannels = [this.selectLeastIntrusiveChannel(preferredChannels)];
        logger.info('ChannelManager', 'LOW urgency - using least intrusive channel', {
          selectedChannel: selectedChannels[0]
        });
        break;
    }

    // Consider context (e.g., if user is in a meeting, avoid voice)
    selectedChannels = this.applyContextualFilters(selectedChannels, userContext);

    logger.info('ChannelManager', 'Final channel selection', {
      userId: userProfile.userId,
      channels: selectedChannels
    });

    return selectedChannels;
  }

  private selectMultiChannelStrategy(
    preferredChannels: DeliveryChannel[],
    count: number
  ): DeliveryChannel[] {
    logger.debug('ChannelManager', 'Selecting multi-channel strategy', {
      preferredCount: preferredChannels.length,
      targetCount: count
    });

    // Sort by reliability
    const sorted = [...preferredChannels].sort((a, b) => {
      const capA = this.channelCapabilities.get(a);
      const capB = this.channelCapabilities.get(b);
      return (capB?.reliability || 0) - (capA?.reliability || 0);
    });

    return sorted.slice(0, Math.min(count, sorted.length));
  }

  private selectPrimaryChannel(preferredChannels: DeliveryChannel[]): DeliveryChannel {
    logger.debug('ChannelManager', 'Selecting primary channel');

    if (preferredChannels.length === 0) {
      logger.warn('ChannelManager', 'No preferred channels, using default APP_PUSH');
      return DeliveryChannel.APP_PUSH;
    }

    // Return the first preferred channel (highest priority)
    return preferredChannels[0];
  }

  private selectLeastIntrusiveChannel(preferredChannels: DeliveryChannel[]): DeliveryChannel {
    logger.debug('ChannelManager', 'Selecting least intrusive channel');

    if (preferredChannels.length === 0) {
      return DeliveryChannel.EMAIL;
    }

    // Find the least intrusive among preferred channels
    let leastIntrusive = preferredChannels[0];
    let minIntrusiveness = this.channelCapabilities.get(leastIntrusive)?.intrusiveness || 1;

    for (const channel of preferredChannels) {
      const capability = this.channelCapabilities.get(channel);
      if (capability && capability.intrusiveness < minIntrusiveness) {
        leastIntrusive = channel;
        minIntrusiveness = capability.intrusiveness;
      }
    }

    logger.debug('ChannelManager', 'Least intrusive channel selected', {
      channel: leastIntrusive,
      intrusiveness: minIntrusiveness
    });

    return leastIntrusive;
  }

  private applyContextualFilters(
    channels: DeliveryChannel[],
    userContext: UserContext
  ): DeliveryChannel[] {
    logger.debug('ChannelManager', 'Applying contextual filters', {
      initialChannels: channels.length,
      context: userContext.currentState.context
    });

    let filtered = [...channels];

    // If user is in a meeting or busy context, avoid voice
    if (userContext.currentState.context.includes('meeting') ||
        userContext.currentState.context.includes('presentation')) {

      filtered = filtered.filter(ch => ch !== DeliveryChannel.VOICE);

      logger.info('ChannelManager', 'Filtered out VOICE due to meeting context', {
        remainingChannels: filtered.length
      });
    }

    // If user is driving (if we had this context), avoid visual channels
    if (userContext.currentState.context.includes('driving')) {
      filtered = filtered.filter(ch =>
        ch === DeliveryChannel.VOICE || ch === DeliveryChannel.VIBRATION
      );

      logger.info('ChannelManager', 'Filtered to audio/haptic channels for driving', {
        remainingChannels: filtered.length
      });
    }

    // If no channels remain after filtering, revert to vibration as safest option
    if (filtered.length === 0) {
      logger.warn('ChannelManager', 'All channels filtered out, using fallback VIBRATION');
      filtered = [DeliveryChannel.VIBRATION];
    }

    return filtered;
  }

  getChannelReliability(channel: DeliveryChannel): number {
    const capability = this.channelCapabilities.get(channel);
    return capability?.reliability || 0.5;
  }

  getChannelLatency(channel: DeliveryChannel): number {
    const capability = this.channelCapabilities.get(channel);
    return capability?.latency || 5000;
  }

  isChannelAvailable(channel: DeliveryChannel): boolean {
    // In real implementation, check if channel is properly configured
    // and service is available
    logger.debug('ChannelManager', 'Checking channel availability', { channel });
    return this.channelCapabilities.has(channel);
  }
}
