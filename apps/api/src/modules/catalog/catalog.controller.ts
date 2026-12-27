import { Controller, Get, Param } from '@nestjs/common';
import { Public } from '../auth/auth.decorators';
import { CatalogService } from './catalog.service';

@Public()
@Controller('catalog')
export class CatalogController {
  constructor(private readonly catalog: CatalogService) {}

  @Get('collections')
  getCollections() {
    return this.catalog.getCollections();
  }

  @Get('collections/:slug/hampers')
  getHampers(@Param('slug') slug: string) {
    return this.catalog.getHampersByCollectionSlug(slug);
  }

  @Get('collections/:slug/hampers/:tier')
  getHamperDetail(@Param('slug') slug: string, @Param('tier') tier: string) {
    return this.catalog.getHamperDetail(slug, tier);
  }

  @Get('payment-qr')
  getPaymentQr() {
    return this.catalog.getPaymentQrConfig();
  }
}
