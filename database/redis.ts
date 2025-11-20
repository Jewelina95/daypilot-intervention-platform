import { createClient, RedisClientType } from 'redis';
import { logger } from '../utils/TraceLogger';

export class RedisConnection {
  private static instance: RedisConnection;
  private client: RedisClientType;
  private isConnected: boolean = false;

  private constructor() {
    logger.info('RedisConnection', 'Initializing Redis connection');

    this.client = createClient({
      socket: {
        host: process.env.REDIS_HOST || 'localhost',
        port: parseInt(process.env.REDIS_PORT || '6379')
      },
      password: process.env.REDIS_PASSWORD || undefined
    });

    this.setupEventHandlers();
  }

  private setupEventHandlers(): void {
    this.client.on('error', (err) => {
      logger.error('RedisConnection', 'Redis client error', err);
      this.isConnected = false;
    });

    this.client.on('connect', () => {
      logger.info('RedisConnection', 'Redis client connected');
      this.isConnected = true;
    });

    this.client.on('ready', () => {
      logger.info('RedisConnection', 'Redis client ready');
    });

    this.client.on('reconnecting', () => {
      logger.warn('RedisConnection', 'Redis client reconnecting');
    });

    this.client.on('end', () => {
      logger.warn('RedisConnection', 'Redis connection ended');
      this.isConnected = false;
    });
  }

  public static getInstance(): RedisConnection {
    if (!RedisConnection.instance) {
      RedisConnection.instance = new RedisConnection();
    }
    return RedisConnection.instance;
  }

  public async connect(): Promise<void> {
    if (this.isConnected) {
      logger.debug('RedisConnection', 'Already connected to Redis');
      return;
    }

    logger.info('RedisConnection', 'Connecting to Redis');

    try {
      await this.client.connect();

      logger.info('RedisConnection', 'Successfully connected to Redis', {
        host: process.env.REDIS_HOST || 'localhost',
        port: process.env.REDIS_PORT || '6379'
      });
    } catch (error) {
      logger.error('RedisConnection', 'Failed to connect to Redis', error);
      throw error;
    }
  }

  public async set(key: string, value: string, expirationSeconds?: number): Promise<void> {
    logger.debug('RedisConnection', 'Setting key', {
      key,
      hasExpiration: !!expirationSeconds
    });

    try {
      if (expirationSeconds) {
        await this.client.setEx(key, expirationSeconds, value);
      } else {
        await this.client.set(key, value);
      }

      logger.debug('RedisConnection', 'Key set successfully', { key });
    } catch (error) {
      logger.error('RedisConnection', 'Failed to set key', { key, error });
      throw error;
    }
  }

  public async get(key: string): Promise<string | null> {
    logger.debug('RedisConnection', 'Getting key', { key });

    try {
      const value = await this.client.get(key);

      logger.debug('RedisConnection', 'Key retrieved', {
        key,
        found: !!value
      });

      return value;
    } catch (error) {
      logger.error('RedisConnection', 'Failed to get key', { key, error });
      throw error;
    }
  }

  public async delete(key: string): Promise<void> {
    logger.debug('RedisConnection', 'Deleting key', { key });

    try {
      await this.client.del(key);

      logger.debug('RedisConnection', 'Key deleted', { key });
    } catch (error) {
      logger.error('RedisConnection', 'Failed to delete key', { key, error });
      throw error;
    }
  }

  public async setJSON(key: string, value: any, expirationSeconds?: number): Promise<void> {
    const jsonString = JSON.stringify(value);
    await this.set(key, jsonString, expirationSeconds);
  }

  public async getJSON<T>(key: string): Promise<T | null> {
    const value = await this.get(key);

    if (!value) {
      return null;
    }

    try {
      return JSON.parse(value) as T;
    } catch (error) {
      logger.error('RedisConnection', 'Failed to parse JSON', { key, error });
      return null;
    }
  }

  public async exists(key: string): Promise<boolean> {
    logger.debug('RedisConnection', 'Checking key existence', { key });

    try {
      const exists = await this.client.exists(key);

      logger.debug('RedisConnection', 'Key existence checked', {
        key,
        exists: exists === 1
      });

      return exists === 1;
    } catch (error) {
      logger.error('RedisConnection', 'Failed to check key existence', { key, error });
      throw error;
    }
  }

  public async expire(key: string, seconds: number): Promise<void> {
    logger.debug('RedisConnection', 'Setting key expiration', { key, seconds });

    try {
      await this.client.expire(key, seconds);

      logger.debug('RedisConnection', 'Key expiration set', { key, seconds });
    } catch (error) {
      logger.error('RedisConnection', 'Failed to set key expiration', { key, error });
      throw error;
    }
  }

  public async close(): Promise<void> {
    logger.info('RedisConnection', 'Closing Redis connection');

    try {
      await this.client.quit();

      logger.info('RedisConnection', 'Redis connection closed');
    } catch (error) {
      logger.error('RedisConnection', 'Error closing Redis connection', error);
      throw error;
    }
  }

  public getClient(): RedisClientType {
    return this.client;
  }

  public isRedisConnected(): boolean {
    return this.isConnected;
  }
}

// Export singleton instance
export const redis = RedisConnection.getInstance();
