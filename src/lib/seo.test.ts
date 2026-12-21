import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SITE_URL,
  OFFICIAL_FIRM_FACTS,
  SEO_MANAGED_PAGES,
  buildJsonLdGraph,
  escapeJsonForScript,
  isNoindexRoute,
  isValidGaMeasurementId,
  isValidGscToken,
  normalizeSiteUrl,
  resolvePageSeo,
  sanitizeSeoSettings,
} from './seo';

test('normalizeSiteUrl falls back cleanly and removes trailing slash', () => {
  assert.equal(normalizeSiteUrl('https://lawhammer.legal/'), 'https://lawhammer.legal');
  assert.equal(normalizeSiteUrl('javascript:alert(1)'), DEFAULT_SITE_URL);
  assert.equal(normalizeSiteUrl(''), DEFAULT_SITE_URL);
});

test('SEO defaults contain zero Kurdistan exclusion text', () => {
  const combined = JSON.stringify({ SEO_MANAGED_PAGES, OFFICIAL_FIRM_FACTS });
  assert.equal(/كوردستان|كردستان|باستثناء|Kurdistan/i.test(combined), false);
});

test('SEO_MANAGED_PAGES has unique paths and excludes alias /request from sitemap', () => {
  const paths = SEO_MANAGED_PAGES.map((p) => p.path);
  assert.equal(new Set(paths).size, paths.length);
  const requestPage = SEO_MANAGED_PAGES.find((p) => p.path === '/request');
  assert.equal(requestPage?.includeInSitemap, false);
  const sitemapPaths = SEO_MANAGED_PAGES.filter((p) => p.includeInSitemap !== false).map((p) => p.path);
  assert.equal(sitemapPaths.includes('/request'), false);
  assert.equal(sitemapPaths.includes('/book'), true);
});

test('resolvePageSeo produces unique AR/EN titles, canonicals, and hreflang alternates', () => {
  const arHome = resolvePageSeo({ rawPath: '/ar', siteUrl: 'https://lawhammer.legal' });
  const enHome = resolvePageSeo({ rawPath: '/en', siteUrl: 'https://lawhammer.legal' });
  assert.equal(arHome.dir, 'rtl');
  assert.equal(enHome.dir, 'ltr');
  assert.equal(arHome.robots, 'index, follow');
  assert.equal(enHome.robots, 'index, follow');
  assert.equal(arHome.canonicalUrl, 'https://lawhammer.legal/ar');
  assert.equal(enHome.canonicalUrl, 'https://lawhammer.legal/en');
  assert.notEqual(arHome.title, enHome.title);

  const arServices = resolvePageSeo({ rawPath: '/ar/services', siteUrl: 'https://lawhammer.legal' });
  assert.notEqual(arServices.title, arHome.title);
  assert.equal(arServices.breadcrumbs.length, 2);
});

test('private routes and unknown routes enforce noindex and real 404', () => {
  for (const p of ['/admin', '/ar/admin', '/team-portal', '/team-login', '/track', '/en/track']) {
    assert.equal(isNoindexRoute(p), true);
    const resolved = resolvePageSeo({ rawPath: p, siteUrl: 'https://lawhammer.legal' });
    assert.equal(resolved.robots, 'noindex, nofollow');
    assert.equal(resolved.httpStatus, 200);
  }

  const missing = resolvePageSeo({ rawPath: '/ar/does-not-exist-xyz', siteUrl: 'https://lawhammer.legal' });
  assert.equal(missing.httpStatus, 404);
  assert.equal(missing.robots, 'noindex, nofollow');
});

test('per-page noindex override is respected', () => {
  const resolved = resolvePageSeo({
    rawPath: '/ar/privacy',
    siteUrl: 'https://lawhammer.legal',
    seoSettings: { pageOverrides: { '/privacy': { noindex: true, titleAr: 'عنوان مخصص | مطرقة القانون' } } },
  });
  assert.equal(resolved.robots, 'noindex, nofollow');
  assert.equal(resolved.title, 'عنوان مخصص | مطرقة القانون');
});

test('buildJsonLdGraph emits valid graph with verified facts only and omits private/404 pages', () => {
  const privateSeo = resolvePageSeo({ rawPath: '/admin' });
  assert.equal(buildJsonLdGraph({ seo: privateSeo }), null);

  const memberSeo = resolvePageSeo({
    rawPath: '/en/team/abdulhamid-khalil-mohammed',
    siteUrl: 'https://lawhammer.legal',
    team: [
      {
        slug: 'abdulhamid-khalil-mohammed',
        full_name: 'عبد الحميد خليل محمد',
        full_name_en: 'Abdulhamid Khalil Mohammed',
        job_title: 'محامٍ',
        job_title_en: 'Attorney at Law',
        photo_url: '/uploads/public/member.jpg',
        photo_approved: 1,
        en_published: 1,
      },
    ],
  });

  const graphObj = buildJsonLdGraph({
    seo: memberSeo,
    siteUrl: 'https://lawhammer.legal',
    branding: { phone: '', socialLinks: { linkedin: '', x: '' } },
  }) as { '@graph': Array<Record<string, any>> };

  const types = graphObj['@graph'].map((n) => n['@type']);
  assert.ok(types.includes('Organization'));
  assert.ok(types.includes('LegalService'));
  assert.ok(types.includes('WebSite'));
  assert.ok(types.includes('WebPage'));
  assert.ok(types.includes('BreadcrumbList'));
  assert.ok(types.includes('Person'));

  const legalNode = graphObj['@graph'].find((n) => n['@type'] === 'LegalService')!;
  assert.equal(legalNode.telephone, undefined);
  assert.equal(legalNode.sameAs, undefined);
  assert.equal(legalNode.email, 'info@lawhammer.legal');
});

test('escapeJsonForScript neutralizes closing script tag and XSS payloads', () => {
  const escaped = escapeJsonForScript({ title: '</script><script>alert(1)</script>' });
  assert.equal(escaped.includes('</script>'), false);
  assert.equal(escaped.includes('\\u003c/script\\u003e'), true);
});

test('GA4 and GSC validators and sanitizeSeoSettings reject unsafe input', () => {
  assert.equal(isValidGaMeasurementId('G-AB12CD34EF'), true);
  assert.equal(isValidGaMeasurementId(''), true);
  assert.equal(isValidGaMeasurementId('UA-12345'), false);
  assert.equal(isValidGaMeasurementId('G-123"><script>'), false);

  assert.equal(isValidGscToken('abcDEF_123-456.789'), true);
  assert.equal(isValidGscToken('<script>x</script>'), false);

  const badGa = sanitizeSeoSettings({ gaMeasurementId: 'bad-id' });
  assert.equal(badGa.valid, false);

  const badUrl = sanitizeSeoSettings({ ogImageUrl: 'javascript:alert(1)' });
  assert.equal(badUrl.valid, false);

  const ok = sanitizeSeoSettings({
    defaultTitle: '<b>مطرقة القانون</b>',
    gaMeasurementId: 'g-ab12cd34',
    googleSiteVerification: 'verify_Token-12345',
    pageOverrides: {
      '/services': { noindex: false, titleEn: 'Custom Services' },
      '/unknown-path': { noindex: true },
    },
  });
  assert.equal(ok.valid, true);
  assert.equal(ok.data.defaultTitle, 'مطرقة القانون');
  assert.equal(ok.data.gaMeasurementId, 'G-AB12CD34');
  assert.ok(ok.data.pageOverrides?.['/services']);
  assert.equal(ok.data.pageOverrides?.['/unknown-path'], undefined);
});
