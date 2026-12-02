import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { Permission } from '../auth/enums/permission.enum';
import { PermissionsGuard } from '../auth/guards/permission.guard';
import { CandidateService } from './candidate.service';
import { CreateCandidateDto } from './dto/create-candidate.dto';
import type express from 'express';
import { getAuthContext } from '../auth/utils/session';

@Controller('candidates')
@UseGuards(PermissionsGuard)
export class CandidateController {
  constructor(private readonly candidateService: CandidateService) {}

  @Post()
  @RequirePermissions(Permission.CANDIDATE_INVITE)
  async create(
    @Req() request: express.Request,
    @Body() dto: CreateCandidateDto,
  ) {
    const { organizationId } = await getAuthContext(request);

    return this.candidateService.create(organizationId, dto);
  }

  @Get()
  @RequirePermissions(Permission.CANDIDATE_VIEW)
  async findAll(@Req() request: express.Request) {
    const { organizationId } = await getAuthContext(request);

    return this.candidateService.findAll(organizationId);
  }

  @Get(':id')
  @RequirePermissions(Permission.CANDIDATE_VIEW)
  async findOne(@Req() request: express.Request, @Param('id') id: string) {
    const { organizationId } = await getAuthContext(request);

    return this.candidateService.findOne(organizationId, id);
  }
}
