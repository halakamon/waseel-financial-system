import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength, MinLength } from 'class-validator';

export class VoidCashCountDto {
  @ApiProperty({ example: 'Recount required due to miscounted bundle' })
  @IsString()
  @MinLength(3)
  @MaxLength(255)
  reason!: string;
}