import { TypeOrmModuleOptions } from '@nestjs/typeorm';

/**
 * MySQL 连接配置。
 * 表结构以 docs/database-schema.sql 为准，因此 synchronize 恒为 false：
 * DDL 中使用了 STORED 生成列、列注释和自定义索引名，交由 TypeORM 同步会被改写。
 */
export function typeOrmOptions(): TypeOrmModuleOptions {
  return {
    type: 'mysql',
    host: process.env.DB_HOST ?? '127.0.0.1',
    port: Number(process.env.DB_PORT ?? 3306),
    username: process.env.DB_USER ?? 'root',
    password: process.env.DB_PASSWORD ?? '',
    database: process.env.DB_NAME ?? 'htzk',
    charset: 'utf8mb4',
    // 数据库内存 UTC，展示层再转 Asia/Shanghai
    timezone: 'Z',
    synchronize: process.env.DB_SYNCHRONIZE === 'true',
    logging: process.env.DB_LOGGING === 'true' ? ['query', 'error'] : ['error'],
    // 实体按目录自动收集，新增实体文件无需改动本文件
    entities: [`${__dirname}/../modules/**/*.entity{.ts,.js}`],
    extra: {
      // bigint 主键/外键统一以字符串返回，避免超过 Number.MAX_SAFE_INTEGER 后丢精度
      supportBigNumbers: true,
      bigNumberStrings: true,
      // 连接池大小，批量导入与并发交卷时按实际压力调整
      connectionLimit: Number(process.env.DB_POOL_SIZE ?? 10),
    },
  };
}
