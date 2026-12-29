import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEmail, IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';

export class CreateUserDto {
  @ApiProperty({ example: 'Ahmad Al-Ali' })
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  fullName!: string;

  @ApiProperty({ example: 'operator@waseel.local' })
  @IsEmail()
  email!: string;

  @ApiPropertyOptional({ example: '+963900000001' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  phone?: string;

  @ApiProperty({ example: 'Operator@123' })
  @IsString()
  @MinLength(8)
  password!: string;

  @ApiProperty({ description: 'UUID of the assigned role' })
  @IsUUID()
  roleId!: string;
}