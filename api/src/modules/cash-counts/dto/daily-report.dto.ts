import { ApiProperty } from '@nestjs/swagger';
import { IsDateString } from 'class-validator';

export class DailyReportDto {
  @ApiProperty({ description: 'Start of the day, ISO timestamp' })
  @IsDateString()
  from!: string;

  @ApiProperty({ description: 'End of the day, ISO timestamp (inclusive)' })
  @IsDateString()
  to!: string;
}
