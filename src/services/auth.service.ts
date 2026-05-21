import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { prisma } from '../config/db';
import { config } from '../config/env';
import { AppError } from '../utils/app-error';
import type { AuthTokenResponse, RegisterResponse } from '../types';

const SALT_ROUNDS = 10;
const TOKEN_EXPIRY = '1d';
// Dummy hash of "dummy" to prevent timing attacks
const DUMMY_BCRYPT_HASH = '$2a$10$CwTycUXWue0Thq9StjUM0u.mB3/aZ91t5I4WbZ0sM3K9/h78N40kC';

export class AuthService {
  static async register(email: string, password: string): Promise<RegisterResponse> {
    const existingUser = await prisma.user.findUnique({ where: { email } });
    if (existingUser) {
      throw new AppError(400, 'User already exists');
    }

    const hashedPassword = await bcrypt.hash(password, SALT_ROUNDS);
    const user = await prisma.user.create({
      data: {
        email,
        password: hashedPassword,
        role: 'USER',
      },
    });

    return { message: 'User registered successfully', userId: user.id };
  }

  static async login(email: string, password: string): Promise<AuthTokenResponse> {
    const user = await prisma.user.findUnique({ where: { email } });
    
    if (!user) {
      // Simulate bcrypt operation to prevent User Enumeration via Timing Attacks
      await bcrypt.compare(password, DUMMY_BCRYPT_HASH);
      throw new AppError(400, 'Invalid credentials');
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      throw new AppError(400, 'Invalid credentials');
    }

    const token = jwt.sign({ id: user.id, role: user.role, plan: user.plan }, config.jwtSecret, {
      expiresIn: TOKEN_EXPIRY,
    });

    return { token, role: user.role };
  }
}
