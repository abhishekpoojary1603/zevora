import { randomBytes } from 'node:crypto';
import {
  AddOnCode,
  ALLOWED_ORDER_TRANSITIONS,
  CANCELLABLE_ORDER_STATUSES,
  CATALOG_SEED,
  CollectionSlug,
  HamperTier,
  OrderStatus,
  UPLOAD_CONSTRAINTS,
  formatPaiseINR,
  rupeesToPaise,
} from '@zevora/shared';
import { CryptoService } from '../src/common/crypto.service';
import { redactSensitive } from '../src/common/logger';
import { detectAllowedImageMime } from '../src/modules/uploads/uploads.service';

describe('Zevora Security & Business Rules Unit Suite', () => {
  let crypto: CryptoService;

  beforeAll(() => {
    process.env.FIELD_ENCRYPTION_KEY_V1 = randomBytes(32).toString('hex');
    process.env.ACTIVE_ENCRYPTION_KEY_VERSION = '1';
    process.env.HMAC_INDEX_SECRET = randomBytes(32).toString('hex');
    crypto = new CryptoService();
  });

  describe('Field-level encryption & blind indexing', () => {
    it('encrypts and decrypts sensitive PII with versioned AES-256-GCM', () => {
      const secretPhone = '+91 98201 44512';
      const encrypted = crypto.encryptField(secretPhone);
      expect(encrypted).toMatch(/^v1:/);
      expect(encrypted).not.toContain('98201');
      expect(crypto.decryptField(encrypted)).toBe(secretPhone);
    });

    it('detects tampered ciphertext (authenticated encryption)', () => {
      const enc = crypto.encryptField('14 Rose Villa, Bandra West');
      const parts = enc.split(':');
      parts[3] = Buffer.from('tampered-data').toString('base64');
      expect(() => crypto.decryptField(parts.join(':'))).toThrow();
    });

    it('produces deterministic normalized HMAC blind index for UTR uniqueness', () => {
      const h1 = crypto.hmacIndex('636120994411');
      const h2 = crypto.hmacIndex('  636120994411 ');
      expect(h1).toBe(h2);
      expect(h1).not.toContain('636120994411');
    });

    it('rejects weak, short, email-containing, and common passwords', () => {
      expect(crypto.validatePasswordStrength('short1!')).toContain('at least 10');
      expect(crypto.validatePasswordStrength('password123')).toContain('common');
      expect(crypto.validatePasswordStrength('alllettersonly')).toContain('number or symbol');
      expect(crypto.validatePasswordStrength('ananya_12345', 'ananya@example.com')).toContain('email');
      expect(crypto.validatePasswordStrength('RosePetal#2026!', 'user@example.com')).toBeNull();
    });
  });

  describe('Log PII redaction', () => {
    it('strips passwords, tokens, TOTP codes, full phones, addresses, and UTRs', () => {
      const clean = redactSensitive({
        password: 'SampleTestPassword1!',
        token: 'abc-sample-token',
        totpCode: '123456',
        phone: '+91 98201 44512',
        line1: '14 Rose Villa',
        utr: '636120994411',
        safeField: 'order_created',
      }) as Record<string, unknown>;

      expect(clean.password).toBe('[REDACTED]');
      expect(clean.token).toBe('[REDACTED]');
      expect(clean.totpCode).toBe('[REDACTED]');
      expect(clean.phone).toBe('[REDACTED]');
      expect(clean.line1).toBe('[REDACTED]');
      expect(clean.utr).toBe('[REDACTED]');
      expect(clean.safeField).toBe('order_created');
    });
  });

  describe('Upload magic-byte verification', () => {
    it('blocks SVG, XML, plain text, and empty buffers', () => {
      const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"></svg>');
      const xml = Buffer.from('<?xml version="1.0"?><doc>nope</doc>');
      const fakeText = Buffer.from('plain text masquerading as an image upload');
      expect(detectAllowedImageMime(svg)).toBeNull();
      expect(detectAllowedImageMime(xml)).toBeNull();
      expect(detectAllowedImageMime(fakeText)).toBeNull();
      expect(detectAllowedImageMime(Buffer.alloc(0))).toBeNull();
    });

    it('accepts genuine JPEG, PNG, and WebP magic headers', () => {
      const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]);
      const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
      const webp = Buffer.from('RIFF\x00\x00\x00\x00WEBP');
      expect(detectAllowedImageMime(jpeg)).toBe('image/jpeg');
      expect(detectAllowedImageMime(png)).toBe('image/png');
      expect(detectAllowedImageMime(webp)).toBe('image/webp');
      expect(UPLOAD_CONSTRAINTS.maxBytes).toBe(5 * 1024 * 1024);
    });
  });

  describe('Order state machine & cancellation rules', () => {
    it('blocks invalid status jumps and blocks cancel after BEING_CRAFTED', () => {
      expect(ALLOWED_ORDER_TRANSITIONS[OrderStatus.PENDING_PAYMENT]).not.toContain(OrderStatus.DELIVERED);
      expect(ALLOWED_ORDER_TRANSITIONS[OrderStatus.BEING_CRAFTED]).not.toContain(OrderStatus.CANCELLED);
      expect(ALLOWED_ORDER_TRANSITIONS[OrderStatus.DELIVERED]).toEqual([]);
      expect(CANCELLABLE_ORDER_STATUSES).toContain(OrderStatus.VERIFICATION_PENDING);
      expect(CANCELLABLE_ORDER_STATUSES).not.toContain(OrderStatus.BEING_CRAFTED);
      expect(CANCELLABLE_ORDER_STATUSES).not.toContain(OrderStatus.SHIPPED);
    });
  });

  describe('Canonical pricing (integer paise) & add-on eligibility', () => {
    it('stores exact hamper and add-on prices in integer paise', () => {
      const priceOf = (slug: CollectionSlug, tier: HamperTier) =>
        CATALOG_SEED.hampers.find((h) => h.collectionSlug === slug && h.tier === tier)?.pricePaise;

      expect(priceOf(CollectionSlug.GENTLEMANS_AFFAIR, HamperTier.MIN)).toBe(100000);
      expect(priceOf(CollectionSlug.GENTLEMANS_AFFAIR, HamperTier.PREMIUM)).toBe(150000);
      expect(priceOf(CollectionSlug.GENTLEMANS_AFFAIR, HamperTier.LUXURY)).toBe(200000);

      expect(priceOf(CollectionSlug.GIRLS_SELF_LOVE, HamperTier.MIN)).toBe(60000);
      expect(priceOf(CollectionSlug.GIRLS_SELF_LOVE, HamperTier.PREMIUM)).toBe(80000);
      expect(priceOf(CollectionSlug.GIRLS_SELF_LOVE, HamperTier.LUXURY)).toBe(100000);

      expect(priceOf(CollectionSlug.A_ROSE_AND_PETALS, HamperTier.MIN)).toBe(60000);
      expect(priceOf(CollectionSlug.A_ROSE_AND_PETALS, HamperTier.PREMIUM)).toBe(80000);
      expect(priceOf(CollectionSlug.A_ROSE_AND_PETALS, HamperTier.LUXURY)).toBe(100000);

      expect(priceOf(CollectionSlug.DAISY_TREATMENT, HamperTier.MIN)).toBe(40000);
      expect(priceOf(CollectionSlug.DAISY_TREATMENT, HamperTier.PREMIUM)).toBe(60000);
      expect(priceOf(CollectionSlug.DAISY_TREATMENT, HamperTier.LUXURY)).toBe(80000);

      expect(rupeesToPaise(250)).toBe(25000);
      expect(formatPaiseINR(19900)).toContain('199');
    });

    it('enforces exact add-on eligibility rules across collections', () => {
      const resin = CATALOG_SEED.addons.find((a) => a.code === AddOnCode.RESIN_ART)!;
      const mystery = CATALOG_SEED.addons.find((a) => a.code === AddOnCode.MYSTERY_BOX)!;
      const doll = CATALOG_SEED.addons.find((a) => a.code === AddOnCode.DOLL)!;

      expect(resin.applicableCollections).toHaveLength(4);
      expect(mystery.applicableCollections).not.toContain(CollectionSlug.GENTLEMANS_AFFAIR);
      expect(mystery.applicableCollections).toHaveLength(3);
      expect(doll.applicableCollections).toEqual([CollectionSlug.DAISY_TREATMENT]);
    });
  });
});
