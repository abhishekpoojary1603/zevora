import { useRef, useState } from 'react';
import { Check, ImagePlus, Sparkles, Trash2 } from 'lucide-react';
import type { AddOn, ResinArtSelection } from '../../types';
import { saveMediaFile } from '../../services/mediaStore';
import { useMediaUrl } from '../../hooks/useMediaUrl';
import { formatINR } from '../../utils/currency';
import { useToastStore } from '../../store/useToastStore';

interface ResinArtAddonProps {
  addOn: AddOn;
  value?: ResinArtSelection;
  onChange: (next?: ResinArtSelection) => void;
}

export function ResinArtAddon({ addOn, value, onChange }: ResinArtAddonProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const pushToast = useToastStore((s) => s.push);
  const { url: photoUrl } = useMediaUrl(value?.photoMediaId);
  const isEnabled = Boolean(value);

  const toggle = () => {
    if (isEnabled) {
      onChange(undefined);
      return;
    }
    onChange({
      variant: 'frame',
      nameText: '',
      selectedColor: addOn.colors?.[0] ?? { name: 'Champagne Gold', hex: '#C9A45C' },
    });
  };

  const handleFileChange = async (file?: File) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      pushToast({
        title: 'Please select an image',
        description: 'Only JPG, PNG, or WebP photos are supported.',
        variant: 'error',
      });
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      pushToast({
        title: 'Image too large',
        description: 'Please upload a photo smaller than 8 MB.',
        variant: 'error',
      });
      return;
    }
    setUploading(true);
    try {
      const mediaId = await saveMediaFile(file);
      const base = value ?? {
        variant: 'frame' as const,
        nameText: '',
        selectedColor: addOn.colors?.[0] ?? { name: 'Champagne Gold', hex: '#C9A45C' },
      };
      onChange({ ...base, photoMediaId: mediaId, photoFileName: file.name });
      pushToast({
        title: 'Photo saved locally',
        description: 'Stored safely in IndexedDB for your resin keepsake.',
        variant: 'success',
      });
    } catch {
      pushToast({
        title: 'Could not save photo',
        description: 'Please try a different image.',
        variant: 'error',
      });
    } finally {
      setUploading(false);
    }
  };

  return (
    <section
      className={`glass-card overflow-hidden rounded-[2rem] transition-all duration-300 ${
        isEnabled ? 'border-gold ring-2 ring-gold/30 shadow-luxury' : 'shadow-soft'
      }`}
    >
      <div className="grid gap-6 p-5 sm:p-7 md:grid-cols-[240px_1fr]">
        <div className="relative aspect-square overflow-hidden rounded-2xl bg-ivory-warm md:aspect-auto md:h-full">
          <img
            src={
              photoUrl ||
              (value?.variant === 'keychain'
                ? '/assets/addons/resin-keychain.svg'
                : addOn.image || '/assets/addons/resin-frame.svg')
            }
            alt={addOn.name}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-500 hover:scale-105"
          />
          <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-wine/90 px-3 py-1 text-[11px] font-semibold text-ivory backdrop-blur-sm">
            <Sparkles className="h-3 w-3 text-gold-light" />+{formatINR(addOn.price)}
          </span>
          {isEnabled && value?.nameText && (
            <div
              className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full border border-white/50 px-3.5 py-1 text-xs font-semibold shadow-md backdrop-blur-md"
              style={{
                backgroundColor: `${value.selectedColor.hex}D9`,
                color: value.selectedColor.hex.toUpperCase() === '#EAE5DD' ? '#2B171B' : '#FFF8F1',
              }}
            >
              {value.nameText}
            </div>
          )}
        </div>

        <div className="flex flex-col justify-between gap-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-gold-dark">
                Add-on 1 · Available for all hampers
              </p>
              <h3 className="mt-1 font-display text-2xl font-bold text-wine">{addOn.name}</h3>
              <p className="mt-1 text-sm text-ink-muted">{addOn.description}</p>
            </div>
            <button
              type="button"
              onClick={toggle}
              className={isEnabled ? 'btn-primary px-5 py-2.5 text-xs' : 'btn-secondary px-5 py-2.5 text-xs'}
            >
              {isEnabled ? (
                <>
                  <Check className="h-4 w-4" /> Added
                </>
              ) : (
                `Add Resin Art · +${formatINR(addOn.price)}`
              )}
            </button>
          </div>

          {isEnabled && value && (
            <div className="grid gap-4 rounded-2xl border border-gold/25 bg-ivory/80 p-4 sm:grid-cols-2">
              {/* Variant toggle */}
              <div>
                <span className="label-text">Choose Style</span>
                <div className="grid grid-cols-2 gap-2">
                  {(['frame', 'keychain'] as const).map((v) => {
                    const active = value.variant === v;
                    return (
                      <button
                        key={v}
                        type="button"
                        onClick={() => onChange({ ...value, variant: v })}
                        className={`rounded-xl border px-3 py-2.5 text-xs font-semibold capitalize transition ${
                          active
                            ? 'border-wine bg-wine text-ivory shadow-sm'
                            : 'border-wine/15 bg-white text-wine hover:bg-blush/50'
                        }`}
                      >
                        {v === 'frame' ? 'Frame' : 'Keychain'}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Name */}
              <div>
                <label htmlFor="resin-name" className="label-text">
                  Name / Initials
                </label>
                <input
                  id="resin-name"
                  type="text"
                  maxLength={16}
                  value={value.nameText}
                  onChange={(e) => onChange({ ...value, nameText: e.target.value })}
                  placeholder="e.g. A & R"
                  className="input-field py-2.5 text-xs"
                />
              </div>

              {/* Tint */}
              <div>
                <span className="label-text">Colour Tint ({value.selectedColor.name})</span>
                <div className="flex flex-wrap gap-2">
                  {(addOn.colors ?? []).map((c) => {
                    const active = value.selectedColor.name === c.name;
                    return (
                      <button
                        key={c.name}
                        type="button"
                        title={c.name}
                        aria-label={`Select ${c.name} resin tint`}
                        onClick={() => onChange({ ...value, selectedColor: c })}
                        className={`flex h-7 w-7 items-center justify-center rounded-full border-2 transition ${
                          active ? 'scale-110 border-wine ring-2 ring-gold/45' : 'border-white shadow-sm'
                        }`}
                        style={{ backgroundColor: c.hex }}
                      >
                        {active && (
                          <Check
                            className={`h-3.5 w-3.5 ${
                              c.hex.toUpperCase() === '#EAE5DD' ? 'text-wine' : 'text-white'
                            }`}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Photo upload (IndexedDB) */}
              <div>
                <span className="label-text">Upload Photo (Optional)</span>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => void handleFileChange(e.target.files?.[0])}
                />
                {value.photoMediaId ? (
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-gold/35 bg-white px-3 py-2">
                    <span className="truncate text-xs font-medium text-wine">
                      {value.photoFileName || 'Photo attached'}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onChange({
                          ...value,
                          photoMediaId: undefined,
                          photoFileName: undefined,
                        })
                      }
                      aria-label="Remove uploaded photo"
                      className="rounded-full p-1 text-rose-700 hover:bg-rose-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={() => fileRef.current?.click()}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-wine/30 bg-white px-3 py-2.5 text-xs font-medium text-wine transition hover:border-gold hover:bg-blush/40"
                  >
                    <ImagePlus className="h-4 w-4" />
                    {uploading ? 'Saving photo...' : 'Choose photo from device'}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
