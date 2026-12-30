import { ApiPropertyOptional } from '@nestjs/swagger';
import { AccountEntryStatus, AccountEntryType, PartyType } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsEnum, IsIn, IsInt, IsOptional, IsString, IsUUID, Max, Min } from 'class-validator';

export class QueryDhimamOverviewDto {
  @ApiPropertyOptional({ enum: PartyType })
  @IsOptional()
  @IsEnum(PartyType)
  partyType?: PartyType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  currencyId?: string;

  @ApiPropertyOptional({ enum: ['RECEIVABLE', 'PAYABLE'] })
  @IsOptional()
  @IsIn(['RECEIVABLE', 'PAYABLE'])
  position?: 'RECEIVABLE' | 'PAYABLE';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  includeZero?: boolean;
}

export class QueryUnclaimedDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  officePartyId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  personPartyId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  currencyId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({ default: 25 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 25;
}

export class QueryAccountEntriesDto {
  @ApiPropertyOptional({ enum: AccountEntryType })
  @IsOptional()
  @IsEnum(AccountEntryType)
  entryType?: AccountEntryType;

  @ApiPropertyOptional({ enum: AccountEntryStatus })
  @IsOptional()
  @IsEnum(AccountEntryStatus)
  status?: AccountEntryStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  partyId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  currencyId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({ default: 25 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 25;
}