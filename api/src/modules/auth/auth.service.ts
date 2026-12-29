import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { createHash, randomBytes } from 'crypto';
import { EnvConfig } from '../../config/env.schema';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { LoginDto } from './dto/login.dto';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly config: ConfigService<EnvConfig, true>,
    private readonly auditService: AuditService,
  ) {}

  async login(dto: LoginDto, ipAddress?: string) {
    const email = dto.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({
      where: { email },
      include: {
        role: {
          include: {
            permissions: { include: { permission: true } },
          },
        },
      },
    });

    if (!user || !user.isActive) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const validPassword = await bcrypt.compare(dto.password, user.passwordHash);
    if (!validPassword) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const tokens = await this.issueTokenPair(user.id, user.email);

    await this.auditService.record({
      actorId: user.id,
      entityType: 'User',
      entityId: user.id,
      action: 'LOGIN',
      ipAddress,
    });

    return {
      ...tokens,
      user: {
        id: user.id,
        fullName: user.fullName,
        email: user.email,
        role: user.role.name,
        permissions: user.role.permissions.map((rp) => rp.permission.code),
      },
    };
  }

  async refresh(rawRefreshToken: string) {
    const tokenHash = this.hashToken(rawRefreshToken);
    const existing = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: { user: true },
    });

    if (!existing) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    if (existing.revokedAt) {
      await this.prisma.refreshToken.updateMany({
        where: { userId: existing.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      throw new UnauthorizedException('Refresh token reuse detected; please log in again');
    }

    if (existing.expiresAt <= new Date() || !existing.user.isActive) {
      throw new UnauthorizedException('Refresh token expired or user inactive');
    }

    const newRawRefresh = randomBytes(48).toString('hex');
    const newHash = this.hashToken(newRawRefresh);
    const refreshExpiresAt = this.computeRefreshExpiry();

    await this.prisma.$transaction([
      this.prisma.refreshToken.update({
        where: { id: existing.id },
        data: { revokedAt: new Date() },
      }),
      this.prisma.refreshToken.create({
        data: {
          userId: existing.userId,
          tokenHash: newHash,
          expiresAt: refreshExpiresAt,
        },
      }),
    ]);

    const accessExpiresIn = this.config.get('JWT_ACCESS_EXPIRES_SECONDS', { infer: true });
    const accessToken = await this.jwtService.signAsync(
      { sub: existing.user.id, email: existing.user.email },
      { expiresIn: accessExpiresIn },
    );

    return {
      accessToken,
      refreshToken: newRawRefresh,
      expiresInSeconds: accessExpiresIn,
    };
  }

  async logout(rawRefreshToken: string, actorId: string, ipAddress?: string) {
    const tokenHash = this.hashToken(rawRefreshToken);
    await this.prisma.refreshToken.updateMany({
      where: { tokenHash, userId: actorId, revokedAt: null },
      data: { revokedAt: new Date() },
    });

    await this.auditService.record({
      actorId,
      entityType: 'User',
      entityId: actorId,
      action: 'LOGOUT',
      ipAddress,
    });

    return { loggedOut: true };
  }

  private async issueTokenPair(userId: string, email: string) {
    const accessExpiresIn = this.config.get('JWT_ACCESS_EXPIRES_SECONDS', { infer: true });
    const accessToken = await this.jwtService.signAsync(
      { sub: userId, email },
      { expiresIn: accessExpiresIn },
    );

    const refreshToken = randomBytes(48).toString('hex');
    await this.prisma.refreshToken.create({
      data: {
        userId,
        tokenHash: this.hashToken(refreshToken),
        expiresAt: this.computeRefreshExpiry(),
      },
    });

    return {
      accessToken,
      refreshToken,
      expiresInSeconds: accessExpiresIn,
    };
  }

  private hashToken(raw: string): string {
    return createHash('sha256').update(raw).digest('hex');
  }

  private computeRefreshExpiry(): Date {
    const days = this.config.get('JWT_REFRESH_EXPIRES_DAYS', { infer: true });
    return new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  }
}