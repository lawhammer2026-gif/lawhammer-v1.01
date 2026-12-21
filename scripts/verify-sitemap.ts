import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

function main(): void {
  const distDir = path.resolve(process.cwd(), 'dist');
  const sitemapPath = path.join(distDir, 'sitemap.xml');
  const robotsPath = path.join(distDir, 'robots.txt');
  const htaccessPath = path.join(distDir, '.htaccess');
  const swPath = path.join(distDir, 'sw.js');

  // 1. dist/sitemap.xml must exist, start with <?xml, never contain <html, and have > 0 valid unique HTTPS URLs
  assert.ok(fs.existsSync(sitemapPath), 'dist/sitemap.xml is missing');
  const xml = fs.readFileSync(sitemapPath, 'utf-8');
  assert.ok(xml.trimStart().startsWith('<?xml'), 'dist/sitemap.xml must start with <?xml');
  assert.equal(/<html\b|<!doctype html/i.test(xml), false, 'dist/sitemap.xml must NOT contain HTML');
  assert.ok(
    xml.includes('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"'),
    'dist/sitemap.xml must declare the sitemap 0.9 namespace'
  );
  assert.ok(xml.trimEnd().endsWith('</urlset>'), 'dist/sitemap.xml must end with </urlset>');

  const openUrls = (xml.match(/<url>/g) || []).length;
  const closeUrls = (xml.match(/<\/url>/g) || []).length;
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);

  assert.ok(locs.length > 0, 'dist/sitemap.xml must contain at least 1 URL');
  assert.equal(openUrls, closeUrls, 'dist/sitemap.xml has unbalanced <url> tags');
  assert.equal(openUrls, locs.length, 'dist/sitemap.xml <url> count must match <loc> count');
  assert.equal(new Set(locs).size, locs.length, 'dist/sitemap.xml must not contain duplicate URLs');

  const allowNonCanonical = process.env.ALLOW_NON_CANONICAL_SITEMAP === 'true';
  for (const url of locs) {
    assert.ok(url.startsWith('https://') || allowNonCanonical, `Non-HTTPS URL in sitemap: ${url}`);
    if (!allowNonCanonical) {
      assert.ok(
        url.startsWith('https://lawhammer.legal/'),
        `Non-canonical host leaked into dist/sitemap.xml: ${url}`
      );
    }
    assert.equal(
      /\/(admin|team-portal|team-login|track|api)(\/|$)/i.test(url),
      false,
      `Private route leaked into sitemap: ${url}`
    );
    assert.equal(/\/request$/i.test(url), false, `Alias /request must not appear in sitemap: ${url}`);
  }

  // 2. dist/robots.txt must reference https://lawhammer.legal/sitemap.xml
  assert.ok(fs.existsSync(robotsPath), 'dist/robots.txt is missing');
  const robots = fs.readFileSync(robotsPath, 'utf-8');
  assert.ok(
    robots.includes('Sitemap: https://lawhammer.legal/sitemap.xml'),
    'dist/robots.txt must contain Sitemap: https://lawhammer.legal/sitemap.xml'
  );

  // 3. dist/.htaccess must exist and exempt sitemap.xml & robots.txt from SPA fallback
  assert.ok(fs.existsSync(htaccessPath), 'dist/.htaccess is missing');
  const htaccess = fs.readFileSync(htaccessPath, 'utf-8');
  assert.ok(htaccess.includes('sitemap\\.xml'), 'dist/.htaccess must exclude sitemap.xml');
  assert.ok(htaccess.includes('robots\\.txt'), 'dist/.htaccess must exclude robots.txt');

  // 4. dist/sw.js must exclude sitemap.xml and robots.txt from Workbox navigateFallback and precache
  if (fs.existsSync(swPath)) {
    const sw = fs.readFileSync(swPath, 'utf-8');
    assert.ok(sw.includes('sitemap'), 'dist/sw.js must reference sitemap.xml in denylist');
    assert.ok(sw.includes('robots'), 'dist/sw.js must reference robots.txt in denylist');
    assert.equal(
      /"url":"sitemap\.xml"/.test(sw) || /"url":"robots\.txt"/.test(sw),
      false,
      'dist/sw.js must NOT precache sitemap.xml or robots.txt'
    );
  }

  console.log(`[verify-sitemap] PASS — ${locs.length} valid unique URLs verified in dist/sitemap.xml.`);
}

main();
