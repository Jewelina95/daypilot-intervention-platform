import { logger } from '../utils/TraceLogger';
import {
  InterventionMessage,
  DeliveryChannel,
  DeliveryPlan,
  InterventionStatus
} from '../types';
import { v4 as uuidv4 } from 'uuid';

interface DeliveryRecord {
  interventionId: string;
  channel: DeliveryChannel;
  status: InterventionStatus;
  attempts: number;
  lastAttempt: Date | null;
  deliveredAt: Date | null;
  error?: string;
}

export class NotificationHub {
  private deliveryRecords: Map<string, DeliveryRecord[]>;
  private channelHandlers: Map<DeliveryChannel, (message: InterventionMessage) => Promise<boolean>>;

  constructor() {
    logger.info('NotificationHub', 'Initializing Notification Hub');
    this.deliveryRecords = new Map();
    this.channelHandlers = new Map();
    this.registerDefaultHandlers();
  }

  private registerDefaultHandlers(): void {
    logger.debug('NotificationHub', 'Registering default channel handlers');

    // Register mock handlers for each channel
    this.channelHandlers.set(DeliveryChannel.APP_PUSH, this.handleAppPush.bind(this));
    this.channelHandlers.set(DeliveryChannel.WECHAT, this.handleWeChat.bind(this));
    this.channelHandlers.set(DeliveryChannel.VIBRATION, this.handleVibration.bind(this));
    this.channelHandlers.set(DeliveryChannel.VOICE, this.handleVoice.bind(this));
    this.channelHandlers.set(DeliveryChannel.EMAIL, this.handleEmail.bind(this));
    this.channelHandlers.set(DeliveryChannel.SMS, this.handleSMS.bind(this));

    logger.info('NotificationHub', 'Channel handlers registered', {
      channelCount: this.channelHandlers.size
    });
  }

  async deliverIntervention(
    message: InterventionMessage,
    plan: DeliveryPlan
  ): Promise<{ success: boolean; deliveredChannels: DeliveryChannel[] }> {
    logger.info('NotificationHub', 'Starting intervention delivery', {
      interventionId: message.interventionId,
      userId: message.userId,
      channels: plan.channels,
      priority: plan.priority
    });

    const deliveredChannels: DeliveryChannel[] = [];
    const records: DeliveryRecord[] = [];

    for (const channel of plan.channels) {
      logger.debug('NotificationHub', 'Attempting delivery on channel', {
        interventionId: message.interventionId,
        channel
      });

      const record: DeliveryRecord = {
        interventionId: message.interventionId,
        channel,
        status: InterventionStatus.PENDING,
        attempts: 0,
        lastAttempt: null,
        deliveredAt: null
      };

      const success = await this.deliverToChannel(message, channel, plan.retryPolicy);

      if (success) {
        record.status = InterventionStatus.DELIVERED;
        record.deliveredAt = new Date();
        deliveredChannels.push(channel);

        logger.info('NotificationHub', 'Successfully delivered to channel', {
          interventionId: message.interventionId,
          channel
        });
      } else {
        record.status = InterventionStatus.FAILED;
        logger.error('NotificationHub', 'Failed to deliver to channel', {
          interventionId: message.interventionId,
          channel
        });
      }

      records.push(record);
    }

    this.deliveryRecords.set(message.interventionId, records);

    const overallSuccess = deliveredChannels.length > 0;

    logger.info('NotificationHub', 'Delivery attempt completed', {
      interventionId: message.interventionId,
      success: overallSuccess,
      deliveredChannels: deliveredChannels.length,
      totalChannels: plan.channels.length
    });

    return {
      success: overallSuccess,
      deliveredChannels
    };
  }

  private async deliverToChannel(
    message: InterventionMessage,
    channel: DeliveryChannel,
    retryPolicy: { maxRetries: number; retryInterval: number }
  ): Promise<boolean> {
    const handler = this.channelHandlers.get(channel);

    if (!handler) {
      logger.error('NotificationHub', 'No handler registered for channel', { channel });
      return false;
    }

    let attempts = 0;

    while (attempts <= retryPolicy.maxRetries) {
      try {
        logger.debug('NotificationHub', 'Attempting delivery', {
          interventionId: message.interventionId,
          channel,
          attempt: attempts + 1,
          maxRetries: retryPolicy.maxRetries
        });

        const success = await handler(message);

        if (success) {
          logger.info('NotificationHub', 'Delivery successful', {
            interventionId: message.interventionId,
            channel,
            attempts: attempts + 1
          });
          return true;
        }

        attempts++;

        if (attempts <= retryPolicy.maxRetries) {
          logger.warn('NotificationHub', 'Delivery failed, will retry', {
            interventionId: message.interventionId,
            channel,
            attempt: attempts,
            nextRetryIn: retryPolicy.retryInterval
          });

          await this.sleep(retryPolicy.retryInterval);
        }

      } catch (error) {
        logger.error('NotificationHub', 'Delivery exception occurred', {
          interventionId: message.interventionId,
          channel,
          attempt: attempts + 1,
          error
        });

        attempts++;

        if (attempts <= retryPolicy.maxRetries) {
          await this.sleep(retryPolicy.retryInterval);
        }
      }
    }

    logger.error('NotificationHub', 'All delivery attempts exhausted', {
      interventionId: message.interventionId,
      channel,
      totalAttempts: attempts
    });

    return false;
  }

  private async handleAppPush(message: InterventionMessage): Promise<boolean> {
    logger.info('NotificationHub', 'Handling APP_PUSH delivery', {
      interventionId: message.interventionId,
      userId: message.userId
    });

    // In real implementation, integrate with FCM/APNs
    // For now, simulate successful delivery
    await this.sleep(100);

    logger.debug('NotificationHub', 'APP_PUSH notification sent', {
      interventionId: message.interventionId,
      title: message.content.title
    });

    return true;
  }

  private async handleWeChat(message: InterventionMessage): Promise<boolean> {
    logger.info('NotificationHub', 'Handling WECHAT delivery', {
      interventionId: message.interventionId,
      userId: message.userId
    });

    // In real implementation, integrate with WeChat API
    await this.sleep(150);

    logger.debug('NotificationHub', 'WeChat message sent', {
      interventionId: message.interventionId
    });

    return true;
  }

  private async handleVibration(message: InterventionMessage): Promise<boolean> {
    logger.info('NotificationHub', 'Handling VIBRATION delivery', {
      interventionId: message.interventionId,
      userId: message.userId
    });

    // In real implementation, send IoT command to wearable device
    await this.sleep(50);

    logger.debug('NotificationHub', 'Vibration command sent', {
      interventionId: message.interventionId
    });

    return true;
  }

  private async handleVoice(message: InterventionMessage): Promise<boolean> {
    logger.info('NotificationHub', 'Handling VOICE delivery', {
      interventionId: message.interventionId,
      userId: message.userId
    });

    // In real implementation, use TTS service
    await this.sleep(200);

    logger.debug('NotificationHub', 'Voice message delivered', {
      interventionId: message.interventionId
    });

    return true;
  }

  private async handleEmail(message: InterventionMessage): Promise<boolean> {
    logger.info('NotificationHub', 'Handling EMAIL delivery', {
      interventionId: message.interventionId,
      userId: message.userId
    });

    // In real implementation, use email service
    await this.sleep(300);

    logger.debug('NotificationHub', 'Email sent', {
      interventionId: message.interventionId
    });

    return true;
  }

  private async handleSMS(message: InterventionMessage): Promise<boolean> {
    logger.info('NotificationHub', 'Handling SMS delivery', {
      interventionId: message.interventionId,
      userId: message.userId
    });

    // In real implementation, use SMS gateway
    await this.sleep(250);

    logger.debug('NotificationHub', 'SMS sent', {
      interventionId: message.interventionId
    });

    return true;
  }

  getDeliveryStatus(interventionId: string): InterventionStatus {
    logger.debug('NotificationHub', 'Retrieving delivery status', { interventionId });

    const records = this.deliveryRecords.get(interventionId);

    if (!records || records.length === 0) {
      logger.warn('NotificationHub', 'No delivery records found', { interventionId });
      return InterventionStatus.PENDING;
    }

    // If any channel delivered successfully, consider it delivered
    const hasDelivered = records.some(r => r.status === InterventionStatus.DELIVERED);
    if (hasDelivered) {
      return InterventionStatus.DELIVERED;
    }

    // If all failed
    const allFailed = records.every(r => r.status === InterventionStatus.FAILED);
    if (allFailed) {
      return InterventionStatus.FAILED;
    }

    return InterventionStatus.PENDING;
  }

  getDeliveryRecords(interventionId: string): DeliveryRecord[] {
    return this.deliveryRecords.get(interventionId) || [];
  }

  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}
