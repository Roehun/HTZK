import { IsArray, IsIn, IsInt, IsOptional, IsString, Length, Matches, Max, MaxLength, Min } from 'class-validator';
import { Type } from 'class-transformer';

const PHONE = /^1[3-9]\d{9}$/;

export class CreateAdminUserDto {
  @IsString()
  @Length(3, 64, { message: '登录账号长度需在 3-64 个字符之间' })
  @Matches(/^[A-Za-z0-9_.-]+$/, { message: '登录账号只能包含字母、数字、下划线、点和中划线' })
  account: string;

  @IsString()
  @Length(8, 64, { message: '密码长度需在 8-64 个字符之间' })
  password: string;

  @IsString()
  @Length(1, 64, { message: '姓名长度需在 1-64 个字符之间' })
  name: string;

  @IsOptional()
  @IsString()
  @Matches(PHONE, { message: '手机号格式不正确' })
  phone?: string;

  @IsArray()
  @IsString({ each: true })
  @Length(1, 32, { each: true })
  roles: string[];
}

export class UpdateAdminUserDto {
  @IsOptional()
  @IsString()
  @Length(1, 64, { message: '姓名长度需在 1-64 个字符之间' })
  name?: string;

  @IsOptional()
  @IsString()
  @Matches(PHONE, { message: '手机号格式不正确' })
  phone?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  roles?: string[];
}

export class ResetPasswordDto {
  @IsString()
  @Length(8, 64, { message: '密码长度需在 8-64 个字符之间' })
  password: string;
}

export class QueryAdminUserDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page = 1;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize = 20;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  keyword?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @IsIn([0, 1], { message: '状态只能为 0 或 1' })
  status?: number;
}

export class UpdateAdminStatusDto {
  @Type(() => Number)
  @IsInt()
  @IsIn([0, 1], { message: '状态只能为 0 或 1' })
  status: number;
}
