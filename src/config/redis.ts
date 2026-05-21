import { createClient } from 'redis';
import { config } from './env';
import { logger } from './logger';

export const redisClient = createClient({
  url: config.redisUrl,
});

redisClient.on('error', (err) => logger.error({ err }, 'Redis Client Error'));

export const connectRedis = async () => {
  if (!redisClient.isOpen) {
    await redisClient.connect();
    logger.info('Connected to Redis');
  }
};
