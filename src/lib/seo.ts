import { buildBilingualPath, parseBilingualRoute, type Locale } from './domain';

export const DEFAULT_SITE_URL = 'https://lawhammer.legal';

export const OFFICIAL_FIRM_FACTS = {
  legalNameAr: 'شركة مطرقة القانون للمحاماة والاستشارات القانونية',
  legalNameEn: 'Law Hammer Co. For Law and Legal Consultations',
  shortBrandAr: 'مطرقة القانون',
  shortBrandEn: 'LAW HAMMER',
  email: 'info@lawhammer.legal',
  addressAr: 'بغداد، الحارثية، شارع الزيتون، خلف مديرية تحقيقات بغداد',
  addressEn: 'Baghdad, Al-Harithiya, Al-Zaytoun St., Behind Baghdad Investigations Directorate',
  cityAr: 'بغداد',
  cityEn: 'Baghdad',
  countryCode: 'IQ',
  countryName: 'Iraq',
  defaultLogoPath: '/assets/law_hammer_emblem_transparent.png',
  defaultOgImagePath: '/pwa-512x512.png',
} as const;

export const PRIVATE_NOINDEX_PREFIXES = ['/admin', '/team-portal', '/team-login', '/track'] as const;

export interface PageSeoOverride {
  titleAr?: string;
  titleEn?: string;
  descriptionAr?: string;
  descriptionEn?: string;
  noindex?: boolean;
}

export interface SeoSettings {
  defaultTitle?: string;
  defaultTitleEn?: string;
  defaultDescription?: string;
  defaultDescriptionEn?: string;
  keywords?: string;
  keywordsEn?: string;
  logoUrl?: string;
  ogImageUrl?: string;
  gaMeasurementId?: string;
  googleSiteVerification?: string;
  pageOverrides?: Record<string, PageSeoOverride>;
}

export interface ManagedPageSeoConfig {
  path: string;
  labelAr: string;
  labelEn: string;
  titleAr: string;
  titleEn: string;
  descriptionAr: string;
  descriptionEn: string;
  keywordsAr?: string;
  keywordsEn?: string;
  changefreq: 'weekly' | 'monthly';
  priority: string;
  includeInSitemap?: boolean;
}

export const SEO_MANAGED_PAGES: readonly ManagedPageSeoConfig[] = [
  {
    path: '/',
    labelAr: 'الصفحة الرئيسية',
    labelEn: 'Home Page',
    titleAr: 'مطرقة القانون للمحاماة والاستشارات القانونية | بغداد',
    titleEn: 'Law Hammer Legal | Law Firm & Consultancy in Baghdad',
    descriptionAr:
      'مكتب محاماة واستشارات قانونية في بغداد يقدم التمثيل القضائي وتأسيس الشركات وصياغة العقود وحلولاً قانونية متكاملة للأفراد والشركات في العراق.',
    descriptionEn:
      'Law Hammer Legal is a Baghdad-based law firm providing corporate law, litigation, contracts, and legal consultancy across the Republic of Iraq.',
    keywordsAr:
      'مطرقة القانون للمحاماة، مكتب محاماة في بغداد، محامي في بغداد، استشارات قانونية في العراق، خدمات قانونية في بغداد، تأسيس شركات العراق',
    keywordsEn:
      'Law Hammer Legal, law firm Baghdad, Iraq lawyers, legal consultancy Iraq, corporate law Baghdad, litigation Iraq',
    changefreq: 'weekly',
    priority: '1.0',
  },
  {
    path: '/about',
    labelAr: 'نبذة عن الشركة',
    labelEn: 'About Us',
    titleAr: 'من نحن ومنهجيتنا المؤسسية | مطرقة القانون',
    titleEn: 'About Law Hammer Legal | Baghdad Law Firm',
    descriptionAr:
      'تعرف على شركة مطرقة القانون للمحاماة والاستشارات القانونية في بغداد ومنهجيتنا في الوقاية القانونية والتمثيل القضائي وحماية مصالح الموكلين في العراق.',
    descriptionEn:
      'Learn about Law Hammer Co. in Baghdad, our institutional legal methodology, preventive counsel, and commitment to strict client confidentiality.',
    changefreq: 'monthly',
    priority: '0.8',
  },
  {
    path: '/services',
    labelAr: 'الخدمات القانونية',
    labelEn: 'Legal Services',
    titleAr: 'الخدمات القانونية في بغداد والعراق | مطرقة القانون',
    titleEn: 'Legal Services in Iraq & Baghdad | Law Hammer Legal',
    descriptionAr:
      'استعرض خدماتنا القانونية: استشارات الشركات، التمثيل القضائي المدني والجزائي، صياغة العقود، الاستثمار، الضرائب، والتحكيم التجاري في العراق.',
    descriptionEn:
      'Explore our legal services in Iraq including corporate advisory, civil and criminal litigation, commercial contracts, investment, tax, and arbitration.',
    changefreq: 'weekly',
    priority: '0.9',
  },
  {
    path: '/team',
    labelAr: 'فريق المحامين',
    labelEn: 'Legal Team',
    titleAr: 'فريق المحامين والمستشارين | مطرقة القانون',
    titleEn: 'Legal Team & Lawyers in Baghdad | Law Hammer Legal',
    descriptionAr:
      'تعرّف على فريق المحامين والمستشارين القانونيين في شركة مطرقة القانون وتخصصاتهم في القضاء المدني والجزائي وقانون الشركات في العراق.',
    descriptionEn:
      'Meet the qualified lawyers and legal consultants at Law Hammer Legal specializing in Iraqi corporate, civil, criminal, and regulatory law.',
    changefreq: 'weekly',
    priority: '0.9',
  },
  {
    path: '/director',
    labelAr: 'مدير الشركة',
    labelEn: 'Managing Director',
    titleAr: 'مدير الشركة والقيادة القانونية | مطرقة القانون',
    titleEn: 'Managing Director | Law Hammer Legal',
    descriptionAr:
      'السيرة المهنية والقيادة القانونية لمدير شركة مطرقة القانون للمحاماة والاستشارات القانونية في بغداد وخبرته في إدارة الملفات والقضايا في العراق.',
    descriptionEn:
      'Professional profile of the Managing Director leading Law Hammer Co. For Law and Legal Consultations in Baghdad, Republic of Iraq.',
    changefreq: 'monthly',
    priority: '0.7',
  },
  {
    path: '/achievements',
    labelAr: 'الإنجازات',
    labelEn: 'Achievements',
    titleAr: 'الإنجازات والخبرات المؤسسية | مطرقة القانون',
    titleEn: 'Achievements & Milestones | Law Hammer Legal',
    descriptionAr:
      'أبرز المحطات والإنجازات المؤسسية لشركة مطرقة القانون في خدمة الشركات والأفراد وتطوير الممارسة القانونية داخل جمهورية العراق.',
    descriptionEn:
      'Key institutional milestones and achievements delivered by Law Hammer Legal for corporate and individual clients across Iraq.',
    changefreq: 'monthly',
    priority: '0.7',
  },
  {
    path: '/cases',
    labelAr: 'القضايا والخبرات',
    labelEn: 'Legal Cases',
    titleAr: 'القضايا والخبرات القانونية | مطرقة القانون',
    titleEn: 'Cases & Legal Experience | Law Hammer Legal',
    descriptionAr:
      'نماذج عامة من مجالات الخبرة القانونية والقضايا التي تعامل معها مكتب مطرقة القانون مع الالتزام التام بسرية بيانات الموكلين.',
    descriptionEn:
      'Overview of representative legal experience and practice matters handled by Law Hammer Legal in strict compliance with client confidentiality.',
    changefreq: 'monthly',
    priority: '0.7',
  },
  {
    path: '/library',
    labelAr: 'المكتبة القانونية',
    labelEn: 'Legal Library',
    titleAr: 'المكتبة القانونية العراقية الرقمية | مطرقة القانون',
    titleEn: 'Iraqi Digital Legal Library | Law Hammer Legal',
    descriptionAr:
      'مكتبة قانونية رقمية تضم القوانين والأنظمة والتعليمات العراقية ومراجع بحثية منظمة لخدمة الموكلين والمهتمين بالشأن القانوني.',
    descriptionEn:
      'Structured digital legal library featuring Iraqi legislation, regulations, and authoritative legal reference materials.',
    changefreq: 'weekly',
    priority: '0.8',
  },
  {
    path: '/research',
    labelAr: 'الأبحاث القانونية',
    labelEn: 'Legal Research',
    titleAr: 'الأبحاث والدراسات القانونية | مطرقة القانون',
    titleEn: 'Legal Research & Studies | Law Hammer Legal',
    descriptionAr:
      'دراسات وأبحاث قانونية متخصصة في التشريعات العراقية وقوانين الشركات والاستثمار والعمل والإجراءات القضائية في العراق.',
    descriptionEn:
      'In-depth legal research and analytical studies covering Iraqi legislation, corporate governance, investment, labor, and litigation.',
    changefreq: 'weekly',
    priority: '0.7',
  },
  {
    path: '/articles',
    labelAr: 'المقالات القانونية',
    labelEn: 'Legal Articles',
    titleAr: 'المقالات والتحليلات القانونية | مطرقة القانون',
    titleEn: 'Legal Articles & Briefings | Law Hammer Legal',
    descriptionAr:
      'مقالات قانونية مبسطة وتحليلات عملية لأبرز التحديثات التشريعية والقضائية في العراق لمساعدة الشركات والأفراد على اتخاذ قرارات سليمة.',
    descriptionEn:
      'Practical legal articles and briefings explaining Iraqi legislative updates, compliance obligations, and dispute prevention.',
    changefreq: 'weekly',
    priority: '0.7',
  },
  {
    path: '/reports',
    labelAr: 'التقارير القانونية',
    labelEn: 'Legal Reports',
    titleAr: 'التقارير القانونية والتنظيمية | مطرقة القانون',
    titleEn: 'Legal & Regulatory Reports | Law Hammer Legal',
    descriptionAr:
      'تقارير دورية ورصد تنظيمي لأهم القوانين والتعليمات الحكومية المؤثرة في بيئة الأعمال والاستثمار داخل جمهورية العراق.',
    descriptionEn:
      'Periodic regulatory briefings and legal reports analyzing laws and directives impacting business and investment in Iraq.',
    changefreq: 'weekly',
    priority: '0.7',
  },
  {
    path: '/consultation',
    labelAr: 'طلب استشارة',
    labelEn: 'Consultation',
    titleAr: 'طلب استشارة قانونية في بغداد | مطرقة القانون',
    titleEn: 'Request Legal Consultation | Law Hammer Legal',
    descriptionAr:
      'تواصل مع فريق مطرقة القانون لطلب استشارة قانونية متخصصة للأفراد أو الشركات في بغداد وجميع محافظات العراق بسرية تامة.',
    descriptionEn:
      'Request a confidential legal consultation with Law Hammer Legal for individual or corporate matters in Baghdad and across Iraq.',
    changefreq: 'monthly',
    priority: '0.8',
  },
  {
    path: '/book',
    labelAr: 'تقديم طلب خدمة',
    labelEn: 'Submit Request',
    titleAr: 'تقديم طلب خدمة قانونية | مطرقة القانون',
    titleEn: 'Submit a Legal Service Request | Law Hammer Legal',
    descriptionAr:
      'أرسل طلب خدمة قانونية أو توكيل أو مراجعة عقد إلى شركة مطرقة القانون للمحاماة والاستشارات القانونية في بغداد بسرية ومهنية.',
    descriptionEn:
      'Submit a formal legal service request, contract review, or representation inquiry securely to Law Hammer Legal in Baghdad.',
    changefreq: 'monthly',
    priority: '0.8',
  },
  {
    path: '/request',
    labelAr: 'استمارة الطلب القانوني',
    labelEn: 'Legal Request Form',
    titleAr: 'استمارة طلب خدمة قانونية | مطرقة القانون',
    titleEn: 'Legal Service Request Form | Law Hammer Legal',
    descriptionAr:
      'استمارة إلكترونية رسمية لتقديم طلبات الاستشارات والخدمات القانونية ومتابعتها لدى شركة مطرقة القانون في بغداد.',
    descriptionEn:
      'Official online form to submit legal consultation and service requests directly to Law Hammer Legal in Baghdad.',
    changefreq: 'monthly',
    priority: '0.6',
    includeInSitemap: false,
  },
  {
    path: '/contact',
    labelAr: 'اتصل بنا',
    labelEn: 'Contact Us',
    titleAr: 'اتصل بمكتب مطرقة القانون | بغداد، الحارثية',
    titleEn: 'Contact Law Hammer Legal | Baghdad, Iraq',
    descriptionAr:
      'بيانات التواصل الرسمية وموقع مكتب مطرقة القانون للمحاماة في بغداد، الحارثية، شارع الزيتون، خلف مديرية تحقيقات بغداد.',
    descriptionEn:
      'Official contact details and office location for Law Hammer Co. in Baghdad, Al-Harithiya, Al-Zaytoun St., Behind Baghdad Investigations Directorate.',
    changefreq: 'monthly',
    priority: '0.8',
  },
  {
    path: '/privacy',
    labelAr: 'سياسة الخصوصية',
    labelEn: 'Privacy Policy',
    titleAr: 'سياسة الخصوصية وسرية المعلومات | مطرقة القانون',
    titleEn: 'Privacy Policy & Confidentiality | Law Hammer Legal',
    descriptionAr:
      'سياسة الخصوصية وحماية البيانات والالتزام بالسرية المهنية عند استخدام منصة مطرقة القانون للمحاماة والاستشارات القانونية.',
    descriptionEn:
      'Privacy policy, data protection practices, and professional confidentiality commitments for visitors of Law Hammer Legal.',
    changefreq: 'monthly',
    priority: '0.4',
  },
] as const;

const MANAGED_PAGE_MAP = new Map<string, ManagedPageSeoConfig>(
  SEO_MANAGED_PAGES.map((p) => [p.path, p])
);

export function normalizeSiteUrl(rawUrl?: string | null): string {
  const candidate = (rawUrl || '').trim();
  if (!candidate) return DEFAULT_SITE_URL;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return DEFAULT_SITE_URL;
    return parsed.origin.replace(/\/$/, '');
  } catch {
    return DEFAULT_SITE_URL;
  }
}

export function resolveAbsoluteUrl(siteUrl: string, value?: string | null, fallbackPath = '/pwa-512x512.png'): string {
  const base = normalizeSiteUrl(siteUrl);
  const v = (value || '').trim();
  if (!v) return `${base}${fallbackPath}`;
  if (/^https?:\/\//i.test(v)) return v;
  if (v.startsWith('//')) return `https:${v}`;
  const normalizedPath = v.startsWith('/') ? v : `/${v}`;
  return `${base}${normalizedPath}`;
}

export function sanitizeSafeImageUrl(value?: string | null): string {
  const v = (value || '').trim();
  if (!v) return '';
  if (v.startsWith('/') && !v.startsWith('//')) return v.slice(0, 500);
  try {
    const u = new URL(v);
    if (u.protocol === 'https:' || u.protocol === 'http:') return u.toString().slice(0, 500);
  } catch {
    return '';
  }
  return '';
}

export function isValidGaMeasurementId(value?: string | null): boolean {
  const v = (value || '').trim();
  if (!v) return true;
  return /^G-[A-Z0-9]{4,16}$/i.test(v);
}

export function isValidGscToken(value?: string | null): boolean {
  const v = (value || '').trim();
  if (!v) return true;
  return /^[A-Za-z0-9._-]{8,128}$/.test(v);
}

function cleanPlainText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/<[^>]*>/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function sanitizeSeoSettings(raw: unknown): {
  valid: boolean;
  error?: string;
  data: SeoSettings;
} {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { valid: false, error: 'بيانات إعدادات SEO غير صالحة.', data: {} };
  }
  const input = raw as Record<string, unknown>;

  const gaMeasurementId = typeof input.gaMeasurementId === 'string' ? input.gaMeasurementId.trim().toUpperCase() : '';
  if (!isValidGaMeasurementId(gaMeasurementId)) {
    return {
      valid: false,
      error: 'صيغة معرّف Google Analytics غير صحيحة. يجب أن تبدأ بـ G- مثل G-XXXXXXXXXX.',
      data: {},
    };
  }

  const googleSiteVerification =
    typeof input.googleSiteVerification === 'string' ? input.googleSiteVerification.trim() : '';
  if (!isValidGscToken(googleSiteVerification)) {
    return {
      valid: false,
      error: 'رمز التحقق من Google Search Console يحتوي على محارف غير مسموح بها.',
      data: {},
    };
  }

  const logoUrlRaw = typeof input.logoUrl === 'string' ? input.logoUrl.trim() : '';
  const logoUrl = sanitizeSafeImageUrl(logoUrlRaw);
  if (logoUrlRaw && !logoUrl) {
    return { valid: false, error: 'رابط الشعار غير صالح. استخدم مساراً يبدأ بـ / أو رابط https://.', data: {} };
  }

  const ogImageRaw = typeof input.ogImageUrl === 'string' ? input.ogImageUrl.trim() : '';
  const ogImageUrl = sanitizeSafeImageUrl(ogImageRaw);
  if (ogImageRaw && !ogImageUrl) {
    return { valid: false, error: 'رابط صورة المشاركة الاجتماعية (OG Image) غير صالح.', data: {} };
  }

  const pageOverrides: Record<string, PageSeoOverride> = {};
  if (input.pageOverrides && typeof input.pageOverrides === 'object' && !Array.isArray(input.pageOverrides)) {
    const allowedPaths = new Set(SEO_MANAGED_PAGES.map((p) => p.path));
    for (const [pagePath, val] of Object.entries(input.pageOverrides as Record<string, unknown>)) {
      if (!allowedPaths.has(pagePath) || !val || typeof val !== 'object' || Array.isArray(val)) continue;
      const o = val as Record<string, unknown>;
      const entry: PageSeoOverride = {};
      const titleAr = cleanPlainText(o.titleAr, 160);
      const titleEn = cleanPlainText(o.titleEn, 160);
      const descriptionAr = cleanPlainText(o.descriptionAr, 320);
      const descriptionEn = cleanPlainText(o.descriptionEn, 320);
      if (titleAr) entry.titleAr = titleAr;
      if (titleEn) entry.titleEn = titleEn;
      if (descriptionAr) entry.descriptionAr = descriptionAr;
      if (descriptionEn) entry.descriptionEn = descriptionEn;
      if (typeof o.noindex === 'boolean') entry.noindex = o.noindex;
      if (Object.keys(entry).length > 0) {
        pageOverrides[pagePath] = entry;
      }
    }
  }

  return {
    valid: true,
    data: {
      defaultTitle: cleanPlainText(input.defaultTitle, 160),
      defaultTitleEn: cleanPlainText(input.defaultTitleEn, 160),
      defaultDescription: cleanPlainText(input.defaultDescription, 320),
      defaultDescriptionEn: cleanPlainText(input.defaultDescriptionEn, 320),
      keywords: cleanPlainText(input.keywords, 500),
      keywordsEn: cleanPlainText(input.keywordsEn, 500),
      logoUrl,
      ogImageUrl,
      gaMeasurementId,
      googleSiteVerification,
      pageOverrides,
    },
  };
}

export function isNoindexRoute(routePath: string): boolean {
  const clean = parseBilingualRoute(routePath).routePath;
  return PRIVATE_NOINDEX_PREFIXES.some((prefix) => clean === prefix || clean.startsWith(`${prefix}/`));
}

export interface BreadcrumbItem {
  label: string;
  href: string;
}

export interface SeoEntityService {
  slug: string;
  title_ar: string;
  title_en?: string;
  short_description?: string;
  short_description_en?: string;
  seo_title?: string;
  seo_title_en?: string;
  seo_description?: string;
  seo_description_en?: string;
  cover_image_url?: string | null;
  en_published?: number;
}

export interface SeoEntityMember {
  slug: string;
  full_name: string;
  full_name_en?: string;
  job_title?: string;
  job_title_en?: string;
  bio?: string;
  bio_en?: string;
  specializations?: string[];
  specializations_en?: string[];
  photo_url?: string | null;
  photo_approved?: number;
  is_director?: number;
  en_published?: number;
}

export interface SeoBrandingInput {
  firmNameAr?: string;
  firmNameEn?: string;
  logoUrl?: string;
  domain?: string;
  email?: string;
  phone?: string;
  address?: string;
  addressEn?: string;
  socialLinks?: {
    linkedin?: string;
    x?: string;
    facebook?: string;
    instagram?: string;
  };
}

export interface ResolvedPageSeo {
  routePath: string;
  locale: Locale;
  dir: 'rtl' | 'ltr';
  title: string;
  description: string;
  keywords: string;
  robots: 'index, follow' | 'noindex, nofollow';
  canonicalUrl: string;
  arUrl: string;
  enUrl: string;
  includeEnAlternate: boolean;
  ogImageUrl: string;
  ogType: 'website' | 'profile';
  siteName: string;
  httpStatus: 200 | 404;
  breadcrumbs: BreadcrumbItem[];
  service?: SeoEntityService;
  member?: SeoEntityMember;
}

export function resolvePageSeo(params: {
  rawPath: string;
  siteUrl?: string;
  seoSettings?: SeoSettings | null;
  branding?: SeoBrandingInput | null;
  services?: SeoEntityService[];
  team?: SeoEntityMember[];
  fallbackLocale?: Locale;
}): ResolvedPageSeo {
  const siteUrl = normalizeSiteUrl(params.siteUrl || params.branding?.domain);
  const parsed = parseBilingualRoute(params.rawPath || '/');
  const routePath = parsed.routePath;
  const locale: Locale = parsed.explicitLocale && parsed.locale ? parsed.locale : params.fallbackLocale || 'ar';
  const dir: 'rtl' | 'ltr' = locale === 'en' ? 'ltr' : 'rtl';
  const seo = params.seoSettings || {};
  const homeConfig = MANAGED_PAGE_MAP.get('/')!;

  const siteName =
    locale === 'en'
      ? OFFICIAL_FIRM_FACTS.legalNameEn
      : OFFICIAL_FIRM_FACTS.legalNameAr;

  const defaultTitle =
    locale === 'en'
      ? seo.defaultTitleEn || homeConfig.titleEn
      : seo.defaultTitle || homeConfig.titleAr;
  const defaultDesc =
    locale === 'en'
      ? seo.defaultDescriptionEn || homeConfig.descriptionEn
      : seo.defaultDescription || homeConfig.descriptionAr;
  const defaultKeywords =
    locale === 'en'
      ? seo.keywordsEn || homeConfig.keywordsEn || ''
      : seo.keywords || homeConfig.keywordsAr || '';

  const ogImageUrl = resolveAbsoluteUrl(
    siteUrl,
    seo.ogImageUrl || OFFICIAL_FIRM_FACTS.defaultOgImagePath,
    OFFICIAL_FIRM_FACTS.defaultOgImagePath
  );

  const arUrl = `${siteUrl}${buildBilingualPath(routePath, 'ar')}`;
  const enUrl = `${siteUrl}${buildBilingualPath(routePath, 'en')}`;
  const canonicalUrl = locale === 'en' ? enUrl : arUrl;

  const homeCrumb: BreadcrumbItem = {
    label: locale === 'en' ? 'Home' : 'الرئيسية',
    href: buildBilingualPath('/', locale),
  };

  // Private portals / tracking pages
  if (isNoindexRoute(routePath)) {
    const portalTitle = routePath.startsWith('/admin')
      ? locale === 'en'
        ? 'Admin Portal | LAW HAMMER'
        : 'لوحة الإدارة | مطرقة القانون'
      : routePath.startsWith('/track')
      ? locale === 'en'
        ? 'Track Legal Request | LAW HAMMER'
        : 'تتبع حالة الطلب القانوني | مطرقة القانون'
      : locale === 'en'
      ? 'Team Portal | LAW HAMMER'
      : 'بوابة الفريق | مطرقة القانون';

    return {
      routePath,
      locale,
      dir,
      title: portalTitle,
      description: defaultDesc,
      keywords: '',
      robots: 'noindex, nofollow',
      canonicalUrl,
      arUrl,
      enUrl,
      includeEnAlternate: true,
      ogImageUrl,
      ogType: 'website',
      siteName,
      httpStatus: 200,
      breadcrumbs: [],
    };
  }

  // Dynamic service detail route
  if (routePath.startsWith('/services/') && routePath.split('/').length === 3) {
    let slug = '';
    try {
      slug = decodeURIComponent(routePath.slice('/services/'.length));
    } catch {
      slug = routePath.slice('/services/'.length);
    }
    const srv = params.services?.find((s) => s.slug === slug);
    if (srv) {
      const hasEn = srv.en_published === 1 && Boolean(srv.title_en);
      const titleBase =
        locale === 'en' && hasEn
          ? srv.seo_title_en || `${srv.title_en} | Law Hammer Legal`
          : srv.seo_title || `${srv.title_ar} | مطرقة القانون`;
      const descBase =
        locale === 'en' && hasEn
          ? srv.seo_description_en || srv.short_description_en || defaultDesc
          : srv.seo_description || srv.short_description || defaultDesc;
      const srvOg = srv.cover_image_url ? resolveAbsoluteUrl(siteUrl, srv.cover_image_url) : ogImageUrl;
      const serviceOverride = seo.pageOverrides?.['/services'];

      return {
        routePath,
        locale,
        dir,
        title: titleBase,
        description: descBase,
        keywords: defaultKeywords,
        robots: serviceOverride?.noindex ? 'noindex, nofollow' : 'index, follow',
        canonicalUrl: locale === 'en' && !hasEn ? arUrl : canonicalUrl,
        arUrl,
        enUrl,
        includeEnAlternate: hasEn,
        ogImageUrl: srvOg,
        ogType: 'website',
        siteName,
        httpStatus: 200,
        breadcrumbs: [
          homeCrumb,
          { label: locale === 'en' ? 'Services' : 'الخدمات القانونية', href: buildBilingualPath('/services', locale) },
          { label: locale === 'en' && hasEn && srv.title_en ? srv.title_en : srv.title_ar, href: buildBilingualPath(routePath, locale) },
        ],
        service: srv,
      };
    }
  }

  // Dynamic team member route
  if (routePath.startsWith('/team/') && routePath.split('/').length === 3) {
    let slug = '';
    try {
      slug = decodeURIComponent(routePath.slice('/team/'.length));
    } catch {
      slug = routePath.slice('/team/'.length);
    }
    const member = params.team?.find((m) => m.slug === slug);
    if (member) {
      const hasEn = member.en_published === 1 && Boolean(member.full_name_en);
      const displayName = locale === 'en' && hasEn && member.full_name_en ? member.full_name_en : member.full_name;
      const jobTitle =
        locale === 'en' && hasEn && member.job_title_en ? member.job_title_en : member.job_title || '';
      const bioText =
        locale === 'en' && hasEn && member.bio_en ? member.bio_en : member.bio || defaultDesc;
      const memberOg =
        member.photo_approved === 1 && member.photo_url
          ? resolveAbsoluteUrl(siteUrl, member.photo_url)
          : ogImageUrl;
      const teamOverride = seo.pageOverrides?.['/team'];

      return {
        routePath,
        locale,
        dir,
        title: jobTitle
          ? `${displayName} — ${jobTitle} | ${locale === 'en' ? 'Law Hammer' : 'مطرقة القانون'}`
          : `${displayName} | ${locale === 'en' ? 'Law Hammer Legal' : 'مطرقة القانون'}`,
        description: bioText,
        keywords: defaultKeywords,
        robots: teamOverride?.noindex ? 'noindex, nofollow' : 'index, follow',
        canonicalUrl: locale === 'en' && !hasEn ? arUrl : canonicalUrl,
        arUrl,
        enUrl,
        includeEnAlternate: hasEn,
        ogImageUrl: memberOg,
        ogType: 'profile',
        siteName,
        httpStatus: 200,
        breadcrumbs: [
          homeCrumb,
          { label: locale === 'en' ? 'Legal Team' : 'فريق المحامين', href: buildBilingualPath('/team', locale) },
          { label: displayName, href: buildBilingualPath(routePath, locale) },
        ],
        member,
      };
    }
  }

  // Known static public page
  const matched = MANAGED_PAGE_MAP.get(routePath);
  if (matched) {
    const override = seo.pageOverrides?.[routePath];
    const title =
      locale === 'en'
        ? override?.titleEn || (routePath === '/' ? defaultTitle : matched.titleEn)
        : override?.titleAr || (routePath === '/' ? defaultTitle : matched.titleAr);
    const description =
      locale === 'en'
        ? override?.descriptionEn || (routePath === '/' ? defaultDesc : matched.descriptionEn)
        : override?.descriptionAr || (routePath === '/' ? defaultDesc : matched.descriptionAr);
    const keywords =
      locale === 'en'
        ? matched.keywordsEn || defaultKeywords
        : matched.keywordsAr || defaultKeywords;

    const directorMember =
      routePath === '/director' ? params.team?.find((m) => m.is_director === 1) : undefined;

    return {
      routePath,
      locale,
      dir,
      title,
      description,
      keywords,
      robots: override?.noindex ? 'noindex, nofollow' : 'index, follow',
      canonicalUrl,
      arUrl,
      enUrl,
      includeEnAlternate: true,
      ogImageUrl,
      ogType: routePath === '/director' && directorMember ? 'profile' : 'website',
      siteName,
      httpStatus: 200,
      breadcrumbs:
        routePath === '/'
          ? []
          : [
              homeCrumb,
              {
                label: locale === 'en' ? matched.labelEn : matched.labelAr,
                href: buildBilingualPath(routePath, locale),
              },
            ],
      member: directorMember,
    };
  }

  // Unknown route -> real 404 + noindex
  return {
    routePath,
    locale,
    dir,
    title:
      locale === 'en'
        ? 'Page Not Found (404) | Law Hammer Legal'
        : 'الصفحة غير موجودة (404) | مطرقة القانون',
    description:
      locale === 'en'
        ? 'The requested page could not be found on Law Hammer Legal.'
        : 'الصفحة المطلوبة غير موجودة على منصة مطرقة القانون للمحاماة والاستشارات القانونية.',
    keywords: '',
    robots: 'noindex, nofollow',
    canonicalUrl,
    arUrl,
    enUrl,
    includeEnAlternate: false,
    ogImageUrl,
    ogType: 'website',
    siteName,
    httpStatus: 404,
    breadcrumbs: [],
  };
}

export function buildJsonLdGraph(params: {
  seo: ResolvedPageSeo;
  siteUrl?: string;
  branding?: SeoBrandingInput | null;
  seoSettings?: SeoSettings | null;
}): Record<string, unknown> | null {
  if (params.seo.robots === 'noindex, nofollow' || params.seo.httpStatus === 404) {
    return null;
  }

  const siteUrl = normalizeSiteUrl(params.siteUrl || params.branding?.domain);
  const logoUrl = resolveAbsoluteUrl(
    siteUrl,
    params.seoSettings?.logoUrl || params.branding?.logoUrl || OFFICIAL_FIRM_FACTS.defaultLogoPath,
    OFFICIAL_FIRM_FACTS.defaultLogoPath
  );

  // Only include valid, verified external social URLs (never empty strings)
  const sameAs: string[] = [];
  if (params.branding?.socialLinks) {
    for (const rawLink of Object.values(params.branding.socialLinks)) {
      const link = (rawLink || '').trim();
      if (link && /^https:\/\//i.test(link)) {
        sameAs.push(link);
      }
    }
  }

  // Use verified official letterhead address & email; never invent phone numbers
  const verifiedAddress =
    params.seo.locale === 'en' ? OFFICIAL_FIRM_FACTS.addressEn : OFFICIAL_FIRM_FACTS.addressAr;
  const verifiedEmail = OFFICIAL_FIRM_FACTS.email;
  const verifiedPhone = (params.branding?.phone || '').trim();

  const orgId = `${siteUrl}/#organization`;
  const legalServiceId = `${siteUrl}/#legalservice`;
  const websiteId = `${siteUrl}/#website`;

  const postalAddress = {
    '@type': 'PostalAddress',
    streetAddress: verifiedAddress,
    addressLocality: params.seo.locale === 'en' ? OFFICIAL_FIRM_FACTS.cityEn : OFFICIAL_FIRM_FACTS.cityAr,
    addressRegion: params.seo.locale === 'en' ? OFFICIAL_FIRM_FACTS.cityEn : OFFICIAL_FIRM_FACTS.cityAr,
    addressCountry: OFFICIAL_FIRM_FACTS.countryCode,
  };

  const organizationNode: Record<string, unknown> = {
    '@type': 'Organization',
    '@id': orgId,
    name: OFFICIAL_FIRM_FACTS.legalNameAr,
    alternateName: OFFICIAL_FIRM_FACTS.legalNameEn,
    url: siteUrl,
    logo: {
      '@type': 'ImageObject',
      url: logoUrl,
    },
    email: verifiedEmail,
    address: postalAddress,
    ...(verifiedPhone ? { telephone: verifiedPhone } : {}),
    ...(sameAs.length > 0 ? { sameAs } : {}),
  };

  const legalServiceNode: Record<string, unknown> = {
    '@type': 'LegalService',
    '@id': legalServiceId,
    name:
      params.seo.locale === 'en'
        ? OFFICIAL_FIRM_FACTS.legalNameEn
        : OFFICIAL_FIRM_FACTS.legalNameAr,
    alternateName:
      params.seo.locale === 'en'
        ? OFFICIAL_FIRM_FACTS.legalNameAr
        : OFFICIAL_FIRM_FACTS.legalNameEn,
    url: siteUrl,
    image: params.seo.ogImageUrl,
    logo: logoUrl,
    description: params.seo.description,
    email: verifiedEmail,
    address: postalAddress,
    areaServed: [
      { '@type': 'City', name: 'Baghdad' },
      { '@type': 'Country', name: OFFICIAL_FIRM_FACTS.countryName },
    ],
    parentOrganization: { '@id': orgId },
    ...(verifiedPhone ? { telephone: verifiedPhone } : {}),
    ...(sameAs.length > 0 ? { sameAs } : {}),
  };

  const websiteNode: Record<string, unknown> = {
    '@type': 'WebSite',
    '@id': websiteId,
    url: siteUrl,
    name:
      params.seo.locale === 'en'
        ? OFFICIAL_FIRM_FACTS.legalNameEn
        : OFFICIAL_FIRM_FACTS.legalNameAr,
    inLanguage: ['ar', 'en'],
    publisher: { '@id': orgId },
  };

  const webPageNode: Record<string, unknown> = {
    '@type': 'WebPage',
    '@id': `${params.seo.canonicalUrl}#webpage`,
    url: params.seo.canonicalUrl,
    name: params.seo.title,
    description: params.seo.description,
    inLanguage: params.seo.locale,
    isPartOf: { '@id': websiteId },
    about: { '@id': legalServiceId },
  };

  const graph: Array<Record<string, unknown>> = [
    organizationNode,
    legalServiceNode,
    websiteNode,
    webPageNode,
  ];

  // BreadcrumbList (only when non-empty)
  if (params.seo.breadcrumbs.length > 0) {
    const breadcrumbNode: Record<string, unknown> = {
      '@type': 'BreadcrumbList',
      '@id': `${params.seo.canonicalUrl}#breadcrumb`,
      itemListElement: params.seo.breadcrumbs.map((crumb, idx) => ({
        '@type': 'ListItem',
        position: idx + 1,
        name: crumb.label,
        item: resolveAbsoluteUrl(siteUrl, crumb.href, '/'),
      })),
    };
    graph.push(breadcrumbNode);
    webPageNode.breadcrumb = { '@id': `${params.seo.canonicalUrl}#breadcrumb` };
  }

  // Service schema on individual service detail page
  if (params.seo.service) {
    const srv = params.seo.service;
    const useEn = params.seo.locale === 'en' && srv.en_published === 1 && Boolean(srv.title_en);
    graph.push({
      '@type': 'Service',
      '@id': `${params.seo.canonicalUrl}#service`,
      name: useEn && srv.title_en ? srv.title_en : srv.title_ar,
      description:
        useEn && srv.short_description_en ? srv.short_description_en : srv.short_description || params.seo.description,
      provider: { '@id': legalServiceId },
      areaServed: { '@type': 'Country', name: OFFICIAL_FIRM_FACTS.countryName },
      url: params.seo.canonicalUrl,
    });
  }

  // Person schema only for real published team members
  if (params.seo.member) {
    const m = params.seo.member;
    const useEn = params.seo.locale === 'en' && m.en_published === 1 && Boolean(m.full_name_en);
    const personNode: Record<string, unknown> = {
      '@type': 'Person',
      '@id': `${params.seo.canonicalUrl}#person`,
      name: useEn && m.full_name_en ? m.full_name_en : m.full_name,
      worksFor: { '@id': legalServiceId },
      url: params.seo.canonicalUrl,
      ...(m.job_title || m.job_title_en
        ? { jobTitle: useEn && m.job_title_en ? m.job_title_en : m.job_title }
        : {}),
      ...(m.bio || m.bio_en ? { description: useEn && m.bio_en ? m.bio_en : m.bio } : {}),
      ...(m.photo_approved === 1 && m.photo_url
        ? { image: resolveAbsoluteUrl(siteUrl, m.photo_url) }
        : {}),
      ...((useEn ? m.specializations_en : m.specializations)?.length
        ? { knowsAbout: useEn ? m.specializations_en : m.specializations }
        : {}),
    };
    graph.push(personNode);
  }

  return {
    '@context': 'https://schema.org',
    '@graph': graph,
  };
}

export function escapeJsonForScript(obj: unknown): string {
  return JSON.stringify(obj)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

export function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function escapeHtmlText(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
