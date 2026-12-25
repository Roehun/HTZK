import { Transform, Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Length, Matches, Max, MaxLength, Min, ValidateIf } from 'class-validator';

const NUMERIC_ID = /^\d+$/;
const PHONE = /^1[3-9]\d{9}$/;

export class CreateEmployeeDto {
  @IsString()
  @Length(1, 64, { message: '工号长度需在 1-64 个字符之间' })
  employeeNo: string;

  @IsString()
  @Length(1, 64, { message: '姓名长度需在 1-64 个字符之间' })
  name: string;

  @IsOptional()
  @IsString()
  @ValidateIf((o: CreateEmployeeDto) => Boolean(o.phone && o.phone.trim() !== ''))
  @Matches(PHONE, { message: '手机号格式不正确' })
  phone?: string;

  @IsString()
  @Matches(NUMERIC_ID, { message: '部门ID不合法' })
  departmentId: string;

  @IsOptional()
  @IsString()
  @Length(0, 100, { message: '岗位长度不能超过 100 个字符' })
  position?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500, { message: '备注长度不能超过 500 个字符' })
  remark?: string;

  @IsOptional()
  @IsInt()
  @IsIn([0, 1], { message: '状态只能为 0 或 1' })
  status?: number;
}

export class UpdateEmployeeDto {
  @IsOptional()
  @IsString()
  @Length(1, 64, { message: '工号长度需在 1-64 个字符之间' })
  employeeNo?: string;

  @IsOptional()
  @IsString()
  @Length(1, 64, { message: '姓名长度需在 1-64 个字符之间' })
  name?: string;

  @IsOptional()
  @IsString()
  @ValidateIf((o: UpdateEmployeeDto) => Boolean(o.phone && o.phone.trim() !== ''))
  @Matches(PHONE, { message: '手机号格式不正确' })
  phone?: string;

  @IsOptional()
  @IsString()
  @Matches(NUMERIC_ID, { message: '部门ID不合法' })
  departmentId?: string;

  @IsOptional()
  @IsString()
  @Length(0, 100, { message: '岗位长度不能超过 100 个字符' })
  position?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500, { message: '备注长度不能超过 500 个字符' })
  remark?: string;
}

export class QueryEmployeeDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page = 1;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100, { message: '每页条数不能超过 100' })
  pageSize = 20;

  /** 工号、姓名、手机号模糊匹配 */
  @IsOptional()
  @IsString()
  @MaxLength(64)
  keyword?: string;

  @IsOptional()
  @IsString()
  @Matches(NUMERIC_ID, { message: '部门ID不合法' })
  departmentId?: string;

  /** 为 true 时部门筛选包含全部下级部门 */
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true' || value === '1')
  includeChildren?: boolean;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @IsIn([0, 1], { message: '状态只能为 0 或 1' })
  status?: number;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  dataSource?: string;
}
