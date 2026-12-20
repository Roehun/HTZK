import { Body, Controller, Get, HttpCode, HttpStatus, Post, UseGuards } from '@nestjs/common';
import { RequestActor } from '../../common/types/request.types';
import { CurrentActor } from './auth.decorators';
import { BindEmployeeDto } from './dto/bind-employee.dto';
import { WechatLoginDto } from './dto/wechat-login.dto';
import { EmployeeAuthService } from './employee-auth.service';
import { EmployeeAuthGuard } from './guards/employee-auth.guard';

@Controller('employee/auth')
export class EmployeeAuthController {
  constructor(private readonly service: EmployeeAuthService) {}

  /** 微信授权登录：返回已绑定登录态或绑定凭证 */
  @Post('wechat-login')
  @HttpCode(HttpStatus.OK)
  wechatLogin(@Body() dto: WechatLoginDto) {
    return this.service.wechatLogin(dto);
  }

  /** 工号 + 手机号绑定，成功后直接返回登录态 */
  @Post('bind')
  @HttpCode(HttpStatus.OK)
  bind(@Body() dto: BindEmployeeDto) {
    return this.service.bind(dto);
  }

  /** 个人信息（AUTH-05）：姓名、工号、部门与数据来源只读 */
  @Get('me')
  @UseGuards(EmployeeAuthGuard)
  me(@CurrentActor() actor: RequestActor) {
    return this.service.profile(actor.id);
  }
}
