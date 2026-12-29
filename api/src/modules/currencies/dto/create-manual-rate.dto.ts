import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsDateString,
  IsNumber,
  IsOptional,
  IsPositive,
  IsUUID,
} from 'class-validator';

export class CreateManualRateDto {
  @ApiProperty({ description: 'Quote currency UUID (e.g. SYP or EUR)' })
  @IsUUID()
  quoteCurrencyId!: string;

  @ApiProperty({
    example: 13500,
    description:
      'Units of quote currency per 1 unit of base currency (e.g. 1 USD = 13500 SYP)',
  })
  @IsNumber({ maxDecimalPlaces: 6 })
  @IsPositive()
  rate!: number;

  @ApiPropertyOptional({
    description: 'Optional effective ISO timestamp; defaults to now',
  })
  @IsOptional()
  @IsDateString()
  effectiveAt?: string;
}
