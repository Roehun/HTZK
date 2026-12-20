import { IsString, Matches } from 'class-validator';

const PHONE = /^1[3-9]\d{9}$/;

export class SendPhoneCodeDto {
  @IsString()
  @Matches(PHONE, { message: '手机号格式不正确' })
  phone: string;
}

export class ChangePhoneDto {
  @IsString()
  @Matches(PHONE, { message: '手机号格式不正确' })
  phone: string;

  @IsString()
  @Matches(/^\d{6}$/, { message: '验证码为 6 位数字' })
  code: string;
}
