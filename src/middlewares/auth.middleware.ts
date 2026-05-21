import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { Role, Plan } from '@prisma/client';
import { AppError } from '../utils/app-error';
import { config } from '../config/env';
import type { JwtPayload } from '../types';

export interface AuthRequest extends Request {
  user?: {
    id: string;
    role: Role;
    plan: Plan;
  };
}

export const authenticate = (req: AuthRequest, _res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) {
    return next(new AppError(401, 'Unauthorized'));
  }

  const token = authHeader.split(' ')[1];
  try {
    const payload = jwt.verify(token, config.jwtSecret) as JwtPayload;
    req.user = {
      id: payload.id,
      role: payload.role,
      plan: payload.plan,
    };
    next();
  } catch {
    return next(new AppError(401, 'Invalid token'));
  }
};

export const requireAdmin = (req: AuthRequest, _res: Response, next: NextFunction) => {
  if (req.user?.role !== 'ADMIN') {
    return next(new AppError(403, 'Forbidden: Admin only'));
  }
  next();
};
