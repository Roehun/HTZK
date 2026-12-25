import { IsString, Length } from 'class-validator';

export class BindEmployeeDto {
  /** wechat-login 返回的绑定凭证，短时效且仅可用于绑定 */
  @IsString()
  @Length(1, 512, { message: '绑定凭证不合法' })
  ticket: string;

  @IsString()
  @Length(1, 64, { message: '工号不合法' })
  employeeNo: string;

  @IsString()
  @Length(1, 64, { message: '姓名不合法' })
  name: string;
}
