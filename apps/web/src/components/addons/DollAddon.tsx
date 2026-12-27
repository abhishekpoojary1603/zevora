import { Check, Sparkles } from 'lucide-react';
import type { AddOn, DollSelection } from '../../types';
import { formatINR } from '../../utils/currency';

interface DollAddonProps {
  addOn: AddOn;
  value?: DollSelection;
  onChange: (next?: DollSelection) => void;
}

/**
 * Original stylized silhouette/illustration SVG for Daisy Treatment keepsake dolls.
 * Completely original minimalist fairy-tale art — no copyrighted character designs.
 */
function OriginalFairyDollArt({
  dressHex,
  characterName,
  hairAccent,
}: {
  dressHex: string;
  characterName: string;
  hairAccent: string;
}) {
  const isWhite = dressHex.toUpperCase() === '#F5F2EC';
  return (
    <div className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-b from-[#FFF9DC] via-[#F2EBFF] to-[#FFFFFF] p-4">
      <svg
        viewBox="0 0 180 220"
        className="h-44 w-auto drop-shadow-md transition-all duration-300"
        role="img"
        aria-label={`Original keepsake doll artwork inspired by ${characterName}`}
      >
        {/* Soft halo glow */}
        <circle cx="90" cy="64" r="38" fill="#FFFDF5" opacity="0.85" />
        {/* Tiny stars */}
        <circle cx="38" cy="48" r="2.5" fill="#C9A45C" />
        <circle cx="144" cy="62" r="2" fill="#C9A45C" />
        <circle cx="132" cy="34" r="3" fill="#B8A4DC" opacity="0.7" />
        <circle cx="48" cy="112" r="2" fill="#F0D06B" />

        {/* Back hair flowing */}
        <path
          d="M64 62 C52 84, 52 118, 66 130 L114 130 C128 118, 128 84, 116 62 Z"
          fill="#6E4A3C"
        />
        {/* Subtle braid/ribbon accent */}
        <circle cx="90" cy="38" r="8" fill={hairAccent} opacity="0.85" />
        <path d="M84 35 L90 25 L96 35 Z" fill="#C9A45C" />

        {/* Face */}
        <ellipse cx="90" cy="68" rx="22" ry="24" fill="#F9DFD0" />
        {/* Bangs */}
        <path
          d="M68 62 C70 42, 110 42, 112 62 C104 54, 92 50, 82 54 C76 56, 72 59, 68 62 Z"
          fill="#6E4A3C"
        />
        {/* Eyes & rosy cheeks (chibi minimalist) */}
        <circle cx="82" cy="70" r="2.8" fill="#3D2621" />
        <circle cx="98" cy="70" r="2.8" fill="#3D2621" />
        <circle cx="83" cy="69" r="0.9" fill="#FFFFFF" />
        <circle cx="99" cy="69" r="0.9" fill="#FFFFFF" />
        <ellipse cx="75" cy="76" rx="4.2" ry="2.2" fill="#F2AEB8" opacity="0.65" />
        <ellipse cx="105" cy="76" rx="4.2" ry="2.2" fill="#F2AEB8" opacity="0.65" />
        <path
          d="M86 80 Q90 84 94 80"
          fill="none"
          stroke="#9E5A5E"
          strokeWidth="1.8"
          strokeLinecap="round"
        />

        {/* Neck & shoulders */}
        <rect x="85" y="90" width="10" height="10" rx="4" fill="#F9DFD0" />

        {/* Puff sleeves */}
        <circle cx="67" cy="108" r="10" fill={dressHex} stroke={isWhite ? '#C9A45C' : 'none'} strokeWidth="1" />
        <circle cx="113" cy="108" r="10" fill={dressHex} stroke={isWhite ? '#C9A45C' : 'none'} strokeWidth="1" />

        {/* Bodice */}
        <path
          d="M72 99 L108 99 L104 128 L76 128 Z"
          fill={dressHex}
          stroke={isWhite ? '#C9A45C' : 'rgba(255,255,255,0.5)'}
          strokeWidth="1.2"
        />
        {/* Gold ribbon belt */}
        <rect x="75" y="124" width="30" height="5" rx="2.5" fill="#C9A45C" />

        {/* Full fairy-tale ballgown skirt */}
        <path
          d="M75 129 C54 152, 42 182, 42 198 C68 206, 112 206, 138 198 C138 182, 126 152, 105 129 Z"
          fill={dressHex}
          stroke={isWhite ? '#D5C7A9' : 'rgba(255,255,255,0.55)'}
          strokeWidth="1.4"
        />
        {/* Soft skirt pleats */}
        <path
          d="M84 132 C76 158, 70 180, 68 201 M96 132 C104 158, 110 180, 112 201"
          fill="none"
          stroke={isWhite ? '#D5C7A9' : 'rgba(255,255,255,0.35)'}
          strokeWidth="2"
        />
        {/* Little daisy trim */}
        <circle cx="90" cy="168" r="4" fill="#FFFFFF" />
        <circle cx="90" cy="168" r="1.8" fill="#F0D06B" />
      </svg>

      <span className="mt-1 rounded-full bg-white/85 px-3 py-1 text-[11px] font-semibold text-[#4F3978] shadow-sm">
        {characterName} · Original Art
      </span>
    </div>
  );
}

export function DollAddon({ addOn, value, onChange }: DollAddonProps) {
  const isEnabled = Boolean(value);
  const characters = addOn.characters ?? [];
  const colors = addOn.colors ?? [];

  const activeChar =
    characters.find((c) => c.id === value?.characterId) ?? characters[0];
  const activeColor = value?.selectedColor ?? colors[0];

  const toggle = () => {
    if (isEnabled) {
      onChange(undefined);
      return;
    }
    if (!activeChar || !activeColor) return;
    onChange({
      characterId: activeChar.id,
      characterName: activeChar.name,
      selectedColor: activeColor,
    });
  };

  return (
    <section
      className={`glass-card overflow-hidden rounded-[2rem] transition-all duration-300 ${
        isEnabled ? 'border-gold ring-2 ring-gold/30 shadow-luxury' : 'shadow-soft'
      }`}
    >
      <div className="grid gap-6 p-5 sm:p-7 md:grid-cols-[240px_1fr]">
        <div className="relative h-64 md:h-auto">
          <OriginalFairyDollArt
            dressHex={activeColor?.hex ?? '#F0D06B'}
            characterName={activeChar?.name ?? 'Aurora'}
            hairAccent={activeChar?.accent ?? '#E8A7BA'}
          />
          <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-[#4F3978] px-3 py-1 text-[11px] font-semibold text-white">
            <Sparkles className="h-3 w-3 text-[#F6DF87]" />+{formatINR(addOn.price)}
          </span>
        </div>

        <div className="flex flex-col justify-between gap-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#6D5499]">
                Add-on 3 · Daisy Treatment Exclusive
              </p>
              <h3 className="mt-1 font-display text-2xl font-bold text-wine">{addOn.name}</h3>
              <p className="mt-1 text-sm text-ink-muted">{addOn.description}</p>
            </div>
            <button
              type="button"
              onClick={toggle}
              className={
                isEnabled ? 'btn-primary px-5 py-2.5 text-xs' : 'btn-secondary px-5 py-2.5 text-xs'
              }
            >
              {isEnabled ? (
                <>
                  <Check className="h-4 w-4" /> Added
                </>
              ) : (
                `Add Doll · +${formatINR(addOn.price)}`
              )}
            </button>
          </div>

          {/* Character picker */}
          <div>
            <span className="label-text">Choose Keepsake Character</span>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
              {characters.map((ch) => {
                const selected = activeChar?.id === ch.id;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() =>
                      onChange({
                        characterId: ch.id,
                        characterName: ch.name,
                        selectedColor: activeColor,
                      })
                    }
                    className={`rounded-2xl border px-3 py-2.5 text-left transition ${
                      selected
                        ? 'border-[#6D5499] bg-[#F2EBFF] text-[#3A2857] shadow-sm'
                        : 'border-wine/10 bg-white/80 text-ink hover:border-[#B8A4DC]'
                    }`}
                  >
                    <p className="text-xs font-bold">{ch.name}</p>
                    <p className="mt-0.5 text-[10px] text-ink-muted">{ch.trait}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Dress colour picker */}
          <div>
            <span className="label-text">Choose Dress Colour ({activeColor?.name})</span>
            <div className="flex flex-wrap gap-2.5">
              {colors.map((c) => {
                const selected = activeColor?.name === c.name;
                const isWhite = c.hex.toUpperCase() === '#F5F2EC';
                return (
                  <button
                    key={c.name}
                    type="button"
                    onClick={() =>
                      onChange({
                        characterId: activeChar.id,
                        characterName: activeChar.name,
                        selectedColor: c,
                      })
                    }
                    className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-2 text-xs font-semibold transition ${
                      selected
                        ? 'border-wine bg-wine text-ivory shadow-sm'
                        : 'border-wine/15 bg-white text-ink hover:bg-blush/50'
                    }`}
                  >
                    <span
                      className={`h-4 w-4 rounded-full ${isWhite ? 'border border-stone-300' : ''}`}
                      style={{ backgroundColor: c.hex }}
                    />
                    {c.name}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
