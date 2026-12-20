import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { AttemptService } from './attempt.service';

/**
 * 到期自动交卷（EXAM-07）：按分钟扫描已过截止时间的作答记录，
 * 按已保存答案交卷；服务重启后同样会补齐漏处理的记录。
 */
@Injectable()
export class ExamAutoSubmitService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(ExamAutoSubmitService.name);
  private timer: NodeJS.Timeout | null = null;

  constructor(private readonly attempts: AttemptService) {}

  onApplicationBootstrap(): void {
    if (process.env.EXAM_AUTO_SUBMIT_ENABLED === 'false') {
      this.logger.warn('到期自动交卷已通过 EXAM_AUTO_SUBMIT_ENABLED=false 关闭');
      return;
    }
    const intervalMs = Number(process.env.EXAM_AUTO_SUBMIT_INTERVAL_MS ?? 60_000);
    this.timer = setInterval(() => {
      void this.attempts
        .autoSubmitExpired()
        .then((count) => {
          if (count > 0) {
            this.logger.log(`自动交卷完成，共处理 ${count} 条作答记录`);
          }
        })
        .catch((error: Error) => this.logger.error(`自动交卷任务失败：${error.message}`));
    }, intervalMs);
    // 定时任务不应阻止进程退出
    this.timer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }
}
