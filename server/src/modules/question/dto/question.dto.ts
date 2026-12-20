import { Transform, Type } from 'class-transformer';
import {
  Allow,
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

export class QuestionOptionDto {
  @IsString()
  @Length(1, 1, { message: '选项标识为单个字母 A/B/C/D' })
  @Matches(/^[A-Z]$/, { message: '选项标识必须为大写字母' })
  optionKey: string;

  @IsString()
  @Length(1, 1000, { message: '选项内容长度需在 1-1000 个字符之间' })
  content: string;

  /** 单选与多选的标准答案以该标记为准，standardAnswer 仅在只传键值时使用 */
  @IsOptional()
  @IsInt()
  @IsIn([0, 1], { message: '选项是否正确只能为 0 或 1' })
  isCorrect?: number;
}

export class QuestionBlankAnswerDto {
  @IsInt()
  @Min(1)
  @Max(20, { message: '填空题空数不能超过 20' })
  blankIndex: number;

  @IsArray()
  @ArrayMinSize(1, { message: '每个空至少配置一个可接受答案' })
  @ArrayMaxSize(10, { message: '每个空最多配置 10 个可接受答案' })
  @IsString({ each: true })
  acceptableAnswers: string[];

  @IsOptional()
  @IsInt()
  @IsIn([0, 1], { message: '是否区分大小写只能为 0 或 1' })
  caseSensitive?: number;
}

export class QuestionRubricDto {
  @IsString()
  @Length(1, 500, { message: '评分要点长度需在 1-500 个字符之间' })
  content: string;

  @Type(() => Number)
  @IsInt({ message: '评分要点分值必须为数字' })
  @Min(0)
  @Max(1000)
  score: number;

  @IsOptional()
  @IsInt()
  sortNo?: number;
}

export class CreateQuestionDto {
  @IsString()
  @Matches(NUMERIC_ID, { message: '分类ID不合法' })
  categoryId: string;

  @IsInt()
  @IsIn([1, 2, 3, 4, 5], { message: '题型只能为 1单选 2多选 3判断 4填空 5问答' })
  type: number;

  @IsString()
  @Length(1, 5000, { message: '题干长度需在 1-5000 个字符之间' })
  stem: string;

  @IsOptional()
  @IsInt()
  @IsIn([1, 2, 3], { message: '难度只能为 1易 2中 3难' })
  difficulty?: number;

  /** 单选 "A"、多选 ["A","C"]、判断 "true"/"false"；填空与问答可为空 */
  @IsOptional()
  @Allow()
  standardAnswer?: string | string[] | null;

  @IsOptional()
  @IsString()
  @MaxLength(5000, { message: '解析长度不能超过 5000 个字符' })
  analysis?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => QuestionOptionDto)
  options?: QuestionOptionDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => QuestionBlankAnswerDto)
  blankAnswers?: QuestionBlankAnswerDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => QuestionRubricDto)
  rubrics?: QuestionRubricDto[];

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(1000, { message: '建议分值不能超过 1000' })
  scoreSuggest?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  sortNo?: number;

  @IsOptional()
  @IsInt()
  @IsIn([0, 1], { message: '状态只能为 0 或 1' })
  status?: number;
}

export class UpdateQuestionDto {
  @IsOptional()
  @IsString()
  @Matches(NUMERIC_ID, { message: '分类ID不合法' })
  categoryId?: string;

  @IsOptional()
  @IsInt()
  @IsIn([1, 2, 3, 4, 5], { message: '题型只能为 1单选 2多选 3判断 4填空 5问答' })
  type?: number;

  @IsOptional()
  @IsString()
  @Length(1, 5000, { message: '题干长度需在 1-5000 个字符之间' })
  stem?: string;

  @IsOptional()
  @IsInt()
  @IsIn([1, 2, 3], { message: '难度只能为 1易 2中 3难' })
  difficulty?: number;

  @IsOptional()
  @Allow()
  standardAnswer?: string | string[] | null;

  @IsOptional()
  @IsString()
  @MaxLength(5000, { message: '解析长度不能超过 5000 个字符' })
  analysis?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => QuestionOptionDto)
  options?: QuestionOptionDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => QuestionBlankAnswerDto)
  blankAnswers?: QuestionBlankAnswerDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => QuestionRubricDto)
  rubrics?: QuestionRubricDto[];

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(1000, { message: '建议分值不能超过 1000' })
  scoreSuggest?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  sortNo?: number;
}

export class QueryQuestionDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page = 1;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100, { message: '每页条数不能超过 100' })
  pageSize = 20;

  @IsOptional()
  @IsString()
  @Matches(NUMERIC_ID, { message: '分类ID不合法' })
  categoryId?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @IsIn([1, 2, 3, 4, 5], { message: '题型不合法' })
  type?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @IsIn([1, 2, 3], { message: '难度不合法' })
  difficulty?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @IsIn([0, 1], { message: '状态只能为 0 或 1' })
  status?: number;

  /** 题干模糊匹配 */
  @IsOptional()
  @IsString()
  @MaxLength(200)
  keyword?: string;

  /** 为 true 时分类筛选包含全部下级分类 */
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true' || value === '1')
  includeChildren?: boolean;
}
