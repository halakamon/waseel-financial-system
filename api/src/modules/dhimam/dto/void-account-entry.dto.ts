import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength, MinLength } from 'class-validator';

export class VoidAccountEntryDto {
  @ApiProperty({ example: 'Duplicate entry recorded by mistake' })
  @IsString()
  @MinLength(3)
  @MaxLength(255)
  reason!: string;
}