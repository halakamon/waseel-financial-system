import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { AccountEntryDirection, AccountEntryType } from '@prisma/client';
import {
  IsDateString,
  IsEnum,
  IsIn,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';

export class CreateAccountEntryDto {
  @ApiProperty({ enum: ['OPENING_BALANCE', 'DIRECT_OBLIGATION', 'DHIMMA_TRANSFER'] })
  @IsIn([
    AccountEntryType.OPENING_BALANCE,
    AccountEntryType.DIRECT_OBLIGATION,
    AccountEntryType.DHIMMA_TRANSFER,
  ])
  entryType!: AccountEntryType;

  @ApiProperty({ description: 'Primary party UUID (or source party for DHIMMA_TRANSFER)' })
  @IsUUID()
  partyId!: string;

  @ApiPropertyOptional({ description: 'Destination party UUID (required for DHIMMA_TRANSFER)' })
  @IsOptional()
  @IsUUID()
  counterpartyId?: string;

  @ApiPropertyOptional({ enum: AccountEntryDirection, default: AccountEntryDirection.RECEIVABLE })
  @IsOptional()
  @IsEnum(AccountEntryDirection)
  direction?: AccountEntryDirection = AccountEntryDirection.RECEIVABLE;

  @ApiProperty({ description: 'Currency UUID' })
  @IsUUID()
  currencyId!: string;

  @ApiProperty({ example: 500 })
  @IsNumber({ maxDecimalPlaces: 4 })
  @IsPositive()
  amount!: number;

  @ApiPropertyOptional({ description: 'Optional due date for direct obligations' })
  @IsOptional()
  @IsDateString()
  dueDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  recordedAt?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}