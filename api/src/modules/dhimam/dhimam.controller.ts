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
import { DhimamService } from './dhimam.service';
import { CreateAccountEntryDto } from './dto/create-account-entry.dto';
import { DepositCustodyDto } from './dto/deposit-custody.dto';
import {
  QueryAccountEntriesDto,
  QueryDhimamOverviewDto,
  QueryUnclaimedDto,
} from './dto/query-dhimam.dto';
import { VoidAccountEntryDto } from './dto/void-account-entry.dto';

@ApiTags('Dhimam & Custody')
@ApiBearerAuth()
@Controller()
export class DhimamController {
  constructor(private readonly dhimamService: DhimamService) {}

  @Get('dhimam/overview')
  @RequirePermissions('ledger:read')
  @ApiOperation({ summary: 'Get office & individual dhimam balances with unclaimed custody breakdown' })
  getOverview(@Query() query: QueryDhimamOverviewDto) {
    return this.dhimamService.getOverview(query);
  }

  @Get('dhimam/unclaimed')
  @RequirePermissions('ledger:read')
  @ApiOperation({ summary: 'List unclaimed cash transfers held at receiving offices for recipients' })
  getUnclaimed(@Query() query: QueryUnclaimedDto) {
    return this.dhimamService.getUnclaimedTransfers(query);
  }

  @Get('dhimam/entries')
  @RequirePermissions('ledger:read')
  @ApiOperation({ summary: 'List opening balances, direct debts, dhimma transfers, and custody deposits' })
  listEntries(@Query() query: QueryAccountEntriesDto) {
    return this.dhimamService.listEntries(query);
  }

  @Post('dhimam/entries')
  @RequirePermissions('transfers:create')
  @ApiOperation({ summary: 'Create an opening balance, direct obligation, or dhimma-to-dhimma transfer' })
  createEntry(
    @Body() dto: CreateAccountEntryDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.dhimamService.createEntry(dto, actor.id, ip);
  }

  @Post('dhimam/entries/:id/void')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions('transfers:cancel')
  @ApiOperation({ summary: 'Void a posted dhimam account entry' })
  voidEntry(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: VoidAccountEntryDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.dhimamService.voidEntry(id, dto, actor.id, ip);
  }

  @Post('transfers/:id/deposit-to-person')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions('transfers:create')
  @ApiOperation({ summary: 'Move remaining unclaimed transfer amount from office custody into recipient person dhimma' })
  depositCustody(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: DepositCustodyDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.dhimamService.depositCustodyToPerson(id, dto, actor.id, ip);
  }
}