import {
  BadRequestException,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import type { Request } from 'express';
import { UploadPurpose } from '@prisma/client';
import { UPLOAD_CONSTRAINTS } from '@zevora/shared';
import { CurrentUser, type AuthSessionContext } from '../auth/auth.decorators';
import { UploadsService } from './uploads.service';

@Controller('uploads')
export class UploadsController {
  constructor(private readonly uploads: UploadsService) {}

  /**
   * Accepts raw binary image body (application/octet-stream, image/jpeg, image/png, image/webp)
   * avoiding vulnerable multipart parsers (multer 1.x). Strictly enforces 5 MB cap while streaming.
   */
  @Post()
  async uploadRaw(
    @CurrentUser() auth: AuthSessionContext,
    @Query('purpose') purposeParam: string,
    @Req() req: Request
  ) {
    const purpose = (purposeParam || '').toUpperCase() as UploadPurpose;
    if (!['RESIN_ART', 'PAYMENT_SCREENSHOT', 'FEEDBACK_PHOTO', 'QR_CONFIG'].includes(purpose)) {
      throw new BadRequestException('Invalid upload purpose.');
    }

    const chunks: Buffer[] = [];
    let total = 0;
    await new Promise<void>((resolve, reject) => {
      req.on('data', (chunk: Buffer) => {
        total += chunk.length;
        if (total > UPLOAD_CONSTRAINTS.maxBytes) {
          req.destroy();
          reject(new BadRequestException('Image exceeds the 5 MB limit.'));
          return;
        }
        chunks.push(chunk);
      });
      req.on('end', () => resolve());
      req.on('error', (err) => reject(err));
    });

    return this.uploads.uploadImage({
      auth,
      purpose,
      rawBuffer: Buffer.concat(chunks),
    });
  }

  @Get(':id/url')
  getSignedUrl(@CurrentUser() auth: AuthSessionContext, @Param('id') id: string) {
    return this.uploads.getSignedDownloadUrl(auth, id);
  }

  @Delete(':id')
  remove(@CurrentUser() auth: AuthSessionContext, @Param('id') id: string) {
    return this.uploads.deleteOwnedUpload(auth, id);
  }
}
