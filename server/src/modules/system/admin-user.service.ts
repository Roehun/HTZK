import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcryptjs';
import { In, Repository } from 'typeorm';
import { BizException } from '../../common/errors/biz.exception';
import { ErrorCode } from '../../common/errors/error-code';
import { AdminUserRole } from '../org/entities/admin-user-role.entity';
import { AdminUser } from '../org/entities/admin-user.entity';
import { Role } from '../org/entities/role.entity';
import { AuditService } from './audit.service';
import { CreateAdminUserDto, QueryAdminUserDto, UpdateAdminUserDto } from './dto/admin-user.dto';

const PASSWORD_ROUNDS = 10;

/** 管理员与角色（ORG-04）：创建、分配角色、重置密码与停用账号 */
@Injectable()
export class AdminUserService {
  constructor(
    @InjectRepository(AdminUser) private readonly admins: Repository<AdminUser>,
    @InjectRepository(AdminUserRole) private readonly adminRoles: Repository<AdminUserRole>,
    @InjectRepository(Role) private readonly roles: Repository<Role>,
    private readonly audit: AuditService,
  ) {}

  async list(query: QueryAdminUserDto) {
    const qb = this.admins.createQueryBuilder('admin');
    const keyword = query.keyword?.trim();
    if (keyword) {
      qb.andWhere('(admin.account LIKE :keyword OR admin.name LIKE :keyword)', { keyword: `%${keyword}%` });
    }
    if (query.status !== undefined) {
      qb.andWhere('admin.status = :status', { status: query.status });
    }
    qb.orderBy('admin.createdAt', 'DESC')
      .addOrderBy('admin.id', 'DESC')
      .skip((query.page - 1) * query.pageSize)
      .take(query.pageSize);

    const [rows, total] = await qb.getManyAndCount();
    const roleMap = await this.loadRoleCodes(rows.map((row) => row.id));
    return {
      items: rows.map((row) => ({
        id: row.id,
        account: row.account,
        name: row.name,
        phone: row.phone,
        status: row.status,
        mustChangePassword: row.mustChangePassword,
        roles: roleMap.get(row.id) ?? [],
        lastLoginAt: row.lastLoginAt,
        createdAt: row.createdAt,
      })),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  async roleList() {
    const rows = await this.roles.find({ order: { id: 'ASC' } });
    return rows.map((row) => ({ id: row.id, code: row.code, name: row.name, remark: row.remark }));
  }

  async create(dto: CreateAdminUserDto, operatorId: string, requestId: string | null) {
    const account = dto.account.trim();
    const existing = await this.admins.findOne({ where: { account } });
    if (existing) {
      throw new BizException(ErrorCode.CONFLICT, '登录账号已存在', HttpStatus.CONFLICT);
    }
    const roles = await this.resolveRoles(dto.roles);
    const passwordHash = await bcrypt.hash(dto.password, PASSWORD_ROUNDS);

    const saved = await this.admins.manager.transaction(async (manager) => {
      const admin = await manager.getRepository(AdminUser).save(
        manager.getRepository(AdminUser).create({
          account,
          passwordHash,
          name: dto.name.trim(),
          phone: dto.phone?.trim() || null,
          status: 1,
          mustChangePassword: 1,
          lastLoginAt: null,
          lastLoginIp: null,
        }),
      );
      await manager.getRepository(AdminUserRole).insert(
        roles.map((role) => ({ adminUserId: admin.id, roleId: role.id })),
      );
      return admin;
    });

    await this.audit.record({
      operatorId,
      module: 'SYSTEM',
      action: 'CREATE',
      targetType: 'ADMIN_USER',
      targetId: saved.id,
      after: { account: saved.account, name: saved.name, roles: roles.map((role) => role.code) },
      requestId,
    });
    return { id: saved.id, account: saved.account, name: saved.name, roles: roles.map((role) => role.code) };
  }

  async update(id: string, dto: UpdateAdminUserDto, operatorId: string, requestId: string | null) {
    const admin = await this.findOrFail(id);
    const roleMap = await this.loadRoleCodes([id]);
    const before = { name: admin.name, phone: admin.phone, roles: roleMap.get(id) ?? [] };

    if (dto.name !== undefined) {
      admin.name = dto.name.trim();
    }
    if (dto.phone !== undefined) {
      admin.phone = dto.phone.trim() || null;
    }

    const roles = dto.roles ? await this.resolveRoles(dto.roles) : null;
    const saved = await this.admins.manager.transaction(async (manager) => {
      const result = await manager.getRepository(AdminUser).save(admin);
      if (roles) {
        await manager.getRepository(AdminUserRole).delete({ adminUserId: id });
        if (roles.length > 0) {
          await manager.getRepository(AdminUserRole).insert(
            roles.map((role) => ({ adminUserId: id, roleId: role.id })),
          );
        }
      }
      return result;
    });

    await this.audit.record({
      operatorId,
      module: 'SYSTEM',
      action: 'UPDATE',
      targetType: 'ADMIN_USER',
      targetId: saved.id,
      before,
      after: { name: saved.name, phone: saved.phone, roles: roles?.map((role) => role.code) ?? before.roles },
      requestId,
    });
    return { id: saved.id, account: saved.account, name: saved.name, phone: saved.phone };
  }

  async resetPassword(id: string, password: string, operatorId: string, requestId: string | null) {
    const admin = await this.findOrFail(id);
    admin.passwordHash = await bcrypt.hash(password, PASSWORD_ROUNDS);
    admin.mustChangePassword = 1;
    await this.admins.save(admin);
    await this.audit.record({
      operatorId,
      module: 'SYSTEM',
      action: 'UPDATE',
      targetType: 'ADMIN_USER',
      targetId: admin.id,
      after: { action: 'RESET_PASSWORD', account: admin.account },
      requestId,
    });
    return { id: admin.id, reset: true };
  }

  /** 停用账号：不能停用自己，也不能停用最后一个系统管理员 */
  async setStatus(id: string, status: number, operatorId: string, requestId: string | null) {
    const admin = await this.findOrFail(id);
    if (status === 0) {
      if (admin.id === operatorId) {
        throw new BizException(ErrorCode.PARAM_INVALID, '不能停用当前登录的账号');
      }
      const roleMap = await this.loadRoleCodes([id]);
      if ((roleMap.get(id) ?? []).includes('SYSTEM_ADMIN')) {
        const superRole = await this.roles.findOne({ where: { code: 'SYSTEM_ADMIN' } });
        if (superRole) {
          const bindings = await this.adminRoles.find({ where: { roleId: superRole.id } });
          const activeAdmins = await this.admins.count({
            where: { id: In(bindings.map((row) => row.adminUserId)), status: 1 },
          });
          if (activeAdmins <= 1) {
            throw new BizException(ErrorCode.CONFLICT, '系统至少需要保留一个启用中的系统管理员', HttpStatus.CONFLICT);
          }
        }
      }
    }
    const before = { status: admin.status };
    admin.status = status;
    const saved = await this.admins.save(admin);
    await this.audit.record({
      operatorId,
      module: 'SYSTEM',
      action: 'UPDATE',
      targetType: 'ADMIN_USER',
      targetId: saved.id,
      before,
      after: { status },
      requestId,
    });
    return { id: saved.id, status: saved.status };
  }

  private async findOrFail(id: string): Promise<AdminUser> {
    const admin = await this.admins.findOne({ where: { id } });
    if (!admin) {
      throw new BizException(ErrorCode.NOT_FOUND, '管理员不存在', HttpStatus.NOT_FOUND);
    }
    return admin;
  }

  private async resolveRoles(codes: string[]): Promise<Role[]> {
    if (codes.length === 0) {
      throw new BizException(ErrorCode.PARAM_INVALID, '至少为管理员分配一个角色');
    }
    const unique = [...new Set(codes)];
    const rows = await this.roles.find({ where: { code: In(unique) } });
    if (rows.length !== unique.length) {
      const found = rows.map((row) => row.code);
      throw new BizException(ErrorCode.PARAM_INVALID, `角色不存在：${unique.filter((code) => !found.includes(code)).join('、')}`);
    }
    return rows;
  }

  private async loadRoleCodes(adminIds: string[]): Promise<Map<string, string[]>> {
    if (adminIds.length === 0) {
      return new Map();
    }
    const rows = await this.roles
      .createQueryBuilder('role')
      .innerJoin(AdminUserRole, 'ur', 'ur.role_id = role.id')
      .where('ur.admin_user_id IN (:...adminIds)', { adminIds })
      .select(['role.code AS code', 'ur.admin_user_id AS adminUserId'])
      .getRawMany<{ code: string; adminUserId: string }>();
    const map = new Map<string, string[]>();
    for (const row of rows) {
      const list = map.get(String(row.adminUserId)) ?? [];
      list.push(row.code);
      map.set(String(row.adminUserId), list);
    }
    return map;
  }
}
