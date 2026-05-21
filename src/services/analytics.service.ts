import { prisma } from '../config/db';
import { redisClient } from '../config/redis';
import geoip from 'geoip-lite';
import { AppError } from '../utils/app-error';
import { logger } from '../config/logger';

interface ClickEvent {
  linkId: string;
  ip: string;
  country: string | null;
  userAgent: string;
  referer: string;
}

export class AnalyticsService {
  private static flushInterval: NodeJS.Timeout | null = null;

  static initFlusher() {
    if (!this.flushInterval) {
      this.flushInterval = setInterval(() => this.flush(), 5000);
    }
  }

  static async logClick(linkId: string, ip: string, userAgent: string, referer: string) {
    this.initFlusher();

    let country: string | null = null;
    if (ip) {
      const geo = geoip.lookup(ip);
      if (geo) {
        country = geo.country;
      }
    }

    const event: ClickEvent = { linkId, ip, country, userAgent, referer };

    try {
      await redisClient.lPush('analytics:click_logs', JSON.stringify(event));
      await redisClient.hIncrBy('analytics:click_counts', linkId, 1);
    } catch (err) {
      logger.error({ err, linkId }, 'Failed to log click to Redis');
    }
  }

  private static async flush() {
    try {
      // 1. Flush Counts
      const counts = await redisClient.hGetAll('analytics:click_counts');
      if (Object.keys(counts).length > 0) {
        await redisClient.del('analytics:click_counts');
        const updates = Object.entries(counts).map(([id, countStr]) =>
          prisma.link.update({
            where: { id },
            data: { clicksCount: { increment: parseInt(countStr, 10) } },
          }),
        );
        await prisma.$transaction(updates);
      }

      // 2. Flush Logs
      const logsLen = await redisClient.lLen('analytics:click_logs');
      if (logsLen > 0) {
        const logsRaw = await redisClient.lRange('analytics:click_logs', 0, logsLen - 1);
        await redisClient.lTrim('analytics:click_logs', logsLen, -1);
        
        if (logsRaw.length > 0) {
          const eventsToInsert = logsRaw.map(raw => JSON.parse(raw) as ClickEvent);
          await prisma.clickLog.createMany({
            data: eventsToInsert,
            skipDuplicates: true,
          });
        }
      }
    } catch (err) {
      logger.error({ err }, 'Failed to flush analytics from Redis to DB');
    }
  }

  static async getLinkAnalytics(linkId: string, userId: string, isAdmin: boolean) {
    const link = await prisma.link.findUnique({ where: { id: linkId } });
    if (!link) throw new AppError(404, 'Link not found');

    if (!isAdmin && link.userId !== userId) {
      throw new AppError(403, 'Forbidden');
    }

    const clicksByDayRaw = await prisma.$queryRaw<{ date: Date; count: number }[]>`
      SELECT DATE("createdAt") as date, COUNT(*)::int as count 
      FROM "ClickLog" 
      WHERE "linkId" = ${linkId}
      GROUP BY DATE("createdAt")
      ORDER BY date ASC
    `;

    const topCountriesRaw = await prisma.$queryRaw<{ country: string; count: number }[]>`
      SELECT country, COUNT(*)::int as count 
      FROM "ClickLog" 
      WHERE "linkId" = ${linkId} AND country IS NOT NULL
      GROUP BY country
      ORDER BY count DESC
      LIMIT 5
    `;

    const topReferersRaw = await prisma.$queryRaw<{ referer: string; count: number }[]>`
      SELECT referer, COUNT(*)::int as count 
      FROM "ClickLog" 
      WHERE "linkId" = ${linkId} AND referer IS NOT NULL
      GROUP BY referer
      ORDER BY count DESC
      LIMIT 5
    `;

    return {
      totalClicks: link.clicksCount,
      clicksByDay: clicksByDayRaw.map((r) => ({ date: r.date, count: r.count })),
      topCountries: topCountriesRaw,
      topReferers: topReferersRaw,
    };
  }
}
