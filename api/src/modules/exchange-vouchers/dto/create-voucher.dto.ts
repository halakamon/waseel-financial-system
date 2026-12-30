import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ExchangeVoucherMode, RateSource } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';

export class CreateVoucherDto {
  @ApiProperty({ enum: ExchangeVoucherMode })
  @IsEnum(ExchangeVoucherMode)
  mode!: ExchangeVoucherMode;

  @ApiPropertyOptional({ description: 'Required for PARTY_CONVERSION' })
  @IsOptional()
  @IsUUID()
  partyId?: string;

  @ApiPropertyOptional({ description: 'Optional walk-in customer name' })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  customerName?: string;

  @ApiProperty()
  @IsUUID()
  fromCurrencyId!: string;

  @ApiProperty({ example: 100 })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 4 })
  @IsPositive()
  fromAmount!: number;

  @ApiProperty()
  @IsUUID()
  toCurrencyId!: string;

  @ApiPropertyOptional({ description: 'Optional manual rate override' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 6 })
  @IsPositive()
  appliedRate?: number;

  @ApiPropertyOptional({ enum: RateSource })
  @IsOptional()
  @IsEnum(RateSource)
  rateSource?: RateSource;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  affectsCashVault?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}