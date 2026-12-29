import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength, MinLength } from 'class-validator';

export class VoidSettlementDto {
  @ApiProperty({ example: 'Incorrect transfer selected in batch reconciliation' })
  @IsString()
  @MinLength(3)
  @MaxLength(255)
  reason!: string;
}