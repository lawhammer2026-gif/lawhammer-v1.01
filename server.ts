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
import seoRoutes, {
  generateRobotsTxt,
  generateSitemapXml,
  getEffectiveSiteUrl,
  injectSeoIntoHtml,
} from './server/routes/seoRoutes';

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
          scriptSrc: ["'self'", "'unsafe-inline'", "'unsafe-eval'", 'https://www.googletagmanager.com'],
          styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
          fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
          imgSrc: ["'self'", 'data:', 'blob:', 'https:', 'https://www.google-analytics.com'],
          mediaSrc: ["'self'", 'blob:', 'https:'],
          connectSrc: ["'self'", 'https:', 'ws:', 'wss:', 'https://www.google-analytics.com', 'https://region1.google-analytics.com'],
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

  // Single-hop 301 canonical redirect in production:
  // Redirects http:// and www.lawhammer.legal directly to https://lawhammer.legal (never affects localhost/preview hosts).
  if (isProd) {
    const canonicalBase = (() => {
      try {
        const raw = process.env.APP_URL || process.env.SITE_URL || 'https://lawhammer.legal';
        const parsed = new URL(raw);
        if (parsed.hostname.toLowerCase() === 'www.lawhammer.legal') {
          parsed.hostname = 'lawhammer.legal';
        }
        return parsed.origin.replace(/\/$/, '');
      } catch {
        return 'https://lawhammer.legal';
      }
    })();
    const canonicalUrl = new URL(canonicalBase);
    const canonicalHost = canonicalUrl.host.toLowerCase();
    const forceAll = process.env.FORCE_CANONICAL_REDIRECT === 'true';

    app.use((req, res, next) => {
      if (req.path === '/api/health') return next();
      const incomingHost = (req.get('host') || '').toLowerCase();
      const isLocal = incomingHost.startsWith('localhost') || incomingHost.startsWith('127.0.0.1');
      if (isLocal) return next();

      const forwardedProto = (req.get('x-forwarded-proto') || '').split(',')[0].trim().toLowerCase();
      const isHttp = forwardedProto ? forwardedProto === 'http' : req.protocol !== 'https';
      const isWwwLawHammer = incomingHost === 'www.lawhammer.legal';
      const isApexLawHammer = incomingHost === 'lawhammer.legal';

      const shouldRedirect =
        isWwwLawHammer ||
        (isApexLawHammer && isHttp) ||
        (forceAll && (isHttp || incomingHost !== canonicalHost));

      if (shouldRedirect) {
        return res.redirect(301, `${canonicalBase}${req.originalUrl}`);
      }
      next();
    });
  }

  // Fallback Express route for /sitemap.xml (registered strictly BEFORE express.static and SPA fallback).
  // In production, serves the build-time static dist/sitemap.xml if present; otherwise generates dynamically from DB.
  app.get('/sitemap.xml', (req, res) => {
    try {
      const staticSitemapPath = path.resolve(process.cwd(), 'dist', 'sitemap.xml');
      res.status(200);
      res.setHeader('Content-Type', 'application/xml; charset=utf-8');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'public, max-age=3600');

      if (isProd && fs.existsSync(staticSitemapPath)) {
        const xml = fs.readFileSync(staticSitemapPath, 'utf-8');
        if (xml.trimStart().startsWith('<?xml') && !/<html\b/i.test(xml)) {
          return res.send(xml);
        }
      }

      const baseUrl = getEffectiveSiteUrl(req.protocol, req.get('host'));
      return res.send(generateSitemapXml(baseUrl));
    } catch {
      res.status(500);
      res.setHeader('Content-Type', 'application/xml; charset=utf-8');
      return res.send('<?xml version="1.0" encoding="UTF-8"?><error>Unable to generate sitemap</error>');
    }
  });

  // Fallback Express route for /robots.txt (registered strictly BEFORE express.static and SPA fallback).
  app.get('/robots.txt', (req, res) => {
    const baseUrl = getEffectiveSiteUrl(req.protocol, req.get('host'));
    res.status(200);
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    return res.send(generateRobotsTxt(baseUrl));
  });

  // Mount API routes
  app.use('/api/auth', authRoutes);
  app.use('/api/public', publicRoutes);
  app.use('/api/admin/seo-settings', seoRoutes);
  app.use('/api/admin/documents', documentsRoutes);
  app.use('/api/admin/accounting', accountingRoutes);
  app.use('/api/admin/disbursement-tables', disbursementTableRoutes);
  app.use('/api/admin/vouchers', vouchersRoutes);
  app.use('/api/admin', adminRoutes);

  const isHtmlRouteCandidate = (reqPath: string) => {
    if (
      reqPath.startsWith('/api/') ||
      reqPath.startsWith('/assets/') ||
      reqPath.startsWith('/media/') ||
      reqPath.startsWith('/uploads/') ||
      reqPath.startsWith('/@') ||
      reqPath.startsWith('/src/') ||
      reqPath.startsWith('/node_modules/')
    ) {
      return false;
    }
    const lastSeg = reqPath.split('/').pop() || '';
    if (lastSeg.includes('.')) return false;
    return true;
  };

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'custom',
    });
    app.use(vite.middlewares);

    // Dev-mode SSR head injection for HTML page routes & real 404 status testing
    app.get('*', async (req, res, next) => {
      if (!isHtmlRouteCandidate(req.path)) return next();
      try {
        const indexPath = path.resolve(process.cwd(), 'index.html');
        const rawTemplate = fs.readFileSync(indexPath, 'utf-8');
        const transformed = await vite.transformIndexHtml(req.originalUrl, rawTemplate);
        const baseUrl = getEffectiveSiteUrl(req.protocol, req.get('host'));
        const { html, httpStatus } = injectSeoIntoHtml(transformed, req.path, baseUrl);
        res.status(httpStatus).setHeader('Content-Type', 'text/html; charset=utf-8').end(html);
      } catch (err) {
        next(err);
      }
    });
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir, { maxAge: '1d', index: false }));
    app.get('*', (req, res) => {
      if (!isHtmlRouteCandidate(req.path)) {
        return res.status(404).type('text/plain').send('Not Found');
      }
      const indexPath = path.join(distDir, 'index.html');
      const rawHtml = fs.readFileSync(indexPath, 'utf-8');
      const baseUrl = getEffectiveSiteUrl(req.protocol, req.get('host'));
      const { html, httpStatus } = injectSeoIntoHtml(rawHtml, req.path, baseUrl);
      res.status(httpStatus).setHeader('Content-Type', 'text/html; charset=utf-8').send(html);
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
