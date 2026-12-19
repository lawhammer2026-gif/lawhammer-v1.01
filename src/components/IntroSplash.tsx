import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ArrowLeft, ArrowRight, Gavel } from 'lucide-react';
import type { IntroSettings } from '../types/platform';
import { usePlatform } from '../context/PlatformContext';
import { UI_STRINGS } from '../lib/i18n';

const INTRO_SESSION_KEY = 'lh_intro_seen';

export const IntroSplash: React.FC<{
  settings?: IntroSettings;
  logoFallback?: string;
}> = ({ settings, logoFallback }) => {
  const { locale, routePath } = usePlatform();
  const prefersReduced = useReducedMotion();
  const strings = UI_STRINGS[locale];
  const [visible, setVisible] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      try {
        sessionStorage.setItem(INTRO_SESSION_KEY, '1');
      } catch {
        // ignore storage failure
      }
      return false;
    }
    if (
      routePath.startsWith('/admin') ||
      routePath.startsWith('/team-portal') ||
      routePath.startsWith('/team-login')
    ) {
      return false;
    }
    try {
      return sessionStorage.getItem(INTRO_SESSION_KEY) !== '1';
    } catch {
      return false;
    }
  });

  const enabled = settings?.enabled !== false;

  const dismiss = () => {
    try {
      sessionStorage.setItem(INTRO_SESSION_KEY, '1');
    } catch {
      // ignore storage failure
    }
    setVisible(false);
  };

  useEffect(() => {
    if (!visible) return;
    if (!enabled) {
      dismiss();
      return;
    }
    const baseMs =
      typeof settings?.durationMs === 'number' && settings.durationMs >= 1000
        ? Math.min(settings.durationMs, 4500)
        : 2600;
    const timer = window.setTimeout(() => {
      dismiss();
    }, prefersReduced ? 650 : baseMs);
    return () => window.clearTimeout(timer);
  }, [visible, enabled, settings?.durationMs, prefersReduced]);

  const titleEn = settings?.titleEn || 'LAW HAMMER';
  const titleMain =
    locale === 'en'
      ? 'LAW HAMMER — Legal & Consultancy'
      : settings?.titleAr || 'مطرقة القانون للمحاماة والاستشارات القانونية';
  const tagline =
    locale === 'en'
      ? settings?.taglineEn || 'Where Legal Precision Meets Institutional Trust.'
      : settings?.taglineAr || 'حيث تلتقي الخبرة القانونية بالثقة.';
  const logoUrl = settings?.logoUrl || logoFallback || '/assets/law_hammer_emblem_transparent.png';

  return (
    <AnimatePresence>
      {visible && enabled && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label={strings.intro.enterSite}
          data-testid="intro-splash"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: prefersReduced ? 0.2 : 0.65, ease: [0.16, 1, 0.3, 1] }}
          className="fixed inset-0 z-[9000] flex flex-col items-center justify-center overflow-hidden bg-[#111318] px-6 text-center text-[#F7F5F0]"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_45%,rgba(184,154,98,0.18)_0%,rgba(17,19,24,0.92)_56%,#111318_100%)]"
          />

          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-5 md:inset-10 border border-[#B89A62]/20 rounded-2xl"
          />

          <div className="relative z-10 flex max-w-xl flex-col items-center space-y-6">
            <motion.div
              initial={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.9, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
              className="relative flex h-24 w-24 md:h-28 md:w-28 items-center justify-center rounded-2xl border border-[#B89A62]/40 bg-[#181B22]/90 shadow-[0_0_50px_rgba(184,154,98,0.18)]"
            >
              <img
                src={logoUrl}
                alt={strings.firmShort}
                className="h-16 w-16 md:h-20 md:w-20 object-contain"
              />
              {!prefersReduced && (
                <motion.div
                  initial={{ rotate: -26, opacity: 0 }}
                  animate={{ rotate: [0, -18, 0], opacity: [0, 1, 0.9] }}
                  transition={{ duration: 1.15, delay: 0.25, ease: [0.16, 1, 0.3, 1] }}
                  className="absolute -bottom-3 -left-3 flex h-9 w-9 items-center justify-center rounded-xl border border-[#B89A62]/50 bg-[#111318] text-[#B89A62]"
                >
                  <Gavel className="h-4 w-4" />
                </motion.div>
              )}
            </motion.div>

            <motion.div
              initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.65, delay: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="space-y-2.5"
            >
              <p
                dir="ltr"
                className="font-mono-num text-xs md:text-sm font-semibold tracking-[0.35em] text-[#B89A62] uppercase"
              >
                {titleEn}
              </p>
              <h2 className="font-display text-2xl sm:text-3xl md:text-4xl font-bold leading-snug text-[#F7F5F0]">
                {titleMain}
              </h2>
            </motion.div>

            <motion.div
              initial={prefersReduced ? { opacity: 0 } : { scaleX: 0, opacity: 0 }}
              animate={{ scaleX: 1, opacity: 1 }}
              transition={{ duration: 0.7, delay: 0.3, ease: [0.16, 1, 0.3, 1] }}
              className="h-px w-44 bg-gradient-to-r from-transparent via-[#B89A62] to-transparent"
            />

            <motion.p
              initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.42 }}
              className="text-sm md:text-base font-medium text-[#E8E6E1]/90"
            >
              {tagline}
            </motion.p>

            <motion.button
              type="button"
              onClick={dismiss}
              initial={{ opacity: 0.9 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.2 }}
              className="mt-2 inline-flex items-center gap-2 rounded-lg border border-[#B89A62]/50 bg-[#181B22]/90 px-5 py-2.5 text-xs md:text-sm font-semibold text-[#B89A62] transition-colors hover:bg-[#B89A62] hover:text-[#111318] min-h-[44px] cursor-pointer"
            >
              <span>{strings.intro.enterSite}</span>
              {locale === 'en' ? <ArrowRight className="h-4 w-4" /> : <ArrowLeft className="h-4 w-4" />}
            </motion.button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
