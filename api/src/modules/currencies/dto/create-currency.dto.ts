import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsInt,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateCurrencyDto {
  @ApiProperty({ example: 'SAR', description: 'ISO 4217 currency code' })
  @IsString()
  @Length(3, 10)
  @Matches(/^[A-Za-z]+$/, {
    message: 'Currency code must contain letters only',
  })
  code!: string;

  @ApiProperty({ example: 'Saudi Riyal' })
  @IsString()
  @MaxLength(80)
  name!: string;

  @ApiProperty({ example: '﷼' })
  @IsString()
  @MaxLength(10)
  symbol!: string;

  @ApiPropertyOptional({ default: 2, minimum: 0, maximum: 4 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(4)
  decimalPlaces?: number = 2;
}
