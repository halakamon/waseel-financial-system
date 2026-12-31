import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { FeeDirection, FeePartySide, SettlementMode } from '@prisma/client';
import {
  IsDateString,
  IsDefined,
  IsEnum,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  IsUUID,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateTransferDto {
  @ApiProperty({ description: 'Sender party UUID (COMPANY office or registered INDIVIDUAL person)' })
  @IsUUID()
  senderPartyId!: string;

  @ApiProperty({ description: 'Receiver party UUID (COMPANY office or registered INDIVIDUAL person)' })
  @IsUUID()
  receiverPartyId!: string;

  @ApiPropertyOptional({ description: 'Optional registered INDIVIDUAL sender when senderPartyId is an office' })
  @IsOptional()
  @IsUUID()
  senderPersonPartyId?: string;

  @ApiPropertyOptional({ description: 'Optional registered INDIVIDUAL receiver when receiverPartyId is an office' })
  @IsOptional()
  @IsUUID()
  receiverPersonPartyId?: string;

  @ApiPropertyOptional({ enum: SettlementMode })
  @IsOptional()
  @IsEnum(SettlementMode)
  senderSettlementMode?: SettlementMode;

  @ApiPropertyOptional({ enum: SettlementMode })
  @IsOptional()
  @IsEnum(SettlementMode)
  receiverSettlementMode?: SettlementMode;

  @ApiPropertyOptional({ description: 'Sender person full name (optional if sender is office-only)' })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  senderFullName?: string;

  @ApiPropertyOptional({ description: 'Sender phone (required for walk-in sender)' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  senderPhone?: string;

  @ApiPropertyOptional({ description: 'Sender national ID (required for walk-in sender)' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  senderNationalId?: string;

  @ApiPropertyOptional({ description: 'Receiver person full name (required for walk-in receiver; auto-filled for registered person)' })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  receiverFullName?: string;

  @ApiPropertyOptional({ description: 'Receiver phone (required for walk-in receiver)' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  receiverPhone?: string;

  @ApiPropertyOptional({ description: 'Receiver national ID (required for walk-in receiver)' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  receiverNationalId?: string;

  @ApiProperty({ description: 'Transfer currency UUID' })
  @IsUUID()
  currencyId!: string;

  @ApiProperty({ example: 1000 })
  @IsNumber({ maxDecimalPlaces: 4 })
  @IsPositive()
  amount!: number;

  @ApiPropertyOptional({ description: 'Receiving currency UUID; defaults to transfer currencyId' })
  @IsOptional()
  @IsUUID()
  receiverCurrencyId?: string;

  @ApiPropertyOptional({ description: 'Optional manual payout exchange rate override (1% cap for non-admins)' })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 6 })
  @IsPositive()
  payoutExchangeRate?: number;

  @ApiProperty({ example: 10, description: 'Sender commission amount (required, 0 allowed)' })
  @IsDefined()
  @IsNumber({ maxDecimalPlaces: 4 })
  @Min(0)
  senderFeeAmount!: number;

  @ApiPropertyOptional({ description: 'Sender commission currency UUID; defaults to transfer currencyId' })
  @IsOptional()
  @IsUUID()
  senderFeeCurrencyId?: string;

  @ApiPropertyOptional({ enum: FeeDirection, default: FeeDirection.FOR_SYSTEM })
  @IsOptional()
  @IsEnum(FeeDirection)
  senderFeeDirection?: FeeDirection = FeeDirection.FOR_SYSTEM;

  @ApiProperty({ example: 5, description: 'Receiver commission amount (required, 0 allowed)' })
  @IsDefined()
  @IsNumber({ maxDecimalPlaces: 4 })
  @Min(0)
  receiverFeeAmount!: number;

  @ApiPropertyOptional({ description: 'Receiver commission currency UUID; defaults to transfer currencyId' })
  @IsOptional()
  @IsUUID()
  receiverFeeCurrencyId?: string;

  @ApiPropertyOptional({ enum: FeeDirection, default: FeeDirection.FOR_SYSTEM })
  @IsOptional()
  @IsEnum(FeeDirection)
  receiverFeeDirection?: FeeDirection = FeeDirection.FOR_SYSTEM;

  // Legacy fields retained as optional so untouched clients do not fail whitelist checks
  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 4 })
  @Min(0)
  feeAmount?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  feeCurrencyId?: string;

  @ApiPropertyOptional({ enum: FeeDirection })
  @IsOptional()
  @IsEnum(FeeDirection)
  feeDirection?: FeeDirection;

  @ApiPropertyOptional({ enum: FeePartySide })
  @IsOptional()
  @IsEnum(FeePartySide)
  feePartySide?: FeePartySide;

  @ApiPropertyOptional({ description: 'Optional override timestamp; defaults to now' })
  @IsOptional()
  @IsDateString()
  recordedAt?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;

  @ApiPropertyOptional({ description: 'Offline sync idempotency key' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  clientMutationId?: string;
}