import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { DhimamController } from './dhimam.controller';
import { DhimamService } from './dhimam.service';

@Module({
  imports: [AuditModule],
  controllers: [DhimamController],
  providers: [DhimamService],
  exports: [DhimamService],
})
export class DhimamModule {}