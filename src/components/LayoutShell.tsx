import React, { useState } from 'react';
import {
  Home,
  Briefcase,
  BookOpen,
  Users,
  Menu,
  ArrowRight,
  ArrowLeft,
  X,
  Scale,
  Award,
  FileText,
  Phone,
  ShieldCheck,
  Lock,
  CalendarCheck,
  Newspaper,
  FolderKanban,
  Search,
  Globe,
} from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';
import { OfflineIndicator, PWAInstallButton } from './PWAControls';
import { PageTransition } from './MotionPrimitives';
import { UI_STRINGS } from '../lib/i18n';
import { buildBilingualPath } from '../lib/domain';

export const LayoutShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    siteData,
    locale,
    setLocale,
    routePath,
    navigate,
    trackEvent,
    consentGiven,
    acceptAnalyticsConsent,
    authUser,
  } = usePlatform();
  const [moreOpen, setMoreOpen] = useState(false);

  const s = UI_STRINGS[locale];
  const isEn = locale === 'en';
  const branding = siteData?.settings?.branding;

  const navItems =
    siteData?.navigation?.filter((n) => n.location === 'header') || [
      { id: '1', label_ar: 'الرئيسية', label_en: 'Home', href: '/' },
      { id: '2', label_ar: 'الخدمات', label_en: 'Services', href: '/services' },
      { id: '3', label_ar: 'فريق العمل', label_en: 'Team', href: '/team' },
      { id: '4', label_ar: 'المكتبة', label_en: 'Library', href: '/library' },
      { id: '5', label_ar: 'تتبع الطلب', label_en: 'Track Request', href: '/track' },
    ];

  const handleNav = (href: string, label?: string) => {
    setMoreOpen(false);
    if (label) trackEvent('nav_click', label, href);
    navigate(href);
  };

  const toggleLocale = () => {
    const next = isEn ? 'ar' : 'en';
    trackEvent('language_switch', next, routePath);
    setLocale(next);
  };

  const getPageTitle = () => {
    if (routePath === '/') return s.pageTitles.home;
    if (routePath.startsWith('/services')) return s.pageTitles.services;
    if (routePath.startsWith('/team')) return s.pageTitles.team;
    if (routePath === '/director') return s.pageTitles.director;
    if (routePath === '/library') return s.pageTitles.library;
    if (routePath === '/about') return s.pageTitles.about;
    if (routePath === '/consultation') return s.pageTitles.consultation;
    if (routePath === '/book' || routePath === '/request') return s.pageTitles.request;
    if (routePath === '/track') return s.pageTitles.track;
    if (routePath === '/achievements') return s.pageTitles.achievements;
    if (routePath === '/cases') return s.pageTitles.cases;
    if (routePath === '/articles') return s.pageTitles.articles;
    if (routePath === '/research') return s.pageTitles.research;
    if (routePath === '/reports') return s.pageTitles.reports;
    if (routePath === '/contact') return s.pageTitles.contact;
    if (routePath === '/privacy') return s.pageTitles.privacy;
    if (routePath === '/team-login') return s.pageTitles.teamLogin;
    return s.firmShort;
  };

  const moreLinks = [
    { label: s.nav.requestCta, href: '/book', icon: CalendarCheck },
    { label: s.nav.track, href: '/track', icon: Search },
    { label: s.footer.about, href: '/about', icon: Scale },
    { label: s.footer.director, href: '/director', icon: ShieldCheck },
    { label: s.footer.achievements, href: '/achievements', icon: Award },
    { label: s.footer.cases, href: '/cases', icon: FolderKanban },
    { label: s.footer.research, href: '/research', icon: BookOpen },
    { label: s.footer.articles, href: '/articles', icon: Newspaper },
    { label: s.footer.reports, href: '/reports', icon: FileText },
    { label: s.pageTitles.consultation, href: '/consultation', icon: Phone },
    { label: s.footer.contact, href: '/contact', icon: Phone },
    { label: s.footer.privacy, href: '/privacy', icon: Lock },
    {
      label: authUser ? s.footer.portalDashboard : s.pageTitles.teamLogin,
      href: authUser
        ? ['SUPER_ADMIN', 'DIRECTOR', 'ADMIN'].includes(authUser.role)
          ? '/admin'
          : '/team-portal'
        : '/team-login',
      icon: Lock,
    },
  ];

  const isAdminRoute = routePath.startsWith('/admin') || routePath.startsWith('/team-portal');
  if (isAdminRoute) {
    return (
      <div className="min-h-dvh bg-[#111318] text-[#F7F5F0]">
        {children}
        <OfflineIndicator />
      </div>
    );
  }

  return (
    <div className="min-h-dvh flex flex-col bg-[#F7F5F0] text-[#111318]">
      {/* Desktop Top Bar — Strict 3-Zone Contract separated by gap-8 */}
      <header className="hidden md:flex sticky top-0 z-40 h-[72px] items-center justify-between gap-8 border-b border-[#E8E6E1] bg-[#111318]/95 px-8 text-[#F7F5F0] backdrop-blur-md">
        {/* Zone 1: Brand Wordmark */}
        <a
          href={buildBilingualPath('/', locale)}
          onClick={(e) => {
            e.preventDefault();
            handleNav('/', 'brand_logo');
          }}
          className="flex items-center gap-3 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#B89A62]"
        >
          <img
            src={branding?.logoUrl || '/assets/law_hammer_emblem_transparent.png'}
            alt={s.firmShort}
            className="h-9 w-9 object-contain"
          />
          <span className="font-display text-lg font-bold tracking-tight text-[#F7F5F0]">
            {s.firmShort}
          </span>
        </a>

        {/* Zone 2: 5 concise single-line nav links */}
        <nav aria-label="Main navigation" className="flex items-center gap-6 text-sm font-medium text-[#E8E6E1]">
          {navItems.slice(0, 5).map((item) => {
            const label = isEn ? item.label_en || item.label_ar : item.label_ar;
            const active = item.href === '/' ? routePath === '/' : routePath.startsWith(item.href);
            return (
              <a
                key={item.id}
                href={buildBilingualPath(item.href, locale)}
                onClick={(e) => {
                  e.preventDefault();
                  handleNav(item.href, label);
                }}
                className={`relative py-1 whitespace-nowrap shrink-0 transition-colors hover:text-[#B89A62] ${
                  active ? 'text-[#B89A62]' : ''
                }`}
              >
                {label}
                {active && <span className="absolute inset-x-0 -bottom-1 h-0.5 bg-[#B89A62]" />}
              </a>
            );
          })}
        </nav>

        {/* Zone 3: Language Switcher + Primary Action CTA */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            data-testid="lang-switch-desktop"
            onClick={toggleLocale}
            aria-label={s.langToggleAria}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#181B22] px-3 py-2 text-xs font-semibold text-[#F7F5F0] hover:border-[#B89A62]/60 hover:text-[#B89A62] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Globe className="h-3.5 w-3.5 text-[#B89A62]" />
            <span>{s.langToggleLabel}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              trackEvent('cta_request_header', s.nav.requestCta);
              navigate('/book');
            }}
            className="rounded-lg bg-[#B89A62] px-5 py-2.5 text-sm font-semibold text-[#111318] transition-colors hover:bg-[#c8ac77] whitespace-nowrap shrink-0 cursor-pointer"
          >
            {s.nav.requestCta}
          </button>
        </div>
      </header>

      {/* Mobile Compact App Header */}
      <header className="md:hidden sticky top-0 z-40 h-[52px] pt-safe flex items-center justify-between gap-2 border-b border-white/10 bg-[#111318]/95 px-3 text-[#F7F5F0] backdrop-blur-md">
        <div className="flex items-center gap-2 min-w-0">
          {routePath !== '/' ? (
            <button
              type="button"
              aria-label={s.nav.back}
              onClick={() => window.history.back()}
              className="flex h-10 w-10 items-center justify-center rounded-lg hover:bg-white/10 shrink-0"
            >
              {isEn ? (
                <ArrowLeft className="h-5 w-5 text-[#B89A62]" />
              ) : (
                <ArrowRight className="h-5 w-5 text-[#B89A62]" />
              )}
            </button>
          ) : (
            <img
              src={branding?.logoUrl || '/assets/law_hammer_emblem_transparent.png'}
              alt={s.firmShort}
              className="h-7 w-7 object-contain shrink-0"
            />
          )}
          <span className="font-display text-sm font-bold truncate">{getPageTitle()}</span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            data-testid="lang-switch-mobile"
            onClick={toggleLocale}
            className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-[#181B22] px-2.5 py-1.5 text-[11px] font-bold text-[#F7F5F0] min-h-[36px]"
          >
            <Globe className="h-3.5 w-3.5 text-[#B89A62]" />
            <span>{isEn ? 'AR' : 'EN'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              trackEvent('cta_request_mobile', s.nav.requestCtaShort);
              navigate('/book');
            }}
            className="rounded-lg bg-[#B89A62] px-3 py-1.5 text-xs font-bold text-[#111318] whitespace-nowrap shrink-0 min-h-[36px]"
          >
            {s.nav.requestCtaShort}
          </button>
        </div>
      </header>

      {/* Main Content — Keyed by routePath (NOT prefixed path) so switching AR <-> EN preserves form state */}
      <main className="flex-1 pb-20 md:pb-0">
        <PageTransition routeKey={routePath}>{children}</PageTransition>
      </main>

      {/* Footer */}
      <footer className="bg-[#111318] text-[#E8E6E1] border-t border-white/10 pb-24 md:pb-12">
        <div className="mx-auto max-w-7xl px-6 pt-14 pb-10">
          <div className="grid grid-cols-1 gap-10 md:grid-cols-12">
            <div className="md:col-span-4 space-y-4">
              <div className="flex items-center gap-3">
                <img
                  src={branding?.logoUrl || '/assets/law_hammer_emblem_transparent.png'}
                  alt={s.firmShort}
                  className="h-11 w-11 object-contain"
                />
                <div>
                  <p className="font-display text-lg font-bold text-[#F7F5F0]">
                    {isEn
                      ? branding?.firmNameEn || 'LAW HAMMER — LEGAL & CONSULTANCY'
                      : branding?.firmNameAr || 'مطرقة القانون للمحاماة والاستشارات القانونية'}
                  </p>
                  <p className="text-xs tracking-wider text-[#B89A62]">
                    {isEn
                      ? branding?.firmNameAr || 'مطرقة القانون للمحاماة والاستشارات القانونية'
                      : branding?.firmNameEn || 'LAW HAMMER – LEGAL & CONSULTANCY'}
                  </p>
                </div>
              </div>
              <p className="text-sm leading-relaxed text-[#E8E6E1]/80">{s.footer.tagline}</p>
              <div className="pt-2">
                <PWAInstallButton variant="dark" />
              </div>
            </div>

            <div className="md:col-span-2 space-y-3">
              <h3 className="text-sm font-bold text-[#B89A62]">{s.footer.pagesHeading}</h3>
              <ul className="space-y-2 text-sm text-[#E8E6E1]/80">
                <li>
                  <button type="button" onClick={() => handleNav('/about')} className="hover:text-[#B89A62]">
                    {s.footer.about}
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => handleNav('/director')} className="hover:text-[#B89A62]">
                    {s.footer.director}
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => handleNav('/team')} className="hover:text-[#B89A62]">
                    {s.footer.team}
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => handleNav('/achievements')} className="hover:text-[#B89A62]">
                    {s.footer.achievements}
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => handleNav('/cases')} className="hover:text-[#B89A62]">
                    {s.footer.cases}
                  </button>
                </li>
              </ul>
            </div>

            <div className="md:col-span-3 space-y-3">
              <h3 className="text-sm font-bold text-[#B89A62]">{s.footer.servicesHeading}</h3>
              <ul className="space-y-2 text-sm text-[#E8E6E1]/80">
                <li>
                  <button type="button" onClick={() => handleNav('/services')} className="hover:text-[#B89A62]">
                    {s.footer.services}
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => handleNav('/library')} className="hover:text-[#B89A62]">
                    {s.footer.library}
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => handleNav('/research')} className="hover:text-[#B89A62]">
                    {s.footer.research}
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => handleNav('/articles')} className="hover:text-[#B89A62]">
                    {s.footer.articles}
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => handleNav('/reports')} className="hover:text-[#B89A62]">
                    {s.footer.reports}
                  </button>
                </li>
              </ul>
            </div>

            <div className="md:col-span-3 space-y-3">
              <h3 className="text-sm font-bold text-[#B89A62]">{s.footer.contactHeading}</h3>
              <ul className="space-y-2 text-sm text-[#E8E6E1]/80">
                <li>
                  <a
                    href={`mailto:${branding?.email || 'lawhammer2026@gmail.com'}`}
                    onClick={() => trackEvent('click_email', branding?.email || 'lawhammer2026@gmail.com')}
                    className="hover:text-[#B89A62]"
                  >
                    {branding?.email || 'lawhammer2026@gmail.com'}
                  </a>
                </li>
                {branding?.phone && (
                  <li>
                    <a
                      href={`tel:${branding.phone}`}
                      onClick={() => trackEvent('click_phone', branding.phone)}
                      className="font-mono-num hover:text-[#B89A62]"
                    >
                      {branding.phone}
                    </a>
                  </li>
                )}
                <li>
                  {isEn
                    ? branding?.addressEn || 'Baghdad — Republic of Iraq'
                    : branding?.address || 'بغداد — جمهورية العراق'}
                </li>
                <li className="pt-2">
                  <button
                    type="button"
                    onClick={() => handleNav('/book')}
                    className="text-[#B89A62] hover:underline"
                  >
                    {s.footer.submitRequest}
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => handleNav('/track')}
                    className="text-[#E8E6E1]/90 hover:text-[#B89A62]"
                  >
                    {s.footer.trackRequest}
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() =>
                      handleNav(
                        authUser
                          ? ['SUPER_ADMIN', 'DIRECTOR', 'ADMIN'].includes(authUser.role)
                            ? '/admin'
                            : '/team-portal'
                          : '/team-login'
                      )
                    }
                    className="text-xs text-[#E8E6E1]/70 hover:text-[#B89A62]"
                  >
                    {authUser ? s.footer.portalDashboard : s.footer.portalLogin}
                  </button>
                </li>
              </ul>
            </div>
          </div>

          <div className="gold-hairline my-8" />

          <div className="flex flex-col gap-4 text-xs text-[#E8E6E1]/70 md:flex-row md:items-center md:justify-between">
            <div className="flex flex-wrap items-center gap-4">
              <span>
                © {new Date().getFullYear()} {s.footer.rights}
              </span>
              <button type="button" onClick={() => handleNav('/privacy')} className="hover:text-[#B89A62]">
                {s.footer.privacy}
              </button>
              <button type="button" onClick={() => handleNav('/contact')} className="hover:text-[#B89A62]">
                {s.footer.contact}
              </button>
            </div>
            <div className={isEn ? 'text-right' : 'text-left'} dir="ltr">
              <span>Digital Platform Developed in Collaboration with </span>
              <a
                href={branding?.abrazUrl || 'https://iraqabraz.com'}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-[#B89A62] hover:underline"
              >
                ABRAZ
              </a>
              <span> · iraqabraz.com</span>
            </div>
          </div>
        </div>
      </footer>

      {/* Mobile Fixed Bottom Navigation */}
      <nav
        aria-label="Mobile quick navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-white/10 bg-[#111318]/95 text-[#E8E6E1] backdrop-blur-md pb-safe"
      >
        <div className="grid grid-cols-5 h-[56px] items-center">
          {[
            { label: s.nav.home, href: '/', icon: Home },
            { label: s.nav.services, href: '/services', icon: Briefcase },
            { label: s.nav.library, href: '/library', icon: BookOpen },
            { label: s.nav.team, href: '/team', icon: Users },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = tab.href === '/' ? routePath === '/' : routePath.startsWith(tab.href);
            return (
              <button
                key={tab.href}
                type="button"
                onClick={() => handleNav(tab.href, tab.label)}
                className={`flex flex-col items-center justify-center min-h-[44px] gap-0.5 text-[11px] font-medium transition-colors ${
                  active ? 'text-[#B89A62]' : 'text-[#E8E6E1]/80'
                }`}
              >
                <Icon className="h-5 w-5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            className={`flex flex-col items-center justify-center min-h-[44px] gap-0.5 text-[11px] font-medium ${
              moreOpen ? 'text-[#B89A62]' : 'text-[#E8E6E1]/80'
            }`}
          >
            <Menu className="h-5 w-5" />
            <span>{s.nav.more}</span>
          </button>
        </div>
      </nav>

      {/* Mobile "More" Bottom Sheet */}
      {moreOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={s.nav.sectionsTitle}
          className="md:hidden fixed inset-0 z-50 flex items-end bg-black/60 backdrop-blur-sm"
        >
          <div className="w-full max-h-[85dvh] overflow-y-auto rounded-t-3xl border-t border-[#B89A62]/30 bg-[#111318] p-5 pb-safe text-[#F7F5F0]">
            <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-white/20" />
            <div className="flex items-center justify-between pb-3 border-b border-white/10">
              <h2 className="font-display text-base font-bold text-[#B89A62]">{s.nav.sectionsTitle}</h2>
              <button
                type="button"
                aria-label={s.common.close}
                onClick={() => setMoreOpen(false)}
                className="flex h-11 w-11 items-center justify-center rounded-lg hover:bg-white/10"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2.5">
              {moreLinks.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.href}
                    type="button"
                    onClick={() => handleNav(item.href, item.label)}
                    className={`flex items-center gap-2.5 rounded-xl border border-white/10 bg-[#1A1D24] px-3.5 py-3 text-xs font-medium text-[#F7F5F0] min-h-[48px] active:scale-[0.98] ${
                      isEn ? 'text-left' : 'text-right'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0 text-[#B89A62]" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
            <div className="mt-4 flex flex-col items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  toggleLocale();
                  setMoreOpen(false);
                }}
                className="inline-flex items-center gap-2 rounded-lg border border-[#B89A62]/40 bg-[#181B22] px-4 py-2 text-xs font-semibold text-[#B89A62]"
              >
                <Globe className="h-4 w-4" />
                <span>{isEn ? 'التحويل إلى العربية (RTL)' : 'Switch to English (LTR)'}</span>
              </button>
              <PWAInstallButton variant="dark" />
            </div>
          </div>
        </div>
      )}

      {/* Privacy-First Consent Bar */}
      {consentGiven === null && (
        <aside
          aria-label="Privacy settings"
          className="fixed bottom-16 md:bottom-5 right-3 left-3 md:right-auto md:left-5 md:max-w-sm z-30 rounded-xl border border-[#B89A62]/30 bg-[#111318]/95 p-2.5 sm:p-3.5 text-[11px] sm:text-xs text-[#E8E6E1] shadow-2xl backdrop-blur-md"
        >
          <p className="leading-snug sm:leading-relaxed">{s.footer.privacyBanner}</p>
          <div className="mt-2 sm:mt-3 flex items-center gap-2">
            <button
              type="button"
              onClick={() => void acceptAnalyticsConsent(true)}
              className="rounded-lg bg-[#B89A62] px-3.5 py-2 font-semibold text-[#111318] min-h-[36px]"
            >
              {s.footer.acceptAnalytics}
            </button>
            <button
              type="button"
              onClick={() => void acceptAnalyticsConsent(false)}
              className="rounded-lg border border-white/20 px-3.5 py-2 font-medium text-[#E8E6E1] hover:bg-white/10 min-h-[36px]"
            >
              {s.footer.essentialOnly}
            </button>
          </div>
        </aside>
      )}

      <OfflineIndicator />
    </div>
  );
};
