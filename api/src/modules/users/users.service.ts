import { Injectable, NotFoundException } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';

const USER_PUBLIC_SELECT = {
  id: true,
  fullName: true,
  email: true,
  phone: true,
  isActive: true,
  roleId: true,
  createdAt: true,
  updatedAt: true,
  role: { select: { id: true, name: true } },
} as const;

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  findAll() {
    return this.prisma.user.findMany({
      select: USER_PUBLIC_SELECT,
      orderBy: { createdAt: 'desc' },
    });
  }

  findRoles() {
    return this.prisma.role.findMany({
      include: {
        permissions: { include: { permission: true } },
      },
      orderBy: { name: 'asc' },
    });
  }

  async create(dto: CreateUserDto, actorId: string, ipAddress?: string) {
    const passwordHash = await bcrypt.hash(dto.password, 10);

    return this.prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          fullName: dto.fullName.trim(),
          email: dto.email.trim().toLowerCase(),
          phone: dto.phone?.trim() || null,
          passwordHash,
          roleId: dto.roleId,
        },
        select: USER_PUBLIC_SELECT,
      });

      await this.auditService.record(
        {
          actorId,
          entityType: 'User',
          entityId: created.id,
          action: 'CREATE',
          afterData: {
            fullName: created.fullName,
            email: created.email,
            roleId: created.roleId,
          },
          ipAddress,
        },
        tx,
      );

      return created;
    });
  }

  async update(id: string, dto: UpdateUserDto, actorId: string, ipAddress?: string) {
    const existing = await this.prisma.user.findUnique({
      where: { id },
      select: USER_PUBLIC_SELECT,
    });
    if (!existing) {
      throw new NotFoundException('User not found');
    }

    const passwordHash = dto.password ? await bcrypt.hash(dto.password, 10) : undefined;

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.user.update({
        where: { id },
        data: {
          ...(dto.fullName !== undefined ? { fullName: dto.fullName.trim() } : {}),
          ...(dto.phone !== undefined ? { phone: dto.phone.trim() || null } : {}),
          ...(dto.roleId !== undefined ? { roleId: dto.roleId } : {}),
          ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
          ...(passwordHash ? { passwordHash } : {}),
        },
        select: USER_PUBLIC_SELECT,
      });

      if (dto.isActive === false) {
        await tx.refreshToken.updateMany({
          where: { userId: id, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }

      await this.auditService.record(
        {
          actorId,
          entityType: 'User',
          entityId: id,
          action: 'UPDATE',
          beforeData: {
            fullName: existing.fullName,
            roleId: existing.roleId,
            isActive: existing.isActive,
          },
          afterData: {
            fullName: updated.fullName,
            roleId: updated.roleId,
            isActive: updated.isActive,
            passwordReset: Boolean(dto.password),
          },
          ipAddress,
        },
        tx,
      );

      return updated;
    });
  }
}