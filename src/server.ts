import 'dotenv/config';
import { app } from './app';
import { connectRedis, redisClient } from './config/redis';
import { config } from './config/env';
import { prisma } from './config/db';
import { logger } from './config/logger';
import type { Server } from 'http';

let server: Server;

const startServer = async () => {
  try {
    await connectRedis();
    await prisma.$connect();
    server = app.listen(config.port, () => {
      logger.info({ port: config.port, env: config.nodeEnv }, 'Server is running');
    });
  } catch (error) {
    logger.fatal({ error }, 'Failed to start server');
    process.exit(1);
  }
};

const gracefulShutdown = async (signal: string) => {
  logger.info({ signal }, 'Received shutdown signal, closing connections...');

  if (server) {
    server.close(() => {
      logger.info('HTTP server closed');
    });
  }

  try {
    await redisClient.quit();
    logger.info('Redis connection closed');
  } catch (err) {
    logger.error({ err }, 'Error closing Redis connection');
  }

  try {
    await prisma.$disconnect();
    logger.info('Prisma connection closed');
  } catch (err) {
    logger.error({ err }, 'Error closing Prisma connection');
  }

  process.exit(0);
};

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));

startServer();
