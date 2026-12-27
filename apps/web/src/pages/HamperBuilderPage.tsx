import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ShoppingBag, Sparkles, Zap } from 'lucide-react';
import { Header } from '../components/layout/Header';
import { MobileBottomNav } from '../components/layout/MobileBottomNav';
import { AmbientBackdrop } from '../components/collections/AmbientBackdrop';
import { ProductCard } from '../components/products/ProductCard';
import { ResinArtAddon } from '../components/addons/ResinArtAddon';
import { MysteryBoxAddon } from '../components/addons/MysteryBoxAddon';
import { DollAddon } from '../components/addons/DollAddon';
import { EmptyState, Skeleton } from '../components/ui';
import {
  getAddOnsForCollection,
  getCollectionById,
  getHampersByCollection,
  getProductsForHamper,
} from '../services/catalogService';
import { subscribeTopic } from '../services/storage';
import { useCartStore } from '../store/useCartStore';
import { useToastStore } from '../store/useToastStore';
import { buildAddOnSnapshots, calculateAddOnsTotal } from '../utils/pricing';
import { formatINR } from '../utils/currency';
import { createId } from '../utils/ids';
import type {
  AddOn,
  CartItem,
  Collection,
  CollectionId,
  Customisation,
  DollSelection,
  Hamper,
  HamperTier,
  MysteryBoxSelection,
  Product,
  ProductCustomisation,
  ResinArtSelection,
} from '../types';

export default function HamperBuilderPage() {
  const { collectionId, tier } = useParams<{
    collectionId: CollectionId;
    tier: HamperTier;
  }>();
  const navigate = useNavigate();
  const addToCart = useCartStore((s) => s.addItem);
  const startBuyNow = useCartStore((s) => s.startBuyNow);
  const pushToast = useToastStore((s) => s.push);

  const [collection, setCollection] = useState<Collection | undefined>();
  const [hamper, setHamper] = useState<Hamper | undefined>();
  const [products, setProducts] = useState<Product[]>([]);
  const [addOns, setAddOns] = useState<AddOn[]>([]);
  const [loading, setLoading] = useState(true);

  const [productChoices, setProductChoices] = useState<Record<string, ProductCustomisation>>({});
  const [resinArt, setResinArt] = useState<ResinArtSelection | undefined>();
  const [mysteryBox, setMysteryBox] = useState<MysteryBoxSelection | undefined>();
  const [doll, setDoll] = useState<DollSelection | undefined>();

  const load = async () => {
    if (!collectionId || !tier) return;
    setLoading(true);
    const [col, hams, prods, addons] = await Promise.all([
      getCollectionById(collectionId),
      getHampersByCollection(collectionId),
      getProductsForHamper(collectionId, tier),
      getAddOnsForCollection(collectionId),
    ]);
    setCollection(col);
    setHamper(hams.find((h) => h.tier === tier));
    setProducts(prods);
    setAddOns(addons);

    setProductChoices((prev) => {
      const next: Record<string, ProductCustomisation> = {};
      for (const p of prods) {
        next[p.id] = prev[p.id] ?? {
          productId: p.id,
          productName: p.name,
          productImage: p.image,
          nameText: '',
          selectedColor: p.colorOptions[0],
          note: '',
        };
      }
      return next;
    });
    setLoading(false);
  };

  useEffect(() => {
    void load();
    return subscribeTopic('catalog', () => void load());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [collectionId, tier]);

  const draftCustomisation: Customisation = useMemo(
    () => ({
      id: 'draft',
      products: products.map(
        (p) =>
          productChoices[p.id] ?? {
            productId: p.id,
            productName: p.name,
            productImage: p.image,
            nameText: '',
            selectedColor: p.colorOptions[0],
            note: '',
          }
      ),
      resinArt,
      mysteryBox,
      doll,
    }),
    [doll, mysteryBox, productChoices, products, resinArt]
  );

  const addOnSnapshots = useMemo(
    () => buildAddOnSnapshots(draftCustomisation, addOns),
    [addOns, draftCustomisation]
  );
  const addOnsTotal = calculateAddOnsTotal(addOnSnapshots);
  const liveTotal = (hamper?.price ?? 0) + addOnsTotal;

  const isDarkMood =
    collection?.id === 'gentlemans-affair' || collection?.id === 'a-rose-and-petals';

  const buildCartItem = (): CartItem | null => {
    if (!collection || !hamper) return null;
    const custId = createId('cust');
    const customisation: Customisation = {
      ...draftCustomisation,
      id: custId,
    };
    const snaps = buildAddOnSnapshots(customisation, addOns);
    const addTotal = calculateAddOnsTotal(snaps);

    return {
      id: createId('cart'),
      collectionId: collection.id,
      collectionName: collection.name,
      tier: hamper.tier,
      hamperId: hamper.id,
      hamperName: `${collection.name} — ${hamper.name}`,
      hamperImage: collection.image,
      basePrice: hamper.price,
      addOnsTotal: addTotal,
      unitPrice: hamper.price + addTotal,
      quantity: 1,
      customisation,
      addOnSnapshots: snaps,
      createdAt: new Date().toISOString(),
    };
  };

  const handleAddToCart = async () => {
    const item = buildCartItem();
    if (!item) return;
    await addToCart(item);
    pushToast({
      title: 'Added to your hamper bag',
      description: `${item.hamperName} · ${formatINR(item.unitPrice)}`,
      variant: 'success',
    });
  };

  const handleOrderNow = async () => {
    const item = buildCartItem();
    if (!item) return;
    await startBuyNow(item);
    navigate('/checkout?mode=buynow');
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-ivory">
        <Header />
        <div className="mx-auto max-w-7xl px-4 py-10">
          <Skeleton className="h-12 w-72" />
          <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-[460px] rounded-3xl" />
            ))}
          </div>
        </div>
        <MobileBottomNav />
      </div>
    );
  }

  if (!collection || !hamper) {
    return (
      <div className="min-h-screen bg-ivory">
        <Header />
        <div className="mx-auto max-w-xl px-4 py-20">
          <EmptyState
            title="Hamper not found"
            description="We could not locate this hamper tier. Pick another tier from our collections."
            action={
              <Link to="/collections" className="btn-primary">
                Explore Collections
              </Link>
            }
          />
        </div>
        <MobileBottomNav />
      </div>
    );
  }

  const resinAddOn = addOns.find((a) => a.type === 'resin-art');
  const mysteryAddOn = addOns.find((a) => a.type === 'mystery-box');
  const dollAddOn = addOns.find((a) => a.type === 'doll');

  return (
    <div className="relative min-h-screen pb-44 md:pb-32">
      <AmbientBackdrop mood={collection.mood} intensity="subtle" />
      <Header />

      <main className="relative z-10 mx-auto max-w-7xl px-4 pt-7 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            to={`/collections/${collection.id}`}
            className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition ${
              isDarkMood
                ? 'border border-gold/30 bg-white/10 text-ivory backdrop-blur-md hover:bg-white/20'
                : 'border border-wine/15 bg-ivory-card/90 text-wine backdrop-blur-md hover:bg-white'
            }`}
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to {collection.name}
          </Link>

          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold backdrop-blur-md ${
              isDarkMood ? 'bg-gold/20 text-gold-shimmer' : 'bg-ivory-card text-wine border border-gold/30'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            {hamper.name} Tier · {products.length} Items
          </span>
        </div>

        <header className="mt-7 max-w-3xl">
          <h1
            className={`font-display text-3xl font-bold sm:text-4xl lg:text-5xl ${
              isDarkMood ? 'text-ivory' : 'text-wine'
            }`}
          >
            {collection.name}{' '}
            <span className={isDarkMood ? 'text-gold-light italic' : 'gold-shimmer-text italic'}>
              {hamper.name}
            </span>
          </h1>
          <p
            className={`mt-2.5 text-sm leading-relaxed sm:text-base ${
              isDarkMood ? 'text-ivory/80' : 'text-ink-muted'
            }`}
          >
            Personalise every item below — type a name or initials to see a live preview right on the keepsake, then optionally add Resin Art, a Mystery Box, or a Keepsake Doll.
          </p>
        </header>

        {/* Step 1: Products grid */}
        <section className="mt-10" aria-labelledby="products-heading">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-2">
            <div>
              <p
                className={`text-[11px] font-semibold uppercase tracking-[0.2em] ${
                  isDarkMood ? 'text-gold-light' : 'text-gold-dark'
                }`}
              >
                Included in your {hamper.name} hamper
              </p>
              <h2
                id="products-heading"
                className={`font-display text-2xl font-bold sm:text-3xl ${
                  isDarkMood ? 'text-ivory' : 'text-wine'
                }`}
              >
                Customise Your {products.length} Keepsakes
              </h2>
            </div>
            <p className={`text-xs ${isDarkMood ? 'text-ivory/75' : 'text-ink-muted'}`}>
              Base hamper: <strong>{formatINR(hamper.price)}</strong>
            </p>
          </div>

          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {products.map((product) => {
              const choice = productChoices[product.id] ?? {
                productId: product.id,
                productName: product.name,
                productImage: product.image,
                nameText: '',
                selectedColor: product.colorOptions[0],
                note: '',
              };
              const isNewInTier =
                tier !== 'min' && product.introducedInTier === tier;

              return (
                <ProductCard
                  key={product.id}
                  product={product}
                  value={choice}
                  isNewInTier={isNewInTier}
                  accentHex={collection.mood.accent}
                  onChange={(next) =>
                    setProductChoices((prev) => ({ ...prev, [product.id]: next }))
                  }
                />
              );
            })}
          </div>
        </section>

        {/* Step 2: Add-ons in EXACT required order: Resin Art -> Mystery Box -> Doll */}
        <section className="mt-16 space-y-6" aria-labelledby="addons-heading">
          <div>
            <p
              className={`text-[11px] font-semibold uppercase tracking-[0.2em] ${
                isDarkMood ? 'text-gold-light' : 'text-gold-dark'
              }`}
            >
              Make it even more unforgettable
            </p>
            <h2
              id="addons-heading"
              className={`font-display text-2xl font-bold sm:text-3xl ${
                isDarkMood ? 'text-ivory' : 'text-wine'
              }`}
            >
              Thoughtful Add-Ons
            </h2>
          </div>

          {/* 1. Resin Art (All collections, all tiers) */}
          {resinAddOn && (
            <ResinArtAddon
              addOn={resinAddOn}
              value={resinArt}
              onChange={setResinArt}
            />
          )}

          {/* 2. Mystery Box (Girls' Self Love, A Rose and Petals, Daisy Treatment) */}
          {mysteryAddOn && (
            <MysteryBoxAddon
              addOn={mysteryAddOn}
              value={mysteryBox}
              onChange={setMysteryBox}
            />
          )}

          {/* 3. Doll (Daisy Treatment only, strictly last on the page) */}
          {dollAddOn && (
            <DollAddon addOn={dollAddOn} value={doll} onChange={setDoll} />
          )}
        </section>
      </main>

      {/* Sticky bottom live-total bar */}
      <div className="fixed inset-x-0 bottom-[62px] z-30 border-t border-gold/35 bg-ivory-card/95 px-4 py-3 shadow-luxury backdrop-blur-md md:bottom-0 md:py-4">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-medium text-ink-muted">
              Hamper {formatINR(hamper.price)}
              {addOnsTotal > 0 ? ` + Add-ons ${formatINR(addOnsTotal)}` : ''}
            </p>
            <p className="font-display text-2xl font-bold text-wine">
              {formatINR(liveTotal)}
            </p>
          </div>

          <div className="flex flex-1 items-center justify-end gap-2.5 sm:flex-none">
            <button
              type="button"
              onClick={() => void handleAddToCart()}
              className="btn-secondary px-4 py-2.5 text-xs sm:px-6 sm:py-3 sm:text-sm"
            >
              <ShoppingBag className="h-4 w-4" />
              Add to Cart
            </button>
            <button
              type="button"
              onClick={() => void handleOrderNow()}
              className="btn-primary px-4 py-2.5 text-xs sm:px-6 sm:py-3 sm:text-sm"
            >
              <Zap className="h-4 w-4 text-gold-light" />
              Order Now
            </button>
          </div>
        </div>
      </div>

      <MobileBottomNav />
    </div>
  );
}
