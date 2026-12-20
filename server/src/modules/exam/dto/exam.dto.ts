import { Type } from 'class-transformer';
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

export class ExamScopeDto {
  /** 1全体员工 2指定部门 3指定员工 */
  @IsInt()
  @IsIn([1, 2, 3], { message: '范围类型只能为 1全体员工 2指定部门 3指定员工' })
  scopeType: number;

  @IsOptional()
  @IsString()
  @Matches(NUMERIC_ID, { message: '范围对象ID不合法' })
  targetId?: string;

  @IsOptional()
  @IsInt()
  @IsIn([0, 1], { message: '是否含下级部门只能为 0 或 1' })
  includeChildren?: number;
}

export class CreateExamDto {
  @IsString()
  @Length(1, 200, { message: '考试名称长度需在 1-200 个字符之间' })
  name: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000, { message: '考试说明不能超过 2000 个字符' })
  description?: string;

  @IsString()
  @Matches(NUMERIC_ID, { message: '试卷ID不合法' })
  paperId: string;

  @IsDateString({}, { message: '开考时间格式不正确' })
  startAt: string;

  @IsDateString({}, { message: '结束时间格式不正确' })
  endAt: string;

  @Type(() => Number)
  @IsInt()
  @Min(1, { message: '考试时长至少 1 分钟' })
  @Max(1440, { message: '考试时长不能超过 1440 分钟' })
  durationMinutes: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(20, { message: '允许作答次数不能超过 20' })
  attemptLimit?: number;

  @Type(() => Number)
  @Min(0, { message: '及格分不能为负数' })
  @Max(10000)
  passScore: number;

  @IsOptional()
  @IsInt()
  @IsIn([0, 1], { message: '题目乱序只能为 0 或 1' })
  shuffleQuestion?: number;

  @IsOptional()
  @IsInt()
  @IsIn([0, 1], { message: '选项乱序只能为 0 或 1' })
  shuffleOption?: number;

  @IsOptional()
  @IsInt()
  @IsIn([1, 2], { message: '成绩展示策略只能为 1交卷显示客观分 2发布后显示总分' })
  scoreVisibleStrategy?: number;

  @IsOptional()
  @IsInt()
  @IsIn([1, 2, 3], { message: '解析开放方式只能为 1考试结束后 2成绩发布后 3指定时间' })
  analysisOpenType?: number;

  @IsOptional()
  @IsDateString({}, { message: '解析开放时间格式不正确' })
  analysisOpenAt?: string;

  @IsArray()
  @ArrayMinSize(1, { message: '至少配置一条参考范围' })
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => ExamScopeDto)
  scopes: ExamScopeDto[];
}

export class UpdateExamDto {
  @IsOptional()
  @IsString()
  @Length(1, 200, { message: '考试名称长度需在 1-200 个字符之间' })
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000, { message: '考试说明不能超过 2000 个字符' })
  description?: string;

  @IsOptional()
  @IsString()
  @Matches(NUMERIC_ID, { message: '试卷ID不合法' })
  paperId?: string;

  @IsOptional()
  @IsDateString({}, { message: '开考时间格式不正确' })
  startAt?: string;

  @IsOptional()
  @IsDateString({}, { message: '结束时间格式不正确' })
  endAt?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1, { message: '考试时长至少 1 分钟' })
  @Max(1440)
  durationMinutes?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(20)
  attemptLimit?: number;

  @IsOptional()
  @Type(() => Number)
  @Min(0)
  @Max(10000)
  passScore?: number;

  @IsOptional()
  @IsInt()
  @IsIn([0, 1])
  shuffleQuestion?: number;

  @IsOptional()
  @IsInt()
  @IsIn([0, 1])
  shuffleOption?: number;

  @IsOptional()
  @IsInt()
  @IsIn([1, 2])
  scoreVisibleStrategy?: number;

  @IsOptional()
  @IsInt()
  @IsIn([1, 2, 3])
  analysisOpenType?: number;

  @IsOptional()
  @IsDateString({}, { message: '解析开放时间格式不正确' })
  analysisOpenAt?: string;

  @IsOptional()
  @IsArray()
  @ArrayMinSize(1, { message: '至少配置一条参考范围' })
  @ValidateNested({ each: true })
  @Type(() => ExamScopeDto)
  scopes?: ExamScopeDto[];
}

export class QueryExamDto {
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
  @Type(() => Number)
  @IsInt()
  @IsIn([1, 2, 3, 4], { message: '考试状态不合法' })
  status?: number;
}

export class SaveAnswerItemDto {
  @IsString()
  @Matches(NUMERIC_ID, { message: '题目ID不合法' })
  questionId: string;

  /** 单选/判断为字符串，多选与填空为字符串数组，问答为文本 */
  @IsOptional()
  answer?: unknown;
}

export class SaveAnswersDto {
  @IsArray()
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => SaveAnswerItemDto)
  answers: SaveAnswerItemDto[];
}

export class QueryAttemptDto {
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
  @Matches(NUMERIC_ID, { message: '考试ID不合法' })
  examId?: string;
}
