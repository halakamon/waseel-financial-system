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
import { CreateVoucherDto } from './dto/create-voucher.dto';
import { QueryVouchersDto } from './dto/query-vouchers.dto';
import { QuoteVoucherDto } from './dto/quote-voucher.dto';
import { VoidVoucherDto } from './dto/void-voucher.dto';
import { ExchangeVouchersService } from './exchange-vouchers.service';

@ApiTags('Exchange Vouchers (سندات الصرف)')
@ApiBearerAuth()
@Controller('exchange-vouchers')
export class ExchangeVouchersController {
  constructor(private readonly vouchersService: ExchangeVouchersService) {}

  @Post('quote')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions('ledger:read')
  @ApiOperation({ summary: 'Preview exchange voucher conversion rate and output amount' })
  quote(@Body() dto: QuoteVoucherDto) {
    return this.vouchersService.quote(dto);
  }

  @Get()
  @RequirePermissions('ledger:read')
  @ApiOperation({ summary: 'List exchange vouchers' })
  list(@Query() query: QueryVouchersDto) {
    return this.vouchersService.list(query);
  }

  @Post()
  @RequirePermissions('payments:create')
  @ApiOperation({ summary: 'Create and post an exchange voucher (WALK_IN or PARTY_CONVERSION)' })
  create(
    @Body() dto: CreateVoucherDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.vouchersService.create(dto, actor.id, ip, actor.roleName === 'ADMIN');
  }

  @Post(':id/void')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions('payments:create')
  @ApiOperation({ summary: 'Void an exchange voucher and reverse linked entries' })
  voidVoucher(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: VoidVoucherDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.vouchersService.voidVoucher(id, dto, actor.id, ip);
  }
}