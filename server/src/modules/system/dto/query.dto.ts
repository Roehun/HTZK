import { Type } from 'class-transformer';
import {
  IsArray,
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export class QueryLogDto {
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
  @IsString()
  @MaxLength(32)
  module?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  action?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @IsIn([0, 1], { message: '结果只能为 0 或 1' })
  result?: number;

  @IsOptional()
  @IsDateString({}, { message: '开始时间格式不正确' })
  startAt?: string;

  @IsOptional()
  @IsDateString({}, { message: '结束时间格式不正确' })
  endAt?: string;
}

export class QueryImportTaskDto {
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
  @Type(() => Number)
  @IsInt()
  @IsIn([1, 2], { message: '导入类型不合法' })
  taskType?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @IsIn([1, 2, 3, 4, 5, 6, 7], { message: '导入状态不合法' })
  status?: number;
}

export class QueryExportTaskDto {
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
  @Type(() => Number)
  @IsInt()
  @IsIn([1, 2, 3, 4], { message: '导出类型不合法' })
  exportType?: number;
}

export class SystemConfigItemDto {
  @IsString()
  @MaxLength(100, { message: '配置键不能超过 100 个字符' })
  configKey: string;

  @IsString()
  @MaxLength(2000, { message: '配置值不能超过 2000 个字符' })
  configValue: string;
}

export class UpdateSystemConfigsDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SystemConfigItemDto)
  items: SystemConfigItemDto[];
}
