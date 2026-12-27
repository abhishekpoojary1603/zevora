import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Heart, Sparkles } from 'lucide-react';
import { BRAND_INFO } from '../../data/catalog';
import { useReducedMotionPref } from '../../hooks/useReducedMotionPref';

const TAGLINE = BRAND_INFO.splashTagline;

// Smooth silk easing curves (zero bounce, zero jitter)
const EASE_SILK_IN: [number, number, number, number] = [0.16, 1, 0.3, 1];
const EASE_SILK_OUT: [number, number, number, number] = [0.4, 0, 0.2, 1];

interface SplashScreenProps {
  onComplete: () => void;
}

export function SplashScreen({ onComplete }: SplashScreenProps) {
  const reducedMotion = useReducedMotionPref();
  const [typedCount, setTypedCount] = useState(reducedMotion ? TAGLINE.length : 0);
  const [dissolving, setDissolving] = useState(false);

  const particles = useMemo(
    () =>
      Array.from({ length: 16 }, (_, i) => ({
        id: i,
        left: `${8 + ((i * 53) % 84)}%`,
        top: `${12 + ((i * 37) % 76)}%`,
        size: 10 + (i % 4) * 4,
        kind: i % 3 === 0 ? 'heart' : i % 3 === 1 ? 'petal' : 'spark',
        delay: (i * 0.12) % 1.1,
        driftX: (i % 2 === 0 ? 1 : -1) * (32 + (i % 4) * 20),
        driftY: -48 - (i % 4) * 24,
        rotate: (i % 2 === 0 ? 1 : -1) * (90 + (i % 3) * 45),
      })),
    []
  );

  useEffect(() => {
    if (reducedMotion) {
      const t = window.setTimeout(onComplete, 900);
      return () => window.clearTimeout(t);
    }

    // Start typing tagline smoothly once the logo settles (~0.65s)
    let typingInterval: number | undefined;
    const startTyping = window.setTimeout(() => {
      typingInterval = window.setInterval(() => {
        setTypedCount((prev) => {
          if (prev >= TAGLINE.length) {
            if (typingInterval) window.clearInterval(typingInterval);
            return prev;
          }
          return prev + 1;
        });
      }, 38);
    }, 650);

    // Begin smooth fade & dissolve at ~2.85s
    const startDissolve = window.setTimeout(() => {
      setDissolving(true);
    }, 2850);

    // Unmount cleanly after exit completes (~3.6s total)
    const endTimer = window.setTimeout(() => {
      onComplete();
    }, 3620);

    return () => {
      window.clearTimeout(startTyping);
      if (typingInterval) window.clearInterval(typingInterval);
      window.clearTimeout(startDissolve);
      window.clearTimeout(endTimer);
    };
  }, [onComplete, reducedMotion]);

  const handleSkip = () => {
    setDissolving(true);
    window.setTimeout(onComplete, 320);
  };

  return (
    <motion.div
      className="fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-hidden bg-gradient-to-br from-[#FFF8F1] via-[#FCECE8] to-[#F7DEC8] px-6 will-change-[opacity]"
      initial={{ opacity: 1 }}
      animate={{ opacity: dissolving ? 0 : 1 }}
      transition={{ duration: 0.72, ease: EASE_SILK_OUT }}
      style={{ backfaceVisibility: 'hidden', transform: 'translateZ(0)' }}
      role="dialog"
      aria-label="Zevora welcome animation"
    >
      {/* Subtle static radial glow */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 45%, rgba(201,164,92,0.22) 0%, rgba(200,75,101,0.08) 38%, transparent 72%)',
        }}
      />

      {/* Ambient drifting hearts, petals & sparkles (GPU transform/opacity only) */}
      {!reducedMotion &&
        particles.map((p) => (
          <motion.div
            key={p.id}
            className="pointer-events-none absolute will-change-transform"
            style={{ left: p.left, top: p.top, backfaceVisibility: 'hidden' }}
            initial={{ opacity: 0, scale: 0.65, x: 0, y: 12, rotate: 0 }}
            animate={
              dissolving
                ? {
                    opacity: 0,
                    scale: 1.18,
                    x: p.driftX * 1.45,
                    y: p.driftY * 1.25,
                    rotate: p.rotate * 1.35,
                  }
                : {
                    opacity: [0, 0.72, 0.45, 0],
                    scale: [0.65, 1, 0.92, 0.78],
                    x: [0, p.driftX * 0.4, p.driftX * 0.75],
                    y: [12, -20, -48],
                    rotate: [0, p.rotate * 0.5, p.rotate],
                  }
            }
            transition={{
              duration: dissolving ? 0.7 : 3.2,
              delay: dissolving ? 0 : p.delay,
              ease: dissolving ? EASE_SILK_OUT : 'easeInOut',
            }}
          >
            {p.kind === 'heart' ? (
              <Heart
                style={{ width: p.size, height: p.size }}
                className="fill-roseaccent/40 text-roseaccent/55"
              />
            ) : p.kind === 'petal' ? (
              <span
                className="block rounded-tl-full rounded-br-full bg-gradient-to-br from-[#F3A8B6] to-[#C84B65]/75"
                style={{ width: p.size, height: p.size * 0.62 }}
              />
            ) : (
              <Sparkles
                style={{ width: p.size, height: p.size }}
                className="text-gold/75"
              />
            )}
          </motion.div>
        ))}

      {/* Main emblem & tagline — pure transform + opacity for zero-shake smoothness */}
      <motion.div
        className="relative z-10 flex w-full max-w-md flex-col items-center text-center will-change-transform"
        initial={{ opacity: 0, scale: reducedMotion ? 1 : 0.92, y: reducedMotion ? 0 : 12 }}
        animate={
          dissolving
            ? { opacity: 0, scale: reducedMotion ? 1 : 1.035, y: reducedMotion ? 0 : -10 }
            : { opacity: 1, scale: 1, y: 0 }
        }
        transition={{
          duration: dissolving ? 0.65 : 1.0,
          ease: dissolving ? EASE_SILK_OUT : EASE_SILK_IN,
        }}
        style={{ backfaceVisibility: 'hidden', transform: 'translateZ(0)' }}
      >
        {/* Logo frame with silky scale + soft veil dissolve (simulates blur-to-sharp without raster shake) */}
        <div className="relative rounded-full p-2">
          <div
            className="shimmer-overlay relative h-44 w-44 overflow-hidden rounded-full border-2 border-gold/75 bg-ivory-card shadow-luxury sm:h-52 sm:w-52"
            style={{
              backfaceVisibility: 'hidden',
              transform: 'translate3d(0, 0, 0)',
              WebkitMaskImage: '-webkit-radial-gradient(white, black)',
            }}
          >
            <img
              src={BRAND_INFO.logoPath}
              alt="Zevora logo"
              className="h-full w-full object-cover"
              style={{ backfaceVisibility: 'hidden', transform: 'translateZ(0)' }}
              decoding="async"
            />
            {/* Soft warm-ivory veil fading out smoothly to mimic blur-to-sharp reveal without filter jitter */}
            {!reducedMotion && (
              <motion.div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 rounded-full bg-ivory/75"
                initial={{ opacity: 0.9 }}
                animate={{ opacity: 0 }}
                transition={{ duration: 0.95, delay: 0.1, ease: EASE_SILK_IN }}
              />
            )}
          </div>

          {/* Single smooth expanding gold ring (no multi-keyframe wobble) */}
          {!reducedMotion && (
            <motion.div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 rounded-full border border-gold/50 will-change-transform"
              initial={{ scale: 0.94, opacity: 0 }}
              animate={
                dissolving
                  ? { scale: 1.18, opacity: 0 }
                  : { scale: 1.07, opacity: [0, 0.55, 0.25] }
              }
              transition={{ duration: dissolving ? 0.65 : 2.1, ease: EASE_SILK_IN }}
            />
          )}
        </div>

        {/* Brand wordmark */}
        <motion.p
          initial={{ opacity: 0, y: reducedMotion ? 0 : 8 }}
          animate={{ opacity: dissolving ? 0 : 1, y: 0 }}
          transition={{
            duration: dissolving ? 0.45 : 0.75,
            delay: dissolving ? 0 : 0.35,
            ease: dissolving ? EASE_SILK_OUT : EASE_SILK_IN,
          }}
          className="mt-6 font-display text-3xl font-bold tracking-[0.14em] text-wine sm:text-4xl"
        >
          ZEVORA
        </motion.p>

        {/* Fixed-height tagline slot so typing never shifts the logo vertically */}
        <div className="mt-3 flex h-[3.5rem] w-full items-start justify-center px-2">
          <p className="font-display text-lg italic leading-snug text-wine-600 sm:text-xl">
            <span className="sr-only">{TAGLINE}</span>
            <span aria-hidden="true">
              {TAGLINE.slice(0, typedCount)}
              {!reducedMotion && !dissolving && typedCount < TAGLINE.length && (
                <motion.span
                  animate={{ opacity: [1, 0, 1] }}
                  transition={{ duration: 0.85, repeat: Infinity, ease: 'linear' }}
                  className="ml-0.5 inline-block h-[1.05em] w-[1.5px] bg-gold align-[-2px]"
                />
              )}
            </span>
          </p>
        </div>
      </motion.div>

      {/* Skip button */}
      <button
        type="button"
        onClick={handleSkip}
        className="absolute bottom-8 right-6 z-20 rounded-full border border-wine/20 bg-ivory-card/90 px-5 py-2 text-xs font-semibold uppercase tracking-widest text-wine backdrop-blur-md transition duration-200 hover:border-gold hover:bg-white sm:bottom-10 sm:right-10"
      >
        Skip
      </button>
    </motion.div>
  );
}
