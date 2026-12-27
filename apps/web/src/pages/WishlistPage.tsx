import { Link } from 'react-router-dom';
import { ArrowRight, Heart, Trash2 } from 'lucide-react';
import { CustomerLayout } from '../components/layout/CustomerLayout';
import { EmptyState } from '../components/ui';
import { useWishlistStore } from '../store/useWishlistStore';
import { useToastStore } from '../store/useToastStore';
import { formatINR } from '../utils/currency';

export default function WishlistPage() {
  const { items, remove } = useWishlistStore();
  const pushToast = useToastStore((s) => s.push);

  return (
    <CustomerLayout>
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
        <header className="mb-8">
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-gold-dark">
            Saved For Later
          </p>
          <h1 className="mt-1 font-display text-3xl font-bold text-wine sm:text-4xl">
            Wishlist
          </h1>
        </header>

        {items.length === 0 ? (
          <EmptyState
            icon={<Heart className="h-6 w-6" />}
            title="Nothing saved yet"
            description="Tap the heart icon on any Min, Premium, or Luxury hamper to keep it here for special occasions."
            action={
              <Link to="/collections" className="btn-primary">
                Explore Collections
              </Link>
            }
          />
        ) : (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((item) => (
              <article
                key={item.id}
                className="glass-card overflow-hidden rounded-3xl shadow-soft transition hover:shadow-luxury"
              >
                <img
                  src={item.image}
                  alt={item.hamperName}
                  className="aspect-[4/3] w-full object-cover"
                />
                <div className="p-5">
                  <h2 className="font-display text-xl font-bold text-wine">
                    {item.hamperName}
                  </h2>
                  <p className="mt-1 font-display text-lg font-semibold text-gold-dark">
                    {formatINR(item.price)}
                  </p>
                  <div className="mt-4 flex items-center gap-2">
                    <Link
                      to={`/collections/${item.collectionId}/${item.tier}`}
                      className="btn-primary flex-1 py-2.5 text-xs"
                    >
                      Customise
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                    <button
                      type="button"
                      aria-label="Remove from wishlist"
                      onClick={() => {
                        void remove(item.id);
                        pushToast({ title: 'Removed from wishlist', variant: 'info' });
                      }}
                      className="rounded-full border border-wine/15 p-2.5 text-rose-700 hover:bg-rose-50"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </CustomerLayout>
  );
}
