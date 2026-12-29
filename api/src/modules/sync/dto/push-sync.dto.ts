import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsObject,
  IsString,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';

export const SYNC_ENTITY_TYPES = ['TRANSFER', 'PAYMENT', 'SETTLEMENT'] as const;
export type SyncEntityType = (typeof SYNC_ENTITY_TYPES)[number];

export class SyncMutationItemDto {
  @ApiProperty({ example: 'mut-01941234-0001', description: 'Client-generated idempotency key' })
  @IsString()
  @MinLength(4)
  @MaxLength(80)
  clientMutationId!: string;

  @ApiProperty({ enum: SYNC_ENTITY_TYPES, example: 'TRANSFER' })
  @IsIn(SYNC_ENTITY_TYPES)
  entityType!: SyncEntityType;

  @ApiProperty({ description: 'Creation payload matching the target entity DTO' })
  @IsObject()
  payload!: Record<string, unknown>;
}

export class PushSyncDto {
  @ApiProperty({ example: 'android-vivo-y21-001' })
  @IsString()
  @MinLength(4)
  @MaxLength(120)
  deviceKey!: string;

  @ApiProperty({ type: [SyncMutationItemDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => SyncMutationItemDto)
  mutations!: SyncMutationItemDto[];
}