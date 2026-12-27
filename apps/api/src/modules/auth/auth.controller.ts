import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { ZodValidationPipe } from '../../common/zod-validation.pipe';
import {
  AllowPreMfa,
  CurrentUser,
  Public,
  SkipCsrf,
  type AuthSessionContext,
} from './auth.decorators';
import { AuthService } from './auth.service';

const registerSchema = z
  .object({
    name: z.string().trim().min(2).max(120),
    email: z.string().trim().email().max(254),
    phone: z.string().trim().regex(/^[+\d\s-]{10,16}$/),
    password: z.string().min(10).max(128),
    adultConfirmed: z.boolean(),
    accountNoticeAccepted: z.boolean(),
    marketingConsent: z.boolean().optional(),
  })
  .strict();

const loginSchema = z
  .object({
    email: z.string().trim().email().max(254),
    password: z.string().min(1).max(128),
  })
  .strict();

const tokenSchema = z.object({ token: z.string().min(16).max(256) }).strict();
const forgotSchema = z.object({ email: z.string().trim().email().max(254) }).strict();
const resetSchema = z
  .object({ token: z.string().min(16).max(256), newPassword: z.string().min(10).max(128) })
  .strict();
const totpSchema = z.object({ code: z.string().trim().min(6).max(24) }).strict();

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @SkipCsrf()
  @Post('register')
  async register(
    @Body(new ZodValidationPipe(registerSchema)) body: z.infer<typeof registerSchema>,
    @Req() req: Request
  ) {
    return this.auth.register({ ...body, ip: req.ip || 'unknown' });
  }

  @Public()
  @SkipCsrf()
  @Post('verify-email')
  async verifyEmail(@Body(new ZodValidationPipe(tokenSchema)) body: z.infer<typeof tokenSchema>) {
    return this.auth.verifyEmail(body.token);
  }

  @Public()
  @SkipCsrf()
  @HttpCode(200)
  @Post('login')
  async login(
    @Body(new ZodValidationPipe(loginSchema)) body: z.infer<typeof loginSchema>,
    @Req() req: Request & { auth?: AuthSessionContext },
    @Res({ passthrough: true }) res: Response
  ) {
    const result = await this.auth.login({
      ...body,
      ip: req.ip || 'unknown',
      userAgent: req.headers['user-agent'],
      previousSessionId: req.auth?.sessionId,
    });

    const cookieName = process.env.SESSION_COOKIE_NAME || 'zevora_sid';
    res.cookie(cookieName, result.rawSessionToken, {
      httpOnly: true,
      secure: process.env.COOKIE_SECURE === 'true',
      sameSite: 'lax',
      path: '/',
      expires: result.expiresAt,
      ...(process.env.SESSION_COOKIE_DOMAIN ? { domain: process.env.SESSION_COOKIE_DOMAIN } : {}),
    });

    return {
      user: result.user,
      csrfToken: result.csrfSecret,
    };
  }

  @Public()
  @Get('csrf')
  getCsrf(@Req() req: Request & { auth?: AuthSessionContext }) {
    return { csrfToken: req.auth?.csrfSecret ?? null };
  }

  @AllowPreMfa()
  @Get('me')
  me(@CurrentUser() user: AuthSessionContext) {
    return {
      id: user.userId,
      name: user.name,
      email: user.email,
      role: user.role,
      mfaVerified: user.mfaVerified,
      totpEnabled: user.totpEnabled,
      csrfToken: user.csrfSecret,
    };
  }

  @AllowPreMfa()
  @Post('2fa/setup')
  async setup2fa(@CurrentUser() user: AuthSessionContext) {
    return this.auth.setupTotp(user);
  }

  @AllowPreMfa()
  @Post('2fa/enable')
  async enable2fa(
    @CurrentUser() user: AuthSessionContext,
    @Body(new ZodValidationPipe(totpSchema)) body: z.infer<typeof totpSchema>
  ) {
    return this.auth.enableTotp(user, body.code);
  }

  @AllowPreMfa()
  @HttpCode(200)
  @Post('2fa/verify')
  async verify2fa(
    @CurrentUser() user: AuthSessionContext,
    @Body(new ZodValidationPipe(totpSchema)) body: z.infer<typeof totpSchema>
  ) {
    return this.auth.verifyMfaLogin(user, body.code);
  }

  @AllowPreMfa()
  @HttpCode(200)
  @Post('logout')
  async logout(
    @CurrentUser() user: AuthSessionContext,
    @Res({ passthrough: true }) res: Response
  ) {
    await this.auth.logout(user.sessionId);
    const cookieName = process.env.SESSION_COOKIE_NAME || 'zevora_sid';
    res.clearCookie(cookieName, { httpOnly: true, sameSite: 'lax', path: '/' });
    return { message: 'Signed out.' };
  }

  @AllowPreMfa()
  @HttpCode(200)
  @Post('logout-all')
  async logoutAll(
    @CurrentUser() user: AuthSessionContext,
    @Res({ passthrough: true }) res: Response
  ) {
    await this.auth.logoutAll(user);
    const cookieName = process.env.SESSION_COOKIE_NAME || 'zevora_sid';
    res.clearCookie(cookieName, { httpOnly: true, sameSite: 'lax', path: '/' });
    return { message: 'Signed out of all devices.' };
  }

  @Public()
  @SkipCsrf()
  @HttpCode(202)
  @Post('forgot-password')
  async forgot(
    @Body(new ZodValidationPipe(forgotSchema)) body: z.infer<typeof forgotSchema>,
    @Req() req: Request
  ) {
    return this.auth.forgotPassword(body.email, req.ip || 'unknown');
  }

  @Public()
  @SkipCsrf()
  @HttpCode(200)
  @Post('reset-password')
  async reset(@Body(new ZodValidationPipe(resetSchema)) body: z.infer<typeof resetSchema>) {
    return this.auth.resetPassword(body.token, body.newPassword);
  }
}
