import { Link } from 'react-router-dom';
import { Heart, Mail, Phone, ShieldCheck } from 'lucide-react';
import { BRAND_INFO } from '../../data/catalog';

export function Footer() {
  return (
    <footer className="mt-20 border-t border-gold/25 bg-wine text-ivory">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:grid-cols-2 sm:px-6 lg:grid-cols-4 lg:px-8">
        <div>
          <div className="flex items-center gap-3">
            <img
              src={BRAND_INFO.logoPath}
              alt="Zevora logo"
              className="h-12 w-12 rounded-full border border-gold/60 object-cover"
            />
            <div>
              <h3 className="font-display text-2xl font-semibold text-ivory">Zevora</h3>
              <p className="text-[11px] uppercase tracking-[0.2em] text-gold-light">
                Gift Hampers & Resin Art
              </p>
            </div>
          </div>
          <p className="mt-4 text-sm leading-relaxed text-ivory/80">
            {BRAND_INFO.splashTagline}. Thoughtfully curated keepsake hampers crafted by hand for every story worth celebrating.
          </p>
        </div>

        <div>
          <h4 className="font-display text-base font-semibold text-gold-light">Collections</h4>
          <ul className="mt-4 space-y-2.5 text-sm text-ivory/80">
            <li>
              <Link to="/collections/gentlemans-affair" className="transition hover:text-gold-light">
                Gentleman&apos;s Affair
              </Link>
            </li>
            <li>
              <Link to="/collections/girls-self-love" className="transition hover:text-gold-light">
                Girls&apos; Self Love
              </Link>
            </li>
            <li>
              <Link to="/collections/a-rose-and-petals" className="transition hover:text-gold-light">
                A Rose and Petals
              </Link>
            </li>
            <li>
              <Link to="/collections/daisy-treatment" className="transition hover:text-gold-light">
                Daisy Treatment
              </Link>
            </li>
          </ul>
        </div>

        <div>
          <h4 className="font-display text-base font-semibold text-gold-light">Information</h4>
          <ul className="mt-4 space-y-2.5 text-sm text-ivory/80">
            <li>
              <Link to="/about" className="transition hover:text-gold-light">About Us</Link>
            </li>
            <li>
              <Link to="/faq" className="transition hover:text-gold-light">FAQ</Link>
            </li>
            <li>
              <Link to="/privacy" className="transition hover:text-gold-light">Privacy Policy</Link>
            </li>
            <li>
              <Link to="/privacy-settings" className="transition hover:text-gold-light">Privacy Settings</Link>
            </li>
            <li>
              <Link to="/terms" className="transition hover:text-gold-light">Terms of Service</Link>
            </li>
            <li>
              <Link to="/shipping-refunds" className="transition hover:text-gold-light">Shipping & Refunds</Link>
            </li>
          </ul>
        </div>

        <div>
          <h4 className="font-display text-base font-semibold text-gold-light">Reach Out</h4>
          <ul className="mt-4 space-y-3 text-sm text-ivory/80">
            <li className="flex items-center gap-2">
              <Mail className="h-4 w-4 text-gold-light" />
              <span>{BRAND_INFO.supportEmail}</span>
            </li>
            <li className="flex items-center gap-2">
              <Phone className="h-4 w-4 text-gold-light" />
              <span>{BRAND_INFO.supportPhone}</span>
            </li>
          </ul>
          <div className="mt-5">
            <Link
              to="/admin"
              className="inline-flex items-center gap-1.5 rounded-full border border-gold/40 px-3.5 py-1.5 text-xs font-medium text-gold-light transition hover:bg-gold/15"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              Admin Portal
            </Link>
          </div>
        </div>
      </div>

      <div className="border-t border-ivory/10 px-4 py-5 pb-24 text-center text-xs text-ivory/65 md:pb-5">
        <p className="inline-flex items-center gap-1.5">
          Crafted with <Heart className="h-3.5 w-3.5 fill-roseaccent text-roseaccent" /> for Zevora · Frontend preview (mock data, localStorage &amp; IndexedDB)
        </p>
      </div>
    </footer>
  );
}
