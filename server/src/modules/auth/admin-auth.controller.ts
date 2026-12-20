import { Body, Controller, Get, HttpCode, HttpStatus, Post, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { RequestActor } from '../../common/types/request.types';
import { AdminAuthService } from './admin-auth.service';
import { CurrentActor } from './auth.decorators';
import { AdminLoginDto } from './dto/admin-login.dto';
import { AdminAuthGuard } from './guards/admin-auth.guard';

@Controller('admin/auth')
export class AdminAuthController {
  constructor(private readonly service: AdminAuthService) {}

  @Post('login')
  @HttpCode(HttpStatus.OK)
  login(@Body() dto: AdminLoginDto, @Req() req: Request) {
    return this.service.login(dto, req.ip ?? null, req.headers['user-agent'] ?? null);
  }

  @Get('profile')
  @UseGuards(AdminAuthGuard)
  profile(@CurrentActor() actor: RequestActor) {
    return this.service.profile(actor.id);
  }
}
