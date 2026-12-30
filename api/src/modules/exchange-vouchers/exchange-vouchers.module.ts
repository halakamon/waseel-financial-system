import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { CurrenciesModule } from '../currencies/currencies.module';
import { ExchangeVouchersController } from './exchange-vouchers.controller';
import { ExchangeVouchersService } from './exchange-vouchers.service';

@Module({
  imports: [AuditModule, CurrenciesModule],
  controllers: [ExchangeVouchersController],
  providers: [ExchangeVouchersService],
  exports: [ExchangeVouchersService],
})
export class ExchangeVouchersModule {}