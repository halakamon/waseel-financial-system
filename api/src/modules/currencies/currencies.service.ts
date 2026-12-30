import { ConflictException,
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { CreateCurrencyDto } from './dto/create-currency.dto';
import { UpdateCurrencyDto } from './dto/update-currency.dto';
import { ExchangeRatesService } from './exchange-rates.service';

@Injectable()
export class CurrenciesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly exchangeRatesService: ExchangeRatesService,
  ) {}

  async findAll(onlyActive = false) {
    const [currencies, latestRates] = await Promise.all([
      this.prisma.currency.findMany({
        where: onlyActive ? { isActive: true } : undefined,
        orderBy: [{ isBase: 'desc' }, { code: 'asc' }],
      }),
      this.exchangeRatesService.getLatestRates(),
    ]);

    const rateByQuoteId = new Map(
      latestRates.map((r) => [r.quoteCurrencyId, r]),
    );

    return currencies.map((currency) => {
      if (currency.isBase) {
        return {
          ...currency,
          latestRateToBase: '1.000000',
          latestRateSource: null,
          latestRateEffectiveAt: null,
        };
      }
      const latest = rateByQuoteId.get(currency.id);
      return {
        ...currency,
        latestRateToBase: latest ? latest.rate.toString() : null,
        latestRateSource: latest?.source ?? null,
        latestRateEffectiveAt: latest?.effectiveAt ?? null,
      };
    });
  }

  async create(dto: CreateCurrencyDto, actorId: string, ipAddress?: string) {
    const code = dto.code.trim().toUpperCase();

    const existing = await this.prisma.currency.findUnique({ where: { code } });
    if (existing) {
      throw new ConflictException(`Currency with code "${code}" already exists`);
    }

    return this.prisma.$transaction(async (tx) => {
      const created = await tx.currency.create({
        data: {
          code,
          name: dto.name.trim(),
          symbol: dto.symbol.trim(),
          decimalPlaces: dto.decimalPlaces ?? 2,
          isBase: false,
        },
      });

      await this.auditService.record(
        {
          actorId,
          entityType: 'Currency',
          entityId: created.id,
          action: 'CREATE',
          afterData: {
            code: created.code,
            name: created.name,
            symbol: created.symbol,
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
    dto: UpdateCurrencyDto,
    actorId: string,
    ipAddress?: string,
  ) {
    const existing = await this.prisma.currency.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException('Currency not found');
    }

    if (existing.isBase && dto.isActive === false) {
      throw new BadRequestException(
        'Cannot deactivate the system base currency',
      );
    }

    const buy = dto.buyRate === undefined ? existing.buyRate : dto.buyRate;
    const sell = dto.sellRate === undefined ? existing.sellRate : dto.sellRate;
    if (existing.isBase && (buy !== null || sell !== null)) {
      throw new BadRequestException('عملة الأساس ليس لها سعر شراء أو مبيع');
    }
    if (buy !== null && sell !== null && Number(sell) < Number(buy)) {
      throw new BadRequestException('سعر المبيع يجب ألا يقل عن سعر الشراء');
    }

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.currency.update({
        where: { id },
        data: {
          ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
          ...(dto.symbol !== undefined ? { symbol: dto.symbol.trim() } : {}),
          ...(dto.decimalPlaces !== undefined
            ? { decimalPlaces: dto.decimalPlaces }
            : {}),
          ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
          ...(dto.buyRate !== undefined ? { buyRate: dto.buyRate } : {}),
          ...(dto.sellRate !== undefined ? { sellRate: dto.sellRate } : {}),
        },
      });

      await this.auditService.record(
        {
          actorId,
          entityType: 'Currency',
          entityId: id,
          action: 'UPDATE',
          beforeData: {
            buyRate: existing.buyRate?.toString() ?? null,
            sellRate: existing.sellRate?.toString() ?? null,
            name: existing.name,
            symbol: existing.symbol,
            isActive: existing.isActive,
          },
          afterData: {
            buyRate: updated.buyRate?.toString() ?? null,
            sellRate: updated.sellRate?.toString() ?? null,
            name: updated.name,
            symbol: updated.symbol,
            isActive: updated.isActive,
          },
          ipAddress,
        },
        tx,
      );

      return updated;
    });
  }
}
