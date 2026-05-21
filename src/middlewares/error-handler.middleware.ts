import { Request, Response, NextFunction } from 'express';
import { AppError } from '../utils/app-error';
import { config } from '../config/env';
import { logger } from '../config/logger';

export const errorHandler = (err: Error, req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      error: err.message,
    });
  }

  logger.error({ err, path: req.path, method: req.method }, 'Unhandled error');

  res.status(500).json({
    error: 'Internal Server Error',
    ...(config.nodeEnv === 'development' && { message: err.message }),
  });
};
