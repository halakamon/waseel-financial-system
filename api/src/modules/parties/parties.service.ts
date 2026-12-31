import { Injectable, NotFoundException } from '@nestjs/common';
import { PartyType, Prisma } from '@prisma/client';
import { randomBytes } from 'crypto';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { CreatePartyDto } from './dto/create-party.dto';
import { QueryPartiesDto } from './dto/query-parties.dto';
import { UpdatePartyDto } from './dto/update-party.dto';

interface PartyBalanceRow {
  currency_id: string;
  currency_code: string;
  net_balance: string;
}

@Injectable()
export class PartiesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async findAll(query: QueryPartiesDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 25;
    const skip = (page - 1) * limit;
    const search = query.search?.trim();

    const where: Prisma.PartyWhereInput = {
      ...(query.type ? { type: query.type } : {}),
      ...(query.isActive !== undefined ? { isActive: query.isActive } : {}),
      ...(search
        ? {
            OR: [
              { name: { contains: search, mode: 'insensitive' } },
              { code: { contains: search, mode: 'insensitive' } },
              { phone: { contains: search, mode: 'insensitive' } },
              { nationalId: { contains: search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.party.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.party.count({ where }),
    ]);

    return {
      items,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  async findOne(id: string) {
    const party = await this.prisma.party.findUnique({ where: { id } });
    if (!party) {
      throw new NotFoundException('Party not found');
    }

    const balances = await this.prisma.$queryRaw<PartyBalanceRow[]>`
      SELECT currency_id, currency_code, net_balance::text AS net_balance
      FROM v_party_balances
      WHERE party_id = ${id}::uuid
      ORDER BY currency_code ASC
    `;

    return {
      ...party,
      balances: balances.map((b) => ({
        currencyId: b.currency_id,
        currencyCode: b.currency_code,
        netBalance: b.net_balance,
      })),
    };
  }

  async create(dto: CreatePartyDto, actorId: string, ipAddress?: string) {
    const code = dto.code?.trim().toUpperCase() || this.generateCode(dto.type);

    return this.prisma.$transaction(async (tx) => {
      const created = await tx.party.create({
        data: {
          code,
          name: dto.name.trim(),
          type: dto.type,
          phone: dto.phone?.trim() || null,
          nationalId: dto.nationalId?.trim() || null,
          address: dto.address?.trim() || null,
          notes: dto.notes?.trim() || null,
        },
      });

      await this.auditService.record(
        {
          actorId,
          entityType: 'Party',
          entityId: created.id,
          action: 'CREATE',
          afterData: {
            code: created.code,
            name: created.name,
            type: created.type,
          },
          ipAddress,
        },
        tx,
      );

      return created;
    });
  }

  async update(
    id: string,
    dto: UpdatePartyDto,
    actorId: string,
    ipAddress?: string,
  ) {
    const existing = await this.prisma.party.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException('Party not found');
    }

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.party.update({
        where: { id },
        data: {
          ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
          ...(dto.type !== undefined ? { type: dto.type } : {}),
          ...(dto.phone !== undefined
            ? { phone: dto.phone.trim() || null }
            : {}),
          ...(dto.nationalId !== undefined
            ? { nationalId: dto.nationalId.trim() || null }
            : {}),
          ...(dto.address !== undefined
            ? { address: dto.address.trim() || null }
            : {}),
          ...(dto.notes !== undefined
            ? { notes: dto.notes.trim() || null }
            : {}),
          ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
        },
      });

      await this.auditService.record(
        {
          actorId,
          entityType: 'Party',
          entityId: id,
          action: 'UPDATE',
          beforeData: {
            name: existing.name,
            type: existing.type,
            phone: existing.phone,
            isActive: existing.isActive,
          },
          afterData: {
            name: updated.name,
            type: updated.type,
            phone: updated.phone,
            isActive: updated.isActive,
          },
          ipAddress,
        },
        tx,
      );

      return updated;
    });
  }

  private generateCode(type: PartyType): string {
    const prefix = type === PartyType.COMPANY ? 'CMP' : 'IND';
    const suffix = randomBytes(3).toString('hex').toUpperCase();
    return `${prefix}-${suffix}`;
  }
}
