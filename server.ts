import 'dotenv/config';
import express from 'express';
import compression from 'compression';
import helmet from 'helmet';
import path from 'node:path';
import fs from 'node:fs';
import { createServer as createViteServer } from 'vite';
import { initDatabase, db } from './server/db/database';
import { initDocumentsDatabase } from './server/db/documentsDb';
import { initAccountingDatabase } from './server/db/accountingDb';
import { initDisbursementTablesDatabase } from './server/db/disbursementTableDb';
import { initVouchersDatabase } from './server/db/vouchersDb';
import authRoutes from './server/routes/authRoutes';
import publicRoutes from './server/routes/publicRoutes';
import adminRoutes from './server/routes/adminRoutes';
import documentsRoutes from './server/routes/documentsRoutes';
import accountingRoutes from './server/routes/accountingRoutes';
import disbursementTableRoutes from './server/routes/disbursementTableRoutes';
import vouchersRoutes from './server/routes/vouchersRoutes';

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

initDatabase();
initDocumentsDatabase();
initAccountingDatabase();
initDisbursementTablesDatabase();
initVouchersDatabase();

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  app.use(compression());
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'", "'unsafe-inline'", "'unsafe-eval'"],
          styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
          fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
          imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
          mediaSrc: ["'self'", 'blob:', 'https:'],
          connectSrc: ["'self'", 'https:', 'ws:', 'wss:'],
          frameAncestors: ["'self'", 'https://*.google.com', 'https://aistudio.google.com', 'https://*.run.app'],
        },
      },
      crossOriginEmbedderPolicy: false,
      frameguard: false,
    })
  );

  // Strict CORS Allowlist (never wildcard on authenticated routes)
  const allowedOrigins = new Set(
    (process.env.ALLOWED_ORIGINS || 'https://lawhammer.legal,http://localhost:3000')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
  );
  if (process.env.APP_URL) allowedOrigins.add(process.env.APP_URL.trim());

  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin && (allowedOrigins.has(origin) || origin.startsWith('http://localhost:'))) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization,X-Requested-With');
    }
    if (req.method === 'OPTIONS') return res.status(204).end();
    next();
  });

  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true, limit: '2mb' }));

  // Serve only public uploaded media (never private legal attachments)
  const publicUploadsDir = path.resolve(process.cwd(), 'uploads', 'public');
  if (!fs.existsSync(publicUploadsDir)) fs.mkdirSync(publicUploadsDir, { recursive: true });
  app.use('/uploads/public', express.static(publicUploadsDir, { maxAge: '7d' }));

  // Healthcheck
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'law-hammer-platform' });
  });

  // Bilingual Dynamic XML Sitemap with hreflang alternates for SEO
  app.get('/sitemap.xml', (req, res) => {
    const baseUrl = (process.env.APP_URL || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '');
    const staticPaths = [
      '/',
      '/about',
      '/services',
      '/team',
      '/director',
      '/achievements',
      '/cases',
      '/library',
      '/research',
      '/articles',
      '/reports',
      '/consultation',
      '/book',
      '/track',
      '/contact',
      '/privacy',
    ];
    const services = db
      .prepare('SELECT slug, en_published FROM services WHERE is_published = 1 AND deleted_at IS NULL')
      .all() as Array<{ slug: string; en_published: number }>;
    const team = db
      .prepare('SELECT slug, en_published FROM team_members WHERE is_published = 1 AND deleted_at IS NULL')
      .all() as Array<{ slug: string; en_published: number }>;

    const entries: string[] = [];
    const appendBilingualEntry = (relPath: string, includeEn: boolean) => {
      const suffix = relPath === '/' ? '' : relPath;
      const arUrl = `${baseUrl}/ar${suffix}`;
      const enUrl = `${baseUrl}/en${suffix}`;
      const alternates = [
        `    <xhtml:link rel="alternate" hreflang="ar" href="${arUrl}" />`,
        ...(includeEn ? [`    <xhtml:link rel="alternate" hreflang="en" href="${enUrl}" />`] : []),
        `    <xhtml:link rel="alternate" hreflang="x-default" href="${arUrl}" />`,
      ].join('\n');

      entries.push(`  <url>\n    <loc>${arUrl}</loc>\n${alternates}\n    <changefreq>weekly</changefreq>\n  </url>`);
      if (includeEn) {
        entries.push(`  <url>\n    <loc>${enUrl}</loc>\n${alternates}\n    <changefreq>weekly</changefreq>\n  </url>`);
      }
    };

    staticPaths.forEach((p) => appendBilingualEntry(p, true));
    services.forEach((s) => appendBilingualEntry(`/services/${s.slug}`, s.en_published === 1));
    team.forEach((m) => appendBilingualEntry(`/team/${m.slug}`, m.en_published === 1));

    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${entries.join('\n')}
</urlset>`;
    res.setHeader('Content-Type', 'application/xml');
    res.send(xml);
  });

  // Mount API routes
  app.use('/api/auth', authRoutes);
  app.use('/api/public', publicRoutes);
  app.use('/api/admin/documents', documentsRoutes);
  app.use('/api/admin/accounting', accountingRoutes);
  app.use('/api/admin/disbursement-tables', disbursementTableRoutes);
  app.use('/api/admin/vouchers', vouchersRoutes);
  app.use('/api/admin', adminRoutes);

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir, { maxAge: '1d' }));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  // Safe Error Handler (never leaks stack traces)
  app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    const message = err?.message && typeof err.message === 'string' ? err.message : 'حدث خطأ غير متوقع في الخادم.';
    const status = err?.status || (err?.name === 'MulterError' ? 400 : 500);
    res.status(status).json({ error: message });
  });

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`LAW HAMMER server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
