import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength, MinLength } from 'class-validator';

export class CancelTransferDto {
  @ApiProperty({ example: 'Duplicate entry requested by sender' })
  @IsString()
  @MinLength(3)
  @MaxLength(255)
  reason!: string;
}