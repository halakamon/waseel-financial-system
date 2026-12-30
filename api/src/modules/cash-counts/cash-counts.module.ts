import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { CashCountsController } from './cash-counts.controller';
import { CashCountsService } from './cash-counts.service';

@Module({
  imports: [AuditModule],
  controllers: [CashCountsController],
  providers: [CashCountsService],
  exports: [CashCountsService],
})
export class CashCountsModule {}