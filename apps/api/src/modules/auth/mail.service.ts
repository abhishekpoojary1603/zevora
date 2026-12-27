import { Injectable } from '@nestjs/common';
import nodemailer from 'nodemailer';
import { logSecurityEvent } from '../../common/logger';

@Injectable()
export class MailService {
  private readonly transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST || '127.0.0.1',
    port: Number.parseInt(process.env.SMTP_PORT || '1025', 10),
    secure: process.env.SMTP_SECURE === 'true',
    auth: process.env.SMTP_USER
      ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS || '' }
      : undefined,
  });

  async sendVerificationEmail(to: string, token: string): Promise<void> {
    const base = process.env.PUBLIC_WEB_URL || 'http://localhost:5173';
    const link = `${base}/verify-email?token=${encodeURIComponent(token)}`;
    await this.safeSend(
      to,
      'Verify your Zevora email address',
      `Welcome to Zevora!\n\nPlease verify your email address using this single-use link (valid for 24 hours):\n${link}\n\nIf you did not sign up, ignore this email.`
    );
  }

  async sendPasswordResetEmail(to: string, token: string): Promise<void> {
    const base = process.env.PUBLIC_WEB_URL || 'http://localhost:5173';
    const link = `${base}/reset-password?token=${encodeURIComponent(token)}`;
    await this.safeSend(
      to,
      'Reset your Zevora password',
      `A password reset was requested for your Zevora account.\n\nUse this single-use link (valid for 30 minutes):\n${link}\n\nIf you did not request this, ignore this email.`
    );
  }

  private async safeSend(to: string, subject: string, text: string): Promise<void> {
    try {
      await this.transporter.sendMail({
        from: process.env.EMAIL_FROM || 'Zevora <no-reply@zevora.example>',
        to,
        subject,
        text,
      });
    } catch {
      logSecurityEvent('warn', 'email_send_failed', { subject });
    }
  }
}
