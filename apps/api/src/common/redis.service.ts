import { Injectable, OnModuleDestroy, ServiceUnavailableException } from '@nestjs/common';
import Redis from 'ioredis';

@Injectable()
export class RedisService implements OnModuleDestroy {
  private readonly client: Redis;

  constructor() {
    this.client = new Redis(process.env.REDIS_URL || 'redis://127.0.0.1:6379', {
      lazyConnect: true,
      maxRetriesPerRequest: 2,
      connectTimeout: 5000,
    });
    this.client.on('error', () => {
      // Errors handled explicitly per call to fail closed without noisy secret dumps
    });
  }

  getClient(): Redis {
    return this.client;
  }

  /**
   * Sliding fixed-window rate limiter.
   * Fails closed on security-sensitive auth endpoints in production.
   */
  async consumeRateLimit(key: string, limit: number, windowSeconds: number): Promise<{
    allowed: boolean;
    remaining: number;
    retryAfterSeconds: number;
  }> {
    try {
      if (this.client.status === 'wait') {
        await this.client.connect();
      }
      const namespaced = `rl:${key}`;
      const count = await this.client.incr(namespaced);
      if (count === 1) {
        await this.client.expire(namespaced, windowSeconds);
      }
      const ttl = await this.client.ttl(namespaced);
      return {
        allowed: count <= limit,
        remaining: Math.max(0, limit - count),
        retryAfterSeconds: ttl > 0 ? ttl : windowSeconds,
      };
    } catch {
      if (process.env.NODE_ENV === 'production') {
        // Fail closed in production when rate-limit store is unreachable
        throw new ServiceUnavailableException('Service temporarily unavailable. Please try again.');
      }
      throw new ServiceUnavailableException('Rate limiter store (Redis) is unreachable.');
    }
  }

  async onModuleDestroy() {
    await this.client.quit().catch(() => undefined);
  }
}
