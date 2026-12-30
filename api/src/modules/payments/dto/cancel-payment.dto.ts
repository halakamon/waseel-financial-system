import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength, MinLength } from 'class-validator';

export class CancelPaymentDto {
  @ApiProperty({ example: 'أُدخل المبلغ بالخطأ' })
  @IsString()
  @MinLength(3)
  @MaxLength(255)
  reason!: string;
}
