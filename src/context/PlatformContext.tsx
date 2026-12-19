import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import type { AuthUser, SiteDataPayload } from '../types/platform';
import { buildBilingualPath, parseBilingualRoute, type Locale } from '../lib/domain';

interface PlatformContextValue {
  siteData: SiteDataPayload | null;
  loading: boolean;
  locale: Locale;
  setLocale: (next: Locale) => void;
  currentPath: string;
  routePath: string;
  navigate: (path: string) => void;
  refreshSiteData: () => Promise<void>;
  authToken: string | null;
  authUser: AuthUser | null;
  setSession: (token: string | null, user: AuthUser | null) => void;
  logout: () => Promise<void>;
  trackEvent: (eventType: string, targetLabel?: string, targetId?: string) => void;
  consentGiven: boolean | null;
  acceptAnalyticsConsent: (analyticsAccepted: boolean) => Promise<void>;
  favoriteIds: string[];
  toggleFavorite: (id: string) => void;
}

const PlatformContext = createContext<PlatformContextValue | null>(null);

const LANG_PREF_KEY = 'lh_lang';

function resolveInitialLocale(pathname: string): Locale {
  const parsed = parseBilingualRoute(pathname);
  if (parsed.explicitLocale && parsed.locale) {
    return parsed.locale;
  }
  try {
    const saved = localStorage.getItem(LANG_PREF_KEY);
    if (saved === 'en' || saved === 'ar') return saved;
  } catch {
    // ignore storage access issues
  }
  return 'ar';
}

function getAnonymousVisitorId(): string {
  try {
    const key = 'lh_anon_vid';
    let existing = localStorage.getItem(key);
    if (!existing) {
      existing = crypto.randomUUID
        ? crypto.randomUUID()
        : `v-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      localStorage.setItem(key, existing);
    }
    return existing;
  } catch {
    return `v-${Date.now()}`;
  }
}

function getDeviceMetadata() {
  const ua = navigator.userAgent;
  const isMobile = /Mobi|Android|iPhone/i.test(ua);
  const isTablet = /iPad|Tablet/i.test(ua);
  const deviceType = isTablet ? 'Tablet' : isMobile ? 'Mobile' : 'Desktop';

  let osName = 'Other';
  if (/Android/i.test(ua)) osName = 'Android';
  else if (/iPhone|iPad|iPod/i.test(ua)) osName = 'iOS';
  else if (/Windows/i.test(ua)) osName = 'Windows';
  else if (/Mac OS/i.test(ua)) osName = 'macOS';
  else if (/Linux/i.test(ua)) osName = 'Linux';

  let browserName = 'Other';
  if (/Edg\//i.test(ua)) browserName = 'Edge';
  else if (/Chrome\//i.test(ua)) browserName = 'Chrome';
  else if (/Safari\//i.test(ua) && !/Chrome/i.test(ua)) browserName = 'Safari';
  else if (/Firefox\//i.test(ua)) browserName = 'Firefox';

  const navAny = navigator as any;
  const connectionType = navAny?.connection?.effectiveType || '';

  return {
    deviceType,
    osName,
    browserName,
    screenSize: `${window.innerWidth}x${window.innerHeight}`,
    connectionType,
  };
}

function upsertHeadLink(rel: string, href: string, hreflang?: string) {
  const selector = hreflang
    ? `link[rel="${rel}"][hreflang="${hreflang}"]`
    : `link[rel="${rel}"]:not([hreflang])`;
  let el = document.head.querySelector(selector) as HTMLLinkElement | null;
  if (!el) {
    el = document.createElement('link');
    el.rel = rel;
    if (hreflang) el.hreflang = hreflang;
    document.head.appendChild(el);
  }
  el.href = href;
}

function upsertMetaTag(attr: 'name' | 'property', key: string, content: string) {
  let el = document.head.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.content = content;
}

function getSeoMetadata(
  routePath: string,
  locale: Locale,
  siteData: SiteDataPayload | null
): { title: string; description: string } {
  const seo = siteData?.settings?.seo;
  const defaultTitle =
    locale === 'en'
      ? seo?.defaultTitleEn || 'LAW HAMMER | Legal & Consultancy Firm in Iraq'
      : seo?.defaultTitle || 'مطرقة القانون للمحاماة والاستشارات القانونية | LAW HAMMER';
  const defaultDesc =
    locale === 'en'
      ? seo?.defaultDescriptionEn ||
        'Institutional legal consultancy, corporate law, civil and criminal litigation, and governmental representation across the Republic of Iraq (excluding the Kurdistan Region).'
      : seo?.defaultDescription ||
        'نقدم حلولاً قانونية متكاملة للأفراد والشركات في جمهورية العراق من خلال فريق متخصص في القانون المدني والجزائي وقانون الشركات.';

  const routeMap: Record<string, { arTitle: string; enTitle: string; arDesc?: string; enDesc?: string }> = {
    '/': {
      arTitle: defaultTitle,
      enTitle: defaultTitle,
      arDesc: defaultDesc,
      enDesc: defaultDesc,
    },
    '/about': {
      arTitle: 'من نحن ومنهجيتنا المؤسسية | مطرقة القانون',
      enTitle: 'About Us & Institutional Methodology | LAW HAMMER',
    },
    '/services': {
      arTitle: 'الخدمات القانونية | مطرقة القانون',
      enTitle: 'Legal Services & Practice Areas | LAW HAMMER',
    },
    '/team': {
      arTitle: 'فريق المحامين والمستشارين | مطرقة القانون',
      enTitle: 'Legal Team & Counsel | LAW HAMMER',
    },
    '/director': {
      arTitle: 'مدير الشركة | مطرقة القانون',
      enTitle: 'Managing Director | LAW HAMMER',
    },
    '/achievements': {
      arTitle: 'الإنجازات والخبرات المؤسسية | مطرقة القانون',
      enTitle: 'Firm Milestones & Achievements | LAW HAMMER',
    },
    '/cases': {
      arTitle: 'القضايا والخبرات القانونية | مطرقة القانون',
      enTitle: 'Legal Cases & Precedent Experience | LAW HAMMER',
    },
    '/library': {
      arTitle: 'المكتبة القانونية الرقمية | مطرقة القانون',
      enTitle: 'Digital Legal Library | LAW HAMMER',
    },
    '/research': {
      arTitle: 'الأبحاث والدراسات القانونية | مطرقة القانون',
      enTitle: 'Legal Research & Studies | LAW HAMMER',
    },
    '/articles': {
      arTitle: 'المقالات القانونية | مطرقة القانون',
      enTitle: 'Legal Articles & Briefings | LAW HAMMER',
    },
    '/reports': {
      arTitle: 'التقارير القانونية | مطرقة القانون',
      enTitle: 'Legal & Regulatory Reports | LAW HAMMER',
    },
    '/consultation': {
      arTitle: 'طلب استشارة قانونية | مطرقة القانون',
      enTitle: 'Request Legal Consultation | LAW HAMMER',
    },
    '/book': {
      arTitle: 'تقديم طلب خدمة قانونية | مطرقة القانون',
      enTitle: 'Submit Legal Service Request | LAW HAMMER',
    },
    '/request': {
      arTitle: 'تقديم طلب خدمة قانونية | مطرقة القانون',
      enTitle: 'Submit Legal Service Request | LAW HAMMER',
    },
    '/track': {
      arTitle: 'تتبع حالة الطلب القانوني | مطرقة القانون',
      enTitle: 'Track Legal Request Status | LAW HAMMER',
    },
    '/contact': {
      arTitle: 'اتصل بنا | مطرقة القانون',
      enTitle: 'Contact Us | LAW HAMMER',
    },
    '/privacy': {
      arTitle: 'سياسة الخصوصية والشروط | مطرقة القانون',
      enTitle: 'Privacy Policy & Confidentiality | LAW HAMMER',
    },
  };

  if (routePath.startsWith('/services/')) {
    const slug = decodeURIComponent(routePath.replace('/services/', '').split('/')[0]);
    const srv = siteData?.services?.find((s) => s.slug === slug);
    if (srv) {
      const title =
        locale === 'en' && srv.en_published === 1 && srv.title_en
          ? `${srv.seo_title_en || srv.title_en} | LAW HAMMER`
          : `${srv.seo_title || srv.title_ar} | مطرقة القانون`;
      const desc =
        locale === 'en' && srv.en_published === 1 && srv.short_description_en
          ? srv.seo_description_en || srv.short_description_en
          : srv.seo_description || srv.short_description;
      return { title, description: desc || defaultDesc };
    }
  }

  if (routePath.startsWith('/team/')) {
    const slug = decodeURIComponent(routePath.replace('/team/', '').split('/')[0]);
    const member = siteData?.team?.find((m) => m.slug === slug);
    if (member) {
      const name =
        locale === 'en' && member.en_published === 1 && member.full_name_en
          ? member.full_name_en
          : member.full_name;
      return {
        title: `${name} | ${locale === 'en' ? 'LAW HAMMER' : 'مطرقة القانون'}`,
        description:
          locale === 'en' && member.en_published === 1 && member.bio_en
            ? member.bio_en
            : member.bio || defaultDesc,
      };
    }
  }

  const matched = routeMap[routePath];
  if (matched) {
    return {
      title: locale === 'en' ? matched.enTitle : matched.arTitle,
      description: locale === 'en' ? matched.enDesc || defaultDesc : matched.arDesc || defaultDesc,
    };
  }

  return { title: defaultTitle, description: defaultDesc };
}

export const PlatformProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [siteData, setSiteData] = useState<SiteDataPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [currentPath, setCurrentPath] = useState<string>(() => window.location.pathname || '/');
  const [locale, setLocaleState] = useState<Locale>(() =>
    resolveInitialLocale(window.location.pathname || '/')
  );

  // Auth token stored strictly in React memory (never localStorage/sessionStorage)
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);

  const [consentGiven, setConsentGiven] = useState<boolean | null>(() => {
    try {
      const saved = localStorage.getItem('lh_analytics_consent');
      if (saved === 'true') return true;
      if (saved === 'false') return false;
      return null;
    } catch {
      return null;
    }
  });

  const [favoriteIds, setFavoriteIds] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('lh_library_favs') || '[]');
    } catch {
      return [];
    }
  });

  const sessionTokenRef = useRef<string>(
    typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `sess-${Date.now()}`
  );
  const previousPathRef = useRef<string>('');
  const pageEnteredAtRef = useRef<number>(Date.now());

  const parsedRoute = parseBilingualRoute(currentPath);
  const routePath = parsedRoute.routePath;

  const refreshSiteData = useCallback(async () => {
    try {
      const res = await fetch('/api/public/site-data');
      if (res.ok) {
        const data = (await res.json()) as SiteDataPayload;
        setSiteData(data);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshSiteData();
  }, [refreshSiteData]);

  // Synchronize HTML dir/lang + Dynamic Bilingual SEO Meta Tags & hreflang links
  useEffect(() => {
    const dir = locale === 'en' ? 'ltr' : 'rtl';
    document.documentElement.lang = locale;
    document.documentElement.dir = dir;
    document.body.dir = dir;
    try {
      localStorage.setItem(LANG_PREF_KEY, locale);
    } catch {
      // ignore storage errors
    }

    const { title, description } = getSeoMetadata(routePath, locale, siteData);
    document.title = title;
    upsertMetaTag('name', 'description', description);
    upsertMetaTag('property', 'og:title', title);
    upsertMetaTag('property', 'og:description', description);
    upsertMetaTag('property', 'og:locale', locale === 'en' ? 'en_US' : 'ar_IQ');
    upsertMetaTag('name', 'twitter:title', title);
    upsertMetaTag('name', 'twitter:description', description);

    const origin = window.location.origin;
    const isInternalPortal =
      routePath.startsWith('/admin') || routePath.startsWith('/team-portal') || routePath.startsWith('/team-login');

    if (!isInternalPortal) {
      const arHref = `${origin}${buildBilingualPath(routePath, 'ar')}`;
      const enHref = `${origin}${buildBilingualPath(routePath, 'en')}`;
      const canonicalHref = locale === 'en' ? enHref : arHref;
      upsertHeadLink('canonical', canonicalHref);
      upsertHeadLink('alternate', arHref, 'ar');
      upsertHeadLink('alternate', enHref, 'en');
      upsertHeadLink('alternate', arHref, 'x-default');
    }
  }, [locale, routePath, siteData]);

  useEffect(() => {
    const onPopState = () => {
      const nextPath = window.location.pathname || '/';
      setCurrentPath(nextPath);
      const parsed = parseBilingualRoute(nextPath);
      if (parsed.explicitLocale && parsed.locale) {
        setLocaleState(parsed.locale);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const sendAnalytics = useCallback(
    (eventType: string, pagePath: string, targetLabel?: string, targetId?: string, durationSeconds = 0) => {
      const stripped = parseBilingualRoute(pagePath).routePath;
      if (stripped.startsWith('/admin') || stripped.startsWith('/team-portal')) return;
      const meta = getDeviceMetadata();
      const params = new URLSearchParams(window.location.search);

      void fetch('/api/public/analytics/collect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          visitorId: getAnonymousVisitorId(),
          sessionToken: sessionTokenRef.current,
          eventType,
          pagePath: stripped,
          previousPage: previousPathRef.current,
          targetLabel,
          targetId,
          durationSeconds,
          referrer: document.referrer || 'direct',
          utmSource: params.get('utm_source') || '',
          utmMedium: params.get('utm_medium') || '',
          utmCampaign: params.get('utm_campaign') || '',
          analyticsConsent: consentGiven === true,
          ...meta,
        }),
        keepalive: true,
      }).catch(() => {});
    },
    [consentGiven]
  );

  useEffect(() => {
    const now = Date.now();
    const duration = Math.round((now - pageEnteredAtRef.current) / 1000);
    pageEnteredAtRef.current = now;
    sendAnalytics('page_view', routePath, undefined, undefined, duration > 0 ? duration : 0);
    previousPathRef.current = routePath;
  }, [routePath, sendAnalytics]);

  const setLocale = useCallback(
    (next: Locale) => {
      if (next === locale) return;
      setLocaleState(next);
      try {
        localStorage.setItem(LANG_PREF_KEY, next);
      } catch {}

      const parsed = parseBilingualRoute(window.location.pathname || '/');
      const isInternalPortal =
        parsed.routePath.startsWith('/admin') ||
        parsed.routePath.startsWith('/team-portal') ||
        parsed.routePath.startsWith('/team-login');

      if (!isInternalPortal) {
        const nextUrl = `${buildBilingualPath(parsed.routePath, next)}${window.location.search || ''}`;
        window.history.replaceState({}, '', nextUrl);
        setCurrentPath(buildBilingualPath(parsed.routePath, next));
      }
    },
    [locale]
  );

  const navigate = useCallback(
    (path: string) => {
      const parsedTarget = parseBilingualRoute(path);
      const targetLocale: Locale = parsedTarget.explicitLocale && parsedTarget.locale ? parsedTarget.locale : locale;
      const resolvedUrl = buildBilingualPath(parsedTarget.routePath, targetLocale);

      if (parsedTarget.explicitLocale && parsedTarget.locale && parsedTarget.locale !== locale) {
        setLocaleState(parsedTarget.locale);
      }

      if (resolvedUrl === window.location.pathname) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      window.history.pushState({}, '', resolvedUrl);
      setCurrentPath(resolvedUrl);
      window.scrollTo({ top: 0, behavior: 'auto' });
    },
    [locale]
  );

  const setSession = useCallback((token: string | null, user: AuthUser | null) => {
    setAuthToken(token);
    setAuthUser(user);
  }, []);

  const logout = useCallback(async () => {
    if (authToken) {
      await fetch('/api/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
      }).catch(() => {});
    }
    setAuthToken(null);
    setAuthUser(null);
    navigate('/');
  }, [authToken, navigate]);

  const trackEvent = useCallback(
    (eventType: string, targetLabel?: string, targetId?: string) => {
      sendAnalytics(eventType, routePath, targetLabel, targetId, 0);
    },
    [routePath, sendAnalytics]
  );

  const acceptAnalyticsConsent = useCallback(async (analyticsAccepted: boolean) => {
    setConsentGiven(analyticsAccepted);
    try {
      localStorage.setItem('lh_analytics_consent', String(analyticsAccepted));
    } catch {}
    await fetch('/api/public/analytics/consent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        visitorId: getAnonymousVisitorId(),
        analyticsAccepted,
        marketingAccepted: false,
      }),
    }).catch(() => {});
  }, []);

  const toggleFavorite = useCallback((id: string) => {
    setFavoriteIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      try {
        localStorage.setItem('lh_library_favs', JSON.stringify(next));
      } catch {}
      return next;
    });
  }, []);

  return (
    <PlatformContext.Provider
      value={{
        siteData,
        loading,
        locale,
        setLocale,
        currentPath,
        routePath,
        navigate,
        refreshSiteData,
        authToken,
        authUser,
        setSession,
        logout,
        trackEvent,
        consentGiven,
        acceptAnalyticsConsent,
        favoriteIds,
        toggleFavorite,
      }}
    >
      {children}
    </PlatformContext.Provider>
  );
};

export function usePlatform() {
  const ctx = useContext(PlatformContext);
  if (!ctx) throw new Error('usePlatform must be used within PlatformProvider');
  return ctx;
}
