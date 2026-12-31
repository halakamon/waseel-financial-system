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
import { CancelTransferDto } from './dto/cancel-transfer.dto';
import { CreateTransferDto } from './dto/create-transfer.dto';
import { QueryTransfersDto } from './dto/query-transfers.dto';
import { TransfersService } from './transfers.service';

@ApiTags('Transfers (DFD 4.0)')
@ApiBearerAuth()
@Controller('transfers')
export class TransfersController {
  constructor(private readonly transfersService: TransfersService) {}

  @Post()
  @RequirePermissions('transfers:create')
  @ApiOperation({ summary: 'Record a new transfer and lock exchange rate to base' })
  create(
    @Body() dto: CreateTransferDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.transfersService.create(dto, actor.id, ip, undefined, actor.roleName === 'ADMIN');
  }

  @Get()
  @RequirePermissions('transfers:read')
  @ApiOperation({ summary: 'List and filter transfers' })
  findAll(@Query() query: QueryTransfersDto) {
    return this.transfersService.findAll(query);
  }

  @Get(':id')
  @RequirePermissions('transfers:read')
  @ApiOperation({ summary: 'Get transfer details, status history, and allocation summary' })
  findOne(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.transfersService.findOne(id);
  }

  @Post(':id/cancel')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions('transfers:cancel')
  @ApiOperation({ summary: 'Cancel an unallocated PENDING transfer' })
  cancel(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: CancelTransferDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.transfersService.cancel(id, dto, actor.id, ip);
  }
}