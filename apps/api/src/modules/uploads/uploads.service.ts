import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import * as net from 'node:net';
import sharp from 'sharp';
import {
  GetObjectCommand,
  PutObjectCommand,
  DeleteObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { UploadPurpose, UploadScanStatus, UserRole } from '@prisma/client';
import { UPLOAD_CONSTRAINTS } from '@zevora/shared';
import { PrismaService } from '../../common/prisma.service';
import { RedisService } from '../../common/redis.service';
import { AuditService } from '../../common/audit.service';
import { RETENTION_CONFIG } from '../../config/retention.config';
import type { AuthSessionContext } from '../auth/auth.decorators';

/** Strict magic-byte detection — NEVER trusts file extensions or client Content-Type. */
export function detectAllowedImageMime(buffer: Buffer): 'image/jpeg' | 'image/png' | 'image/webp' | null {
  if (buffer.length < 12) return null;
  // Reject SVG explicitly (contains XML/<svg)
  const head = buffer.subarray(0, 128).toString('utf8').toLowerCase();
  if (head.includes('<svg') || head.includes('<?xml')) return null;

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'image/png';
  }
  // WebP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }
  return null;
}

@Injectable()
export class UploadsService {
  private readonly s3: S3Client;
  private readonly bucket: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly audit: AuditService
  ) {
    this.bucket = process.env.S3_BUCKET || 'zevora-private-uploads';
    this.s3 = new S3Client({
      region: process.env.S3_REGION || 'ap-south-1',
      endpoint: process.env.S3_ENDPOINT || undefined,
      forcePathStyle: process.env.S3_FORCE_PATH_STYLE === 'true',
      credentials: {
        accessKeyId: process.env.S3_ACCESS_KEY_ID || '',
        secretAccessKey: process.env.S3_SECRET_ACCESS_KEY || '',
      },
    });
  }

  /** ClamAV TCP INSTREAM malware scan — fails closed when enabled and unreachable. */
  private async scanWithClamAV(buffer: Buffer): Promise<'CLEAN' | 'INFECTED'> {
    const enabled = process.env.CLAMAV_ENABLED !== 'false';
    if (!enabled) {
      if (process.env.NODE_ENV === 'production') {
        throw new ServiceUnavailableException('Malware scanning must be enabled in production.');
      }
      return 'CLEAN';
    }

    const host = process.env.CLAMAV_HOST || '127.0.0.1';
    const port = Number.parseInt(process.env.CLAMAV_PORT || '3310', 10);
    const timeoutMs = Number.parseInt(process.env.CLAMAV_TIMEOUT_MS || '8000', 10);

    return new Promise((resolve, reject) => {
      const socket = net.createConnection({ host, port });
      let response = '';
      socket.setTimeout(timeoutMs);

      socket.on('timeout', () => {
        socket.destroy();
        reject(new ServiceUnavailableException('Malware scanner timed out.'));
      });
      socket.on('error', () => {
        reject(new ServiceUnavailableException('Malware scanner unavailable. Upload rejected.'));
      });
      socket.on('connect', () => {
        socket.write('zINSTREAM\0');
        const chunkSize = 16 * 1024;
        for (let i = 0; i < buffer.length; i += chunkSize) {
          const chunk = buffer.subarray(i, Math.min(i + chunkSize, buffer.length));
          const lenBuf = Buffer.alloc(4);
          lenBuf.writeUInt32BE(chunk.length, 0);
          socket.write(lenBuf);
          socket.write(chunk);
        }
        socket.write(Buffer.alloc(4));
      });
      socket.on('data', (data) => {
        response += data.toString('utf8');
      });
      socket.on('end', () => {
        if (response.includes('FOUND')) resolve('INFECTED');
        else if (response.includes('OK')) resolve('CLEAN');
        else reject(new ServiceUnavailableException('Unexpected malware scan result.'));
      });
    });
  }

  async uploadImage(input: {
    auth: AuthSessionContext;
    purpose: UploadPurpose;
    rawBuffer: Buffer;
  }) {
    const rl = await this.redis.consumeRateLimit(`upload:${input.auth.userId}`, 20, 600);
    if (!rl.allowed) {
      throw new ForbiddenException('Too many uploads. Please wait a few minutes.');
    }

    if (input.purpose === UploadPurpose.QR_CONFIG && input.auth.role !== UserRole.ADMIN) {
      throw new ForbiddenException('Only admins may upload a payment QR image.');
    }

    if (!input.rawBuffer || input.rawBuffer.length === 0) {
      throw new BadRequestException('Empty file received.');
    }
    if (input.rawBuffer.length > UPLOAD_CONSTRAINTS.maxBytes) {
      throw new BadRequestException('Image exceeds the 5 MB size limit.');
    }

    // 1. Validate magic bytes (reject SVG, scripts, polyglots)
    const detectedMime = detectAllowedImageMime(input.rawBuffer);
    if (!detectedMime) {
      throw new BadRequestException('Only genuine JPEG, PNG, or WebP images are allowed (no SVG).');
    }

    // 2. Malware scan (fail closed)
    const scanResult = await this.scanWithClamAV(input.rawBuffer);
    if (scanResult === 'INFECTED') {
      await this.audit.record({
        actorId: input.auth.userId,
        actorRole: input.auth.role,
        action: 'upload.malware_blocked',
        resourceType: 'upload',
        ipHash: input.auth.ipHash,
      });
      throw new BadRequestException('Uploaded file failed security scanning.');
    }

    // 3. Re-encode through sharp to strip EXIF, GPS location & neutralise embedded payloads
    let cleanBuffer: Buffer;
    let outMime: 'image/jpeg' | 'image/png' | 'image/webp' = detectedMime;
    let ext = 'jpg';
    try {
      const pipeline = sharp(input.rawBuffer, { limitInputPixels: 25_000_000 }).rotate();
      if (detectedMime === 'image/png') {
        cleanBuffer = await pipeline.png({ compressionLevel: 8 }).toBuffer();
        ext = 'png';
      } else if (detectedMime === 'image/webp') {
        cleanBuffer = await pipeline.webp({ quality: 88 }).toBuffer();
        ext = 'webp';
      } else {
        cleanBuffer = await pipeline.jpeg({ quality: 88, mozjpeg: true }).toBuffer();
        outMime = 'image/jpeg';
        ext = 'jpg';
      }
    } catch {
      throw new BadRequestException('Unable to decode image safely.');
    }

    const sha256 = createHash('sha256').update(cleanBuffer).digest('hex');
    const storageKey = `${input.purpose.toLowerCase()}/${randomUUID()}.${ext}`;
    const expiresAt =
      input.purpose === UploadPurpose.QR_CONFIG
        ? null
        : new Date(Date.now() + RETENTION_CONFIG.unusedUploadHours * 3_600_000);

    // 4. Upload to PRIVATE S3-compatible bucket (random key, no public ACL)
    await this.s3.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: storageKey,
        Body: cleanBuffer,
        ContentType: outMime,
        CacheControl: 'private, no-store',
        Metadata: { 'x-zevora-purpose': input.purpose },
      })
    );

    const record = await this.prisma.upload.create({
      data: {
        ownerId: input.auth.userId,
        purpose: input.purpose,
        storageKey,
        mimeType: outMime,
        sizeBytes: cleanBuffer.length,
        sha256,
        scanStatus: UploadScanStatus.CLEAN,
        expiresAt,
      },
    });

    return {
      id: record.id,
      purpose: record.purpose,
      mimeType: record.mimeType,
      sizeBytes: record.sizeBytes,
      scanStatus: record.scanStatus,
    };
  }

  async getSignedDownloadUrl(auth: AuthSessionContext, uploadId: string) {
    const upload = await this.prisma.upload.findUnique({ where: { id: uploadId } });
    if (!upload || upload.deletedAt || upload.scanStatus !== UploadScanStatus.CLEAN) {
      throw new NotFoundException('File not found.');
    }

    // Strict ownership/role check (QR config is public display)
    const isOwner = upload.ownerId === auth.userId;
    const isAdmin = auth.role === UserRole.ADMIN;
    const isStaffOrderAsset =
      auth.role === UserRole.STAFF && upload.purpose === UploadPurpose.RESIN_ART && Boolean(upload.orderId);

    if (upload.purpose !== UploadPurpose.QR_CONFIG && !isOwner && !isAdmin && !isStaffOrderAsset) {
      throw new NotFoundException('File not found.');
    }

    const ttl = Number.parseInt(process.env.S3_SIGNED_URL_TTL_SECONDS || '180', 10);
    const url = await getSignedUrl(
      this.s3,
      new GetObjectCommand({ Bucket: this.bucket, Key: upload.storageKey }),
      { expiresIn: Math.min(300, Math.max(60, ttl)) }
    );

    return { url, expiresInSeconds: Math.min(300, Math.max(60, ttl)) };
  }

  async deleteOwnedUpload(auth: AuthSessionContext, uploadId: string) {
    const upload = await this.prisma.upload.findUnique({ where: { id: uploadId } });
    if (!upload || upload.deletedAt || (upload.ownerId !== auth.userId && auth.role !== UserRole.ADMIN)) {
      throw new NotFoundException('File not found.');
    }
    if (upload.orderId) {
      throw new BadRequestException('Cannot delete an upload attached to an active order.');
    }
    await this.s3.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: upload.storageKey })).catch(() => undefined);
    await this.prisma.upload.update({
      where: { id: upload.id },
      data: { deletedAt: new Date() },
    });
    return { message: 'Upload deleted.' };
  }
}
