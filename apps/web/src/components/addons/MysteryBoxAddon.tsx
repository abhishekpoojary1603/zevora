import { motion } from 'framer-motion';
import { Check, Gift, Lock, Sparkles } from 'lucide-react';
import type { AddOn, MysteryBoxSelection } from '../../types';
import { formatINR } from '../../utils/currency';
import { useReducedMotionPref } from '../../hooks/useReducedMotionPref';

interface MysteryBoxAddonProps {
  addOn: AddOn;
  value?: MysteryBoxSelection;
  onChange: (next?: MysteryBoxSelection) => void;
}

export function MysteryBoxAddon({ addOn, value, onChange }: MysteryBoxAddonProps) {
  const reduced = useReducedMotionPref();
  const isAdded = Boolean(value?.added);

  return (
    <section
      className={`glass-card overflow-hidden rounded-[2rem] transition-all duration-300 ${
        isAdded ? 'border-gold ring-2 ring-gold/30 shadow-luxury' : 'shadow-soft'
      }`}
    >
      <div className="grid items-center gap-6 p-5 sm:p-7 md:grid-cols-[240px_1fr]">
        {/* Animated closed gift box */}
        <div className="relative flex aspect-square flex-col items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-br from-wine via-wine-600 to-roseaccent p-6 text-ivory">
          {!reduced && (
            <>
              <motion.span
                className="absolute left-6 top-6 text-gold-light"
                animate={{ opacity: [0.3, 1, 0.3], scale: [0.8, 1.2, 0.8] }}
                transition={{ duration: 2.6, repeat: Infinity }}
              >
                <Sparkles className="h-4 w-4" />
              </motion.span>
              <motion.span
                className="absolute bottom-7 right-7 text-gold-light"
                animate={{ opacity: [0.2, 0.9, 0.2], scale: [0.75, 1.15, 0.75] }}
                transition={{ duration: 3, delay: 0.9, repeat: Infinity }}
              >
                <Sparkles className="h-5 w-5" />
              </motion.span>
            </>
          )}

          <motion.div
            animate={
              reduced
                ? undefined
                : isAdded
                ? { rotate: [0, -5, 5, -3, 3, 0], scale: [1, 1.06, 1] }
                : { y: [0, -5, 0] }
            }
            transition={{
              duration: isAdded ? 1.4 : 2.8,
              repeat: Infinity,
              repeatDelay: isAdded ? 1.2 : 0,
              ease: 'easeInOut',
            }}
            className="flex h-24 w-24 items-center justify-center rounded-3xl border border-gold/50 bg-ivory/15 shadow-gold backdrop-blur-sm"
          >
            <Gift className="h-12 w-12 text-gold-light" />
          </motion.div>

          <span className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-gold/40 bg-wine-900/50 px-3 py-1 text-[10px] font-semibold uppercase tracking-widest text-gold-shimmer">
            <Lock className="h-3 w-3" /> Contents Secret
          </span>
        </div>

        <div className="flex flex-col justify-between gap-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-gold-dark">
                Add-on 2 · Surprise sealed box
              </p>
              <h3 className="mt-1 font-display text-2xl font-bold text-wine">{addOn.name}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
                {addOn.description}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onChange(isAdded ? undefined : { added: true })}
              className={
                isAdded ? 'btn-primary px-5 py-2.5 text-xs' : 'btn-gold px-5 py-2.5 text-xs'
              }
            >
              {isAdded ? (
                <>
                  <Check className="h-4 w-4" /> Sealed &amp; Added
                </>
              ) : (
                `Add Mystery Box · +${formatINR(addOn.price)}`
              )}
            </button>
          </div>

          <div className="rounded-2xl border border-gold/25 bg-blush/50 px-4 py-3 text-xs text-wine">
            <strong>No spoilers!</strong> Your mystery box stays sealed inside the hamper — not even the invoice reveals what&apos;s tucked inside.
          </div>
        </div>
      </div>
    </section>
  );
}
