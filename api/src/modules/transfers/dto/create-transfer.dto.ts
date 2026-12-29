import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsDateString,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  IsUUID,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateTransferDto {
  @ApiProperty({ description: 'Sender party UUID' })
  @IsUUID()
  senderPartyId!: string;

  @ApiProperty({ description: 'Receiver party UUID (must differ from sender)' })
  @IsUUID()
  receiverPartyId!: string;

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