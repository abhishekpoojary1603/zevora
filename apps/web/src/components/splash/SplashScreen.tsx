import { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { BRAND_INFO } from '../../data/catalog';
import { useReducedMotionPref } from '../../hooks/useReducedMotionPref';

const EASE_SILK_OUT: [number, number, number, number] = [0.4, 0, 0.2, 1];

interface SplashScreenProps {
  onComplete: () => void;
}

export function SplashScreen({ onComplete }: SplashScreenProps) {
  const reducedMotion = useReducedMotionPref();
  const videoRef = useRef<HTMLVideoElement>(null);
  const doneRef = useRef(false);
  const [dissolving, setDissolving] = useState(false);

  const finish = useCallback(() => {
    if (doneRef.current) return;
    doneRef.current = true;
    setDissolving(true);
    window.setTimeout(onComplete, 520);
  }, [onComplete]);

  useEffect(() => {
    if (reducedMotion) {
      const t = window.setTimeout(finish, 900);
      return () => window.clearTimeout(t);
    }

    // Attempt autoplay explicitly for mobile browsers that require a promise catch
    const video = videoRef.current;
    if (video) {
      video.muted = true;
      const playPromise = video.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          // If autoplay is blocked (e.g. strict battery saver), proceed smoothly
          window.setTimeout(finish, 1800);
        });
      }
    }

    // Safety fallback so a slow network never traps a visitor on the splash screen
    const maxTimer = window.setTimeout(finish, 15500);
    return () => {
      window.clearTimeout(maxTimer);
    };
  }, [finish, reducedMotion]);

  return (
    <motion.div
      className="fixed inset-0 z-[100] flex items-center justify-center overflow-hidden bg-[#3d1c1d] will-change-[opacity]"
      initial={{ opacity: 1 }}
      animate={{ opacity: dissolving ? 0 : 1 }}
      transition={{ duration: 0.52, ease: EASE_SILK_OUT }}
      style={{
        background:
          'radial-gradient(circle at 50% 50%, #7c4845 0%, #4b1d22 55%, #2a1014 100%)',
      }}
      role="dialog"
      aria-label="Zevora welcome video"
    >
      {reducedMotion ? (
        <div className="flex flex-col items-center px-6 text-center">
          <img
            src={BRAND_INFO.logoPath}
            alt="Zevora logo"
            className="h-36 w-36 rounded-full border-2 border-gold/70 object-cover shadow-luxury"
          />
          <p className="mt-4 font-display text-2xl font-bold tracking-[0.14em] text-ivory">
            ZEVORA
          </p>
        </div>
      ) : (
        <video
          ref={videoRef}
          src={BRAND_INFO.introVideoPath}
          autoPlay
          muted
          playsInline
          preload="auto"
          onEnded={finish}
          onError={finish}
          className="h-full w-full object-contain"
        />
      )}

      {/* Skip button */}
      <button
        type="button"
        onClick={finish}
        className="absolute bottom-7 right-6 z-20 rounded-full border border-white/30 bg-black/45 px-5 py-2 text-xs font-semibold uppercase tracking-widest text-ivory backdrop-blur-md transition duration-200 hover:border-gold hover:bg-black/65 sm:bottom-10 sm:right-10"
      >
        Skip
      </button>
    </motion.div>
  );
}
