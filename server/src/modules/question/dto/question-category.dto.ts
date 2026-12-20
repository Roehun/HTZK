import { IsInt, IsOptional, IsString, Length, Matches, Max, Min } from 'class-validator';

const NUMERIC_ID = /^\d+$/;

export class CreateQuestionCategoryDto {
  @IsOptional()
  @IsString()
  @Matches(NUMERIC_ID, { message: '上级分类ID不合法' })
  parentId?: string;

  @IsString()
  @Length(1, 100, { message: '分类名称长度需在 1-100 个字符之间' })
  name: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(99999)
  sortNo?: number;
}

export class UpdateQuestionCategoryDto {
  @IsOptional()
  @IsString()
  @Matches(NUMERIC_ID, { message: '上级分类ID不合法' })
  parentId?: string;

  @IsOptional()
  @IsString()
  @Length(1, 100, { message: '分类名称长度需在 1-100 个字符之间' })
  name?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(99999)
  sortNo?: number;
}
