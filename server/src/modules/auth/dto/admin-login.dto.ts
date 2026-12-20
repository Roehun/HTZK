import { IsString, Length } from 'class-validator';

export class AdminLoginDto {
  @IsString()
  @Length(1, 64, { message: '账号长度需在 1-64 个字符之间' })
  account: string;

  @IsString()
  @Length(6, 64, { message: '密码长度需在 6-64 个字符之间' })
  password: string;
}
