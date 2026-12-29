import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';

@Injectable()
export class HealthService {
  constructor(private readonly prisma: PrismaService) {}

  async check() {
    const startedAt = Date.now();
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return {
        status: 'ok',
        database: 'connected',
        dbLatencyMs: Date.now() - startedAt,
        uptimeSeconds: Math.floor(process.uptime()),
      };
    } catch {
      throw new ServiceUnavailableException('Database connection failed');
    }
  }
}
