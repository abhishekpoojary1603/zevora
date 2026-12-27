export interface PaymentVerificationRequest {
  orderId: string;
  amountPaise: number;
  utr: string;
  screenshotUploadId?: string;
}

export interface PaymentProviderResult {
  provider: string;
  requiresManualReview: boolean;
  externalRef?: string;
}

/**
 * PaymentProvider abstraction so a regulated payment gateway with signed webhooks
 * can drop in later without changing order or checkout services.
 */
export interface PaymentProvider {
  readonly code: string;
  initiateSubmission(req: PaymentVerificationRequest): Promise<PaymentProviderResult>;
}

export class StaticUpiQrProvider implements PaymentProvider {
  readonly code = 'STATIC_UPI_QR';

  async initiateSubmission(_req: PaymentVerificationRequest): Promise<PaymentProviderResult> {
    // Static QR NEVER auto-marks paid. Always awaits admin bank-account check.
    return {
      provider: this.code,
      requiresManualReview: true,
    };
  }
}
