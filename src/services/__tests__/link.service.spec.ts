/* eslint-disable @typescript-eslint/no-require-imports, @typescript-eslint/no-explicit-any, @typescript-eslint/no-unused-vars */
/// <reference types="jest" />
import { LinkService } from '../link.service';
import { prisma } from '../../config/db';
import { redisClient } from '../../config/redis';
import { mockDeep, DeepMockProxy } from 'jest-mock-extended';
import { PrismaClient } from '@prisma/client';
import { AppError } from '../../utils/app-error';

jest.mock('../../config/db', () => {
  const { mockDeep } = require('jest-mock-extended');
  return {
    prisma: mockDeep(),
  };
});

jest.mock('../../config/redis', () => ({
  redisClient: {
    get: jest.fn(),
    setEx: jest.fn(),
    del: jest.fn(),
  },
}));

const prismaMock = prisma as unknown as DeepMockProxy<PrismaClient>;

describe('LinkService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('createLink', () => {
    it('should throw an error if user is not found', async () => {
      prismaMock.user.findUnique.mockResolvedValue(null);
      await expect(LinkService.createLink('user-1', 'https://example.com')).rejects.toThrow(
        new AppError(404, 'User not found'),
      );
    });

    it('should block creation if FREE user exceeded limit', async () => {
      prismaMock.user.findUnique.mockResolvedValue({ id: 'user-1', plan: 'FREE' } as any);
      prismaMock.link.count.mockResolvedValue(10); // FREE_PLAN_LINK_LIMIT

      await expect(LinkService.createLink('user-1', 'https://example.com')).rejects.toThrow(
        /Limit reached/,
      );
    });

    it('should create link with generated slug successfully', async () => {
      prismaMock.user.findUnique.mockResolvedValue({ id: 'user-1', plan: 'PRO' } as any);
      prismaMock.link.create.mockResolvedValue({
        id: 'link-1',
        slug: 'random123',
        originalUrl: 'https://example.com',
      } as any);

      const result = await LinkService.createLink('user-1', 'https://example.com');

      expect(result.slug).toBe('random123');
      expect(prismaMock.link.create).toHaveBeenCalledTimes(1);
    });

    it('should handle custom slug creation', async () => {
      prismaMock.user.findUnique.mockResolvedValue({ id: 'user-1', plan: 'PRO' } as any);
      prismaMock.link.create.mockResolvedValue({
        id: 'link-1',
        slug: 'my-custom',
        originalUrl: 'https://example.com',
      } as any);

      const result = await LinkService.createLink('user-1', 'https://example.com', 'my-custom');

      expect(result.slug).toBe('my-custom');
      expect(prismaMock.link.create).toHaveBeenCalledTimes(1);
    });
  });

  describe('resolveLink', () => {
    it('should fetch from DB and coalesce concurrent requests (Cache Stampede Protection)', async () => {
      const redisGetMock = require('../../config/redis').redisClient.get as jest.Mock;
      
      redisGetMock.mockResolvedValue(null); // Cache miss
      
      let dbResolve: (value: any) => void;
      prismaMock.link.findUnique.mockReturnValue(
        new Promise((resolve) => {
          dbResolve = resolve;
        }) as any
      );

      // Fire two concurrent requests
      const promise1 = LinkService.resolveLink('hot-slug');
      const promise2 = LinkService.resolveLink('hot-slug');

      // Now resolve the DB call
      dbResolve!({
        id: 'link1',
        slug: 'hot-slug',
        originalUrl: 'https://test.com',
        isActive: true,
        isOneTime: false,
        expiresAt: null
      });

      const [res1, res2] = await Promise.all([promise1, promise2]);

      expect(res1.originalUrl).toBe('https://test.com');
      expect(res2.originalUrl).toBe('https://test.com');
      
      // DB should be called exactly once despite two concurrent requests!
      expect(prismaMock.link.findUnique).toHaveBeenCalledTimes(1);
    });

    it('should use atomic updateMany for one-time links (TOCTOU protection)', async () => {
      const redisGetMock = require('../../config/redis').redisClient.get as jest.Mock;
      redisGetMock.mockResolvedValue(JSON.stringify({
        id: 'link2',
        slug: 'one-time',
        originalUrl: 'https://test.com',
        isActive: true,
        isOneTime: true,
        expiresAt: null
      }));

      prismaMock.link.updateMany.mockResolvedValue({ count: 1 } as any);

      const res = await LinkService.resolveLink('one-time');
      
      expect(res.originalUrl).toBe('https://test.com');
      expect(prismaMock.link.updateMany).toHaveBeenCalledWith({
        where: { id: 'link2', isActive: true },
        data: { isActive: false }
      });
    });

    it('should throw if one-time link is already used concurrently (updateMany returns count 0)', async () => {
      const redisGetMock = require('../../config/redis').redisClient.get as jest.Mock;
      redisGetMock.mockResolvedValue(JSON.stringify({
        id: 'link3',
        slug: 'one-time-used',
        originalUrl: 'https://test.com',
        isActive: true,
        isOneTime: true,
        expiresAt: null
      }));

      // Simulate that another request already updated it
      prismaMock.link.updateMany.mockResolvedValue({ count: 0 } as any);

      await expect(LinkService.resolveLink('one-time-used')).rejects.toThrow(
        new AppError(410, 'Link is deactivated or already used')
      );
    });
  });
});
