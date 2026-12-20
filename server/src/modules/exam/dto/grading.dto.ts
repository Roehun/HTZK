import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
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

export class AssignGradingDto {
  @IsArray()
  @ArrayMinSize(1, { message: '至少选择一个阅卷任务' })
  @ArrayMaxSize(500, { message: '单次最多分配 500 个任务' })
  @IsString({ each: true })
  @Matches(NUMERIC_ID, { each: true, message: '阅卷任务ID不合法' })
  taskIds: string[];

  @IsString()
  @Matches(NUMERIC_ID, { message: '阅卷员ID不合法' })
  graderAdminId: string;
}

export class RubricScoreDto {
  @IsString()
  @Matches(NUMERIC_ID, { message: '评分要点ID不合法' })
  rubricId: string;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 }, { message: '要点得分最多保留两位小数' })
  @Min(0)
  @Max(1000)
  score: number;
}

export class GradeTaskDto {
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => RubricScoreDto)
  rubricScores?: RubricScoreDto[];

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 }, { message: '得分最多保留两位小数' })
  @Min(0, { message: '得分不能为负数' })
  @Max(1000, { message: '得分不能超过 1000' })
  totalScore: number;

  @IsOptional()
  @IsString()
  @MaxLength(1000, { message: '评语不能超过 1000 个字符' })
  comment?: string;

  /** true 表示暂存草稿，不计入已阅 */
  @IsOptional()
  @IsBoolean()
  draft?: boolean;
}

export class ReviseScoreDto {
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 }, { message: '改分后分数最多保留两位小数' })
  @Min(0)
  @Max(1000)
  revisedScore: number;

  @IsString()
  @Length(2, 500, { message: '改分原因需在 2-500 个字符之间' })
  reason: string;
}

export class ReviseAttemptScoreDto extends ReviseScoreDto {
  @IsString()
  @Matches(NUMERIC_ID, { message: '题目ID不合法' })
  questionId: string;
}

export class QueryGradingTaskDto {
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

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @IsIn([1, 2, 3, 4], { message: '阅卷任务状态不合法' })
  status?: number;

  /** 仅看分配给我的任务 */
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true' || value === '1')
  mine?: boolean;

  @IsOptional()
  @IsString()
  @Matches(NUMERIC_ID, { message: '题目ID不合法' })
  questionId?: string;
}
