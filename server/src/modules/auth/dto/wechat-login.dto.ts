import { IsString, Length } from 'class-validator';

export class WechatLoginDto {
  /** wx.login 返回的临时凭证，仅能使用一次 */
  @IsString()
  @Length(1, 128, { message: '微信登录凭证不合法' })
  code: string;
}
