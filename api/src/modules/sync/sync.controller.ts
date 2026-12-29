import { Body, Controller, Get, HttpCode, HttpStatus, Ip, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../common/decorators/require-permissions.decorator';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { PullSyncDto } from './dto/pull-sync.dto';
import { PushSyncDto } from './dto/push-sync.dto';
import { RegisterDeviceDto } from './dto/register-device.dto';
import { SyncService } from './sync.service';

@ApiTags('Offline Sync (DFD 8.0)')
@ApiBearerAuth()
@Controller('sync')
export class SyncController {
  constructor(private readonly syncService: SyncService) {}

  @Post('devices')
  @RequirePermissions('sync:execute')
  @ApiOperation({ summary: 'Register or update an offline-capable client device' })
  registerDevice(@Body() dto: RegisterDeviceDto, @CurrentUser() user: AuthenticatedUser) {
    return this.syncService.registerDevice(dto, user);
  }

  @Get('devices')
  @RequirePermissions('sync:execute')
  @ApiOperation({ summary: 'List registered sync devices' })
  listDevices(@CurrentUser() user: AuthenticatedUser) {
    return this.syncService.listDevices(user);
  }

  @Post('push')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions('sync:execute')
  @ApiOperation({ summary: 'Push a batch of offline mutations with idempotency protection' })
  push(
    @Body() dto: PushSyncDto,
    @CurrentUser() user: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.syncService.push(dto, user, ip);
  }

  @Get('pull')
  @RequirePermissions('sync:execute')
  @ApiOperation({ summary: 'Pull incremental delta changes since the last serverTime cursor' })
  pull(@Query() query: PullSyncDto, @CurrentUser() user: AuthenticatedUser) {
    return this.syncService.pull(query, user);
  }
}