import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

@Entity('employee', { comment: '员工' })
@Index('uk_employee_no', ['employeeNo'], { unique: true })
@Index('idx_phone', ['phone'])
@Index('idx_department', ['departmentId', 'status'])
@Index('idx_status', ['status'])
export class Employee {
  @PrimaryGeneratedColumn({ type: 'bigint', unsigned: true, comment: '主键' })
  id: string;

  @Column({ name: 'employee_no', type: 'varchar', length: 64, comment: '工号，企业内唯一，绑定与身份定位以此为准' })
  employeeNo: string;

  @Column({ type: 'varchar', length: 64, comment: '姓名' })
  name: string;

  /** 允许重复（返聘、共用号码），仅作为绑定校验条件与联系方式，不参与唯一约束 */
  @Column({ type: 'varchar', length: 20, comment: '手机号，允许重复' })
  phone: string;

  @Column({ name: 'department_id', type: 'bigint', unsigned: true, comment: '所属部门ID' })
  departmentId: string;

  @Column({ type: 'varchar', length: 100, nullable: true, comment: '岗位' })
  position: string | null;

  @Column({ type: 'tinyint', unsigned: true, default: 1, comment: '状态：1在职 0停用' })
  status: number;

  @Column({ name: 'data_source', type: 'varchar', length: 32, default: 'IMPORT', comment: '数据来源：MANUAL手工 IMPORT导入 HR系统同步' })
  dataSource: string;

  @Column({ name: 'synced_at', type: 'datetime', precision: 3, nullable: true, comment: '最近一次与来源系统同步时间' })
  syncedAt: Date | null;

  @Column({ type: 'varchar', length: 500, nullable: true, comment: '备注' })
  remark: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'datetime', precision: 3 })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'datetime', precision: 3 })
  updatedAt: Date;
}
