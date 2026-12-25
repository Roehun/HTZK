import 'reflect-metadata';
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  // 隐藏框架标识，并信任本机 Nginx 转发的一层代理头（用于记录真实客户端 IP）
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  const prefix = process.env.API_PREFIX ?? 'api';
  app.setGlobalPrefix(prefix);
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));

  const corsOrigin = process.env.CORS_ORIGIN?.trim();
  app.enableCors({ origin: corsOrigin ? corsOrigin.split(',') : true });

  const port = Number(process.env.PORT ?? 3000);
  const host = process.env.HOST?.trim() || '127.0.0.1';
  await app.listen(port, host);
  // eslint-disable-next-line no-console
  console.log(`HTZK API 已启动：http://${host}:${port}/${prefix}`);
}

void bootstrap();
