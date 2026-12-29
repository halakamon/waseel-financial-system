import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { PaymentDirection, PaymentMethod } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsDateString,
  IsEnum,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  IsUUID,
  MaxLength,
  ValidateNested,
} from 'class-validator';

export class PaymentAllocationItemDto {
  @ApiProperty({ description: 'Transfer UUID to allocate against' })
  @IsUUID()
  transferId!: string;

  @ApiProperty({ example: 500 })
  @IsNumber({ maxDecimalPlaces: 4 })
  @IsPositive()
  allocatedAmount!: number;
}

export class CreatePaymentDto {
  @ApiProperty({ description: 'Party UUID making or receiving payment' })
  @IsUUID()
  partyId!: string;

  @ApiProperty({ description: 'Currency UUID' })
  @IsUUID()
  currencyId!: string;

  @ApiProperty({ enum: PaymentDirection, example: PaymentDirection.PAYOUT })
  @IsEnum(PaymentDirection)
  direction!: PaymentDirection;

  @ApiPropertyOptional({ enum: PaymentMethod, default: PaymentMethod.CASH })
  @IsOptional()
  @IsEnum(PaymentMethod)
  method?: PaymentMethod = PaymentMethod.CASH;

  @ApiProperty({ example: 500 })
  @IsNumber({ maxDecimalPlaces: 4 })
  @IsPositive()
  amount!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  paidAt?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;

  @ApiPropertyOptional({ type: [PaymentAllocationItemDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PaymentAllocationItemDto)
  allocations?: PaymentAllocationItemDto[];

  @ApiPropertyOptional({ description: 'Offline sync idempotency key' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  clientMutationId?: string;
}