import {
  Body,
  Controller,
  Get,
  Ip,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../common/decorators/require-permissions.decorator';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { CreatePartyDto } from './dto/create-party.dto';
import { QueryPartiesDto } from './dto/query-parties.dto';
import { UpdatePartyDto } from './dto/update-party.dto';
import { PartiesService } from './parties.service';

@ApiTags('Parties (DFD 2.0)')
@ApiBearerAuth()
@Controller('parties')
export class PartiesController {
  constructor(private readonly partiesService: PartiesService) {}

  @Get()
  @RequirePermissions('parties:read')
  @ApiOperation({ summary: 'List and search individuals & companies' })
  findAll(@Query() query: QueryPartiesDto) {
    return this.partiesService.findAll(query);
  }

  @Get(':id')
  @RequirePermissions('parties:read')
  @ApiOperation({
    summary: 'Get party details with live multi-currency balances',
  })
  findOne(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.partiesService.findOne(id);
  }

  @Post()
  @RequirePermissions('parties:write')
  @ApiOperation({ summary: 'Register a new individual or company party' })
  create(
    @Body() dto: CreatePartyDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.partiesService.create(dto, actor.id, ip);
  }

  @Patch(':id')
  @RequirePermissions('parties:write')
  @ApiOperation({ summary: 'Update party details or active status' })
  update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdatePartyDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.partiesService.update(id, dto, actor.id, ip);
  }
}
