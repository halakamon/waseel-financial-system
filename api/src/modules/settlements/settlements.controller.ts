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
import { CreateSettlementDto } from './dto/create-settlement.dto';
import { QuerySettlementsDto } from './dto/query-settlements.dto';
import { VoidSettlementDto } from './dto/void-settlement.dto';
import { SettlementsService } from './settlements.service';

@ApiTags('Settlements (DFD 6.0)')
@ApiBearerAuth()
@Controller('settlements')
export class SettlementsController {
  constructor(private readonly settlementsService: SettlementsService) {}

  @Post()
  @RequirePermissions('settlements:create')
  @ApiOperation({ summary: 'Create a posted settlement reconciling transfers and/or payments' })
  create(
    @Body() dto: CreateSettlementDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.settlementsService.create(dto, actor.id, ip);
  }

  @Get()
  @RequirePermissions('settlements:read')
  @ApiOperation({ summary: 'List and filter settlements' })
  findAll(@Query() query: QuerySettlementsDto) {
    return this.settlementsService.findAll(query);
  }

  @Get(':id')
  @RequirePermissions('settlements:read')
  @ApiOperation({ summary: 'Get settlement details and reconciled line items' })
  findOne(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.settlementsService.findOne(id);
  }

  @Post(':id/void')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions('settlements:create')
  @ApiOperation({ summary: 'Void a posted settlement without deleting historical records' })
  voidSettlement(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: VoidSettlementDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.settlementsService.voidSettlement(id, dto, actor.id, ip);
  }
}