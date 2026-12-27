import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import { CommonModule } from './common/common.module';
import { AuthModule } from './modules/auth/auth.module';
import { SessionAuthGuard } from './modules/auth/session-auth.guard';
import { CatalogModule } from './modules/catalog/catalog.module';
import { UsersModule } from './modules/users/users.module';
import { UploadsModule } from './modules/uploads/uploads.module';
import { OrdersModule } from './modules/orders/orders.module';
import { AdminModule } from './modules/admin/admin.module';
import { PrivacyModule } from './modules/privacy/privacy.module';
import { HealthController } from './health.controller';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['../../.env', '.env'],
    }),
    CommonModule,
    AuthModule,
    CatalogModule,
    UsersModule,
    UploadsModule,
    OrdersModule,
    AdminModule,
    PrivacyModule,
  ],
  controllers: [HealthController],
  providers: [
    // Deny-by-default global authentication, CSRF, mandatory 2FA & RBAC guard
    { provide: APP_GUARD, useClass: SessionAuthGuard },
  ],
})
export class AppModule {}
