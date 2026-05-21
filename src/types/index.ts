import { Role, Plan } from '@prisma/client';

export interface JwtPayload {
  id: string;
  role: Role;
  plan: Plan;
}

export interface LinkData {
  id: string;
  originalUrl: string;
  isOneTime: boolean;
  isActive: boolean;
  expiresAt: Date | null;
}

export interface LinkFilter {
  userId?: string;
  isActive?: boolean;
}

export interface AuthTokenResponse {
  token: string;
  role: Role;
}

export interface RegisterResponse {
  message: string;
  userId: string;
}
