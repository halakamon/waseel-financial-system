import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  IsUUID,
  MaxLength,
  ValidateNested,
} from 'class-validator';

export class SettlementItemInputDto {
  @ApiPropertyOptional({ description: 'Transfer UUID (exclusive with paymentId)' })
  @IsOptional()
  @IsUUID()
  transferId?: string;

  @ApiPropertyOptional({ description: 'Payment UUID (exclusive with transferId)' })
  @IsOptional()
  @IsUUID()
  paymentId?: string;

  @ApiProperty({ example: 500 })
  @IsNumber({ maxDecimalPlaces: 4 })
  @IsPositive()
  settledAmount!: number;
}

export class CreateSettlementDto {
  @ApiProperty({ description: 'Party UUID being settled' })
  @IsUUID()
  partyId!: string;

  @ApiProperty({ description: 'Currency UUID of the settlement' })
  @IsUUID()
  currencyId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  settledAt?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;

  @ApiPropertyOptional({
    default: false,
    description: 'If true, saves directly as PENDING_APPROVAL instead of DRAFT',
  })
  @IsOptional()
  @IsBoolean()
  submitForApproval?: boolean = false;

  @ApiProperty({ type: [SettlementItemInputDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => SettlementItemInputDto)
  items!: SettlementItemInputDto[];

  @ApiPropertyOptional({ description: 'Offline sync idempotency key' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  clientMutationId?: string;
}