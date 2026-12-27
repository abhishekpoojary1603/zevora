import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import type { Collection } from '../../types';
import { useReducedMotionPref } from '../../hooks/useReducedMotionPref';
import { formatINR } from '../../utils/currency';

interface CollectionCardProps {
  collection: Collection;
  startingPrice: number;
  index: number;
}

export function CollectionCard({
  collection,
  startingPrice,
  index,
}: CollectionCardProps) {
  const reduced = useReducedMotionPref();

  return (
    <motion.div
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.1, duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
    >
      <motion.div
        animate={
          reduced
            ? undefined
            : {
                y: [0, -9, 0],
                rotate: [0, index % 2 === 0 ? 0.45 : -0.45, 0],
              }
        }
        transition={{
          duration: collection.floatDuration,
          delay: collection.floatDelay,
          repeat: Infinity,
          ease: 'easeInOut',
        }}
        whileHover={reduced ? undefined : { y: -12, scale: 1.015 }}
        whileTap={reduced ? undefined : { scale: 0.985 }}
        className="h-full"
      >
        <Link
          to={`/collections/${collection.id}`}
          className="group relative flex h-full flex-col overflow-hidden rounded-[2rem] border border-gold/25 shadow-luxury transition-shadow duration-300 hover:shadow-2xl"
          style={{ background: collection.mood.cardGradient }}
        >
          {/* Image frame */}
          <div className="relative aspect-[4/3] w-full overflow-hidden">
            <img
              src={collection.image}
              alt={collection.name}
              loading={index < 2 ? 'eager' : 'lazy'}
              className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-105"
            />
            <div
              className="pointer-events-none absolute inset-x-0 bottom-0 h-20"
              style={{
                background: `linear-gradient(to top, ${collection.mood.primary}AA, transparent)`,
              }}
            />
            <span
              className="absolute left-4 top-4 rounded-full px-3.5 py-1 text-[11px] font-semibold uppercase tracking-widest backdrop-blur-md"
              style={{
                backgroundColor: collection.mood.badgeBg,
                color: collection.mood.badgeText,
                border: '1px solid rgba(255,255,255,0.28)',
              }}
            >
              From {formatINR(startingPrice)}
            </span>
          </div>

          {/* Copy area */}
          <div className="flex flex-1 flex-col justify-between p-6 sm:p-7">
            <div>
              <h2
                className="font-display text-2xl font-bold tracking-tight sm:text-[1.7rem]"
                style={{ color: collection.mood.textOnCard }}
              >
                {collection.name}
              </h2>
              <p
                className="mt-2 font-display text-[15px] italic leading-snug"
                style={{ color: collection.mood.subtextOnCard }}
              >
                &ldquo;{collection.tagline}&rdquo;
              </p>
              <p
                className="mt-3 text-xs leading-relaxed opacity-85 sm:text-sm"
                style={{ color: collection.mood.subtextOnCard }}
              >
                {collection.description}
              </p>
            </div>

            <div className="mt-6 flex items-center justify-between">
              <span
                className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em]"
                style={{ color: collection.mood.textOnCard }}
              >
                Explore Hampers
                <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1.5" />
              </span>
              <span
                className="h-2.5 w-2.5 rounded-full shadow-sm"
                style={{ backgroundColor: collection.mood.accent }}
              />
            </div>
          </div>
        </Link>
      </motion.div>
    </motion.div>
  );
}
