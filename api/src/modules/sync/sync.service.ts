import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, SyncStatus } from '@prisma/client';
import { ClassConstructor, plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { PrismaService } from '../../database/prisma.service';
import { ExchangeRatesService } from '../currencies/exchange-rates.service';
import { CreatePaymentDto } from '../payments/dto/create-payment.dto';
import { PaymentsService } from '../payments/payments.service';
import { CreateSettlementDto } from '../settlements/dto/create-settlement.dto';
import { SettlementsService } from '../settlements/settlements.service';
import { CreateTransferDto } from '../transfers/dto/create-transfer.dto';
import { TransfersService } from '../transfers/transfers.service';
import { PullSyncDto } from './dto/pull-sync.dto';
import { PushSyncDto, SyncEntityType } from './dto/push-sync.dto';
import { RegisterDeviceDto } from './dto/register-device.dto';

export interface PushItemResult {
  clientMutationId: string;
  entityType: SyncEntityType;
  status: 'APPLIED' | 'ALREADY_APPLIED' | 'CONFLICT' | 'FAILED';
  entityId: string | null;
  referenceNo?: string | null;
  error?: string | null;
}

interface SyncBalanceRow {
  party_id: string;
  currency_id: string;
  currency_code: string;
  net_balance: string;
}

const REQUIRED_PERM_BY_ENTITY: Record<SyncEntityType, string> = {
  TRANSFER: 'transfers:create',
  PAYMENT: 'payments:create',
  SETTLEMENT: 'settlements:create',
};

@Injectable()
export class SyncService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly transfersService: TransfersService,
    private readonly paymentsService: PaymentsService,
    private readonly settlementsService: SettlementsService,
    private readonly exchangeRatesService: ExchangeRatesService,
  ) {}

  async registerDevice(dto: RegisterDeviceDto, user: AuthenticatedUser) {
    const deviceKey = dto.deviceKey.trim();
    const existing = await this.prisma.syncDevice.findUnique({ where: { deviceKey } });

    if (existing) {
      if (existing.userId !== user.id && user.roleName !== 'ADMIN') {
        throw new ForbiddenException('Device key is already registered to another user');
      }
      return this.prisma.syncDevice.update({
        where: { id: existing.id },
        data: {
          ...(dto.deviceName !== undefined ? { deviceName: dto.deviceName.trim() || null } : {}),
          ...(dto.platform !== undefined ? { platform: dto.platform.trim() || null } : {}),
        },
      });
    }

    return this.prisma.syncDevice.create({
      data: {
        userId: user.id,
        deviceKey,
        deviceName: dto.deviceName?.trim() || null,
        platform: dto.platform?.trim() || null,
      },
    });
  }

  listDevices(user: AuthenticatedUser) {
    return this.prisma.syncDevice.findMany({
      where: user.roleName === 'ADMIN' ? undefined : { userId: user.id },
      orderBy: { createdAt: 'desc' },
      include: {
        user: { select: { id: true, fullName: true, email: true } },
        _count: { select: { syncLogs: true } },
      },
    });
  }

  async push(dto: PushSyncDto, user: AuthenticatedUser, ipAddress?: string) {
    const device = await this.prisma.syncDevice.findUnique({
      where: { deviceKey: dto.deviceKey.trim() },
    });

    if (!device) {
      throw new NotFoundException('Sync device is not registered. Call POST /sync/devices first.');
    }
    if (device.userId !== user.id && user.roleName !== 'ADMIN') {
      throw new ForbiddenException('You are not authorized to sync for this device');
    }

    const results: PushItemResult[] = [];
    let appliedCount = 0;
    let alreadyAppliedCount = 0;
    let failedCount = 0;

    for (const mutation of dto.mutations) {
      const existingLog = await this.prisma.syncLog.findUnique({
        where: {
          deviceId_clientMutationId: {
            deviceId: device.id,
            clientMutationId: mutation.clientMutationId,
          },
        },
      });

      // Strict idempotency: already-applied mutations return their server entityId without re-running
      if (existingLog?.status === SyncStatus.APPLIED) {
        alreadyAppliedCount += 1;
        results.push({
          clientMutationId: mutation.clientMutationId,
          entityType: mutation.entityType,
          status: 'ALREADY_APPLIED',
          entityId: existingLog.entityId,
        });
        continue;
      }

      try {
        const requiredPerm = REQUIRED_PERM_BY_ENTITY[mutation.entityType];
        if (!user.permissions.includes(requiredPerm)) {
          throw new ForbiddenException(`Missing permission: ${requiredPerm}`);
        }

        const created = await this.applyMutation(
          mutation.entityType,
          mutation.payload,
          mutation.clientMutationId,
          device.id,
          user.id,
          ipAddress,
        );

        await this.upsertSyncLog({
          deviceId: device.id,
          clientMutationId: mutation.clientMutationId,
          entityType: mutation.entityType,
          entityId: created.id,
          status: SyncStatus.APPLIED,
          errorMessage: null,
        });

        appliedCount += 1;
        results.push({
          clientMutationId: mutation.clientMutationId,
          entityType: mutation.entityType,
          status: 'APPLIED',
          entityId: created.id,
          referenceNo: created.referenceNo,
        });
      } catch (err) {
        const { syncStatus, message } = this.classifyError(err);

        await this.upsertSyncLog({
          deviceId: device.id,
          clientMutationId: mutation.clientMutationId,
          entityType: mutation.entityType,
          entityId: null,
          status: syncStatus,
          errorMessage: message,
        });

        failedCount += 1;
        results.push({
          clientMutationId: mutation.clientMutationId,
          entityType: mutation.entityType,
          status: syncStatus,
          entityId: null,
          error: message,
        });
      }
    }

    const syncedAt = new Date();
    await this.prisma.syncDevice.update({
      where: { id: device.id },
      data: { lastSyncedAt: syncedAt },
    });

    return {
      deviceId: device.id,
      syncedAt: syncedAt.toISOString(),
      summary: {
        total: dto.mutations.length,
        appliedCount,
        alreadyAppliedCount,
        failedCount,
      },
      results,
    };
  }

  async pull(query: PullSyncDto, user: AuthenticatedUser) {
    const serverTime = new Date();
    const sinceDate = query.since ? new Date(query.since) : null;

    if (query.deviceKey) {
      const device = await this.prisma.syncDevice.findUnique({
        where: { deviceKey: query.deviceKey.trim() },
      });
      if (device && (device.userId === user.id || user.roleName === 'ADMIN')) {
        await this.prisma.syncDevice.update({
          where: { id: device.id },
          data: { lastSyncedAt: serverTime },
        });
      }
    }

    const [currencies, latestRates, parties, transfers, payments, settlements, balances] =
      await Promise.all([
        this.prisma.currency.findMany({ orderBy: [{ isBase: 'desc' }, { code: 'asc' }] }),
        this.exchangeRatesService.getLatestRates(),
        this.prisma.party.findMany({
          where: sinceDate ? { updatedAt: { gte: sinceDate } } : undefined,
          orderBy: { updatedAt: 'asc' },
        }),
        this.prisma.transfer.findMany({
          where: sinceDate ? { updatedAt: { gte: sinceDate } } : undefined,
          orderBy: { updatedAt: 'asc' },
          take: 500,
        }),
        this.prisma.payment.findMany({
          where: sinceDate
            ? { OR: [{ createdAt: { gte: sinceDate } }, { cancelledAt: { gte: sinceDate } }] }
            : undefined,
          orderBy: { createdAt: 'asc' },
          take: 500,
          include: { allocations: true },
        }),
        this.prisma.settlement.findMany({
          where: sinceDate ? { updatedAt: { gte: sinceDate } } : undefined,
          orderBy: { updatedAt: 'asc' },
          take: 500,
          include: { items: true },
        }),
        this.prisma.$queryRaw<SyncBalanceRow[]>`
          SELECT party_id, currency_id, currency_code, net_balance::text AS net_balance
          FROM v_party_balances
          ORDER BY party_id, currency_code
        `,
      ]);

    return {
      serverTime: serverTime.toISOString(),
      isFullSync: !sinceDate,
      changes: {
        currencies,
        latestRates,
        parties,
        transfers,
        payments,
        settlements,
        balances: balances.map((b) => ({
          partyId: b.party_id,
          currencyId: b.currency_id,
          currencyCode: b.currency_code,
          netBalance: b.net_balance,
        })),
      },
    };
  }

  private async applyMutation(
    entityType: SyncEntityType,
    payload: Record<string, unknown>,
    clientMutationId: string,
    deviceId: string,
    actorId: string,
    ipAddress?: string,
  ): Promise<{ id: string; referenceNo: string }> {
    const withIdempotency = { ...payload, clientMutationId };

    if (entityType === 'TRANSFER') {
      const dto = await this.validatePayload(CreateTransferDto, withIdempotency);
      return this.transfersService.create(dto, actorId, ipAddress, deviceId);
    }

    if (entityType === 'PAYMENT') {
      const dto = await this.validatePayload(CreatePaymentDto, withIdempotency);
      return this.paymentsService.create(dto, actorId, ipAddress, deviceId);
    }

    // Offline devices can only propose settlements (PENDING_APPROVAL), never self-post
    const dto = await this.validatePayload(CreateSettlementDto, {
      ...withIdempotency,
      submitForApproval: true,
    });
    dto.submitForApproval = true;
    return this.settlementsService.create(dto, actorId, ipAddress, deviceId);
  }

  private async validatePayload<T extends object>(
    cls: ClassConstructor<T>,
    raw: Record<string, unknown>,
  ): Promise<T> {
    const instance = plainToInstance(cls, raw);
    const errors = await validate(instance, {
      whitelist: true,
      forbidNonWhitelisted: true,
    });
    if (errors.length > 0) {
      const details = errors
        .map((e) => Object.values(e.constraints ?? {}).join(', '))
        .filter(Boolean)
        .join('; ');
      throw new BadRequestException(details || 'Invalid offline mutation payload');
    }
    return instance;
  }

  private classifyError(err: unknown): { syncStatus: SyncStatus; message: string } {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      return { syncStatus: SyncStatus.CONFLICT, message: 'Duplicate mutation or unique conflict' };
    }
    if (err instanceof ConflictException) {
      return { syncStatus: SyncStatus.CONFLICT, message: err.message };
    }
    if (err instanceof HttpException) {
      const res = err.getResponse();
      const msg =
        typeof res === 'string'
          ? res
          : Array.isArray((res as Record<string, unknown>).message)
            ? ((res as Record<string, unknown>).message as string[]).join('; ')
            : String((res as Record<string, unknown>).message ?? err.message);
      return { syncStatus: SyncStatus.FAILED, message: msg };
    }
    return {
      syncStatus: SyncStatus.FAILED,
      message: err instanceof Error ? err.message : 'Unknown sync error',
    };
  }

  private async upsertSyncLog(params: {
    deviceId: string;
    clientMutationId: string;
    entityType: string;
    entityId: string | null;
    status: SyncStatus;
    errorMessage: string | null;
  }) {
    await this.prisma.syncLog.upsert({
      where: {
        deviceId_clientMutationId: {
          deviceId: params.deviceId,
          clientMutationId: params.clientMutationId,
        },
      },
      create: {
        deviceId: params.deviceId,
        clientMutationId: params.clientMutationId,
        entityType: params.entityType,
        entityId: params.entityId,
        status: params.status,
        errorMessage: params.errorMessage,
      },
      update: {
        entityId: params.entityId,
        status: params.status,
        errorMessage: params.errorMessage,
        processedAt: new Date(),
      },
    });
  }
}