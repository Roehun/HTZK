import { IsInt, IsOptional, IsString, Length, Matches, Max, Min } from 'class-validator';

const NUMERIC_ID = /^\d+$/;

export class CreateDepartmentDto {
  @IsString()
  @Length(1, 100, { message: '部门名称长度需在 1-100 个字符之间' })
  name: string;

  /** 上级部门ID，0 或留空表示根部门 */
  @IsOptional()
  @IsString()
  @Matches(NUMERIC_ID, { message: '上级部门ID不合法' })
  parentId?: string;

  @IsOptional()
  @IsString()
  @Length(1, 64, { message: '部门编码长度需在 1-64 个字符之间' })
  code?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(999999)
  sortNo?: number;
}

export class UpdateDepartmentDto {
  @IsOptional()
  @IsString()
  @Length(1, 100, { message: '部门名称长度需在 1-100 个字符之间' })
  name?: string;

  @IsOptional()
  @IsString()
  @Matches(NUMERIC_ID, { message: '上级部门ID不合法' })
  parentId?: string;

  @IsOptional()
  @IsString()
  @Length(1, 64, { message: '部门编码长度需在 1-64 个字符之间' })
  code?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(999999)
  sortNo?: number;
}
