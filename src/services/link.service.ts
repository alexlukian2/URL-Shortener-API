import { prisma } from '../config/db';
import { redisClient } from '../config/redis';
import { nanoid } from 'nanoid';
import { AppError } from '../utils/app-error';
import { logger } from '../config/logger';
import type { LinkData } from '../types';
import type { Link } from '@prisma/client';

import { Prisma } from '@prisma/client';

function isPrismaUniqueConstraintError(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002';
}

const NANOID_LENGTH = 7;
const MAX_SLUG_RETRIES = 5;
const FREE_PLAN_LINK_LIMIT = 10;
const DEFAULT_CACHE_TTL_SECONDS = 86400;

export class LinkService {
  private static resolvePromises = new Map<string, Promise<LinkData>>();

  static async createLink(
    userId: string,
    originalUrl: string,
    customSlug?: string,
    isOneTime: boolean = false,
    expiresAt?: Date,
  ): Promise<Link> {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new AppError(404, 'User not found');

    if (user.plan === 'FREE') {
      const activeLinksCount = await prisma.link.count({
        where: { userId, isActive: true },
      });
      if (activeLinksCount >= FREE_PLAN_LINK_LIMIT) {
        throw new AppError(
          403,
          `Limit reached. Free plan allows up to ${FREE_PLAN_LINK_LIMIT} active links.`,
        );
      }
    }

    if (customSlug) {
      return this.createWithSlug(userId, originalUrl, customSlug, isOneTime, expiresAt);
    }

    return this.createWithGeneratedSlug(userId, originalUrl, isOneTime, expiresAt);
  }

  private static async createWithSlug(
    userId: string,
    originalUrl: string,
    slug: string,
    isOneTime: boolean,
    expiresAt?: Date,
  ): Promise<Link> {
    try {
      return await prisma.link.create({
        data: { userId, originalUrl, slug, isOneTime, expiresAt: expiresAt || null },
      });
    } catch (err) {
      if (isPrismaUniqueConstraintError(err)) {
        throw new AppError(409, 'Slug is already in use.');
      }
      throw err;
    }
  }

  private static async createWithGeneratedSlug(
    userId: string,
    originalUrl: string,
    isOneTime: boolean,
    expiresAt?: Date,
  ): Promise<Link> {
    for (let attempt = 0; attempt < MAX_SLUG_RETRIES; attempt++) {
      const slug = nanoid(NANOID_LENGTH);
      try {
        return await prisma.link.create({
          data: { userId, originalUrl, slug, isOneTime, expiresAt: expiresAt || null },
        });
      } catch (err) {
        if (isPrismaUniqueConstraintError(err)) {
          logger.warn({ slug, attempt }, 'Slug collision, retrying');
          continue;
        }
        throw err;
      }
    }

    throw new AppError(500, 'Failed to generate a unique slug. Try again.');
  }

  static async resolveLink(slug: string): Promise<LinkData> {
    const cacheKey = `link:${slug}`;
    let linkData: LinkData;

    const cached = await redisClient.get(cacheKey);

    if (cached) {
      linkData = JSON.parse(cached) as LinkData;
    } else {
      // Promise Coalescing: Check if another request is already fetching this slug
      if (this.resolvePromises.has(slug)) {
        linkData = await this.resolvePromises.get(slug)!;
      } else {
        const fetchPromise = (async () => {
          const link = await prisma.link.findUnique({ where: { slug } });
          if (!link) throw new AppError(404, 'Link not found');

          const data: LinkData = {
            id: link.id,
            originalUrl: link.originalUrl,
            isOneTime: link.isOneTime,
            isActive: link.isActive,
            expiresAt: link.expiresAt,
          };

          if (link.isActive) {
            const isExpired = link.expiresAt && new Date(link.expiresAt) < new Date();
            if (!isExpired) {
              const ttl = link.expiresAt
                ? Math.max(1, Math.floor((new Date(link.expiresAt).getTime() - Date.now()) / 1000))
                : DEFAULT_CACHE_TTL_SECONDS;

              await redisClient.setEx(cacheKey, ttl, JSON.stringify(data));
            }
          }
          return data;
        })();

        this.resolvePromises.set(slug, fetchPromise);
        try {
          linkData = await fetchPromise;
        } finally {
          this.resolvePromises.delete(slug);
        }
      }
    }

    if (!linkData.isActive) {
      throw new AppError(410, 'Link is deactivated');
    }

    if (linkData.expiresAt && new Date(linkData.expiresAt) < new Date()) {
      throw new AppError(410, 'Link has expired');
    }

    if (linkData.isOneTime) {
      // Prevent TOCTOU Race Condition with atomic updateMany
      const result = await prisma.link.updateMany({
        where: { id: linkData.id, isActive: true },
        data: { isActive: false },
      });
      
      if (result.count === 0) {
        throw new AppError(410, 'Link is deactivated or already used');
      }
      await redisClient.del(cacheKey);
    }

    // Note: clickCount increment is now handled asynchronously and batched
    // via AnalyticsService.logClick to prevent write contention.

    return linkData;
  }
}
