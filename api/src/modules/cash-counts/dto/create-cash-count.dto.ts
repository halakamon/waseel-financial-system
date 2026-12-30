import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export class CashCountItemInputDto {
  @ApiProperty({ description: 'Currency UUID' })
  @IsUUID()
  currencyId!: string;

  @ApiProperty({ example: 15000 })
  @IsNumber({ maxDecimalPlaces: 4 })
  @Min(0)
  actualAmount!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(300)
  notes?: string;
}

export class CreateCashCountDto {
  @ApiProperty({ type: [CashCountItemInputDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CashCountItemInputDto)
  items!: CashCountItemInputDto[];

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  approveImmediately?: boolean = false;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}