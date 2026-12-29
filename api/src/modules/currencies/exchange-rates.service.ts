import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron, CronExpression } from '@nestjs/schedule';
import { Prisma, RateSource } from '@prisma/client';
import { EnvConfig } from '../../config/env.schema';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { CreateManualRateDto } from './dto/create-manual-rate.dto';
import { QueryRatesDto } from './dto/query-rates.dto';

interface ExternalRatesResponse {
  result: string;
  base_code?: string;
  rates?: Record<string, number>;
}

/**
 * Exchange rate convention:
 *   rate = units of quoteCurrency per 1 unit of baseCurrency (e.g. 1 USD = 13500 SYP).
 *   To convert quoteCurrency amount to baseCurrency: baseEquivalent = amount / rate.
 * Historical rows are append-only so past transfers remain immutable.
 */
@Injectable()
export class ExchangeRatesService {
  private readonly logger = new Logger(ExchangeRatesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService<EnvConfig, true>,
    private readonly auditService: AuditService,
  ) {}

  async getBaseCurrency() {
    const base = await this.prisma.currency.findFirst({
      where: { isBase: true },
    });
    if (!base) {
      throw new NotFoundException('Base currency is not configured');
    }
    return base;
  }

  /**
   * Returns the latest rate row per active quote currency against the base currency.
   */
  async getLatestRates() {
    const base = await this.getBaseCurrency();

    // Uses the (base_currency_id, quote_currency_id, effective_at DESC) index
    return this.prisma.exchangeRate.findMany({
      where: {
        baseCurrencyId: base.id,
        quoteCurrency: { isActive: true },
      },
      distinct: ['quoteCurrencyId'],
      orderBy: [{ quoteCurrencyId: 'asc' }, { effectiveAt: 'desc' }],
      include: {
        baseCurrency: { select: { id: true, code: true, symbol: true } },
        quoteCurrency: {
          select: { id: true, code: true, name: true, symbol: true },
        },
      },
    });
  }

  /**
   * Resolves the effective rate to base for a given currency (used by Transfers & Payments).
   */
  async resolveRateToBase(currencyId: string): Promise<{
    exchangeRateId: string | null;
    rateToBase: Prisma.Decimal;
  }> {
    const currency = await this.prisma.currency.findUnique({
      where: { id: currencyId },
    });
    if (!currency || !currency.isActive) {
      throw new BadRequestException('Currency not found or inactive');
    }

    if (currency.isBase) {
      return { exchangeRateId: null, rateToBase: new Prisma.Decimal(1) };
    }

    const base = await this.getBaseCurrency();
    const latest = await this.prisma.exchangeRate.findFirst({
      where: { baseCurrencyId: base.id, quoteCurrencyId: currency.id },
      orderBy: { effectiveAt: 'desc' },
    });

    if (!latest) {
      throw new BadRequestException(
        `No exchange rate found for ${currency.code}. Record a manual rate or sync rates first.`,
      );
    }

    return { exchangeRateId: latest.id, rateToBase: latest.rate };
  }

  async findHistory(query: QueryRatesDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 25;
    const skip = (page - 1) * limit;

    const where: Prisma.ExchangeRateWhereInput = {
      ...(query.quoteCurrencyId
        ? { quoteCurrencyId: query.quoteCurrencyId }
        : {}),
      ...(query.source ? { source: query.source } : {}),
      ...(query.from || query.to
        ? {
            effectiveAt: {
              ...(query.from ? { gte: new Date(query.from) } : {}),
              ...(query.to ? { lte: new Date(query.to) } : {}),
            },
          }
        : {}),
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.exchangeRate.findMany({
        where,
        skip,
        take: limit,
        orderBy: { effectiveAt: 'desc' },
        include: {
          baseCurrency: { select: { id: true, code: true } },
          quoteCurrency: { select: { id: true, code: true, name: true } },
          createdBy: { select: { id: true, fullName: true } },
        },
      }),
      this.prisma.exchangeRate.count({ where }),
    ]);

    return {
      items,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  async createManualRate(
    dto: CreateManualRateDto,
    actorId: string,
    ipAddress?: string,
  ) {
    const [base, quote] = await Promise.all([
      this.getBaseCurrency(),
      this.prisma.currency.findUnique({ where: { id: dto.quoteCurrencyId } }),
    ]);

    if (!quote || !quote.isActive) {
      throw new NotFoundException('Quote currency not found or inactive');
    }
    if (quote.id === base.id) {
      throw new BadRequestException(
        'Cannot set an exchange rate from base currency to itself',
      );
    }

    return this.prisma.$transaction(async (tx) => {
      const created = await tx.exchangeRate.create({
        data: {
          baseCurrencyId: base.id,
          quoteCurrencyId: quote.id,
          rate: new Prisma.Decimal(dto.rate.toString()),
          source: RateSource.MANUAL,
          effectiveAt: dto.effectiveAt ? new Date(dto.effectiveAt) : new Date(),
          createdById: actorId,
        },
        include: {
          baseCurrency: { select: { id: true, code: true } },
          quoteCurrency: { select: { id: true, code: true, name: true } },
        },
      });

      await this.auditService.record(
        {
          actorId,
          entityType: 'ExchangeRate',
          entityId: created.id,
          action: 'MANUAL_RATE',
          afterData: {
            pair: `${base.code}/${quote.code}`,
            rate: created.rate.toString(),
            effectiveAt: created.effectiveAt.toISOString(),
          },
          ipAddress,
        },
        tx,
      );

      return created;
    });
  }

  /**
   * Periodic background sync (every 6 hours). Failures are logged and swallowed
   * so offline environments keep operating on stored/manual rates.
   */
  @Cron(CronExpression.EVERY_6_HOURS, { name: 'sync-exchange-rates' })
  async scheduledSync(): Promise<void> {
    if (!this.config.get('EXCHANGE_RATE_SYNC_ENABLED', { infer: true })) {
      return;
    }
    try {
      const summary = await this.syncFromExternalApi(null);
      this.logger.log(
        `Scheduled rate sync complete (${summary.baseCurrency}): updated ${summary.updatedCount} pairs`,
      );
    } catch (err) {
      this.logger.warn(
        `Scheduled rate sync skipped (external API unreachable): ${(err as Error).message}`,
      );
    }
  }

  async syncFromExternalApi(actorId: string | null, ipAddress?: string) {
    const base = await this.getBaseCurrency();
    const quoteCurrencies = await this.prisma.currency.findMany({
      where: { isBase: false, isActive: true },
    });

    if (quoteCurrencies.length === 0) {
      return {
        baseCurrency: base.code,
        updatedCount: 0,
        skippedCodes: [],
        rates: [],
      };
    }

    const apiBaseUrl = this.config
      .get('EXCHANGE_RATE_API_URL', { infer: true })
      .replace(/\/$/, '');
    const url = `${apiBaseUrl}/${encodeURIComponent(base.code)}`;

    let payload: ExternalRatesResponse;
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10_000);
      const res = await fetch(url, { signal: controller.signal });
      clearTimeout(timeout);

      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      payload = (await res.json()) as ExternalRatesResponse;
    } catch (err) {
      throw new ServiceUnavailableException(
        `External currency API unreachable: ${(err as Error).message}`,
      );
    }

    if (payload.result !== 'success' || !payload.rates) {
      throw new ServiceUnavailableException(
        'External currency API returned an invalid payload',
      );
    }

    const effectiveAt = new Date();
    const skippedCodes: string[] = [];
    const toInsert: Array<{
      quote: (typeof quoteCurrencies)[number];
      rate: Prisma.Decimal;
    }> = [];

    for (const quote of quoteCurrencies) {
      const value = payload.rates[quote.code];
      if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
        toInsert.push({ quote, rate: new Prisma.Decimal(value.toFixed(6)) });
      } else {
        skippedCodes.push(quote.code);
      }
    }

    const createdRates = await this.prisma.$transaction(async (tx) => {
      const rows = [];
      for (const item of toInsert) {
        const row = await tx.exchangeRate.create({
          data: {
            baseCurrencyId: base.id,
            quoteCurrencyId: item.quote.id,
            rate: item.rate,
            source: RateSource.API,
            effectiveAt,
            createdById: actorId,
          },
          include: {
            quoteCurrency: { select: { id: true, code: true, name: true } },
          },
        });
        rows.push(row);
      }

      if (rows.length > 0) {
        await this.auditService.record(
          {
            actorId,
            entityType: 'ExchangeRate',
            entityId: base.id,
            action: 'API_SYNC',
            afterData: {
              baseCurrency: base.code,
              updatedPairs: rows.map(
                (r) => `${base.code}/${r.quoteCurrency.code}=${r.rate}`,
              ),
              skippedCodes,
            },
            ipAddress,
          },
          tx,
        );
      }

      return rows;
    });

    return {
      baseCurrency: base.code,
      updatedCount: createdRates.length,
      skippedCodes,
      rates: createdRates,
    };
  }
}
