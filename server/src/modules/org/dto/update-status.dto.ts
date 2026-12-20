import { IsIn, IsInt } from 'class-validator';

/** 通用启停用入参：1启用/正常 0停用 */
export class UpdateStatusDto {
  @IsInt()
  @IsIn([0, 1], { message: '状态只能为 0 或 1' })
  status: number;
}
