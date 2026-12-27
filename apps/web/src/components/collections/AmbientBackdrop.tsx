import { useMemo } from 'react';
import { Heart, Sparkles } from 'lucide-react';
import type { CollectionMood } from '../../types';
import { useReducedMotionPref } from '../../hooks/useReducedMotionPref';

interface AmbientBackdropProps {
  mood: CollectionMood;
  intensity?: 'subtle' | 'normal';
}

export function AmbientBackdrop({ mood, intensity = 'normal' }: AmbientBackdropProps) {
  const reduced = useReducedMotionPref();
  const count = intensity === 'subtle' ? 12 : 20;

  const items = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        id: i,
        left: `${(i * 47 + 7) % 94}%`,
        top: `${(i * 31 + 5) % 90}%`,
        size: 8 + (i % 4) * 5,
        duration: 7 + (i % 6) * 2.1,
        delay: -(i * 1.1),
        opacity: 0.25 + (i % 4) * 0.14,
      })),
    [count]
  );

  return (
    <div
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden"
      style={{ background: mood.backdropGradient }}
      aria-hidden="true"
    >
      {!reduced &&
        items.map((item) => {
          if (mood.particleType === 'gold-dust') {
            return (
              <span
                key={item.id}
                className="absolute rounded-full"
                style={{
                  left: item.left,
                  top: item.top,
                  width: item.size * 0.65,
                  height: item.size * 0.65,
                  background:
                    'radial-gradient(circle, #F5E5BC 0%, #C9A45C 55%, rgba(201,164,92,0) 100%)',
                  boxShadow: '0 0 12px rgba(227, 201, 141, 0.55)',
                  opacity: item.opacity,
                  animation: `driftSparkle ${item.duration}s ease-in-out ${item.delay}s infinite`,
                }}
              />
            );
          }

          if (mood.particleType === 'hearts') {
            return (
              <span
                key={item.id}
                className="absolute"
                style={{
                  left: item.left,
                  top: 0,
                  opacity: item.opacity,
                  animation: `floatParticle ${item.duration + 3}s linear ${item.delay}s infinite`,
                }}
              >
                <Heart
                  style={{ width: item.size + 4, height: item.size + 4 }}
                  className="fill-[#E88B9D]/50 text-[#C84B65]/45"
                />
              </span>
            );
          }

          if (mood.particleType === 'petals') {
            return (
              <span
                key={item.id}
                className="absolute rounded-tl-full rounded-br-full"
                style={{
                  left: item.left,
                  top: 0,
                  width: item.size + 4,
                  height: (item.size + 4) * 0.62,
                  background:
                    item.id % 2 === 0
                      ? 'linear-gradient(135deg, #F8CBD3 0%, #C84B65 90%)'
                      : 'linear-gradient(135deg, #D93855 0%, #7D1528 95%)',
                  opacity: item.opacity + 0.12,
                  boxShadow: '0 2px 10px rgba(0,0,0,0.16)',
                  animation: `fallPetal ${item.duration + 2}s linear ${item.delay}s infinite`,
                }}
              />
            );
          }

          // daisies & sparkles
          return item.id % 3 === 0 ? (
            <span
              key={item.id}
              className="absolute"
              style={{
                left: item.left,
                top: item.top,
                opacity: item.opacity + 0.1,
                animation: `driftSparkle ${item.duration}s ease-in-out ${item.delay}s infinite`,
              }}
            >
              <Sparkles
                style={{ width: item.size + 3, height: item.size + 3 }}
                className="text-[#C9A45C]"
              />
            </span>
          ) : (
            <svg
              key={item.id}
              viewBox="0 0 32 32"
              className="absolute"
              style={{
                left: item.left,
                top: 0,
                width: item.size + 12,
                height: item.size + 12,
                opacity: item.opacity + 0.18,
                animation: `floatParticle ${item.duration + 4}s linear ${item.delay}s infinite`,
              }}
            >
              {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
                <ellipse
                  key={deg}
                  cx="16"
                  cy="7.5"
                  rx="3.3"
                  ry="6"
                  fill="#FFFFFF"
                  transform={`rotate(${deg} 16 16)`}
                />
              ))}
              <circle cx="16" cy="16" r="4.6" fill="#F2CF5E" />
            </svg>
          );
        })}
    </div>
  );
}
