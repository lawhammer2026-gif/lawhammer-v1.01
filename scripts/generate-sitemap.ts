import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { DEFAULT_SITE_URL, SEO_MANAGED_PAGES, normalizeSiteUrl, type PageSeoOverride } from '../src/lib/seo';

interface SitemapRowService {
  slug: string;
  en_published: number;
  updated_at?: string;
}

interface SitemapRowMember {
  slug: string;
  en_published: number;
  updated_at?: string;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function formatLastmod(iso?: string | null): string | null {
  if (!iso || typeof iso !== 'string') return null;
  const datePart = iso.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(datePart)) return null;
  const parsed = Date.parse(`${datePart}T00:00:00Z`);
  return Number.isNaN(parsed) ? null : datePart;
}

function resolveCanonicalBaseUrl(): string {
  const envUrl = process.env.SITE_URL || process.env.APP_URL || '';
  const allowNonCanonical = process.env.ALLOW_NON_CANONICAL_SITEMAP === 'true';
  const normalized = normalizeSiteUrl(envUrl || DEFAULT_SITE_URL);
  if (allowNonCanonical) {
    return normalized;
  }
  try {
    const u = new URL(normalized);
    const host = u.hostname.toLowerCase();
    // Never bake temporary preview/dev hosts into the static production dist/sitemap.xml
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host.endsWith('.run.app') ||
      host.endsWith('.local')
    ) {
      return DEFAULT_SITE_URL;
    }
    u.protocol = 'https:';
    if (host === 'www.lawhammer.legal') {
      u.hostname = 'lawhammer.legal';
    }
    return u.origin.replace(/\/$/, '');
  } catch {
    return DEFAULT_SITE_URL;
  }
}

function readDynamicDataFromSqlite(): {
  pageOverrides: Record<string, PageSeoOverride>;
  seoUpdatedAt: string | null;
  services: SitemapRowService[];
  team: SitemapRowMember[];
  dbLoaded: boolean;
} {
  const dbPath = path.resolve(process.cwd(), 'data', 'lawhammer.db');
  if (!fs.existsSync(dbPath)) {
    console.warn(`[generate-sitemap] SQLite DB not found at ${dbPath}; generating static pages only.`);
    return { pageOverrides: {}, seoUpdatedAt: null, services: [], team: [], dbLoaded: false };
  }

  let db: DatabaseSync | null = null;
  try {
    db = new DatabaseSync(dbPath, { readOnly: true });

    let pageOverrides: Record<string, PageSeoOverride> = {};
    let seoUpdatedAt: string | null = null;

    const seoRow = db
      .prepare("SELECT setting_value, updated_at FROM site_settings WHERE setting_key = 'seo'")
      .get() as { setting_value?: string; updated_at?: string } | undefined;

    if (seoRow?.setting_value) {
      try {
        const parsed = JSON.parse(seoRow.setting_value) as { pageOverrides?: Record<string, PageSeoOverride> };
        if (parsed.pageOverrides && typeof parsed.pageOverrides === 'object') {
          pageOverrides = parsed.pageOverrides;
        }
      } catch {
        // Ignore malformed JSON in seo setting
      }
    }
    seoUpdatedAt = formatLastmod(seoRow?.updated_at);

    const services = db
      .prepare(
        `SELECT slug, en_published, updated_at
         FROM services
         WHERE is_published = 1 AND deleted_at IS NULL
         ORDER BY display_order ASC`
      )
      .all() as unknown as SitemapRowService[];

    const team = db
      .prepare(
        `SELECT slug, en_published, updated_at
         FROM team_members
         WHERE is_published = 1 AND deleted_at IS NULL
         ORDER BY display_order ASC`
      )
      .all() as unknown as SitemapRowMember[];

    return { pageOverrides, seoUpdatedAt, services, team, dbLoaded: true };
  } catch (err) {
    console.warn(
      `[generate-sitemap] Failed to read SQLite DB (${err instanceof Error ? err.message : String(err)}); falling back to static pages only.`
    );
    return { pageOverrides: {}, seoUpdatedAt: null, services: [], team: [], dbLoaded: false };
  } finally {
    try {
      db?.close();
    } catch {
      // ignore close errors
    }
  }
}

function buildStaticSitemapXml(): { xml: string; urlCount: number; dbLoaded: boolean } {
  const siteUrl = resolveCanonicalBaseUrl();
  const { pageOverrides, seoUpdatedAt, services, team, dbLoaded } = readDynamicDataFromSqlite();
  const entries: string[] = [];
  const seenUrls = new Set<string>();

  const appendEntry = (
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
    if (pageOverrides[page.path]?.noindex) continue;
    appendEntry(page.path, true, page.changefreq, page.priority, seoUpdatedAt);
  }

  if (!pageOverrides['/services']?.noindex) {
    for (const s of services) {
      if (!s.slug) continue;
      appendEntry(
        `/services/${encodeURIComponent(s.slug)}`,
        s.en_published === 1,
        'weekly',
        '0.8',
        formatLastmod(s.updated_at)
      );
    }
  }

  if (!pageOverrides['/team']?.noindex) {
    for (const m of team) {
      if (!m.slug) continue;
      appendEntry(
        `/team/${encodeURIComponent(m.slug)}`,
        m.en_published === 1,
        'monthly',
        '0.7',
        formatLastmod(m.updated_at)
      );
    }
  }

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${entries.join('\n')}\n</urlset>\n`;
  return { xml, urlCount: seenUrls.size, dbLoaded };
}

function main(): void {
  const distDir = path.resolve(process.cwd(), 'dist');
  fs.mkdirSync(distDir, { recursive: true });
  const outPath = path.join(distDir, 'sitemap.xml');

  const { xml, urlCount, dbLoaded } = buildStaticSitemapXml();
  fs.writeFileSync(outPath, xml, 'utf-8');
  console.log(
    `[generate-sitemap] Wrote ${urlCount} URLs to dist/sitemap.xml (dbLoaded=${dbLoaded}).`
  );
}

main();
