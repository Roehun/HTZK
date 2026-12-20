import 'reflect-metadata';
import * as bcrypt from 'bcryptjs';
import { config as loadEnv } from 'dotenv';
import { DataSource, DataSourceOptions, Repository } from 'typeorm';
import { typeOrmOptions } from '../config/typeorm.config';
import { AdminUserRole } from '../modules/org/entities/admin-user-role.entity';
import { AdminUser } from '../modules/org/entities/admin-user.entity';
import { Role } from '../modules/org/entities/role.entity';

/**
 * 初始化首个系统管理员账号。
 * 角色 SYSTEM_ADMIN 由 docs/database-schema.sql 的基础数据写入，需先执行建表脚本。
 * 用法：npm run seed:admin（账号密码通过 SEED_ADMIN_* 环境变量覆盖）
 */
async function main(): Promise<void> {
  loadEnv({ path: ['.env.local', '.env'] });

  const account = process.env.SEED_ADMIN_ACCOUNT ?? 'admin';
  const password = process.env.SEED_ADMIN_PASSWORD ?? 'Admin@123456';
  const name = process.env.SEED_ADMIN_NAME ?? '系统管理员';

  const dataSource = new DataSource(typeOrmOptions() as DataSourceOptions);
  await dataSource.initialize();

  try {
    const admins = dataSource.getRepository(AdminUser);
    const roles = dataSource.getRepository(Role);
    const adminRoles = dataSource.getRepository(AdminUserRole);

    const superRole = await roles.findOne({ where: { code: 'SYSTEM_ADMIN' } });
    if (!superRole) {
      throw new Error('角色 SYSTEM_ADMIN 不存在，请先执行 docs/database-schema.sql');
    }

    const admin = await upsertAdmin(admins, account, password, name);
    const exists = await adminRoles.findOne({ where: { adminUserId: admin.id, roleId: superRole.id } });
    if (!exists) {
      await adminRoles.insert({ adminUserId: admin.id, roleId: superRole.id });
    }

    // eslint-disable-next-line no-console
    console.log(`管理员已就绪：账号 ${account}（ID ${admin.id}），角色 SYSTEM_ADMIN`);
    if (!process.env.SEED_ADMIN_PASSWORD) {
      // eslint-disable-next-line no-console
      console.log(`当前使用默认密码 ${password}，首次登录后请立即修改`);
    }
  } finally {
    await dataSource.destroy();
  }
}

async function upsertAdmin(admins: Repository<AdminUser>, account: string, password: string, name: string): Promise<AdminUser> {
  const existing = await admins.findOne({ where: { account } });
  const passwordHash = await bcrypt.hash(password, 10);

  if (existing) {
    await admins.update(existing.id, { passwordHash, name, status: 1, mustChangePassword: 1 });
    return { ...existing, name };
  }

  const created = admins.create({ account, passwordHash, name, status: 1, mustChangePassword: 1 });
  return admins.save(created);
}

void main().catch((error) => {
  // eslint-disable-next-line no-console
  console.error('初始化管理员失败：', error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
