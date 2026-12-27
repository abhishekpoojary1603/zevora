import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowLeft, ArrowRight, Check, Heart, Sparkles } from 'lucide-react';
import { Header } from '../components/layout/Header';
import { MobileBottomNav } from '../components/layout/MobileBottomNav';
import { AmbientBackdrop } from '../components/collections/AmbientBackdrop';
import { EmptyState, Skeleton } from '../components/ui';
import { getCollectionById, getHampersByCollection } from '../services/catalogService';
import { subscribeTopic } from '../services/storage';
import { useWishlistStore } from '../store/useWishlistStore';
import { useToastStore } from '../store/useToastStore';
import { formatINR } from '../utils/currency';
import type { Collection, CollectionId, Hamper } from '../types';

export default function HamperTiersPage() {
  const { collectionId } = useParams<{ collectionId: CollectionId }>();
  const [collection, setCollection] = useState<Collection | undefined>();
  const [hampers, setHampers] = useState<Hamper[]>([]);
  const [loading, setLoading] = useState(true);
  const toggleWishlist = useWishlistStore((s) => s.toggle);
  const hasWishlist = useWishlistStore((s) => s.has);
  const pushToast = useToastStore((s) => s.push);

  const load = async () => {
    if (!collectionId) return;
    setLoading(true);
    const [col, hams] = await Promise.all([
      getCollectionById(collectionId),
      getHampersByCollection(collectionId),
    ]);
    setCollection(col);
    setHampers(hams);
    setLoading(false);
  };

  useEffect(() => {
    void load();
    return subscribeTopic('catalog', () => void load());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [collectionId]);

  if (loading) {
    return (
      <div className="min-h-screen bg-ivory">
        <Header />
        <div className="mx-auto max-w-6xl px-4 py-12">
          <Skeleton className="mx-auto h-12 w-72" />
          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-[420px] rounded-[2rem]" />
            ))}
          </div>
        </div>
        <MobileBottomNav />
      </div>
    );
  }

  if (!collection) {
    return (
      <div className="min-h-screen bg-ivory">
        <Header />
        <div className="mx-auto max-w-xl px-4 py-20">
          <EmptyState
            title="Collection not found"
            description="This collection may have moved. Explore our four signature hamper collections."
            action={
              <Link to="/collections" className="btn-primary">
                Back to Collections
              </Link>
            }
          />
        </div>
        <MobileBottomNav />
      </div>
    );
  }

  const isDarkMood =
    collection.id === 'gentlemans-affair' || collection.id === 'a-rose-and-petals';

  const handleSaveWishlist = async (hamper: Hamper) => {
    const added = await toggleWishlist({
      id: hamper.id,
      collectionId: collection.id,
      tier: hamper.tier,
      hamperName: `${collection.name} — ${hamper.name}`,
      price: hamper.price,
      image: collection.image,
      addedAt: new Date().toISOString(),
    });
    pushToast({
      title: added ? 'Saved to wishlist' : 'Removed from wishlist',
      description: `${collection.name} — ${hamper.name}`,
      variant: 'info',
    });
  };

  return (
    <div className="relative min-h-screen pb-24 md:pb-14">
      <AmbientBackdrop mood={collection.mood} />
      <Header />

      <main className="relative z-10 mx-auto max-w-6xl px-4 pt-8 sm:px-6 lg:px-8">
        <Link
          to="/collections"
          className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition ${
            isDarkMood
              ? 'border border-gold/30 bg-white/10 text-ivory backdrop-blur-md hover:bg-white/20'
              : 'border border-wine/15 bg-ivory-card/85 text-wine backdrop-blur-md hover:bg-white'
          }`}
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          All Collections
        </Link>

        {/* Collection heading */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          className="mx-auto mt-8 max-w-2xl text-center"
        >
          <span
            className="inline-flex items-center gap-1.5 rounded-full px-4 py-1 text-[11px] font-semibold uppercase tracking-[0.2em] backdrop-blur-md"
            style={{
              backgroundColor: collection.mood.badgeBg,
              color: collection.mood.badgeText,
              border: '1px solid rgba(255,255,255,0.28)',
            }}
          >
            <Sparkles className="h-3.5 w-3.5" />
            Choose Your Hamper
          </span>
          <h1
            className={`mt-4 font-display text-4xl font-bold sm:text-5xl ${
              isDarkMood ? 'text-ivory' : 'text-wine'
            }`}
          >
            {collection.name}
          </h1>
          <p
            className={`mt-3 font-display text-lg italic ${
              isDarkMood ? 'text-ivory/85' : 'text-ink-muted'
            }`}
          >
            &ldquo;{collection.tagline}&rdquo;
          </p>
        </motion.div>

        {/* Three hamper tier cards: Min, Premium, Luxury */}
        <div className="mt-12 grid gap-7 md:grid-cols-3 lg:gap-8">
          {hampers.map((hamper, idx) => {
            const featured = hamper.tier === 'premium';
            const saved = hasWishlist(hamper.id);

            return (
              <motion.article
                key={hamper.id}
                initial={{ opacity: 0, y: 24 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: idx * 0.1, duration: 0.45 }}
                whileHover={{ y: -6 }}
                className={`relative flex flex-col overflow-hidden rounded-[2rem] p-6 sm:p-7 transition-shadow ${
                  isDarkMood
                    ? 'glass-dark text-ivory shadow-luxury'
                    : 'glass-card text-ink shadow-luxury'
                } ${featured ? 'ring-2 ring-gold md:-mt-3 md:mb-3' : ''}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    {hamper.badge ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-gold-gradient px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-wine-900">
                        <Sparkles className="h-3 w-3" />
                        {hamper.badge}
                      </span>
                    ) : (
                      <span
                        className={`inline-block rounded-full px-3 py-1 text-[10px] font-semibold uppercase tracking-wider ${
                          isDarkMood ? 'bg-white/10 text-gold-light' : 'bg-blush text-wine'
                        }`}
                      >
                        {hamper.productCount} Items
                      </span>
                    )}
                    <h2
                      className={`mt-3 font-display text-3xl font-bold ${
                        isDarkMood ? 'text-ivory' : 'text-wine'
                      }`}
                    >
                      {hamper.name}
                    </h2>
                    <p
                      className={`mt-1 text-xs ${
                        isDarkMood ? 'text-ivory/75' : 'text-ink-muted'
                      }`}
                    >
                      {hamper.subtitle}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleSaveWishlist(hamper)}
                    aria-label={saved ? 'Remove from wishlist' : 'Save to wishlist'}
                    className={`rounded-full p-2.5 transition ${
                      isDarkMood
                        ? 'bg-white/10 text-ivory hover:bg-white/20'
                        : 'bg-blush/70 text-wine hover:bg-blush'
                    }`}
                  >
                    <Heart
                      className={`h-4 w-4 ${saved ? 'fill-roseaccent text-roseaccent' : ''}`}
                    />
                  </button>
                </div>

                {/* Tier preview thumbnail */}
                <div className="mt-5 overflow-hidden rounded-2xl border border-gold/25">
                  <img
                    src={collection.image}
                    alt={`${collection.name} ${hamper.name} hamper`}
                    loading="lazy"
                    className="aspect-[16/10] w-full object-cover"
                  />
                </div>

                {/* Highlights */}
                <ul className="mt-5 flex-1 space-y-2.5">
                  {hamper.highlights.map((h) => (
                    <li key={h} className="flex items-start gap-2.5 text-xs leading-relaxed">
                      <span
                        className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full ${
                          isDarkMood ? 'bg-gold/25 text-gold-light' : 'bg-blush text-wine'
                        }`}
                      >
                        <Check className="h-2.5 w-2.5" />
                      </span>
                      <span className={isDarkMood ? 'text-ivory/85' : 'text-ink-muted'}>
                        {h}
                      </span>
                    </li>
                  ))}
                </ul>

                {/* Button with price clearly below it (per spec Section 9) */}
                <div className="mt-7 text-center">
                  <Link
                    to={`/collections/${collection.id}/${hamper.tier}`}
                    className={
                      featured
                        ? 'btn-gold w-full justify-center py-3.5 text-sm'
                        : isDarkMood
                        ? 'inline-flex w-full items-center justify-center gap-2 rounded-full border border-gold/50 bg-white/10 px-6 py-3.5 text-sm font-semibold text-ivory transition hover:bg-gold hover:text-wine-900'
                        : 'btn-primary w-full justify-center py-3.5 text-sm'
                    }
                  >
                    Customise {hamper.name}
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                  <p
                    className={`mt-3 font-display text-2xl font-bold tracking-tight ${
                      isDarkMood ? 'text-gold-light' : 'text-wine'
                    }`}
                  >
                    {formatINR(hamper.price)}
                  </p>
                  <p
                    className={`text-[11px] ${
                      isDarkMood ? 'text-ivory/65' : 'text-ink-soft'
                    }`}
                  >
                    Inclusive of {hamper.productCount} customisable items
                  </p>
                </div>
              </motion.article>
            );
          })}
        </div>
      </main>
      <MobileBottomNav />
    </div>
  );
}
