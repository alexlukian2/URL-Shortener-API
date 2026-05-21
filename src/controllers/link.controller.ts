import { Request, Response } from 'express';
import { LinkService } from '../services/link.service';
import { AnalyticsService } from '../services/analytics.service';
import { AuthRequest } from '../middlewares/auth.middleware';
import { Role } from '@prisma/client';
import { logger } from '../config/logger';

export const createLink = async (req: AuthRequest, res: Response) => {
  const { originalUrl, customSlug, isOneTime, expiresAt } = req.body;

  const userId = req.user!.id;
  let expiresDate = expiresAt ? new Date(expiresAt) : undefined;

  // Automatically fix past dates (e.g. from Swagger defaults) to be 30 days in the future
  if (expiresDate && expiresDate.getTime() <= Date.now()) {
    expiresDate = new Date();
    expiresDate.setDate(expiresDate.getDate() + 30);
  }
  const link = await LinkService.createLink(
    userId,
    originalUrl,
    customSlug,
    isOneTime,
    expiresDate,
  );
  res.status(201).json({
    ...link,
    shortUrl: `${req.protocol}://${req.get('host')}/${link.slug}`
  });
};

export const redirectLink = async (req: Request, res: Response) => {
  const slug = req.params.slug as string;
  const linkData = await LinkService.resolveLink(slug);

  const ip = req.ip || req.socket.remoteAddress || '';
  const userAgent = (req.headers['user-agent'] as string) || '';
  const referer = (req.headers['referer'] as string) || '';

  AnalyticsService.logClick(linkData.id, ip, userAgent, referer).catch((err) =>
    logger.error({ err }, 'Failed async click log'),
  );

  res.redirect(302, linkData.originalUrl);
};

export const getAnalytics = async (req: AuthRequest, res: Response) => {
  const id = req.params.id as string;
  const isAdmin = req.user!.role === Role.ADMIN;

  const analytics = await AnalyticsService.getLinkAnalytics(id, req.user!.id, isAdmin);
  res.json(analytics);
};
