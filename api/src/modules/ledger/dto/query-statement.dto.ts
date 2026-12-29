import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsOptional, IsUUID } from 'class-validator';

export class QueryStatementDto {
  @ApiProperty({ description: 'Currency UUID for the statement' })
  @IsUUID()
  currencyId!: string;

  @ApiPropertyOptional({ description: 'Start ISO timestamp (entries before this form openingBalance)' })
  @IsOptional()
  @IsDateString()
  from?: string;

  @ApiPropertyOptional({ description: 'End ISO timestamp (inclusive)' })
  @IsOptional()
  @IsDateString()
  to?: string;
}