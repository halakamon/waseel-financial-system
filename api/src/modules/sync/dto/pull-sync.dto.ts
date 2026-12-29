import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsOptional, IsString, MaxLength } from 'class-validator';

export class PullSyncDto {
  @ApiPropertyOptional({ description: 'ISO timestamp cursor returned by the previous pull' })
  @IsOptional()
  @IsDateString()
  since?: string;

  @ApiPropertyOptional({ description: 'Optional deviceKey to stamp lastSyncedAt' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  deviceKey?: string;
}