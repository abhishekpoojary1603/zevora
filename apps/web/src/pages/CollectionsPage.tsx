import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Heart, Sparkles } from 'lucide-react';
import { CustomerLayout } from '../components/layout/CustomerLayout';
import { CollectionCard } from '../components/collections/CollectionCard';
import { ErrorState, Skeleton } from '../components/ui';
import { getAllHampers, getCollections } from '../services/catalogService';
import { subscribeTopic } from '../services/storage';
import { BRAND_INFO } from '../data/catalog';
import type { Collection, Hamper } from '../types';

export default function CollectionsPage() {
  const [collections, setCollections] = useState<Collection[]>([]);
  const [hampers, setHampers] = useState<Hamper[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const [cols, hams] = await Promise.all([getCollections(), getAllHampers()]);
      setCollections(cols);
      setHampers(hams);
    } catch {
      setError('Could not load collections. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    return subscribeTopic('catalog', () => void load());
  }, []);

  const startingPriceFor = (collectionId: string) => {
    const prices = hampers
      .filter((h) => h.collectionId === collectionId)
      .map((h) => h.price);
    return prices.length > 0 ? Math.min(...prices) : 400;
  };

  return (
    <CustomerLayout>
      {/* Subtle romantic hero background */}
      <div className="relative overflow-hidden">
        <div
          className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[520px]"
          style={{
            background:
              'radial-gradient(circle at 15% 10%, rgba(252,236,232,0.95), transparent 45%), radial-gradient(circle at 85% 0%, rgba(201,164,92,0.16), transparent 42%), linear-gradient(180deg, #FFF8F1 0%, #FFF8F1 100%)',
          }}
        />

        <div className="mx-auto max-w-7xl px-4 pb-16 pt-10 sm:px-6 sm:pt-14 lg:px-8">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55 }}
            className="mx-auto max-w-2xl text-center"
          >
            <span className="inline-flex items-center gap-2 rounded-full border border-gold/40 bg-ivory-card/90 px-4 py-1.5 text-[11px] font-semibold uppercase tracking-[0.2em] text-wine shadow-sm">
              <Sparkles className="h-3.5 w-3.5 text-gold-dark" />
              Curated Gift Hampers
            </span>
            <h1 className="mt-5 font-display text-4xl font-bold leading-tight text-wine sm:text-5xl">
              Choose a collection that feels like{' '}
              <span className="gold-shimmer-text italic">them</span>
            </h1>
            <p className="mt-4 text-sm leading-relaxed text-ink-muted sm:text-base">
              {BRAND_INFO.splashTagline}. Pick a mood below to explore Min, Premium, and Luxury hampers customised down to their name and favourite shade.
            </p>
          </motion.div>

          {loading ? (
            <div className="mt-12 grid gap-7 sm:grid-cols-2 lg:gap-8">
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-[430px] rounded-[2rem]" />
              ))}
            </div>
          ) : error ? (
            <div className="mt-12">
              <ErrorState message={error} onRetry={() => void load()} />
            </div>
          ) : (
            <div className="mt-12 grid gap-8 sm:grid-cols-2 lg:gap-10">
              {collections.map((collection, index) => (
                <CollectionCard
                  key={collection.id}
                  collection={collection}
                  startingPrice={startingPriceFor(collection.id)}
                  index={index}
                />
              ))}
            </div>
          )}

          {/* Brand promise strip */}
          <div className="glass-card mt-16 grid gap-6 rounded-3xl p-6 text-center sm:grid-cols-3 sm:p-8">
            <div>
              <p className="font-display text-lg font-bold text-wine">Personalised Preview</p>
              <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                See their name and colour choice directly on every keepsake before ordering.
              </p>
            </div>
            <div className="border-y border-gold/20 py-5 sm:border-x sm:border-y-0 sm:px-6 sm:py-0">
              <p className="font-display text-lg font-bold text-wine">Optional Resin Art</p>
              <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                Attach a treasured photo locally for a custom frame or keychain keepsake.
              </p>
            </div>
            <div>
              <p className="inline-flex items-center justify-center gap-1.5 font-display text-lg font-bold text-wine">
                <Heart className="h-4 w-4 fill-roseaccent text-roseaccent" /> Packed with Love
              </p>
              <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                Ribbon-wrapped with handwritten-style cards and optional price-free gifting.
              </p>
            </div>
          </div>
        </div>
      </div>
    </CustomerLayout>
  );
}
