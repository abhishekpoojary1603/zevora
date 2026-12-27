import { ADD_ONS, COLLECTIONS, HAMPERS, PRODUCTS } from '../data/catalog';
import type { AddOn, Collection, CollectionId, Hamper, HamperTier, Product } from '../types';
import { createId } from '../utils/ids';
import { includesTier } from '../utils/pricing';
import { emitTopic, mockDelay, readStorage, writeStorage } from './storage';

const KEYS = {
  collections: 'collections',
  hampers: 'hampers',
  products: 'products',
  addOns: 'addons',
};

function ensureCatalogSeeded() {
  if (!readStorage<Collection[] | null>(KEYS.collections, null)) {
    writeStorage(KEYS.collections, COLLECTIONS);
  }
  if (!readStorage<Hamper[] | null>(KEYS.hampers, null)) {
    writeStorage(KEYS.hampers, HAMPERS);
  }
  if (!readStorage<Product[] | null>(KEYS.products, null)) {
    writeStorage(KEYS.products, PRODUCTS);
  }
  if (!readStorage<AddOn[] | null>(KEYS.addOns, null)) {
    writeStorage(KEYS.addOns, ADD_ONS);
  }
}

export async function getCollections(): Promise<Collection[]> {
  ensureCatalogSeeded();
  return mockDelay(readStorage<Collection[]>(KEYS.collections, COLLECTIONS), 60);
}

export async function getCollectionById(id: string): Promise<Collection | undefined> {
  const list = await getCollections();
  return list.find((c) => c.id === id);
}

export async function getHampersByCollection(collectionId: CollectionId): Promise<Hamper[]> {
  ensureCatalogSeeded();
  const all = readStorage<Hamper[]>(KEYS.hampers, HAMPERS);
  return mockDelay(
    all.filter((h) => h.collectionId === collectionId),
    80
  );
}

export async function getAllHampers(): Promise<Hamper[]> {
  ensureCatalogSeeded();
  return mockDelay(readStorage<Hamper[]>(KEYS.hampers, HAMPERS), 60);
}

export async function updateHamperPrice(hamperId: string, newPrice: number): Promise<Hamper> {
  ensureCatalogSeeded();
  const all = readStorage<Hamper[]>(KEYS.hampers, HAMPERS);
  const idx = all.findIndex((h) => h.id === hamperId);
  if (idx === -1) throw new Error('Hamper not found');
  all[idx] = { ...all[idx], price: Math.max(0, Math.round(newPrice)) };
  writeStorage(KEYS.hampers, all);
  emitTopic('catalog');
  return mockDelay(all[idx], 80);
}

export async function getAllProducts(): Promise<Product[]> {
  ensureCatalogSeeded();
  return mockDelay(readStorage<Product[]>(KEYS.products, PRODUCTS), 70);
}

export async function getProductsForHamper(
  collectionId: CollectionId,
  tier: HamperTier
): Promise<Product[]> {
  ensureCatalogSeeded();
  const all = readStorage<Product[]>(KEYS.products, PRODUCTS);
  const filtered = all.filter(
    (p) =>
      p.isActive &&
      p.collectionId === collectionId &&
      includesTier(p.introducedInTier, tier)
  );
  // Keep tier order stable: min first, then premium, then luxury
  const order: Record<HamperTier, number> = { min: 1, premium: 2, luxury: 3 };
  filtered.sort((a, b) => order[a.introducedInTier] - order[b.introducedInTier]);
  return mockDelay(filtered, 90);
}

export async function getAddOnsForCollection(collectionId: CollectionId): Promise<AddOn[]> {
  ensureCatalogSeeded();
  const all = readStorage<AddOn[]>(KEYS.addOns, ADD_ONS);
  const filtered = all
    .filter((a) => a.applicableCollections.includes(collectionId))
    .sort((a, b) => a.sortOrder - b.sortOrder);
  return mockDelay(filtered, 60);
}

export async function getAllAddOns(): Promise<AddOn[]> {
  ensureCatalogSeeded();
  const all = readStorage<AddOn[]>(KEYS.addOns, ADD_ONS);
  return mockDelay([...all].sort((a, b) => a.sortOrder - b.sortOrder), 60);
}

export async function createProduct(
  input: Omit<Product, 'id' | 'createdAt'>
): Promise<Product> {
  ensureCatalogSeeded();
  const all = readStorage<Product[]>(KEYS.products, PRODUCTS);
  const product: Product = {
    ...input,
    id: createId('prod'),
    createdAt: new Date().toISOString(),
  };
  writeStorage(KEYS.products, [product, ...all]);
  emitTopic('catalog');
  return mockDelay(product, 120);
}

export async function updateProduct(
  productId: string,
  patch: Partial<Omit<Product, 'id' | 'createdAt'>>
): Promise<Product> {
  ensureCatalogSeeded();
  const all = readStorage<Product[]>(KEYS.products, PRODUCTS);
  const idx = all.findIndex((p) => p.id === productId);
  if (idx === -1) throw new Error('Product not found');
  all[idx] = { ...all[idx], ...patch };
  writeStorage(KEYS.products, all);
  emitTopic('catalog');
  return mockDelay(all[idx], 100);
}

export async function deleteProduct(productId: string): Promise<void> {
  ensureCatalogSeeded();
  const all = readStorage<Product[]>(KEYS.products, PRODUCTS);
  writeStorage(
    KEYS.products,
    all.filter((p) => p.id !== productId)
  );
  emitTopic('catalog');
  await mockDelay(null, 80);
}

export async function updateProductStock(productId: string, stock: number): Promise<Product> {
  return updateProduct(productId, { stock: Math.max(0, Math.round(stock)) });
}
