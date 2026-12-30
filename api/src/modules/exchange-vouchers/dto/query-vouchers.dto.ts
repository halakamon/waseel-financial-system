import { ApiPropertyOptional } from '@nestjs/swagger';
import { ExchangeVoucherMode, ExchangeVoucherStatus } from '@prisma/client';
import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, IsUUID, Max, Min } from 'class-validator';

export class QueryVouchersDto {
  @ApiPropertyOptional({ enum: ExchangeVoucherMode })
  @IsOptional()
  @IsEnum(ExchangeVoucherMode)
  mode?: ExchangeVoucherMode;

  @ApiPropertyOptional({ enum: ExchangeVoucherStatus })
  @IsOptional()
  @IsEnum(ExchangeVoucherStatus)
  status?: ExchangeVoucherStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  partyId?: string;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({ default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 20;
}