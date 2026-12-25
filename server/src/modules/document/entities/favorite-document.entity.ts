import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

@Entity('favorite_document', { comment: '公文收藏' })
@Index('uk_employee_document', ['employeeId', 'documentId'], { unique: true })
@Index('idx_employee_time', ['employeeId', 'createdAt'])
export class FavoriteDocument {
  @PrimaryGeneratedColumn({ type: 'bigint', unsigned: true, comment: '主键' })
  id: string;

  @Column({ name: 'employee_id', type: 'bigint', unsigned: true, comment: '员工ID' })
  employeeId: string;

  @Column({ name: 'document_id', type: 'bigint', unsigned: true, comment: '公文ID' })
  documentId: string;

  @CreateDateColumn({ name: 'created_at', type: 'datetime', precision: 3 })
  createdAt: Date;
}
