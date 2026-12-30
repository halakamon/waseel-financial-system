import { ApplyRateSyncDto } from './dto/apply-rate-sync.dto';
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

  private async fetchExternalRates(baseCode: string): Promise<Record<string, number>> {
    const apiBaseUrl = this.config
      .get('EXCHANGE_RATE_API_URL', { infer: true })
      .replace(/\/$/, '');
    const url = `${apiBaseUrl}/${encodeURIComponent(baseCode)}`;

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

    return payload.rates;
  }

  async previewSyncFromExternalApi() {
    const base = await this.getBaseCurrency();
    const [quoteCurrencies, latestRates] = await Promise.all([
      this.prisma.currency.findMany({
        where: { isBase: false, isActive: true },
        orderBy: { code: 'asc' },
      }),
      this.getLatestRates(),
    ]);

    const latestByQuoteId = new Map(latestRates.map((r) => [r.quoteCurrencyId, r]));

    if (quoteCurrencies.length === 0) {
      return {
        baseCurrency: {
          id: base.id,
          code: base.code,
          name: base.name,
          symbol: base.symbol,
        },
        fetchedAt: new Date().toISOString(),
        skippedCodes: [],
        items: [],
      };
    }

    const externalRates = await this.fetchExternalRates(base.code);
    const skippedCodes: string[] = [];

    const items = quoteCurrencies.map((quote) => {
      const current = latestByQuoteId.get(quote.id);
      const rawValue = externalRates[quote.code];
      const availableInApi =
        typeof rawValue === 'number' && Number.isFinite(rawValue) && rawValue > 0;

      if (!availableInApi) {
        skippedCodes.push(quote.code);
      }

      const fetchedDec = availableInApi
        ? new Prisma.Decimal(rawValue.toFixed(6))
        : null;
      const currentDec = current ? new Prisma.Decimal(current.rate.toString()) : null;

      const delta =
        fetchedDec && currentDec ? fetchedDec.minus(currentDec).toFixed(6) : null;
      const percentChange =
        fetchedDec && currentDec && currentDec.gt(0)
          ? fetchedDec
              .minus(currentDec)
              .div(currentDec)
              .mul(100)
              .toDecimalPlaces(2)
              .toString()
          : null;

      return {
        quoteCurrencyId: quote.id,
        code: quote.code,
        name: quote.name,
        symbol: quote.symbol,
        decimalPlaces: quote.decimalPlaces,
        currentRate: currentDec ? currentDec.toFixed(6) : null,
        currentSource: current?.source ?? null,
        currentEffectiveAt: current?.effectiveAt?.toISOString() ?? null,
        fetchedRate: fetchedDec ? fetchedDec.toFixed(6) : null,
        delta,
        percentChange,
        availableInApi,
      };
    });

    return {
      baseCurrency: {
        id: base.id,
        code: base.code,
        name: base.name,
        symbol: base.symbol,
      },
      fetchedAt: new Date().toISOString(),
      skippedCodes,
      items,
    };
  }

  async applySyncedRates(
    dto: ApplyRateSyncDto,
    actorId: string,
    ipAddress?: string,
  ) {
    const base = await this.getBaseCurrency();
    const seen = new Set<string>();
    for (const item of dto.items) {
      if (seen.has(item.quoteCurrencyId)) {
        throw new BadRequestException('Duplicate currency in rate sync batch');
      }
      seen.add(item.quoteCurrencyId);
    }

    const currencies = await this.prisma.currency.findMany({
      where: { id: { in: Array.from(seen) } },
    });
    const currencyMap = new Map(currencies.map((c) => [c.id, c]));

    for (const item of dto.items) {
      const quote = currencyMap.get(item.quoteCurrencyId);
      if (!quote || !quote.isActive) {
        throw new NotFoundException(`Quote currency ${item.quoteCurrencyId} not found or inactive`);
      }
      if (quote.id === base.id) {
        throw new BadRequestException('Cannot set an exchange rate from base currency to itself');
      }
    }

    const effectiveAt = new Date();

    const createdRates = await this.prisma.$transaction(async (tx) => {
      const rows = [];
      const auditPairs: Array<{
        pair: string;
        rate: string;
        fetchedRate: string | null;
        source: RateSource;
      }> = [];

      for (const item of dto.items) {
        const quote = currencyMap.get(item.quoteCurrencyId)!;
        const rateDec = new Prisma.Decimal(item.rate.toString()).toDecimalPlaces(6);
        const fetchedDec =
          item.fetchedRate !== undefined
            ? new Prisma.Decimal(item.fetchedRate.toString()).toDecimalPlaces(6)
            : null;

        const source =
          item.source === RateSource.MANUAL
            ? RateSource.MANUAL
            : fetchedDec && rateDec.eq(fetchedDec)
              ? RateSource.API
              : RateSource.MANUAL;

        const row = await tx.exchangeRate.create({
          data: {
            baseCurrencyId: base.id,
            quoteCurrencyId: quote.id,
            rate: rateDec,
            source,
            effectiveAt,
            createdById: actorId,
          },
          include: {
            baseCurrency: { select: { id: true, code: true } },
            quoteCurrency: { select: { id: true, code: true, name: true } },
          },
        });

        rows.push(row);
        auditPairs.push({
          pair: `${base.code}/${quote.code}`,
          rate: rateDec.toString(),
          fetchedRate: fetchedDec ? fetchedDec.toString() : null,
          source,
        });
      }

      await this.auditService.record(
        {
          actorId,
          entityType: 'ExchangeRate',
          entityId: base.id,
          action: 'API_SYNC_CONFIRMED',
          afterData: {
            baseCurrency: base.code,
            updatedCount: rows.length,
            rates: auditPairs,
          },
          ipAddress,
        },
        tx,
      );

      return rows;
    });

    return {
      baseCurrency: base.code,
      updatedCount: createdRates.length,
      rates: createdRates,
    };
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
        protectedCodes: [],
        rates: [],
      };
    }

    const externalRates = await this.fetchExternalRates(base.code);

    const effectiveAt = new Date();
    const skippedCodes: string[] = [];
    const toInsert: Array<{
      quote: (typeof quoteCurrencies)[number];
      rate: Prisma.Decimal;
    }> = [];

    for (const quote of quoteCurrencies) {
      const value = externalRates[quote.code];
      if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
        toInsert.push({ quote, rate: new Prisma.Decimal(value.toFixed(6)) });
      } else {
        skippedCodes.push(quote.code);
      }
    }

    // A currency whose latest rate was set by hand is never replaced automatically.
    // It follows the API again once someone accepts an API rate for it in the review window.
    const protectedCodes: string[] = [];

    const createdRates = await this.prisma.$transaction(async (tx) => {
      const rows = [];
      for (const item of toInsert) {
        const latest = await tx.exchangeRate.findFirst({
          where: { baseCurrencyId: base.id, quoteCurrencyId: item.quote.id },
          orderBy: { effectiveAt: 'desc' },
          select: { source: true },
        });
        if (latest?.source === RateSource.MANUAL) {
          protectedCodes.push(item.quote.code);
          continue;
        }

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
              protectedCodes,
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
      protectedCodes,
      rates: createdRates,
    };
  }
}