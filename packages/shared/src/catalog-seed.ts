import { AddOnCode, CollectionSlug, HamperTier } from './index';

export interface ColorSeed {
  name: string;
  hex: string;
}

export interface CollectionSeed {
  slug: CollectionSlug;
  name: string;
  tagline: string;
  description: string;
  imagePath: string;
  floatDelay: number;
  floatDuration: number;
  moodConfig: Record<string, string>;
}

export interface HamperSeed {
  collectionSlug: CollectionSlug;
  tier: HamperTier;
  name: string;
  subtitle: string;
  pricePaise: number;
  productCount: number;
  badge?: string;
  highlights: string[];
}

export interface ProductSeed {
  slug: string;
  collectionSlug: CollectionSlug;
  introducedInTier: HamperTier;
  name: string;
  category: string;
  description: string;
  refPricePaise: number;
  imagePath: string;
  initialStock: number;
  lowStockThreshold: number;
  allowName: boolean;
  nameMaxLength: number;
  allowNote: boolean;
  noteMaxLength: number;
  colorOptions: ColorSeed[];
  previewArea: 'center' | 'bottom' | 'corner' | 'badge';
}

export interface AddOnSeed {
  code: AddOnCode;
  name: string;
  tagline: string;
  description: string;
  pricePaise: number;
  sortOrder: number;
  imagePath?: string;
  applicableCollections: CollectionSlug[];
  allowName?: boolean;
  nameMaxLength?: number;
  allowUpload?: boolean;
  allowedVariants?: { id: string; name: string; description: string }[];
  allowedColors?: ColorSeed[];
  allowedCharacters?: { id: string; name: string; trait: string; accent: string }[];
}

/**
 * Exact canonical Zevora catalogue — prices stored strictly as INTEGER PAISE.
 * Mirrors apps/web/src/data/catalog.ts without altering any price, name, or tagline.
 */
export const CATALOG_SEED: {
  collections: CollectionSeed[];
  hampers: HamperSeed[];
  products: ProductSeed[];
  addons: AddOnSeed[];
} = {
  collections: [
    {
      slug: CollectionSlug.GENTLEMANS_AFFAIR,
      name: "Gentleman's Affair",
      tagline: 'For the man whose presence speaks more than words',
      description:
        'Refined everyday keepsakes wrapped in midnight navy velvet and brushed antique gold ribbon.',
      imagePath: '/assets/collections/gentlemans-affair.jpg',
      floatDelay: 0,
      floatDuration: 5.4,
      moodConfig: {
        primary: '#0E1B33',
        secondary: '#1B2D4E',
        accent: '#C9A45C',
        textOnCard: '#FFF8F1',
        subtextOnCard: '#E7D8B8',
        particleType: 'gold-dust',
      },
    },
    {
      slug: CollectionSlug.GIRLS_SELF_LOVE,
      name: "Girls' Self Love",
      tagline: 'She deserves something special',
      description:
        'Soft rose, warm peach, and comforting self-care treasures crafted to feel like a warm hug.',
      imagePath: '/assets/collections/girls-self-love.jpg',
      floatDelay: 0.7,
      floatDuration: 6.1,
      moodConfig: {
        primary: '#C84B65',
        secondary: '#F3B4A4',
        accent: '#E88B9D',
        textOnCard: '#3E1520',
        subtextOnCard: '#6F3542',
        particleType: 'hearts',
      },
    },
    {
      slug: CollectionSlug.A_ROSE_AND_PETALS,
      name: 'A Rose and Petals',
      tagline: 'This gift speaks without words',
      description:
        'Timeless crimson romance, preserved blooms, and heartfelt keepsakes drenched in blush warmth.',
      imagePath: '/assets/collections/a-rose-and-petals.jpg',
      floatDelay: 1.3,
      floatDuration: 5.7,
      moodConfig: {
        primary: '#7D1528',
        secondary: '#B32D47',
        accent: '#F5CBD3',
        textOnCard: '#FFF8F5',
        subtextOnCard: '#FADBE1',
        particleType: 'petals',
      },
    },
    {
      slug: CollectionSlug.DAISY_TREATMENT,
      name: 'Daisy Treatment',
      tagline: 'Because every girl deserves her fairy tale',
      description:
        'Butter yellow sunlight, soft lavender dreams, and delicate daisies made for whimsical hearts.',
      imagePath: '/assets/collections/daisy-treatment.jpg',
      floatDelay: 0.4,
      floatDuration: 6.4,
      moodConfig: {
        primary: '#6D5499',
        secondary: '#F5DE8A',
        accent: '#FFFFFF',
        textOnCard: '#3A2857',
        subtextOnCard: '#5D4880',
        particleType: 'daisies',
      },
    },
  ],

  hampers: [
    // Gentleman's Affair: ₹1000 / ₹1500 / ₹2000
    {
      collectionSlug: CollectionSlug.GENTLEMANS_AFFAIR,
      tier: HamperTier.MIN,
      name: 'Min',
      subtitle: '4 signature essentials',
      pricePaise: 100000,
      productCount: 4,
      highlights: ['Customisable keychain, wallet, pen & mug', 'Midnight navy ribbon wrapping', 'Printed gift note'],
    },
    {
      collectionSlug: CollectionSlug.GENTLEMANS_AFFAIR,
      tier: HamperTier.PREMIUM,
      name: 'Premium',
      subtitle: '5 curated keepsakes',
      pricePaise: 150000,
      productCount: 5,
      badge: 'Most Loved',
      highlights: ['Includes everything in Min', 'Adds a classic timepiece watch', 'Wax-sealed envelope card'],
    },
    {
      collectionSlug: CollectionSlug.GENTLEMANS_AFFAIR,
      tier: HamperTier.LUXURY,
      name: 'Luxury',
      subtitle: '6 grand statement gifts',
      pricePaise: 200000,
      productCount: 6,
      badge: 'Grand Gesture',
      highlights: ['Includes everything in Premium', 'Adds an artisanal eau de parfum', 'Velvet keepsake presentation box'],
    },

    // Girls' Self Love: ₹600 / ₹800 / ₹1000
    {
      collectionSlug: CollectionSlug.GIRLS_SELF_LOVE,
      tier: HamperTier.MIN,
      name: 'Min',
      subtitle: '4 cozy self-care pieces',
      pricePaise: 60000,
      productCount: 4,
      highlights: ['Bracelet, purse, scented candle & keychain', 'Peach tissue & satin bow', 'Personalised note card'],
    },
    {
      collectionSlug: CollectionSlug.GIRLS_SELF_LOVE,
      tier: HamperTier.PREMIUM,
      name: 'Premium',
      subtitle: '5 pampering treasures',
      pricePaise: 80000,
      productCount: 5,
      badge: 'Most Loved',
      highlights: ['Includes everything in Min', 'Adds a custom ceramic mug', 'Rose-gold ribbon detailing'],
    },
    {
      collectionSlug: CollectionSlug.GIRLS_SELF_LOVE,
      tier: HamperTier.LUXURY,
      name: 'Luxury',
      subtitle: '6 dreamy indulgence items',
      pricePaise: 100000,
      productCount: 6,
      badge: 'Complete Ritual',
      highlights: ['Includes everything in Premium', 'Adds a gentle skincare kit', 'Hardcover blush keepsake box'],
    },

    // A Rose and Petals: ₹600 / ₹800 / ₹1000
    {
      collectionSlug: CollectionSlug.A_ROSE_AND_PETALS,
      tier: HamperTier.MIN,
      name: 'Min',
      subtitle: '4 romantic keepsakes',
      pricePaise: 60000,
      productCount: 4,
      highlights: ['Preserved rose, greeting card, keychain & bracelet', 'Scattered blush petals inside', 'Crimson satin ribbon'],
    },
    {
      collectionSlug: CollectionSlug.A_ROSE_AND_PETALS,
      tier: HamperTier.PREMIUM,
      name: 'Premium',
      subtitle: '5 heartfelt treasures',
      pricePaise: 80000,
      productCount: 5,
      badge: 'Most Loved',
      highlights: ['Includes everything in Min', 'Adds a rose-scented candle', 'Gold-foil love letter sleeve'],
    },
    {
      collectionSlug: CollectionSlug.A_ROSE_AND_PETALS,
      tier: HamperTier.LUXURY,
      name: 'Luxury',
      subtitle: '6 unforgettable keepsakes',
      pricePaise: 100000,
      productCount: 6,
      badge: 'Forever Classic',
      highlights: ['Includes everything in Premium', 'Adds a delicate keepsake pendant', 'Velvet-lined crimson gift box'],
    },

    // Daisy Treatment: ₹400 / ₹600 / ₹800
    {
      collectionSlug: CollectionSlug.DAISY_TREATMENT,
      tier: HamperTier.MIN,
      name: 'Min',
      subtitle: '4 whimsical favourites',
      pricePaise: 40000,
      productCount: 4,
      highlights: ['Hair clips, keychain, bracelet & pouch', 'Butter yellow & lavender tissue', 'Fairy-tale gift tag'],
    },
    {
      collectionSlug: CollectionSlug.DAISY_TREATMENT,
      tier: HamperTier.PREMIUM,
      name: 'Premium',
      subtitle: '5 charming delights',
      pricePaise: 60000,
      productCount: 5,
      badge: 'Most Loved',
      highlights: ['Includes everything in Min', 'Adds a pastel daisy purse', 'Sheer organza ribbon tie'],
    },
    {
      collectionSlug: CollectionSlug.DAISY_TREATMENT,
      tier: HamperTier.LUXURY,
      name: 'Luxury',
      subtitle: '6 enchanting keepsakes',
      pricePaise: 80000,
      productCount: 6,
      badge: 'Fairy Tale Box',
      highlights: ['Includes everything in Premium', 'Adds a warm glow night lamp', 'Lavender-scented keepsake box'],
    },
  ],

  products: [
    // Gentleman's Affair (6)
    {
      slug: 'ga-keychain',
      collectionSlug: CollectionSlug.GENTLEMANS_AFFAIR,
      introducedInTier: HamperTier.MIN,
      name: 'Keychain',
      category: 'Accessories',
      description: 'Brushed metal and faux-leather engraved keychain crafted for everyday poise.',
      refPricePaise: 19900,
      imagePath: '/assets/products/ga-keychain.jpg',
      initialStock: 28,
      lowStockThreshold: 6,
      allowName: true,
      nameMaxLength: 10,
      allowNote: true,
      noteMaxLength: 60,
      colorOptions: [
        { name: 'Midnight Navy', hex: '#142442' },
        { name: 'Espresso Brown', hex: '#4A2C20' },
        { name: 'Charcoal Black', hex: '#232326' },
      ],
      previewArea: 'center',
    },
    {
      slug: 'ga-wallet',
      collectionSlug: CollectionSlug.GENTLEMANS_AFFAIR,
      introducedInTier: HamperTier.MIN,
      name: 'Wallet',
      category: 'Everyday Carry',
      description: 'Slim bifold matte leatherette wallet with a bespoke gold-foil name strip.',
      refPricePaise: 34900,
      imagePath: '/assets/products/ga-wallet.jpg',
      initialStock: 19,
      lowStockThreshold: 5,
      allowName: true,
      nameMaxLength: 12,
      allowNote: true,
      noteMaxLength: 60,
      colorOptions: [
        { name: 'Tan Cognac', hex: '#8F5A32' },
        { name: 'Classic Black', hex: '#1E1E21' },
        { name: 'Deep Navy', hex: '#132542' },
      ],
      previewArea: 'bottom',
    },
    {
      slug: 'ga-pen',
      collectionSlug: CollectionSlug.GENTLEMANS_AFFAIR,
      introducedInTier: HamperTier.MIN,
      name: 'Pen',
      category: 'Stationery',
      description: 'Weighted metallic ballpoint pen with antique gold trim and fine laser engraving.',
      refPricePaise: 17900,
      imagePath: '/assets/products/ga-pen.svg',
      initialStock: 34,
      lowStockThreshold: 8,
      allowName: true,
      nameMaxLength: 14,
      allowNote: true,
      noteMaxLength: 60,
      colorOptions: [
        { name: 'Obsidian Gold', hex: '#1F1F24' },
        { name: 'Royal Navy', hex: '#182C4F' },
        { name: 'Champagne', hex: '#C9A45C' },
      ],
      previewArea: 'center',
    },
    {
      slug: 'ga-mug',
      collectionSlug: CollectionSlug.GENTLEMANS_AFFAIR,
      introducedInTier: HamperTier.MIN,
      name: 'Mug',
      category: 'Lifestyle',
      description: 'Matte stoneware coffee mug with refined metallic lettering for slow mornings.',
      refPricePaise: 27900,
      imagePath: '/assets/products/ga-mug.jpg',
      initialStock: 22,
      lowStockThreshold: 5,
      allowName: true,
      nameMaxLength: 14,
      allowNote: true,
      noteMaxLength: 60,
      colorOptions: [
        { name: 'Matte Navy', hex: '#142442' },
        { name: 'Slate Black', hex: '#282B30' },
        { name: 'Warm Cream', hex: '#EFE6D8' },
      ],
      previewArea: 'center',
    },
    {
      slug: 'ga-watch',
      collectionSlug: CollectionSlug.GENTLEMANS_AFFAIR,
      introducedInTier: HamperTier.PREMIUM,
      name: 'Watch',
      category: 'Timepieces',
      description: 'Minimalist analog dress watch with a satin sunburst dial and engraved backplate.',
      refPricePaise: 49900,
      imagePath: '/assets/products/ga-watch.svg',
      initialStock: 4,
      lowStockThreshold: 5,
      allowName: true,
      nameMaxLength: 12,
      allowNote: true,
      noteMaxLength: 60,
      colorOptions: [
        { name: 'Midnight Gold', hex: '#12213B' },
        { name: 'Walnut Bronze', hex: '#5C3B28' },
        { name: 'Onyx Silver', hex: '#26282E' },
      ],
      previewArea: 'badge',
    },
    {
      slug: 'ga-perfume',
      collectionSlug: CollectionSlug.GENTLEMANS_AFFAIR,
      introducedInTier: HamperTier.LUXURY,
      name: 'Perfume',
      category: 'Fragrance',
      description: 'Small-batch amber, cedarwood, and bergamot eau de parfum with custom label.',
      refPricePaise: 54900,
      imagePath: '/assets/products/ga-perfume.svg',
      initialStock: 11,
      lowStockThreshold: 4,
      allowName: true,
      nameMaxLength: 14,
      allowNote: true,
      noteMaxLength: 60,
      colorOptions: [
        { name: 'Smoked Amber', hex: '#7A4A23' },
        { name: 'Noir Reserve', hex: '#1D1D22' },
      ],
      previewArea: 'center',
    },

    // Girls' Self Love (6)
    {
      slug: 'gs-bracelet',
      collectionSlug: CollectionSlug.GIRLS_SELF_LOVE,
      introducedInTier: HamperTier.MIN,
      name: 'Bracelet',
      category: 'Jewellery',
      description: 'Dainty rose-gold charm bracelet with an engraved keepsake disc.',
      refPricePaise: 16900,
      imagePath: '/assets/products/gs-bracelet.jpg',
      initialStock: 25,
      lowStockThreshold: 6,
      allowName: true,
      nameMaxLength: 10,
      allowNote: true,
      noteMaxLength: 60,
      colorOptions: [
        { name: 'Rose Gold', hex: '#D99992' },
        { name: 'Warm Gold', hex: '#C9A45C' },
        { name: 'Soft Pearl', hex: '#F3ECE7' },
      ],
      previewArea: 'badge',
    },
    {
      slug: 'gs-purse',
      collectionSlug: CollectionSlug.GIRLS_SELF_LOVE,
      introducedInTier: HamperTier.MIN,
      name: 'Purse',
      category: 'Accessories',
      description: 'Soft quilted mini clutch purse finished with a delicate gold zipper pull.',
      refPricePaise: 21900,
      imagePath: '/assets/products/gs-purse.jpg',
      initialStock: 14,
      lowStockThreshold: 5,
      allowName: true,
      nameMaxLength: 10,
      allowNote: true,
      noteMaxLength: 60,
      colorOptions: [
        { name: 'Blush Rose', hex: '#E3A4AF' },
        { name: 'Soft Peach', hex: '#F2C0A9' },
        { name: 'Ivory Cream', hex: '#F6EEE6' },
      ],
      previewArea: 'bottom',
    },
    {
      slug: 'gs-candle',
      collectionSlug: CollectionSlug.GIRLS_SELF_LOVE,
      introducedInTier: HamperTier.MIN,
      name: 'Scented Candle',
      category: 'Self-Care',
      description: 'Hand-poured vanilla peony soy candle in a frosted glass jar with custom label.',
      refPricePaise: 18900,
      imagePath: '/assets/products/gs-candle.jpg',
      initialStock: 30,
      lowStockThreshold: 6,
      allowName: true,
      nameMaxLength: 16,
      allowNote: true,
      noteMaxLength: 60,
      colorOptions: [
        { name: 'Peony Pink', hex: '#E7B0BA' },
        { name: 'Peach Blossom', hex: '#F4C7B0' },
        { name: 'Vanilla Cream', hex: '#F6ECDF' },
      ],
      previewArea: 'center',
    },
    {
      slug: 'gs-keychain',
      collectionSlug: CollectionSlug.GIRLS_SELF_LOVE,
      introducedInTier: HamperTier.MIN,
      name: 'Keychain',
      category: 'Accessories',
      description: 'Tassel charm keychain with translucent pastel acrylic initial tag.',
      refPricePaise: 11900,
      imagePath: '/assets/products/gs-keychain.jpg',
      initialStock: 36,
      lowStockThreshold: 8,
      allowName: true,
      nameMaxLength: 10,
      allowNote: true,
      noteMaxLength: 60,
      colorOptions: [
        { name: 'Dusty Rose', hex: '#D48A98' },
        { name: 'Apricot', hex: '#EAB69F' },
        { name: 'Champagne', hex: '#D6BC8B' },
      ],
      previewArea: 'center',
    },
    {
      slug: 'gs-mug',
      collectionSlug: CollectionSlug.GIRLS_SELF_LOVE,
      introducedInTier: HamperTier.PREMIUM,
      name: 'Mug',
      category: 'Lifestyle',
      description: 'Speckled blush ceramic tea mug with custom calligraphy printed cleanly on the side.',
      refPricePaise: 22900,
      imagePath: '/assets/products/gs-mug.jpg',
      initialStock: 17,
      lowStockThreshold: 5,
      allowName: true,
      nameMaxLength: 14,
      allowNote: true,
      noteMaxLength: 60,
      colorOptions: [
        { name: 'Blush Ceramic', hex: '#F1CCD2' },
        { name: 'Warm Peach', hex: '#F7D4C1' },
        { name: 'Milk White', hex: '#F8F4F0' },
      ],
      previewArea: 'center',
    },
    {
      slug: 'gs-skincare',
      collectionSlug: CollectionSlug.GIRLS_SELF_LOVE,
      introducedInTier: HamperTier.LUXURY,
      name: 'Skincare Kit',
      category: 'Self-Care',
      description: 'Gentle travel ritual featuring lip balm, rosewater mist, and silky hand cream.',
      refPricePaise: 34900,
      imagePath: '/assets/products/gs-skincare.jpg',
      initialStock: 3,
      lowStockThreshold: 5,
      allowName: true,
      nameMaxLength: 14,
      allowNote: true,
      noteMaxLength: 60,
      colorOptions: [
        { name: 'Rose Dew', hex: '#E9AEB9' },
        { name: 'Honey Peach', hex: '#F4C5AA' },
      ],
      previewArea: 'bottom',
    },

    // A Rose and Petals (6)
    {
      slug: 'rp-rose',
      collectionSlug: CollectionSlug.A_ROSE_AND_PETALS,
      introducedInTier: HamperTier.MIN,
      name: 'Preserved Rose',
      category: 'Botanicals',
      description: 'Real preserved velvet rose nestled under a crystal-clear keepsake bell jar.',
      refPricePaise: 24900,
      imagePath: '/assets/products/rp-rose.svg',
      initialStock: 15,
      lowStockThreshold: 5,
      allowName: true,
      nameMaxLength: 14,
      allowNote: true,
      noteMaxLength: 60,
      colorOptions: [
        { name: 'Deep Crimson', hex: '#8E162B' },
        { name: 'Blush Pink', hex: '#E9A7B4' },
        { name: 'Ivory White', hex: '#F6EFE9' },
      ],
      previewArea: 'bottom',
    },
    {
      slug: 'rp-card',
      collectionSlug: CollectionSlug.A_ROSE_AND_PETALS,
      introducedInTier: HamperTier.MIN,
      name: 'Greeting Card',
      category: 'Paper Goods',
      description: 'Cotton-textured folded keepsake card adorned with a crimson ribbon seal.',
      refPricePaise: 9900,
      imagePath: '/assets/products/rp-card.svg',
      initialStock: 48,
      lowStockThreshold: 10,
      allowName: true,
      nameMaxLength: 18,
      allowNote: true,
      noteMaxLength: 80,
      colorOptions: [
        { name: 'Crimson Seal', hex: '#7F1527' },
        { name: 'Blush Ribbon', hex: '#E6A6B2' },
        { name: 'Gold Foil', hex: '#C9A45C' },
      ],
      previewArea: 'center',
    },
    {
      slug: 'rp-keychain',
      collectionSlug: CollectionSlug.A_ROSE_AND_PETALS,
      introducedInTier: HamperTier.MIN,
      name: 'Keychain',
      category: 'Accessories',
      description: 'Clear botanical heart keychain encapsulating real dried rose petals and gold leaf.',
      refPricePaise: 12900,
      imagePath: '/assets/products/rp-keychain.svg',
      initialStock: 27,
      lowStockThreshold: 6,
      allowName: true,
      nameMaxLength: 10,
      allowNote: true,
      noteMaxLength: 60,
      colorOptions: [
        { name: 'Ruby Petal', hex: '#9D1D34' },
        { name: 'Blush Petal', hex: '#E8A5B3' },
        { name: 'Gold Flake', hex: '#C9A45C' },
      ],
      previewArea: 'center',
    },
    {
      slug: 'rp-bracelet',
      collectionSlug: CollectionSlug.A_ROSE_AND_PETALS,
      introducedInTier: HamperTier.MIN,
      name: 'Bracelet',
      category: 'Jewellery',
      description: 'Fine chain bracelet with an enamelled tiny rosebud charm and initial tag.',
      refPricePaise: 17900,
      imagePath: '/assets/products/rp-bracelet.svg',
      initialStock: 20,
      lowStockThreshold: 5,
      allowName: true,
      nameMaxLength: 10,
      allowNote: true,
      noteMaxLength: 60,
      colorOptions: [
        { name: 'Gold Crimson', hex: '#C9A45C' },
        { name: 'Rose Blush', hex: '#D9999B' },
        { name: 'Silver Mist', hex: '#CFCFD4' },
      ],
      previewArea: 'badge',
    },
    {
      slug: 'rp-candle',
      collectionSlug: CollectionSlug.A_ROSE_AND_PETALS,
      introducedInTier: HamperTier.PREMIUM,
      name: 'Scented Candle',
      category: 'Self-Care',
      description: 'Velvet damask rose and sandalwood candle topped with dried rose petals.',
      refPricePaise: 23900,
      imagePath: '/assets/products/rp-candle.svg',
      initialStock: 13,
      lowStockThreshold: 4,
      allowName: true,
      nameMaxLength: 16,
      allowNote: true,
      noteMaxLength: 60,
      colorOptions: [
        { name: 'Crimson Glass', hex: '#7D172B' },
        { name: 'Blush Glass', hex: '#E9BCC5' },
      ],
      previewArea: 'center',
    },
    {
      slug: 'rp-pendant',
      collectionSlug: CollectionSlug.A_ROSE_AND_PETALS,
      introducedInTier: HamperTier.LUXURY,
      name: 'Pendant',
      category: 'Jewellery',
      description: 'Delicate oval locket pendant with engraved initials in a velvet keepsake pouch.',
      refPricePaise: 34900,
      imagePath: '/assets/products/rp-pendant.svg',
      initialStock: 9,
      lowStockThreshold: 4,
      allowName: true,
      nameMaxLength: 8,
      allowNote: true,
      noteMaxLength: 60,
      colorOptions: [
        { name: 'Antique Gold', hex: '#C9A45C' },
        { name: 'Rose Gold', hex: '#D9978F' },
      ],
      previewArea: 'badge',
    },

    // Daisy Treatment (6)
    {
      slug: 'dt-hairclips',
      collectionSlug: CollectionSlug.DAISY_TREATMENT,
      introducedInTier: HamperTier.MIN,
      name: 'Hair Clips',
      category: 'Accessories',
      description: 'Set of pastel pearl and enameled daisy hair clips on an illustrated card.',
      refPricePaise: 9900,
      imagePath: '/assets/products/dt-hairclips.svg',
      initialStock: 40,
      lowStockThreshold: 8,
      allowName: true,
      nameMaxLength: 12,
      allowNote: true,
      noteMaxLength: 60,
      colorOptions: [
        { name: 'Butter Yellow', hex: '#F3D878' },
        { name: 'Soft Lavender', hex: '#B9A3DE' },
        { name: 'Daisy White', hex: '#F7F5F0' },
      ],
      previewArea: 'bottom',
    },
    {
      slug: 'dt-keychain',
      collectionSlug: CollectionSlug.DAISY_TREATMENT,
      introducedInTier: HamperTier.MIN,
      name: 'Keychain',
      category: 'Accessories',
      description: 'Playful acrylic daisy charm keychain personalised with her name in gold.',
      refPricePaise: 9900,
      imagePath: '/assets/products/dt-keychain.svg',
      initialStock: 32,
      lowStockThreshold: 6,
      allowName: true,
      nameMaxLength: 10,
      allowNote: true,
      noteMaxLength: 60,
      colorOptions: [
        { name: 'Lemon Butter', hex: '#F6DF87' },
        { name: 'Lilac Dream', hex: '#C2B0E3' },
        { name: 'Pearl White', hex: '#FAF8F5' },
      ],
      previewArea: 'center',
    },
    {
      slug: 'dt-bracelet',
      collectionSlug: CollectionSlug.DAISY_TREATMENT,
      introducedInTier: HamperTier.MIN,
      name: 'Bracelet',
      category: 'Jewellery',
      description: 'Whimsical beaded daisy chain bracelet with a delicate initial charm.',
      refPricePaise: 11900,
      imagePath: '/assets/products/dt-bracelet.svg',
      initialStock: 24,
      lowStockThreshold: 6,
      allowName: true,
      nameMaxLength: 8,
      allowNote: true,
      noteMaxLength: 60,
      colorOptions: [
        { name: 'Sunbeam', hex: '#F2D36D' },
        { name: 'Lavender', hex: '#B7A2DB' },
        { name: 'Pure Ivory', hex: '#F4F1EA' },
      ],
      previewArea: 'badge',
    },
    {
      slug: 'dt-pouch',
      collectionSlug: CollectionSlug.DAISY_TREATMENT,
      introducedInTier: HamperTier.MIN,
      name: 'Pouch',
      category: 'Accessories',
      description: 'Soft quilted cotton zip pouch scattered with embroidered white daisies.',
      refPricePaise: 12900,
      imagePath: '/assets/products/dt-pouch.svg',
      initialStock: 18,
      lowStockThreshold: 5,
      allowName: true,
      nameMaxLength: 12,
      allowNote: true,
      noteMaxLength: 60,
      colorOptions: [
        { name: 'Soft Lavender', hex: '#C9BBE5' },
        { name: 'Butter Cream', hex: '#F7E7A8' },
        { name: 'Cloud White', hex: '#F5F4F1' },
      ],
      previewArea: 'bottom',
    },
    {
      slug: 'dt-purse',
      collectionSlug: CollectionSlug.DAISY_TREATMENT,
      introducedInTier: HamperTier.PREMIUM,
      name: 'Purse',
      category: 'Accessories',
      description: 'Compact pastel saddle purse with dainty daisy clasp and monogram tag.',
      refPricePaise: 23900,
      imagePath: '/assets/products/dt-purse.svg',
      initialStock: 12,
      lowStockThreshold: 4,
      allowName: true,
      nameMaxLength: 10,
      allowNote: true,
      noteMaxLength: 60,
      colorOptions: [
        { name: 'Butter Yellow', hex: '#F4DF90' },
        { name: 'Lavender Mist', hex: '#C8B8E3' },
        { name: 'Alabaster', hex: '#F4F2EE' },
      ],
      previewArea: 'bottom',
    },
    {
      slug: 'dt-nightlamp',
      collectionSlug: CollectionSlug.DAISY_TREATMENT,
      introducedInTier: HamperTier.LUXURY,
      name: 'Night Lamp',
      category: 'Room Decor',
      description: 'Warm glowing crystal-ball daisy night lamp resting on a natural wooden base.',
      refPricePaise: 29900,
      imagePath: '/assets/products/dt-nightlamp.svg',
      initialStock: 4,
      lowStockThreshold: 5,
      allowName: true,
      nameMaxLength: 14,
      allowNote: true,
      noteMaxLength: 60,
      colorOptions: [
        { name: 'Warm Amber', hex: '#F6CF7B' },
        { name: 'Soft Lilac', hex: '#C8B6E8' },
        { name: 'Moon White', hex: '#F5F5FA' },
      ],
      previewArea: 'bottom',
    },
  ],

  addons: [
    {
      code: AddOnCode.RESIN_ART,
      name: 'Resin Art',
      tagline: 'Preserve a memory forever in glossy botanical resin',
      description:
        'Choose a keepsake frame or keychain, pick your tint, add a name, and upload a favourite photo.',
      pricePaise: 25000, // ₹250
      sortOrder: 1,
      imagePath: '/assets/addons/resin-frame.svg',
      applicableCollections: [
        CollectionSlug.GENTLEMANS_AFFAIR,
        CollectionSlug.GIRLS_SELF_LOVE,
        CollectionSlug.A_ROSE_AND_PETALS,
        CollectionSlug.DAISY_TREATMENT,
      ],
      allowName: true,
      nameMaxLength: 16,
      allowUpload: true,
      allowedVariants: [
        { id: 'frame', name: 'Resin Frame', description: 'Tabletop photo & dried flower keepsake frame' },
        { id: 'keychain', name: 'Resin Keychain', description: 'Gold-flake custom letter or charm keychain' },
      ],
      allowedColors: [
        { name: 'Champagne Gold', hex: '#C9A45C' },
        { name: 'Blush Rose', hex: '#E3A4B0' },
        { name: 'Crimson Petal', hex: '#8A1C32' },
        { name: 'Midnight Navy', hex: '#142442' },
        { name: 'Lavender Mist', hex: '#B8A4DC' },
        { name: 'Clear Pearl', hex: '#EAE5DD' },
      ],
    },
    {
      code: AddOnCode.MYSTERY_BOX,
      name: 'Mystery Box',
      tagline: 'A sealed secret tucked inside with extra love',
      description:
        'We keep the contents completely secret until they untie the ribbon. Always worth more than its tag!',
      pricePaise: 19900, // ₹199
      sortOrder: 2,
      imagePath: '/assets/addons/mystery-box.svg',
      // Allowed for every collection EXCEPT Gentleman's Affair
      applicableCollections: [
        CollectionSlug.GIRLS_SELF_LOVE,
        CollectionSlug.A_ROSE_AND_PETALS,
        CollectionSlug.DAISY_TREATMENT,
      ],
      allowName: false,
      allowUpload: false,
    },
    {
      code: AddOnCode.DOLL,
      name: 'Doll',
      tagline: 'An original fairy-tale keepsake doll crafted just for her',
      description:
        'Choose a classic fairytale-inspired character name and dress palette. Original Zevora illustration artwork.',
      pricePaise: 24900, // ₹249
      sortOrder: 3,
      // Allowed for Daisy Treatment ONLY
      applicableCollections: [CollectionSlug.DAISY_TREATMENT],
      allowName: false,
      allowUpload: false,
      allowedColors: [
        { name: 'Green', hex: '#6BA382' },
        { name: 'Blue', hex: '#7FA8D9' },
        { name: 'Yellow', hex: '#F0D06B' },
        { name: 'White', hex: '#F5F2EC' },
      ],
      allowedCharacters: [
        { id: 'aurora', name: 'Aurora', trait: 'Dawn dreamer', accent: '#E8A7BA' },
        { id: 'ariel', name: 'Ariel', trait: 'Ocean whisper', accent: '#6BA39E' },
        { id: 'rapunzel', name: 'Rapunzel', trait: 'Starlight braid', accent: '#B89BD9' },
        { id: 'cinderella', name: 'Cinderella', trait: 'Midnight spark', accent: '#7FA8D9' },
        { id: 'jasmine', name: 'Jasmine', trait: 'Moonlit breeze', accent: '#6FA99B' },
      ],
    },
  ],
};
