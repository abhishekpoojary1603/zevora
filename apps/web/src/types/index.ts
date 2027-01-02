export type CollectionId =
  | 'gentlemans-affair'
  | 'girls-self-love'
  | 'a-rose-and-petals'
  | 'daisy-treatment';

export type HamperTier = 'min' | 'premium' | 'luxury';

export type AddOnType = 'resin-art' | 'mystery-box' | 'doll';

export type OrderStatus =
  | 'placed'
  | 'payment_pending'
  | 'payment_verified'
  | 'payment_rejected'
  | 'being_crafted'
  | 'packed'
  | 'shipped'
  | 'delivered'
  | 'cancelled';

export interface Address {
  id: string;
  label: string;
  recipientName: string;
  phone: string;
  line1: string;
  line2?: string;
  city: string;
  state: string;
  pinCode: string;
  isDefault?: boolean;
}

export interface User {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: 'customer' | 'admin';
  passwordHash: string; // Mock only — never use client-side hashing in production
  addresses: Address[];
  isBlocked: boolean;
  createdAt: string;
}

export interface CollectionMood {
  primary: string;
  secondary: string;
  accent: string;
  textOnCard: string;
  subtextOnCard: string;
  cardGradient: string;
  backdropGradient: string;
  particleType: 'gold-dust' | 'hearts' | 'petals' | 'daisies';
  badgeBg: string;
  badgeText: string;
}

export interface Collection {
  id: CollectionId;
  name: string;
  tagline: string;
  description: string;
  image: string;
  floatDelay: number;
  floatDuration: number;
  mood: CollectionMood;
}

export interface Hamper {
  id: string;
  collectionId: CollectionId;
  tier: HamperTier;
  name: string;
  subtitle: string;
  price: number;
  productCount: number;
  badge?: string;
  highlights: string[];
}

export interface ColorOption {
  name: string;
  hex: string;
}

export interface Product {
  id: string;
  collectionId: CollectionId;
  /** Lowest tier where this product first appears. Higher tiers inherit it automatically. */
  introducedInTier: HamperTier;
  name: string;
  category: string;
  description: string;
  price: number; // Individual reference value shown in catalog / admin
  image: string;
  stock: number;
  lowStockThreshold: number;
  allowName: boolean;
  nameMaxLength: number;
  allowNote: boolean;
  noteMaxLength: number;
  colorOptions: ColorOption[];
  previewArea: 'center' | 'bottom' | 'corner' | 'badge';
  isActive: boolean;
  createdAt: string;
}

export interface AddOnOption {
  id: string;
  name: string;
  description?: string;
  colors?: ColorOption[];
  variantKey?: string;
}

export interface AddOn {
  id: string;
  type: AddOnType;
  name: string;
  tagline: string;
  description: string;
  price: number;
  applicableCollections: CollectionId[];
  sortOrder: number;
  image?: string;
  variants?: AddOnOption[];
  colors?: ColorOption[];
  characters?: { id: string; name: string; trait: string; accent: string }[];
}

export interface ProductCustomisation {
  productId: string;
  productName: string;
  productImage: string;
  nameText: string;
  selectedColor?: ColorOption;
  note?: string;
}

export interface ResinArtSelection {
  variant: 'frame' | 'keychain';
  nameText: string;
  selectedColor: ColorOption;
  photoMediaId?: string;
  photoFileName?: string;
}

export interface MysteryBoxSelection {
  added: boolean;
  hint?: string;
}

export interface DollSelection {
  characterId: string;
  characterName: string;
  selectedColor: ColorOption;
}

export interface Customisation {
  id: string;
  products: ProductCustomisation[];
  resinArt?: ResinArtSelection;
  mysteryBox?: MysteryBoxSelection;
  doll?: DollSelection;
}

export interface AddOnSnapshot {
  id: string;
  type: AddOnType;
  name: string;
  price: number;
  summary: string;
}

export interface CartItem {
  id: string;
  collectionId: CollectionId;
  collectionName: string;
  tier: HamperTier;
  hamperId: string;
  hamperName: string;
  hamperImage: string;
  basePrice: number;
  addOnsTotal: number;
  unitPrice: number;
  quantity: number;
  customisation: Customisation;
  addOnSnapshots: AddOnSnapshot[];
  createdAt: string;
}

export interface DeliveryDetails {
  recipientName: string;
  phone: string;
  line1: string;
  line2?: string;
  city: string;
  state: string;
  pinCode: string;
  deliveryDate: string; // YYYY-MM-DD
  giftMessage?: string;
  hidePrice: boolean;
}

export interface Payment {
  id: string;
  orderId: string;
  amount: number;
  method: 'upi_qr';
  utr: string;
  screenshotMediaId?: string;
  screenshotFileName?: string;
  status: 'pending' | 'verified' | 'rejected';
  rejectionReason?: string;
  submittedAt: string;
  verifiedAt?: string;
}

export interface OrderItemSnapshot {
  id: string;
  collectionId: CollectionId;
  collectionName: string;
  tier: HamperTier;
  hamperName: string;
  hamperImage: string;
  quantity: number;
  unitBasePrice: number;
  unitAddOnsPrice: number;
  unitTotalPrice: number;
  lineTotal: number;
  customisation: Customisation;
  addOnSnapshots: AddOnSnapshot[];
}

export interface OrderStatusEvent {
  status: OrderStatus;
  label: string;
  note?: string;
  timestamp: string;
}

export interface Order {
  id: string;
  orderNumber?: string;
  isGuest?: boolean;
  trackingToken?: string;
  userId: string;
  customerName: string;
  customerEmail: string;
  items: OrderItemSnapshot[];
  delivery: DeliveryDetails;
  subtotal: number;
  deliveryFee: number;
  totalAmount: number;
  status: OrderStatus;
  payment: Payment;
  statusHistory: OrderStatusEvent[];
  createdAt: string;
  updatedAt: string;
}

export interface Feedback {
  id: string;
  orderId: string;
  userId: string;
  userName: string;
  rating: number;
  comment: string;
  photoMediaId?: string;
  photoFileName?: string;
  stage: 'confirmation' | 'delivered';
  createdAt: string;
}

export interface WishlistItem {
  id: string;
  collectionId: CollectionId;
  tier: HamperTier;
  hamperName: string;
  price: number;
  image: string;
  addedAt: string;
}

export interface ContactMessage {
  id: string;
  name: string;
  email: string;
  subject: string;
  message: string;
  createdAt: string;
}
