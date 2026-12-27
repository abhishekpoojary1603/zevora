import { Injectable } from '@nestjs/common';
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from 'node:crypto';
import { PASSWORD_MIN_LENGTH } from '@zevora/shared';

const COMMON_BREACHED_PASSWORDS = new Set([
  'password123',
  'password1234',
  '1234567890',
  '12345678901',
  'qwerty12345',
  'iloveyou123',
  'admin12345',
  'letmein123',
  'welcome123',
  'india12345',
  'zevora1234',
  'zevora2026',
  'p@ssword123',
  'changeme123',
]);

@Injectable()
export class CryptoService {
  private readonly keys: Map<number, Buffer>;
  private readonly activeVersion: number;
  private readonly hmacSecret: Buffer;

  constructor() {
    const v1 = process.env.FIELD_ENCRYPTION_KEY_V1;
    if (!v1 || !/^[0-9a-fA-F]{64}$/.test(v1)) {
      throw new Error('FIELD_ENCRYPTION_KEY_V1 must be a 64-character hex string (32 bytes)');
    }
    this.keys = new Map([[1, Buffer.from(v1, 'hex')]]);
    this.activeVersion = Number.parseInt(process.env.ACTIVE_ENCRYPTION_KEY_VERSION || '1', 10);
    if (!this.keys.has(this.activeVersion)) {
      throw new Error(`Missing encryption key for ACTIVE_ENCRYPTION_KEY_VERSION=${this.activeVersion}`);
    }
    const hmac = process.env.HMAC_INDEX_SECRET;
    if (!hmac || hmac.length < 32) {
      throw new Error('HMAC_INDEX_SECRET must be at least 32 characters');
    }
    this.hmacSecret = Buffer.from(hmac, 'utf8');
  }

  /**
   * AES-256-GCM authenticated field-level encryption.
   * Format: v<version>:<iv_b64>:<tag_b64>:<ciphertext_b64>
   */
  encryptField(plaintext: string): string {
    const key = this.keys.get(this.activeVersion)!;
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', key, iv);
    const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return `v${this.activeVersion}:${iv.toString('base64')}:${tag.toString('base64')}:${ciphertext.toString('base64')}`;
  }

  decryptField(encoded: string): string {
    const parts = encoded.split(':');
    if (parts.length !== 4 || !parts[0].startsWith('v')) {
      throw new Error('Invalid encrypted field envelope');
    }
    const version = Number.parseInt(parts[0].slice(1), 10);
    const key = this.keys.get(version);
    if (!key) {
      throw new Error(`Unknown encryption key version: v${version}`);
    }
    const iv = Buffer.from(parts[1], 'base64');
    const tag = Buffer.from(parts[2], 'base64');
    const ciphertext = Buffer.from(parts[3], 'base64');
    const decipher = createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
  }

  /** Keyed HMAC-SHA256 blind index for exact-match lookups (UTR uniqueness, IP hash). */
  hmacIndex(value: string): string {
    return createHmac('sha256', this.hmacSecret).update(value.trim().toUpperCase()).digest('hex');
  }

  /** Unkeyed SHA-256 for high-entropy random tokens (sessions, email/reset tokens). */
  hashToken(rawToken: string): string {
    return createHash('sha256').update(rawToken).digest('hex');
  }

  generateOpaqueToken(bytes = 32): string {
    return randomBytes(bytes).toString('base64url');
  }

  safeEqual(a: string, b: string): boolean {
    const ba = Buffer.from(a, 'utf8');
    const bb = Buffer.from(b, 'utf8');
    if (ba.length !== bb.length) return false;
    return timingSafeEqual(ba, bb);
  }

  maskPhone(phone: string): string {
    const digits = phone.replace(/\D/g, '');
    if (digits.length < 4) return '****';
    return `****${digits.slice(-4)}`;
  }

  maskUtr(utr: string): string {
    const clean = utr.trim().toUpperCase();
    return clean.length <= 4 ? '****' : `****${clean.slice(-4)}`;
  }

  validatePasswordStrength(password: string, email?: string): string | null {
    if (password.length < PASSWORD_MIN_LENGTH) {
      return `Password must be at least ${PASSWORD_MIN_LENGTH} characters long.`;
    }
    const lower = password.toLowerCase();
    if (COMMON_BREACHED_PASSWORDS.has(lower)) {
      return 'This password is too common or has appeared in known breaches. Choose a stronger one.';
    }
    if (email && lower.includes(email.split('@')[0].toLowerCase()) && email.split('@')[0].length >= 4) {
      return 'Password must not contain your email username.';
    }
    const hasLetter = /[a-zA-Z]/.test(password);
    const hasDigitOrSymbol = /[\d\W]/.test(password);
    if (!hasLetter || !hasDigitOrSymbol) {
      return 'Password must include letters and at least one number or symbol.';
    }
    return null;
  }
}
