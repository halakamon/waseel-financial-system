import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { FeeDirection, FeePartySide } from '@prisma/client';
import {
  IsDateString,
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class CreateTransferDto {
  @ApiProperty({ description: 'Sender party (office) UUID' })
  @IsUUID()
  senderPartyId!: string;

  @ApiProperty({ description: 'Receiver party (office) UUID (must differ from sender)' })
  @IsUUID()
  receiverPartyId!: string;

  @ApiProperty({ description: 'Full name of the person handing over the transfer', example: 'أحمد محمد العلي' })
  @IsString()
  @IsNotEmpty()
  @MinLength(2)
  @MaxLength(150)
  senderFullName!: string;

  @ApiProperty({ description: 'Full name of the person receiving the transfer', example: 'خالد سعيد الحسن' })
  @IsString()
  @IsNotEmpty()
  @MinLength(2)
  @MaxLength(150)
  receiverFullName!: string;

  @ApiProperty({ description: 'Transfer currency UUID' })
  @IsUUID()
  currencyId!: string;

  @ApiProperty({ example: 1000 })
  @IsNumber({ maxDecimalPlaces: 4 })
  @IsPositive()
  amount!: number;

  @ApiPropertyOptional({ example: 15, default: 0 })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 4 })
  @Min(0)
  feeAmount?: number = 0;

  @ApiPropertyOptional({ description: 'Fee currency UUID; defaults to transfer currencyId' })
  @IsOptional()
  @IsUUID()
  feeCurrencyId?: string;

  @ApiPropertyOptional({ enum: FeeDirection, default: FeeDirection.FOR_SYSTEM })
  @IsOptional()
  @IsEnum(FeeDirection)
  feeDirection?: FeeDirection = FeeDirection.FOR_SYSTEM;

  @ApiPropertyOptional({ enum: FeePartySide, default: FeePartySide.SENDER })
  @IsOptional()
  @IsEnum(FeePartySide)
  feePartySide?: FeePartySide = FeePartySide.SENDER;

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