import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequirePermissions } from '../../common/decorators/require-permissions.decorator';
import { QueryBalancesDto } from './dto/query-balances.dto';
import { QueryStatementDto } from './dto/query-statement.dto';
import { QuerySummaryDto } from './dto/query-summary.dto';
import { LedgerService } from './ledger.service';

@ApiTags('Ledger & Statements (DFD 7.0)')
@ApiBearerAuth()
@Controller('ledger')
export class LedgerController {
  constructor(private readonly ledgerService: LedgerService) {}

  @Get('balances')
  @RequirePermissions('ledger:read')
  @ApiOperation({ summary: 'Get multi-currency party balances from v_party_balances' })
  getBalances(@Query() query: QueryBalancesDto) {
    return this.ledgerService.getBalances(query);
  }

  @Get('summary')
  @RequirePermissions('ledger:read')
  @ApiOperation({ summary: 'Get per-currency executive summary KPIs' })
  getSummary(@Query() query: QuerySummaryDto) {
    return this.ledgerService.getSummary(query);
  }

  @Get('parties/:partyId/statement')
  @RequirePermissions('ledger:read')
  @ApiOperation({ summary: 'Get chronological party account statement (كشف الحساب)' })
  getPartyStatement(
    @Param('partyId', new ParseUUIDPipe()) partyId: string,
    @Query() query: QueryStatementDto,
  ) {
    return this.ledgerService.getPartyStatement(partyId, query);
  }
}