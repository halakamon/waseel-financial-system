import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { RateSource } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsNumber,
  IsOptional,
  IsPositive,
  IsUUID,
  ValidateNested,
} from 'class-validator';

export class ApplyRateSyncItemDto {
  @ApiProperty({ description: 'Quote currency UUID' })
  @IsUUID()
  quoteCurrencyId!: string;

  @ApiProperty({ example: 13500 })
  @IsNumber({ maxDecimalPlaces: 6 })
  @IsPositive()
  rate!: number;

  @ApiPropertyOptional({
    description: 'Original external API rate to detect manual overrides before confirmation',
  })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 6 })
  @IsPositive()
  fetchedRate?: number;

  @ApiPropertyOptional({ enum: RateSource })
  @IsOptional()
  @IsEnum(RateSource)
  source?: RateSource;
}

export class ApplyRateSyncDto {
  @ApiProperty({ type: [ApplyRateSyncItemDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => ApplyRateSyncItemDto)
  items!: ApplyRateSyncItemDto[];
}