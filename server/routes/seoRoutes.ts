import { Router } from 'express';
import { db, newId, recordAuditLog } from '../db/database';
import { requireAuth, requireRoles } from '../security/middleware';
import {
  DEFAULT_SITE_URL,
  SEO_MANAGED_PAGES,
  buildJsonLdGraph,
  escapeHtmlAttr,
  escapeHtmlText,
  escapeJsonForScript,
  normalizeSiteUrl,
  resolvePageSeo,
  sanitizeSeoSettings,
  type SeoBrandingInput,
  type SeoEntityMember,
  type SeoEntityService,
  type SeoSettings,
} from '../../src/lib/seo';

const router = Router();

function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function loadSeoDataFromDb(): {
  seoSettings: SeoSettings;
  branding: SeoBrandingInput;
  services: Array<SeoEntityService & { updated_at?: string }>;
  team: Array<SeoEntityMember & { updated_at?: string }>;
  seoUpdatedAt?: string;
} {
  const seoRow = db
    .prepare("SELECT setting_value, updated_at FROM site_settings WHERE setting_key = 'seo'")
    .get() as { setting_value: string; updated_at?: string } | undefined;
  const brandingRow = db
    .prepare("SELECT setting_value FROM site_settings WHERE setting_key = 'branding'")
    .get() as { setting_value: string } | undefined;

  const seoSettings = safeJsonParse<SeoSettings>(seoRow?.setting_value, {});
  const branding = safeJsonParse<SeoBrandingInput>(brandingRow?.setting_value, {});

  const rawServices = db
    .prepare(
      `SELECT slug, title_ar, title_en, short_description, short_description_en,
              seo_title, seo_title_en, seo_description, seo_description_en,
              cover_image_url, en_published, updated_at
       FROM services
       WHERE is_published = 1 AND deleted_at IS NULL
       ORDER BY display_order ASC`
    )
    .all() as unknown as Array<SeoEntityService & { updated_at?: string }>;

  const rawTeam = db
    .prepare(
      `SELECT slug, full_name, full_name_en, job_title, job_title_en, bio, bio_en,
              specializations, specializations_en, photo_url, photo_approved, is_director,
              en_published, updated_at
       FROM team_members
       WHERE is_published = 1 AND deleted_at IS NULL
       ORDER BY display_order ASC`
    )
    .all() as Array<any>;

  const team: Array<SeoEntityMember & { updated_at?: string }> = rawTeam.map((m) => ({
    ...m,
    specializations: safeJsonParse<string[]>(m.specializations, []),
    specializations_en: safeJsonParse<string[]>(m.specializations_en, []),
  }));

  return {
    seoSettings,
    branding,
    services: rawServices,
    team,
    seoUpdatedAt: seoRow?.updated_at,
  };
}

export function getEffectiveSiteUrl(reqProtocol?: string, reqHost?: string): string {
  const configured = process.env.APP_URL || process.env.SITE_URL;
  if (configured && configured.trim()) {
    return normalizeSiteUrl(configured);
  }
  if (process.env.NODE_ENV === 'production') {
    const { branding } = loadSeoDataFromDb();
    return normalizeSiteUrl(branding.domain || DEFAULT_SITE_URL);
  }
  if (reqProtocol && reqHost && !reqHost.startsWith('localhost') && !reqHost.startsWith('127.0.0.1')) {
    return normalizeSiteUrl(`${reqProtocol}://${reqHost}`);
  }
  return DEFAULT_SITE_URL;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function formatLastmod(iso?: string): string | null {
  if (!iso) return null;
  const datePart = iso.slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(datePart) ? datePart : null;
}

export function generateSitemapXml(baseUrl: string): string {
  const normalized = normalizeSiteUrl(baseUrl);
  const siteUrl = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(normalized)
    ? normalized
    : normalized.replace(/^http:\/\//i, 'https://');
  const { seoSettings, services, team, seoUpdatedAt } = loadSeoDataFromDb();
  const overrides = seoSettings.pageOverrides || {};
  const entries: string[] = [];
  const seenUrls = new Set<string>();

  const appendBilingualEntry = (
    relPath: string,
    includeEn: boolean,
    changefreq: string,
    priority: string,
    lastmod?: string | null
  ) => {
    const cleanRel = relPath === '/' ? '' : relPath.replace(/\/+$/, '');
    const arUrl = `${siteUrl}/ar${cleanRel}`;
    const enUrl = `${siteUrl}/en${cleanRel}`;
    const alternates = [
      `    <xhtml:link rel="alternate" hreflang="ar" href="${escapeXml(arUrl)}" />`,
      ...(includeEn ? [`    <xhtml:link rel="alternate" hreflang="en" href="${escapeXml(enUrl)}" />`] : []),
      `    <xhtml:link rel="alternate" hreflang="x-default" href="${escapeXml(arUrl)}" />`,
    ].join('\n');
    const lastmodTag = lastmod ? `\n    <lastmod>${escapeXml(lastmod)}</lastmod>` : '';

    if (!seenUrls.has(arUrl)) {
      seenUrls.add(arUrl);
      entries.push(
        `  <url>\n    <loc>${escapeXml(arUrl)}</loc>${lastmodTag}\n${alternates}\n    <changefreq>${changefreq}</changefreq>\n    <priority>${priority}</priority>\n  </url>`
      );
    }
    if (includeEn && !seenUrls.has(enUrl)) {
      seenUrls.add(enUrl);
      entries.push(
        `  <url>\n    <loc>${escapeXml(enUrl)}</loc>${lastmodTag}\n${alternates}\n    <changefreq>${changefreq}</changefreq>\n    <priority>${priority}</priority>\n  </url>`
      );
    }
  };

  for (const page of SEO_MANAGED_PAGES) {
    if (page.includeInSitemap === false) continue;
    if (overrides[page.path]?.noindex) continue;
    appendBilingualEntry(page.path, true, page.changefreq, page.priority, formatLastmod(seoUpdatedAt));
  }

  if (!overrides['/services']?.noindex) {
    for (const s of services) {
      if (!s.slug) continue;
      appendBilingualEntry(
        `/services/${encodeURIComponent(s.slug)}`,
        s.en_published === 1,
        'weekly',
        '0.8',
        formatLastmod(s.updated_at)
      );
    }
  }

  if (!overrides['/team']?.noindex) {
    for (const m of team) {
      if (!m.slug) continue;
      appendBilingualEntry(
        `/team/${encodeURIComponent(m.slug)}`,
        m.en_published === 1,
        'monthly',
        '0.7',
        formatLastmod(m.updated_at)
      );
    }
  }

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${entries.join('\n')}\n</urlset>\n`;
}

export function generateRobotsTxt(baseUrl: string): string {
  const normalized = normalizeSiteUrl(baseUrl);
  const siteUrl = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(normalized)
    ? normalized
    : normalized.replace(/^http:\/\//i, 'https://');
  return [
    'User-agent: *',
    'Allow: /',
    'Disallow: /admin',
    'Disallow: /ar/admin',
    'Disallow: /en/admin',
    'Disallow: /team-portal',
    'Disallow: /ar/team-portal',
    'Disallow: /en/team-portal',
    'Disallow: /team-login',
    'Disallow: /ar/team-login',
    'Disallow: /en/team-login',
    'Disallow: /track',
    'Disallow: /ar/track',
    'Disallow: /en/track',
    'Disallow: /api/',
    '',
    `Sitemap: ${siteUrl}/sitemap.xml`,
    '',
  ].join('\n');
}

export function injectSeoIntoHtml(
  rawHtml: string,
  reqPath: string,
  baseUrl: string
): { html: string; httpStatus: 200 | 404 } {
  const siteUrl = normalizeSiteUrl(baseUrl);
  const { seoSettings, branding, services, team } = loadSeoDataFromDb();

  const resolved = resolvePageSeo({
    rawPath: reqPath,
    siteUrl,
    seoSettings,
    branding,
    services,
    team,
  });

  const jsonLd = buildJsonLdGraph({
    seo: resolved,
    siteUrl,
    branding,
    seoSettings,
  });

  const seoLines: string[] = [
    `<meta name="description" content="${escapeHtmlAttr(resolved.description)}" />`,
    ...(resolved.keywords ? [`<meta name="keywords" content="${escapeHtmlAttr(resolved.keywords)}" />`] : []),
    `<meta name="robots" content="${resolved.robots}" />`,
    `<meta name="googlebot" content="${resolved.robots}" />`,
    `<link rel="canonical" href="${escapeHtmlAttr(resolved.canonicalUrl)}" />`,
  ];

  if (resolved.robots === 'index, follow') {
    seoLines.push(`<link rel="alternate" hreflang="ar" href="${escapeHtmlAttr(resolved.arUrl)}" />`);
    if (resolved.includeEnAlternate) {
      seoLines.push(`<link rel="alternate" hreflang="en" href="${escapeHtmlAttr(resolved.enUrl)}" />`);
    }
    seoLines.push(`<link rel="alternate" hreflang="x-default" href="${escapeHtmlAttr(resolved.arUrl)}" />`);
  }

  seoLines.push(
    `<meta property="og:type" content="${resolved.ogType}" />`,
    `<meta property="og:site_name" content="${escapeHtmlAttr(resolved.siteName)}" />`,
    `<meta property="og:locale" content="${resolved.locale === 'en' ? 'en_US' : 'ar_IQ'}" />`,
    `<meta property="og:url" content="${escapeHtmlAttr(resolved.canonicalUrl)}" />`,
    `<meta property="og:title" content="${escapeHtmlAttr(resolved.title)}" />`,
    `<meta property="og:description" content="${escapeHtmlAttr(resolved.description)}" />`,
    `<meta property="og:image" content="${escapeHtmlAttr(resolved.ogImageUrl)}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${escapeHtmlAttr(resolved.title)}" />`,
    `<meta name="twitter:description" content="${escapeHtmlAttr(resolved.description)}" />`,
    `<meta name="twitter:image" content="${escapeHtmlAttr(resolved.ogImageUrl)}" />`
  );

  if (seoSettings.googleSiteVerification) {
    seoLines.push(
      `<meta name="google-site-verification" content="${escapeHtmlAttr(seoSettings.googleSiteVerification)}" />`
    );
  }

  if (jsonLd) {
    seoLines.push(
      `<script id="lh-jsonld" type="application/ld+json">${escapeJsonForScript(jsonLd)}</script>`
    );
  }

  let html = rawHtml;
  // Set <html lang="..." dir="...">
  html = html.replace(/<html\b[^>]*>/i, `<html lang="${resolved.locale}" dir="${resolved.dir}">`);
  // Set <title>
  html = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtmlText(resolved.title)}</title>`);

  // Strip managed SEO block if present, otherwise strip legacy static SEO tags cleanly
  if (/<!-- LH_SEO_START -->[\s\S]*?<!-- LH_SEO_END -->/.test(html)) {
    html = html.replace(
      /<!-- LH_SEO_START -->[\s\S]*?<!-- LH_SEO_END -->/,
      `<!-- LH_SEO_START -->\n    ${seoLines.join('\n    ')}\n    <!-- LH_SEO_END -->`
    );
  } else {
    html = html.replace(/<\/head>/i, `    <!-- LH_SEO_START -->\n    ${seoLines.join('\n    ')}\n    <!-- LH_SEO_END -->\n  </head>`);
  }

  return { html, httpStatus: resolved.httpStatus };
}

// Protected Admin SEO Settings API (strictly SUPER_ADMIN and DIRECTOR)
router.use(requireAuth, requireRoles('SUPER_ADMIN', 'DIRECTOR'));

router.get('/', (_req, res) => {
  const { seoSettings, branding, seoUpdatedAt } = loadSeoDataFromDb();
  const siteUrl = getEffectiveSiteUrl();
  res.json({
    seo: seoSettings,
    siteUrl,
    brandingDomain: branding.domain || DEFAULT_SITE_URL,
    sitemapUrl: `${siteUrl}/sitemap.xml`,
    robotsUrl: `${siteUrl}/robots.txt`,
    updatedAt: seoUpdatedAt || null,
  });
});

router.put('/', (req, res) => {
  const validation = sanitizeSeoSettings(req.body);
  if (!validation.valid) {
    return res.status(400).json({ error: validation.error || 'بيانات إعدادات SEO غير صالحة.' });
  }

  const now = new Date().toISOString();
  const serialized = JSON.stringify(validation.data);
  const existing = db
    .prepare("SELECT id FROM site_settings WHERE setting_key = 'seo'")
    .get() as { id: string } | undefined;

  if (existing) {
    db.prepare('UPDATE site_settings SET setting_value = ?, updated_at = ? WHERE id = ?').run(
      serialized,
      now,
      existing.id
    );
  } else {
    db.prepare(
      "INSERT INTO site_settings (id, setting_key, setting_value, updated_at) VALUES (?, 'seo', ?, ?)"
    ).run(newId(), serialized, now);
  }

  recordAuditLog({
    actorProfileId: req.authUser?.profileId,
    actorUsername: req.authUser?.username || 'unknown',
    actorRole: req.authUser?.role || 'unknown',
    action: 'seo.settings_updated',
    entityType: 'site_settings',
    entityId: existing?.id || 'seo',
    ipAddress: req.ip,
    outcome: 'success',
    details: {
      hasGaId: Boolean(validation.data.gaMeasurementId),
      hasGscToken: Boolean(validation.data.googleSiteVerification),
      overridesCount: Object.keys(validation.data.pageOverrides || {}).length,
    },
  });

  res.json({
    seo: validation.data,
    updatedAt: now,
  });
});

export default router;
