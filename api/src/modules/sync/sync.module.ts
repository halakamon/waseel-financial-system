import { Module } from '@nestjs/common';
import { CurrenciesModule } from '../currencies/currencies.module';
import { PaymentsModule } from '../payments/payments.module';
import { SettlementsModule } from '../settlements/settlements.module';
import { TransfersModule } from '../transfers/transfers.module';
import { SyncController } from './sync.controller';
import { SyncService } from './sync.service';

@Module({
  imports: [CurrenciesModule, TransfersModule, PaymentsModule, SettlementsModule],
  controllers: [SyncController],
  providers: [SyncService],
})
export class SyncModule {}