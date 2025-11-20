import express, { Express, Request, Response, NextFunction } from 'express';
import cors from 'cors';
import bodyParser from 'body-parser';
import { config } from 'dotenv';
import { logger } from './utils/TraceLogger';
import { InterventionOrchestrator } from './services/InterventionOrchestrator';
import interventionRoutes, { initializeRoutes } from './routes/interventions';
import { db } from './database/connection';
import { redis } from './database/redis';

// Load environment variables
config();

logger.info('Application', 'Starting DayPilot Intervention Platform');

const app: Express = express();
const PORT = process.env.PORT || 3000;

// Middleware
logger.info('Application', 'Setting up middleware');

app.use(cors());
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));

// Request logging middleware
app.use((req: Request, res: Response, next: NextFunction) => {
  const requestId = Math.random().toString(36).substring(7);

  logger.info('HTTP', 'Incoming request', {
    requestId,
    method: req.method,
    path: req.path,
    ip: req.ip,
    userAgent: req.get('user-agent')
  });

  // Track response
  const originalSend = res.send;
  res.send = function (data: any) {
    logger.info('HTTP', 'Outgoing response', {
      requestId,
      method: req.method,
      path: req.path,
      statusCode: res.statusCode
    });

    return originalSend.call(this, data);
  };

  next();
});

// Initialize orchestrator
let orchestrator: InterventionOrchestrator;

async function initializeServices() {
  logger.info('Application', 'Initializing services');

  try {
    // Test database connection
    logger.info('Application', 'Testing database connection');
    const dbConnected = await db.testConnection();

    if (dbConnected) {
      logger.info('Application', 'Database connection successful');
    } else {
      logger.warn('Application', 'Database connection failed - continuing without database');
    }

    // Connect to Redis
    logger.info('Application', 'Connecting to Redis');
    try {
      await redis.connect();
      logger.info('Application', 'Redis connection successful');
    } catch (error) {
      logger.warn('Application', 'Redis connection failed - continuing without Redis', error);
    }

    // Initialize intervention orchestrator
    const openaiApiKey = process.env.OPENAI_API_KEY;

    if (!openaiApiKey) {
      logger.error('Application', 'OPENAI_API_KEY not found in environment variables');
      throw new Error('OPENAI_API_KEY is required');
    }

    logger.info('Application', 'Initializing Intervention Orchestrator');
    orchestrator = new InterventionOrchestrator(openaiApiKey);

    // Initialize routes with orchestrator
    initializeRoutes(orchestrator);

    logger.info('Application', 'All services initialized successfully');
  } catch (error) {
    logger.error('Application', 'Failed to initialize services', error);
    throw error;
  }
}

// Health check endpoint
app.get('/health', async (req: Request, res: Response) => {
  logger.debug('Health', 'Health check requested');

  const health = {
    status: 'healthy',
    timestamp: new Date().toISOString(),
    services: {
      database: false,
      redis: false
    }
  };

  try {
    health.services.database = await db.testConnection();
  } catch (error) {
    logger.warn('Health', 'Database health check failed', error);
  }

  try {
    health.services.redis = redis.isRedisConnected();
  } catch (error) {
    logger.warn('Health', 'Redis health check failed', error);
  }

  logger.info('Health', 'Health check completed', health);

  res.status(200).json(health);
});

// API routes
app.use('/api/interventions', interventionRoutes);

// Root endpoint
app.get('/', (req: Request, res: Response) => {
  logger.debug('Application', 'Root endpoint accessed');

  res.status(200).json({
    name: 'DayPilot Intervention Platform',
    version: '1.0.0',
    description: 'Intelligent intervention and feedback platform for energy management',
    endpoints: {
      health: '/health',
      interventions: {
        generate: 'POST /api/interventions/generate',
        status: 'GET /api/interventions/:intervention_id/status',
        feedback: 'POST /api/interventions/:intervention_id/feedback',
        effectiveness: 'GET /api/interventions/user/:user_id/effectiveness',
        habits: 'GET /api/interventions/user/:user_id/habits'
      }
    }
  });
});

// Error handling middleware
app.use((err: Error, req: Request, res: Response, next: NextFunction) => {
  logger.error('Application', 'Unhandled error', {
    error: err,
    path: req.path,
    method: req.method
  });

  res.status(500).json({
    error: 'Internal server error',
    message: err.message
  });
});

// 404 handler
app.use((req: Request, res: Response) => {
  logger.warn('Application', '404 - Route not found', {
    path: req.path,
    method: req.method
  });

  res.status(404).json({
    error: 'Not found',
    message: `Route ${req.method} ${req.path} not found`
  });
});

// Graceful shutdown
async function shutdown() {
  logger.info('Application', 'Shutting down gracefully');

  try {
    // Close database connection
    await db.close();
    logger.info('Application', 'Database connection closed');

    // Close Redis connection
    await redis.close();
    logger.info('Application', 'Redis connection closed');

    // Close trace logger
    logger.close();

    process.exit(0);
  } catch (error) {
    logger.error('Application', 'Error during shutdown', error);
    process.exit(1);
  }
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

// Start server
async function startServer() {
  try {
    await initializeServices();

    app.listen(PORT, () => {
      logger.info('Application', 'Server started successfully', {
        port: PORT,
        environment: process.env.NODE_ENV || 'development'
      });

      console.log(`
╔═══════════════════════════════════════════════════════════╗
║                                                           ║
║   DayPilot Intervention Platform                         ║
║   Server running on http://localhost:${PORT}              ║
║                                                           ║
║   Trace logs: /trace                                     ║
║   Health check: http://localhost:${PORT}/health          ║
║                                                           ║
╚═══════════════════════════════════════════════════════════╝
      `);
    });
  } catch (error) {
    logger.error('Application', 'Failed to start server', error);
    process.exit(1);
  }
}

startServer();
