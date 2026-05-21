import { prisma } from '../config/db';
import { redisClient } from '../config/redis';
import { AppError } from '../utils/app-error';
import { logger } from '../config/logger';
import type { LinkFilter } from '../types';

export class AdminService {
  static async getAllLinks(filter: LinkFilter) {
    const where: { userId?: string; isActive?: boolean } = {};

    if (filter.userId) {
      where.userId = filter.userId;
    }
    if (filter.isActive !== undefined) {
      where.isActive = filter.isActive;
    }

    return prisma.link.findMany({
      where,
      include: {
        user: { select: { email: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  static async deactivateLink(id: string) {
    const link = await prisma.link.findUnique({ where: { id } });
    if (!link) {
      throw new AppError(404, 'Not found');
    }

    await prisma.link.update({
      where: { id },
      data: { isActive: false },
    });

    await redisClient.del(`link:${link.slug}`);
    logger.info({ linkId: id, slug: link.slug }, 'Link deactivated and cache invalidated');

    return { message: 'Link deactivated successfully' };
  }
}
