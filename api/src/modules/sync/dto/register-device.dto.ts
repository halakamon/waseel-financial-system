import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class RegisterDeviceDto {
  @ApiProperty({ example: 'android-vivo-y21-001', description: 'Unique client-generated device identifier' })
  @IsString()
  @MinLength(4)
  @MaxLength(120)
  deviceKey!: string;

  @ApiPropertyOptional({ example: 'Damascus Branch Phone' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  deviceName?: string;

  @ApiPropertyOptional({ example: 'android' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  platform?: string;
}