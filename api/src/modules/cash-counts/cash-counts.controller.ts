import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Ip,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../common/decorators/require-permissions.decorator';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { CashCountsService } from './cash-counts.service';
import { CreateCashCountDto } from './dto/create-cash-count.dto';
import { DailyReportDto } from './dto/daily-report.dto';
import { QueryCashCountsDto } from './dto/query-cash-counts.dto';
import { VoidCashCountDto } from './dto/void-cash-count.dto';

@ApiTags('Cash Counts (جرد الصندوق)')
@ApiBearerAuth()
@Controller('cash-counts')
export class CashCountsController {
  constructor(private readonly cashCountsService: CashCountsService) {}

  @Get('preview')
  @RequirePermissions('ledger:read')
  @ApiOperation({
    summary:
      'Preview expected cash balances per currency since last approved count',
  })
  getPreview() {
    return this.cashCountsService.getPreview();
  }

  @Get('daily-report')
  @RequirePermissions('ledger:read')
  @ApiOperation({
    summary:
      'Daily closing: drawer movement and count differences (تقرير الملخص اليومي)',
  })
  getDailyReport(@Query() query: DailyReportDto) {
    return this.cashCountsService.getDailyReport(query);
  }

  @Get()
  @RequirePermissions('ledger:read')
  @ApiOperation({ summary: 'List historical cash counts' })
  list(@Query() query: QueryCashCountsDto) {
    return this.cashCountsService.list(query);
  }

  @Get(':id')
  @RequirePermissions('ledger:read')
  @ApiOperation({ summary: 'Get cash count details' })
  findOne(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.cashCountsService.findOne(id);
  }

  @Post()
  @RequirePermissions('payments:create')
  @ApiOperation({
    summary: 'Record a new cash count (DRAFT or APPROVED immediately)',
  })
  create(
    @Body() dto: CreateCashCountDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.cashCountsService.create(dto, actor.id, ip);
  }

  @Post(':id/approve')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions('payments:create')
  @ApiOperation({
    summary:
      'Approve a DRAFT cash count to set it as the new verified baseline',
  })
  approve(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.cashCountsService.approve(id, actor.id, ip);
  }

  @Post(':id/void')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions('transfers:cancel')
  @ApiOperation({ summary: 'Void a cash count' })
  voidCount(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: VoidCashCountDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.cashCountsService.voidCount(id, dto, actor.id, ip);
  }
}
