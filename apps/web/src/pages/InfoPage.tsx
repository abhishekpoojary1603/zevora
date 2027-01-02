import { useState } from 'react';
import { ChevronDown, Mail, Send, Sparkles } from 'lucide-react';
import { CustomerLayout } from '../components/layout/CustomerLayout';
import {
  FAQ_ITEMS,
  PLACEHOLDER_LEGAL_NOTICE,
  PRIVACY_SECTIONS,
  SHIPPING_REFUND_SECTIONS,
  TERMS_SECTIONS,
} from '../data/legal';
import { BRAND_INFO } from '../data/catalog';
import { submitContactMessage } from '../services/feedbackService';
import { useToastStore } from '../store/useToastStore';

export type InfoPageKind =
  | 'about'
  | 'contact'
  | 'faq'
  | 'privacy'
  | 'terms'
  | 'shipping-refunds';

export default function InfoPage({ kind }: { kind: InfoPageKind }) {
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const pushToast = useToastStore((s) => s.push);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);

  const handleContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.includes('@') || !message.trim()) {
      pushToast({
        title: 'Please fill name, valid email, and message',
        variant: 'error',
      });
      return;
    }
    setSending(true);
    try {
      await submitContactMessage({ name, email, subject: subject || 'General inquiry', message });
      setName('');
      setEmail('');
      setSubject('');
      setMessage('');
      pushToast({
        title: 'Message received!',
        description: 'Our team will get back to you shortly.',
        variant: 'success',
      });
    } finally {
      setSending(false);
    }
  };

  const renderPolicy = (title: string, sections: { title: string; body: string }[]) => (
    <div className="space-y-6">
      <div className="rounded-2xl border border-amber-200 bg-amber-50/90 px-4 py-3 text-xs font-medium text-amber-900">
        {PLACEHOLDER_LEGAL_NOTICE}
      </div>
      <h1 className="font-display text-4xl font-bold text-wine">{title}</h1>
      <div className="glass-card space-y-6 rounded-3xl p-6 shadow-soft sm:p-8">
        {sections.map((s) => (
          <section key={s.title}>
            <h2 className="font-display text-xl font-bold text-wine">{s.title}</h2>
            <p className="mt-2 text-sm leading-relaxed text-ink-muted">{s.body}</p>
          </section>
        ))}
      </div>
    </div>
  );

  return (
    <CustomerLayout>
      <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
        {kind === 'about' && (
          <div className="space-y-8">
            <div className="glass-card rounded-[2rem] p-8 text-center shadow-luxury sm:p-12">
              <img
                src={BRAND_INFO.logoPath}
                alt="Zevora"
                className="mx-auto h-28 w-28 rounded-full border-2 border-gold/60 object-cover shadow-soft"
              />
              <span className="mt-5 inline-flex items-center gap-1.5 rounded-full bg-blush px-4 py-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-wine">
                <Sparkles className="h-3.5 w-3.5 text-gold-dark" />
                Our Story
              </span>
              <h1 className="mt-3 font-display text-4xl font-bold text-wine">
                {BRAND_INFO.splashTagline}
              </h1>
              <p className="mx-auto mt-4 max-w-2xl text-sm leading-relaxed text-ink-muted sm:text-base">
                Zevora began with a simple belief: gifting should never feel generic or rushed. Whether it is a quiet thank-you, an anniversary, or a gentle reminder of self-love, every hamper is thoughtfully composed, personalised by name, and wrapped by hand with satin ribbons and preserved blooms.
              </p>
              <div className="mt-8 grid gap-4 text-left sm:grid-cols-3">
                {[
                  { title: '4 Signature Moods', body: 'Each collection has its own palette, storytelling card, and keepsake curation.' },
                  { title: 'Bespoke Personalisation', body: 'Names, initials, shades, notes, and custom Resin Art photo keepsakes.' },
                  { title: 'Careful Craftsmanship', body: 'Orders are reviewed, hand-packed, and quality checked before leaving our studio.' },
                ].map((c) => (
                  <div key={c.title} className="rounded-2xl bg-blush/50 p-4">
                    <h3 className="font-display text-lg font-bold text-wine">{c.title}</h3>
                    <p className="mt-1 text-xs leading-relaxed text-ink-muted">{c.body}</p>
                  </div>
                ))}
              </div>
              <a
                href={`mailto:${BRAND_INFO.supportEmail}`}
                className="mt-6 inline-flex items-center gap-2 rounded-full border border-gold/40 bg-white px-5 py-2 text-xs font-semibold text-wine transition hover:bg-blush/50"
              >
                <Mail className="h-4 w-4 text-gold-dark" />
                {BRAND_INFO.supportEmail}
              </a>
              <p className="mt-4 text-[11px] text-ink-soft">
                Placeholder brand copy — replace with Zevora&apos;s founding story before launch.
              </p>
            </div>
          </div>
        )}

        {kind === 'contact' && (
          <div className="grid gap-8 md:grid-cols-[1fr_1.3fr]">
            <div className="space-y-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-gold-dark">
                Get In Touch
              </p>
              <h1 className="font-display text-4xl font-bold text-wine">
                Let&apos;s plan a surprise together
              </h1>
              <p className="text-sm leading-relaxed text-ink-muted">
                Questions about bulk orders, custom dates, or resin art photos? Send us a note and we will reply within 24 hours.
              </p>
              <div className="glass-card space-y-3 rounded-3xl p-5 text-sm text-wine">
                <a
                  href={`mailto:${BRAND_INFO.supportEmail}`}
                  className="flex items-center gap-2.5 transition hover:text-gold-dark"
                >
                  <Mail className="h-4 w-4 text-gold-dark" />
                  {BRAND_INFO.supportEmail}
                </a>
              </div>
            </div>

            <form
              onSubmit={handleContact}
              className="glass-card space-y-4 rounded-3xl p-6 shadow-luxury sm:p-8"
            >
              <div>
                <label htmlFor="c-name" className="label-text">Your Name *</label>
                <input id="c-name" value={name} onChange={(e) => setName(e.target.value)} className="input-field" />
              </div>
              <div>
                <label htmlFor="c-email" className="label-text">Email *</label>
                <input id="c-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="input-field" />
              </div>
              <div>
                <label htmlFor="c-subject" className="label-text">Subject</label>
                <input id="c-subject" value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Custom date, bulk gift order..." className="input-field" />
              </div>
              <div>
                <label htmlFor="c-msg" className="label-text">Message *</label>
                <textarea id="c-msg" rows={4} value={message} onChange={(e) => setMessage(e.target.value)} className="input-field resize-none" />
              </div>
              <button type="submit" disabled={sending} className="btn-primary w-full py-3.5">
                <Send className="h-4 w-4" />
                {sending ? 'Sending...' : 'Send Message'}
              </button>
            </form>
          </div>
        )}

        {kind === 'faq' && (
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-gold-dark">
              Questions &amp; Answers
            </p>
            <h1 className="mt-1 font-display text-4xl font-bold text-wine">
              Frequently Asked Questions
            </h1>
            <div className="mt-8 space-y-3">
              {FAQ_ITEMS.map((item, idx) => {
                const open = openFaq === idx;
                return (
                  <div
                    key={item.q}
                    className="glass-card overflow-hidden rounded-2xl shadow-sm"
                  >
                    <button
                      type="button"
                      onClick={() => setOpenFaq(open ? null : idx)}
                      aria-expanded={open}
                      className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left font-display text-lg font-semibold text-wine"
                    >
                      <span>{item.q}</span>
                      <ChevronDown
                        className={`h-5 w-5 shrink-0 text-gold-dark transition-transform ${
                          open ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                    {open && (
                      <div className="border-t border-gold/15 px-5 py-4 text-sm leading-relaxed text-ink-muted">
                        {item.a}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {kind === 'privacy' && renderPolicy('Privacy Policy', PRIVACY_SECTIONS)}
        {kind === 'terms' && renderPolicy('Terms of Service', TERMS_SECTIONS)}
        {kind === 'shipping-refunds' &&
          renderPolicy('Shipping & Refund Policy', SHIPPING_REFUND_SECTIONS)}
      </div>
    </CustomerLayout>
  );
}
