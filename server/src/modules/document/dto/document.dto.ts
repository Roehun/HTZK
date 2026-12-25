import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

const NUMERIC_ID = /^\d+$/;

export class CreateDocumentCategoryDto {
  @IsString()
  @Length(1, 100, { message: '分类名称长度需在 1-100 个字符之间' })
  name: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(99999)
  sortNo?: number;
}

export class UpdateDocumentCategoryDto {
  @IsOptional()
  @IsString()
  @Length(1, 100, { message: '分类名称长度需在 1-100 个字符之间' })
  name?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(99999)
  sortNo?: number;
}

export class DocumentGrantDto {
  /** 1全体员工 2指定部门 3指定员工 */
  @IsInt()
  @IsIn([1, 2, 3], { message: '授权范围类型只能为 1全体员工 2指定部门 3指定员工' })
  scopeType: number;

  @IsOptional()
  @IsString()
  @Matches(NUMERIC_ID, { message: '授权对象ID不合法' })
  targetId?: string;

  @IsOptional()
  @IsInt()
  @IsIn([0, 1], { message: '是否含下级部门只能为 0 或 1' })
  includeChildren?: number;
}

export class SetDocumentGrantsDto {
  @IsArray()
  @ArrayMinSize(1, { message: '至少配置一条可见范围' })
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => DocumentGrantDto)
  grants: DocumentGrantDto[];
}

export class CreateDocumentDto {
  @IsString()
  @Matches(NUMERIC_ID, { message: '分类ID不合法' })
  categoryId: string;

  @IsString()
  @Length(1, 300, { message: '公目标题长度需在 1-300 个字符之间' })
  title: string;

  @IsOptional()
  @IsString()
  @MaxLength(100, { message: '文号不能超过 100 个字符' })
  docNo?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200, { message: '发布单位不能超过 200 个字符' })
  issuer?: string;

  @IsOptional()
  @IsDateString({}, { message: '成文日期格式不正确' })
  publishDate?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500, { message: '关键词不能超过 500 个字符' })
  keywords?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000, { message: '摘要不能超过 2000 个字符' })
  summary?: string;

  @IsOptional()
  @IsInt()
  @IsIn([0, 1], { message: '是否允许下载只能为 0 或 1' })
  allowDownload?: number;

  @IsOptional()
  @IsInt()
  @IsIn([0, 1], { message: '是否置顶只能为 0 或 1' })
  isTop?: number;

  @IsOptional()
  @IsDateString({}, { message: '发布时间格式不正确' })
  publishAt?: string;

  @IsOptional()
  @IsDateString({}, { message: '失效时间格式不正确' })
  expireAt?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => DocumentGrantDto)
  grants?: DocumentGrantDto[];
}

export class UpdateDocumentDto {
  @IsOptional()
  @IsString()
  @Matches(NUMERIC_ID, { message: '分类ID不合法' })
  categoryId?: string;

  @IsOptional()
  @IsString()
  @Length(1, 300, { message: '公目标题长度需在 1-300 个字符之间' })
  title?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  docNo?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  issuer?: string;

  @IsOptional()
  @IsDateString({}, { message: '成文日期格式不正确' })
  publishDate?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  keywords?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  summary?: string;

  @IsOptional()
  @IsInt()
  @IsIn([0, 1])
  allowDownload?: number;

  @IsOptional()
  @IsInt()
  @IsIn([0, 1])
  isTop?: number;

  @IsOptional()
  @IsDateString({}, { message: '失效时间格式不正确' })
  expireAt?: string;
}

export class PublishDocumentDto {
  /** 定时发布时间，为空表示立即发布 */
  @IsOptional()
  @IsDateString({}, { message: '发布时间格式不正确' })
  publishAt?: string;

  @IsOptional()
  @IsDateString({}, { message: '失效时间格式不正确' })
  expireAt?: string;
}

export class ImportDocumentsDto {
  @IsString()
  @Matches(NUMERIC_ID, { message: '分类ID不合法' })
  categoryId: string;

  /** 导入后是否立即发布：1是 0否（存为草稿） */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @IsIn([0, 1], { message: '是否立即发布只能为 0 或 1' })
  publish?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @IsIn([0, 1], { message: '是否允许下载只能为 0 或 1' })
  allowDownload?: number;

  /** 可见范围：1全体员工 2指定部门 */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @IsIn([1, 2], { message: '导入可见范围只能为 1全体员工 2指定部门' })
  scopeType?: number;

  @IsOptional()
  @IsString()
  @Matches(NUMERIC_ID, { message: '授权对象ID不合法' })
  targetId?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @IsIn([0, 1], { message: '是否含下级部门只能为 0 或 1' })
  includeChildren?: number;
}

export class QueryDocumentDto {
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
  @MaxLength(200)
  keyword?: string;

  @IsOptional()
  @IsString()
  @Matches(NUMERIC_ID, { message: '分类ID不合法' })
  categoryId?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @IsIn([1, 2, 3, 4], { message: '公文状态不合法' })
  status?: number;
}

export class QueryEmployeeDocumentDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page = 1;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize = 20;

  /** 标题、文号、关键词模糊搜索 */
  @IsOptional()
  @IsString()
  @MaxLength(200)
  keyword?: string;

  @IsOptional()
  @IsString()
  @Matches(NUMERIC_ID, { message: '分类ID不合法' })
  categoryId?: string;

  /** 阅读状态：1已读 0未读 */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @IsIn([0, 1], { message: '阅读状态只能为 0 或 1' })
  readStatus?: number;

  /** 发布时间起（含），ISO 时间字符串 */
  @IsOptional()
  @IsDateString({}, { message: '开始时间格式不正确' })
  startDate?: string;

  /** 发布时间止（含），ISO 时间字符串 */
  @IsOptional()
  @IsDateString({}, { message: '结束时间格式不正确' })
  endDate?: string;

  /** 收藏筛选：1仅看已收藏 */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @IsIn([0, 1], { message: '收藏筛选只能为 0 或 1' })
  favorited?: number;
}

export class DocumentReadLogDto {
  @IsInt()
  @IsIn([0, 1], { message: '打开结果只能为 1成功 0失败' })
  result: number;

  @IsOptional()
  @IsString()
  @Matches(NUMERIC_ID, { message: '文件ID不合法' })
  documentFileId?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(86400)
  durationSeconds?: number;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  clientInfo?: string;
}

export class QueryReadLogDto {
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
  @Transform(({ value }) => value === true || value === 'true' || value === '1')
  unreadOnly?: boolean;
}
