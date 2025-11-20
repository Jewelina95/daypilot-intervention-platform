import { Pool, PoolClient } from 'pg';
import { logger } from '../utils/TraceLogger';

export class DatabaseConnection {
  private static instance: DatabaseConnection;
  private pool: Pool;

  private constructor() {
    logger.info('DatabaseConnection', 'Initializing database connection pool');

    this.pool = new Pool({
      host: process.env.POSTGRES_HOST || 'localhost',
      port: parseInt(process.env.POSTGRES_PORT || '5432'),
      database: process.env.POSTGRES_DB || 'daypilot_intervention',
      user: process.env.POSTGRES_USER || 'postgres',
      password: process.env.POSTGRES_PASSWORD || '',
      max: 20, // Maximum number of clients in the pool
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 2000,
    });

    // Handle pool errors
    this.pool.on('error', (err) => {
      logger.error('DatabaseConnection', 'Unexpected error on idle client', err);
    });

    logger.info('DatabaseConnection', 'Database connection pool created', {
      host: process.env.POSTGRES_HOST || 'localhost',
      database: process.env.POSTGRES_DB || 'daypilot_intervention'
    });
  }

  public static getInstance(): DatabaseConnection {
    if (!DatabaseConnection.instance) {
      DatabaseConnection.instance = new DatabaseConnection();
    }
    return DatabaseConnection.instance;
  }

  public async query(text: string, params?: any[]): Promise<any> {
    const start = Date.now();

    logger.debug('DatabaseConnection', 'Executing query', {
      query: text.substring(0, 100),
      paramCount: params?.length || 0
    });

    try {
      const result = await this.pool.query(text, params);
      const duration = Date.now() - start;

      logger.debug('DatabaseConnection', 'Query executed successfully', {
        duration,
        rowCount: result.rowCount
      });

      return result;
    } catch (error) {
      logger.error('DatabaseConnection', 'Query execution failed', {
        query: text.substring(0, 100),
        error
      });
      throw error;
    }
  }

  public async getClient(): Promise<PoolClient> {
    logger.debug('DatabaseConnection', 'Getting client from pool');

    try {
      const client = await this.pool.connect();

      logger.debug('DatabaseConnection', 'Client acquired from pool');

      return client;
    } catch (error) {
      logger.error('DatabaseConnection', 'Failed to get client from pool', error);
      throw error;
    }
  }

  public async transaction<T>(callback: (client: PoolClient) => Promise<T>): Promise<T> {
    const client = await this.getClient();

    logger.info('DatabaseConnection', 'Starting transaction');

    try {
      await client.query('BEGIN');

      logger.debug('DatabaseConnection', 'Transaction BEGIN');

      const result = await callback(client);

      await client.query('COMMIT');

      logger.info('DatabaseConnection', 'Transaction COMMIT');

      return result;
    } catch (error) {
      await client.query('ROLLBACK');

      logger.error('DatabaseConnection', 'Transaction ROLLBACK', error);

      throw error;
    } finally {
      client.release();

      logger.debug('DatabaseConnection', 'Client released back to pool');
    }
  }

  public async testConnection(): Promise<boolean> {
    logger.info('DatabaseConnection', 'Testing database connection');

    try {
      const result = await this.query('SELECT NOW()');

      logger.info('DatabaseConnection', 'Database connection test successful', {
        serverTime: result.rows[0].now
      });

      return true;
    } catch (error) {
      logger.error('DatabaseConnection', 'Database connection test failed', error);
      return false;
    }
  }

  public async close(): Promise<void> {
    logger.info('DatabaseConnection', 'Closing database connection pool');

    try {
      await this.pool.end();

      logger.info('DatabaseConnection', 'Database connection pool closed');
    } catch (error) {
      logger.error('DatabaseConnection', 'Error closing database pool', error);
      throw error;
    }
  }

  public getPool(): Pool {
    return this.pool;
  }
}

// Export singleton instance
export const db = DatabaseConnection.getInstance();
