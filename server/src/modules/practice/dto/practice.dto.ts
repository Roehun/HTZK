import { Transform, Type } from 'class-transformer';
import { IsArray, IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min, ValidateNested } from 'class-validator';

const NUMERIC_ID = /^\d+$/;

export class CreatePracticeSessionDto {
  /** 1顺序练习 2随机练习 */
  @IsInt()
  @IsIn([1, 2], { message: '练习模式只能为 1顺序练习 2随机练习' })
  mode: number;

  @IsOptional()
  @IsString()
  @Matches(NUMERIC_ID, { message: '分类ID不合法' })
  categoryId?: string;

  @IsOptional()
  @IsString()
  @Matches(NUMERIC_ID, { message: '题库ID不合法' })
  paperId?: string;

  @IsOptional()
  @IsInt()
  @IsIn([1, 2, 3], { message: '难度不合法' })
  difficulty?: number;

  /** 随机练习抽题数量，默认 10 */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100, { message: '单次练习题量不能超过 100' })
  count?: number;

  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true' || value === '1')
  includeChildren?: boolean;
}

export class PracticeAnswerItemDto {
  @IsString()
  @Matches(NUMERIC_ID, { message: '题目ID不合法' })
  questionId: string;

  @IsOptional()
  answer?: unknown;
}

export class SubmitPracticeAnswersDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PracticeAnswerItemDto)
  answers: PracticeAnswerItemDto[];
}

export class QueryPracticeSessionDto {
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
  @IsIn([1, 2], { message: '练习模式不合法' })
  mode?: number;
}

export class QueryWrongQuestionDto {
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
}

export class QueryFavoriteDto {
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
}

export class AddFavoriteDto {
  @IsOptional()
  @IsString()
  @MaxLength(32)
  source?: string;
}
