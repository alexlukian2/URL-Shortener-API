/// <reference types="jest" />
import { AuthService } from '../auth.service';
import { prisma } from '../../config/db';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { AppError } from '../../utils/app-error';

jest.mock('../../config/db', () => ({
  prisma: {
    user: {
      findUnique: jest.fn(),
      create: jest.fn(),
    }
  }
}));

jest.mock('bcryptjs', () => ({
  hash: jest.fn(),
  compare: jest.fn(),
}));

jest.mock('jsonwebtoken', () => ({
  sign: jest.fn(),
}));

describe('AuthService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('login', () => {
    it('should throw an error and simulate bcrypt if user not found', async () => {
      (prisma.user.findUnique as jest.Mock).mockResolvedValue(null);
      (bcrypt.compare as jest.Mock).mockResolvedValue(false);

      await expect(AuthService.login('nonexistent@email.com', 'password')).rejects.toThrow(
        new AppError(400, 'Invalid credentials')
      );

      // Verify that bcrypt.compare was still called to prevent timing attacks
      expect(bcrypt.compare).toHaveBeenCalledWith(
        'password',
        '$2a$10$CwTycUXWue0Thq9StjUM0u.mB3/aZ91t5I4WbZ0sM3K9/h78N40kC'
      );
    });

    it('should throw an error if password does not match', async () => {
      (prisma.user.findUnique as jest.Mock).mockResolvedValue({
        id: 'user1',
        password: 'hashedpassword',
        role: 'USER',
        plan: 'FREE'
      });
      (bcrypt.compare as jest.Mock).mockResolvedValue(false);

      await expect(AuthService.login('test@email.com', 'wrongpassword')).rejects.toThrow(
        new AppError(400, 'Invalid credentials')
      );

      expect(bcrypt.compare).toHaveBeenCalledWith('wrongpassword', 'hashedpassword');
    });

    it('should return a token if login is successful', async () => {
      (prisma.user.findUnique as jest.Mock).mockResolvedValue({
        id: 'user1',
        password: 'hashedpassword',
        role: 'USER',
        plan: 'FREE'
      });
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);
      (jwt.sign as jest.Mock).mockReturnValue('mocked-token');

      const result = await AuthService.login('test@email.com', 'correctpassword');

      expect(result).toEqual({ token: 'mocked-token', role: 'USER' });
      expect(jwt.sign).toHaveBeenCalled();
    });
  });
});
