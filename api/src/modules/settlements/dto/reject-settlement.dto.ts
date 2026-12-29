import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength, MinLength } from 'class-validator';

export class RejectSettlementDto {
  @ApiProperty({ example: 'Transfer payout receipt does not match bank slip' })
  @IsString()
  @MinLength(3)
  @MaxLength(255)
  reason!: string;
}