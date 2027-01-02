import { Sparkles } from 'lucide-react';
import type { Product, ProductCustomisation } from '../../types';

interface ProductCardProps {
  product: Product;
  value: ProductCustomisation;
  onChange: (next: ProductCustomisation) => void;
  isNewInTier?: boolean;
  accentHex?: string;
}

export function ProductCard({
  product,
  value,
  onChange,
  isNewInTier = false,
  accentHex = '#C9A45C',
}: ProductCardProps) {
  const previewPosition =
    product.previewArea === 'bottom'
      ? 'bottom-3 left-1/2 -translate-x-1/2'
      : product.previewArea === 'badge'
      ? 'right-3 bottom-3'
      : product.previewArea === 'corner'
      ? 'left-3 top-3'
      : 'left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2';

  return (
    <article className="glass-card flex h-full flex-col overflow-hidden rounded-3xl shadow-soft transition-all duration-300 hover:shadow-luxury">
      {/* Product image with live personalisation preview */}
      <div className="relative aspect-square w-full overflow-hidden bg-ivory-warm">
        <img
          src={product.image}
          alt={product.name}
          loading="lazy"
          className="h-full w-full object-cover transition-transform duration-500 hover:scale-105"
        />

        {isNewInTier && (
          <span
            className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-wine-900 shadow-sm"
            style={{ backgroundColor: '#F5E5BC', border: `1px solid ${accentHex}` }}
          >
            <Sparkles className="h-3 w-3" />
            Tier Upgrade
          </span>
        )}

        {/* Live personalised name preview badge */}
        {product.allowName && value.nameText.trim() && (
          <div
            className={`pointer-events-none absolute ${previewPosition} max-w-[82%] rounded-full border border-white/50 bg-wine/85 px-3.5 py-1.5 text-ivory shadow-lg backdrop-blur-md transition-all duration-200`}
          >
            <p className="truncate font-display text-xs font-semibold tracking-wider sm:text-[13px]">
              {value.nameText.trim()}
            </p>
          </div>
        )}
      </div>

      {/* Details & customisation controls */}
      <div className="flex flex-1 flex-col gap-3.5 p-5">
        <div>
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-gold-dark">
                {product.category}
              </p>
              <h3 className="font-display text-xl font-bold text-wine">{product.name}</h3>
            </div>
            {product.stock <= product.lowStockThreshold && (
              <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-semibold text-amber-800">
                Only {product.stock} left
              </span>
            )}
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-ink-muted">
            {product.description}
          </p>
        </div>

        {/* Name / Initials */}
        {product.allowName && (
          <div>
            <div className="flex items-center justify-between">
              <label
                htmlFor={`name-${product.id}`}
                className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted"
              >
                Name / Initials
              </label>
              <span className="text-[10px] text-ink-soft">
                {value.nameText.length}/{product.nameMaxLength}
              </span>
            </div>
            <input
              id={`name-${product.id}`}
              type="text"
              maxLength={product.nameMaxLength}
              value={value.nameText}
              onChange={(e) => onChange({ ...value, nameText: e.target.value })}
              placeholder={`Up to ${product.nameMaxLength} chars`}
              className="mt-1 w-full rounded-xl border border-wine/15 bg-white/80 px-3 py-2 text-xs text-ink placeholder:text-ink-soft/60 focus:border-gold focus:outline-none focus:ring-2 focus:ring-gold/25"
            />
          </div>
        )}

        {/* Short note */}
        {product.allowNote && (
          <div>
            <div className="flex items-center justify-between">
              <label
                htmlFor={`note-${product.id}`}
                className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted"
              >
                Short Note (optional)
              </label>
              <span className="text-[10px] text-ink-soft">
                {(value.note ?? '').length}/{product.noteMaxLength}
              </span>
            </div>
            <input
              id={`note-${product.id}`}
              type="text"
              maxLength={product.noteMaxLength}
              value={value.note ?? ''}
              onChange={(e) => onChange({ ...value, note: e.target.value })}
              placeholder="e.g. Tiny heart beside the name"
              className="mt-1 w-full rounded-xl border border-wine/15 bg-white/80 px-3 py-2 text-xs text-ink placeholder:text-ink-soft/60 focus:border-gold focus:outline-none focus:ring-2 focus:ring-gold/25"
            />
          </div>
        )}
      </div>
    </article>
  );
}
