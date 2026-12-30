import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsNumber, IsOptional, IsPositive, IsUUID } from 'class-validator';

export class QuoteVoucherDto {
  @ApiProperty()
  @IsUUID()
  fromCurrencyId!: string;

  @ApiProperty()
  @IsUUID()
  toCurrencyId!: string;

  @ApiProperty({ example: 100 })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 4 })
  @IsPositive()
  fromAmount!: number;

  @ApiPropertyOptional({ description: 'Optional manual rate override' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 6 })
  @IsPositive()
  overrideRate?: number;
}