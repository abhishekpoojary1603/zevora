export const FAQ_ITEMS = [
  {
    q: 'How long does it take to craft a personalised hamper?',
    a: 'Most hampers take 2–3 days to personalise, ribbon-wrap, and quality check. Resin art add-ons require an extra 24 hours for proper curing so they arrive crystal clear.',
  },
  {
    q: 'How does UPI QR payment verification work?',
    a: 'After scanning our official QR code and paying the exact order total, enter your 12-digit UPI Transaction ID (UTR) and optionally attach a screenshot. Our team verifies every payment manually before moving your order to "Payment Verified".',
  },
  {
    q: 'Can I hide the price from the person receiving the gift?',
    a: 'Yes! Simply toggle "Hide price from recipient" on the delivery details screen. We will never include a printed invoice or price tags inside the box.',
  },
  {
    q: 'What is inside the Mystery Box add-on?',
    a: 'That is our best-kept secret! Every sealed Mystery Box is hand-picked to match the mood of your chosen collection and includes extra keepsakes worth more than ₹199.',
  },
  {
    q: 'Can I cancel my order after placing it?',
    a: 'Orders can be cancelled before crafting begins ("Being Crafted" stage). Once our makers start engraving names or pouring resin art, cancellations are no longer possible.',
  },
  {
    q: 'Are the uploaded Resin Art photos stored safely?',
    a: 'In this frontend preview, uploaded photos stay strictly in your browser’s IndexedDB storage on this device and are never uploaded to any external server.',
  },
];

export const PLACEHOLDER_LEGAL_NOTICE =
  'Draft — Needs Legal Review. Replace placeholder officer/vendor contacts with your final approved legal text before public launch.';

export const PRIVACY_SECTIONS = [
  {
    title: '1. Data We Collect & Why (Data Minimisation)',
    body: 'We collect only what is needed to craft and deliver your hamper: account name, email, phone, encrypted delivery addresses, customisation text, and optional uploaded photos (Resin Art, payment proof, feedback). We do not collect date of birth, government ID documents, or advertising device trackers.',
  },
  {
    title: '2. Recipient Details & Price Privacy',
    body: 'Recipient names, phone numbers, and addresses are used strictly to fulfil delivery — never for marketing. Choosing "Hide price from recipient" removes prices from packing slips.',
  },
  {
    title: '3. Security & Indian Data Residency',
    body: 'Production hosting, PostgreSQL database, private S3-compatible object storage, backups, and logs are configured for an Indian region. Passwords use Argon2id; phones, addresses, UTRs, and 2FA secrets are encrypted with AES-256-GCM using keys stored outside the database. Sessions use HttpOnly, Secure, SameSite cookies with CSRF protection. Uploaded images are content-checked, malware-scanned, and re-encoded to strip EXIF/location data.',
  },
  {
    title: '4. Outside Service Providers (Sub-Processors — Placeholder List)',
    body: 'Replace before launch: (a) Cloud Hosting & Database Provider [India region], (b) Private Object Storage Provider [India region], (c) Transactional Email Provider [SMTP for verification, password reset & order updates]. No third-party ad trackers or analytics scripts run without consent.',
  },
  {
    title: '5. Retention Periods',
    body: 'Unused uploads are deleted after 24 hours. Order-linked photos are purged after the configured post-delivery period (default 45 days). Security and audit logs are retained for at least 1 year (default 400 days). Statutory anonymised order totals are kept as required by Indian accounting laws.',
  },
  {
    title: '6. Age Requirement (18+) & Your DPDP Rights',
    body: 'Zevora accounts are strictly for individuals aged 18 or over. Under India’s Digital Personal Data Protection Act 2023 (and Rules 2025), you may view, export, correct, withdraw optional marketing consent, delete/anonymise your account, or raise a complaint from /privacy-settings. Grievance Officer: privacy@zevora.example (placeholder).',
  },
];

export const TERMS_SECTIONS = [
  {
    title: '1. Customised Products',
    body: 'Please double-check spelling, initials, and selected colours before placing your order. Names are crafted exactly as entered on the live preview.',
  },
  {
    title: '2. Manual Payment Verification',
    body: 'Orders are never marked paid automatically. All UPI QR transactions remain in "Payment verification pending" until confirmed by the Zevora team against bank records.',
  },
  {
    title: '3. Pricing & Order Snapshots',
    body: 'All prices are shown in INR (₹). Future updates to hamper or product pricing do not alter orders that have already been placed.',
  },
  {
    title: '4. Availability & Substitutions',
    body: 'Seasonal blooms, ribbons, and Mystery Box contents may vary slightly while preserving the same aesthetic, quality, and value.',
  },
];

export const SHIPPING_REFUND_SECTIONS = [
  {
    title: '1. Crafting & Dispatch Timeline',
    body: 'Standard personalised hampers dispatch within 2–3 business days after payment verification. Orders with Resin Art add-ons take 3–4 business days due to curing time.',
  },
  {
    title: '2. Delivery Fees',
    body: 'Orders above ₹1,200 enjoy complimentary delivery in this preview. Standard shipping below that threshold is ₹79.',
  },
  {
    title: '3. Cancellation Window',
    body: 'You may cancel directly from My Orders any time before the order enters the "Being Crafted" stage.',
  },
  {
    title: '4. Damaged or Incorrect Items',
    body: 'If your hamper arrives damaged or with an engraving mistake, share an unboxing photo within 48 hours of delivery so we can arrange a swift replacement or refund.',
  },
];
