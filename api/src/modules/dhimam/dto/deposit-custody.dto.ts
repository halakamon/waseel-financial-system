import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNumber, IsOptional, IsPositive, IsString, IsUUID, MaxLength } from 'class-validator';

export class DepositCustodyDto {
  @ApiProperty({ description: 'Target person party UUID (receives credit into their dhimma)' })
  @IsUUID()
  personPartyId!: string;

  @ApiPropertyOptional({ description: 'Amount to deposit; defaults to full remaining unclaimed amount' })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 4 })
  @IsPositive()
  amount?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}