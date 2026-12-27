import { Global, Module } from '@nestjs/common';
import { PrismaService } from './prisma.service';
import { RedisService } from './redis.service';
import { CryptoService } from './crypto.service';
import { AuditService } from './audit.service';

@Global()
@Module({
  providers: [PrismaService, RedisService, CryptoService, AuditService],
  exports: [PrismaService, RedisService, CryptoService, AuditService],
})
export class CommonModule {}
