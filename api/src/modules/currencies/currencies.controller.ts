import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Ip,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../common/decorators/require-permissions.decorator';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { CurrenciesService } from './currencies.service';
import { ApplyRateSyncDto } from './dto/apply-rate-sync.dto';
import { CreateCurrencyDto } from './dto/create-currency.dto';
import { CreateManualRateDto } from './dto/create-manual-rate.dto';
import { QueryRatesDto } from './dto/query-rates.dto';
import { UpdateCurrencyDto } from './dto/update-currency.dto';
import { ExchangeRatesService } from './exchange-rates.service';

@ApiTags('Currencies & Rates (DFD 3.0)')
@ApiBearerAuth()
@Controller('currencies')
export class CurrenciesController {
  constructor(
    private readonly currenciesService: CurrenciesService,
    private readonly exchangeRatesService: ExchangeRatesService,
  ) {}

  @Get()
  @RequirePermissions('currencies:read')
  @ApiQuery({ name: 'onlyActive', required: false, type: Boolean })
  @ApiOperation({
    summary: 'List currencies with their latest exchange rate to base',
  })
  findAll(@Query('onlyActive') onlyActive?: string) {
    return this.currenciesService.findAll(onlyActive === 'true');
  }

  @Post()
  @RequirePermissions('currencies:write')
  @ApiOperation({ summary: 'Add a new currency to the system catalog' })
  create(
    @Body() dto: CreateCurrencyDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.currenciesService.create(dto, actor.id, ip);
  }

  @Get('rates/latest')
  @RequirePermissions('currencies:read')
  @ApiOperation({
    summary: 'Get latest exchange rate per active quote currency',
  })
  getLatestRates() {
    return this.exchangeRatesService.getLatestRates();
  }

  @Get('rates/history')
  @RequirePermissions('currencies:read')
  @ApiOperation({ summary: 'Query historical exchange rate snapshots' })
  getRateHistory(@Query() query: QueryRatesDto) {
    return this.exchangeRatesService.findHistory(query);
  }

  @Post('rates/manual')
  @RequirePermissions('currencies:write')
  @ApiOperation({
    summary: 'Record a manual exchange rate override (append-only)',
  })
  createManualRate(
    @Body() dto: CreateManualRateDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.exchangeRatesService.createManualRate(dto, actor.id, ip);
  }

  @Post('rates/sync/preview')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions('currencies:write')
  @ApiOperation({
    summary: 'Fetch external API exchange rates for review/editing without saving',
  })
  previewSyncRates() {
    return this.exchangeRatesService.previewSyncFromExternalApi();
  }

  @Post('rates/sync/apply')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions('currencies:write')
  @ApiOperation({
    summary: 'Confirm and save selected/edited exchange rates from a sync preview',
  })
  applySyncRates(
    @Body() dto: ApplyRateSyncDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.exchangeRatesService.applySyncedRates(dto, actor.id, ip);
  }

  @Post('rates/sync')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions('currencies:write')
  @ApiOperation({
    summary: 'Trigger an on-demand sync from the external currency rate API',
  })
  syncRates(@CurrentUser() actor: AuthenticatedUser, @Ip() ip: string) {
    return this.exchangeRatesService.syncFromExternalApi(actor.id, ip);
  }

  @Patch(':id')
  @RequirePermissions('currencies:write')
  @ApiOperation({ summary: 'Update currency metadata or active status' })
  update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateCurrencyDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.currenciesService.update(id, dto, actor.id, ip);
  }
}