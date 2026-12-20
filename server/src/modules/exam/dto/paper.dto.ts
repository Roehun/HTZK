import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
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

export class PaperQuestionItemDto {
  @IsString()
  @Matches(NUMERIC_ID, { message: '题目ID不合法' })
  questionId: string;

  @Type(() => Number)
  @IsInt({
    message: '题目分值必须为数字',
  })
  @Min(0)
  @Max(1000, { message: '单题分值不能超过 1000' })
  score: number;
}

export class RandomRuleDto {
  @IsOptional()
  @IsString()
  @Matches(NUMERIC_ID, { message: '分类ID不合法' })
  categoryId?: string;

  @IsOptional()
  @IsInt()
  @IsIn([1, 2, 3, 4, 5], { message: '题型不合法' })
  type?: number;

  @IsOptional()
  @IsInt()
  @IsIn([1, 2, 3], { message: '难度不合法' })
  difficulty?: number;

  @Type(() => Number)
  @IsInt()
  @Min(1, { message: '抽题数量至少为 1' })
  @Max(500, { message: '单个规则抽题数量不能超过 500' })
  count: number;

  @Type(() => Number)
  @IsInt({ message: '单题分值必须为数字' })
  @Min(0)
  @Max(1000, { message: '单题分值不能超过 1000' })
  score: number;
}

export class PaperBaseDto {
  @IsString()
  @Length(1, 200, { message: '试卷名称长度需在 1-200 个字符之间' })
  name: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000, { message: '试卷说明不能超过 2000 个字符' })
  description?: string;

  @IsArray()
  @ArrayMinSize(1, { message: '至少启用一种题型' })
  @ArrayMaxSize(5)
  @IsInt({ each: true })
  @IsIn([1, 2, 3, 4, 5], { each: true, message: '题型白名单不合法' })
  enabledTypes: number[];

  @IsOptional()
  @IsInt()
  @IsIn([1, 2], { message: '多选判分策略只能为 1全对得分 2半分制' })
  multiChoiceStrategy?: number;

  @IsOptional()
  @IsInt()
  @IsIn([0, 1], { message: '填空是否忽略大小写只能为 0 或 1' })
  blankIgnoreCase?: number;
}

export class CreatePaperDto extends PaperBaseDto {
  @IsArray()
  @ArrayMinSize(1, { message: '试卷至少需要一道题目' })
  @ArrayMaxSize(500, { message: '单张试卷题目不能超过 500 道' })
  @ValidateNested({ each: true })
  @Type(() => PaperQuestionItemDto)
  questions: PaperQuestionItemDto[];
}

export class CreateRandomPaperDto extends PaperBaseDto {
  @IsArray()
  @ArrayMinSize(1, { message: '至少需要一条抽题规则' })
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => RandomRuleDto)
  rules: RandomRuleDto[];
}

export class UpdatePaperDto {
  @IsOptional()
  @IsString()
  @Length(1, 200, { message: '试卷名称长度需在 1-200 个字符之间' })
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000, { message: '试卷说明不能超过 2000 个字符' })
  description?: string;

  @IsOptional()
  @IsArray()
  @ArrayMinSize(1, { message: '至少启用一种题型' })
  @IsInt({ each: true })
  @IsIn([1, 2, 3, 4, 5], { each: true, message: '题型白名单不合法' })
  enabledTypes?: number[];

  @IsOptional()
  @IsInt()
  @IsIn([1, 2], { message: '多选判分策略只能为 1全对得分 2半分制' })
  multiChoiceStrategy?: number;

  @IsOptional()
  @IsInt()
  @IsIn([0, 1], { message: '填空是否忽略大小写只能为 0 或 1' })
  blankIgnoreCase?: number;

  /** 传入时整体替换试卷题目 */
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1, { message: '试卷至少需要一道题目' })
  @ValidateNested({ each: true })
  @Type(() => PaperQuestionItemDto)
  questions?: PaperQuestionItemDto[];
}

export class QueryPaperDto {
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
  @IsIn([1, 2, 3], { message: '试卷状态不合法' })
  status?: number;
}

export class UpdatePaperStatusDto {
  @Type(() => Number)
  @IsInt()
  @IsIn([1, 2, 3], { message: '试卷状态只能为 1草稿 2已发布 3停用' })
  status: number;
}

