import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  Globe,
  Info,
  Save,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { SEO_MANAGED_PAGES, type PageSeoOverride, type SeoSettings } from '../lib/seo';

interface AdminSeoManagerProps {
  authToken: string;
  isEn: boolean;
  onSaved: () => Promise<void>;
  notify: (msg: string) => void;
}

function charCountTone(len: number, min: number, max: number): string {
  if (len === 0) return 'text-[#E8E6E1]/50';
  if (len >= min && len <= max) return 'text-emerald-400';
  return 'text-amber-300';
}

export const AdminSeoManager: React.FC<AdminSeoManagerProps> = ({
  authToken,
  isEn,
  onSaved,
  notify,
}) => {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [siteUrl, setSiteUrl] = useState('https://lawhammer.legal');
  const [sitemapUrl, setSitemapUrl] = useState('/sitemap.xml');
  const [robotsUrl, setRobotsUrl] = useState('/robots.txt');
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [expandedPage, setExpandedPage] = useState<string | null>(null);

  const [form, setForm] = useState<SeoSettings>({
    defaultTitle: '',
    defaultTitleEn: '',
    defaultDescription: '',
    defaultDescriptionEn: '',
    keywords: '',
    keywordsEn: '',
    logoUrl: '',
    ogImageUrl: '',
    gaMeasurementId: '',
    googleSiteVerification: '',
    pageOverrides: {},
  });

  const loadSettings = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await fetch('/api/admin/seo-settings', {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || (isEn ? 'Failed to load SEO settings.' : 'تعذر تحميل إعدادات SEO.'));
        return;
      }
      setForm({
        defaultTitle: data.seo?.defaultTitle || '',
        defaultTitleEn: data.seo?.defaultTitleEn || '',
        defaultDescription: data.seo?.defaultDescription || '',
        defaultDescriptionEn: data.seo?.defaultDescriptionEn || '',
        keywords: data.seo?.keywords || '',
        keywordsEn: data.seo?.keywordsEn || '',
        logoUrl: data.seo?.logoUrl || '',
        ogImageUrl: data.seo?.ogImageUrl || '',
        gaMeasurementId: data.seo?.gaMeasurementId || '',
        googleSiteVerification: data.seo?.googleSiteVerification || '',
        pageOverrides: data.seo?.pageOverrides || {},
      });
      if (data.siteUrl) setSiteUrl(data.siteUrl);
      if (data.sitemapUrl) setSitemapUrl(data.sitemapUrl);
      if (data.robotsUrl) setRobotsUrl(data.robotsUrl);
      setUpdatedAt(data.updatedAt || null);
    } catch {
      setErrorMsg(isEn ? 'Network error loading SEO settings.' : 'خطأ في الشبكة أثناء تحميل إعدادات SEO.');
    } finally {
      setLoading(false);
    }
  }, [authToken, isEn]);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const updateOverride = (pagePath: string, patch: Partial<PageSeoOverride>) => {
    setForm((prev) => {
      const nextOverrides = { ...(prev.pageOverrides || {}) };
      const current = { ...(nextOverrides[pagePath] || {}), ...patch };
      nextOverrides[pagePath] = current;
      return { ...prev, pageOverrides: nextOverrides };
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg('');
    try {
      const res = await fetch('/api/admin/seo-settings', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || (isEn ? 'Could not save SEO settings.' : 'تعذر حفظ إعدادات SEO.'));
        return;
      }
      setUpdatedAt(data.updatedAt || null);
      notify(isEn ? 'SEO settings saved and applied.' : 'تم حفظ وتطبيق إعدادات SEO بنجاح.');
      await onSaved();
    } catch {
      setErrorMsg(isEn ? 'Network error while saving.' : 'حدث خطأ أثناء حفظ الإعدادات.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="rounded-xl border border-white/10 bg-[#161920] p-8 text-center text-sm text-[#E8E6E1]/70">
        {isEn ? 'Loading SEO settings...' : 'جاري تحميل إعدادات محركات البحث...'}
      </div>
    );
  }

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#B89A62]/30 bg-[#161920] p-5">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Search className="h-5 w-5 text-[#B89A62]" />
            <h2 className="font-display text-lg font-bold text-[#F7F5F0]">
              {isEn ? 'SEO & Search Visibility Settings' : 'إعدادات تحسين محركات البحث (SEO)'}
            </h2>
          </div>
          <p className="text-xs text-[#E8E6E1]/70">
            {isEn
              ? 'Strictly restricted to Super Admin and Director. Changes apply directly to server-rendered HTML, sitemap.xml, and structured data.'
              : 'صلاحية محصورة بالمدير العام ومدير الشركة فقط. تنعكس التغييرات مباشرة على HTML المرسل لمحركات البحث وخريطة الموقع والبيانات المنظمة.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href="/sitemap.xml"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-2 text-xs text-[#E8E6E1] hover:border-[#B89A62] hover:text-[#B89A62]"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            sitemap.xml
          </a>
          <a
            href="/robots.txt"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-2 text-xs text-[#E8E6E1] hover:border-[#B89A62] hover:text-[#B89A62]"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            robots.txt
          </a>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-lg bg-[#B89A62] px-4 py-2 text-xs font-bold text-[#111318] hover:bg-[#c9ab73] disabled:opacity-60 cursor-pointer"
          >
            <Save className="h-4 w-4" />
            {saving ? (isEn ? 'Saving...' : 'جاري الحفظ...') : isEn ? 'Save SEO Settings' : 'حفظ إعدادات SEO'}
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-red-400/40 bg-red-950/40 px-4 py-3 text-xs text-red-200">
          {errorMsg}
        </div>
      )}

      {/* Default Bilingual Metadata */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-white/10 bg-[#161920] p-5 space-y-4">
          <div className="flex items-center gap-2 text-sm font-bold text-[#B89A62]">
            <Globe className="h-4 w-4" />
            <span>{isEn ? 'Default Arabic Metadata (Primary)' : 'البيانات الافتراضية باللغة العربية (الأساسية)'}</span>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <label className="text-[#E8E6E1]/90">{isEn ? 'Default Meta Title (AR)' : 'عنوان الموقع الافتراضي (Meta Title)'}</label>
              <span className={`font-mono-num ${charCountTone((form.defaultTitle || '').length, 30, 60)}`}>
                {(form.defaultTitle || '').length}/60
              </span>
            </div>
            <input
              type="text"
              maxLength={160}
              value={form.defaultTitle || ''}
              onChange={(e) => setForm({ ...form, defaultTitle: e.target.value })}
              placeholder="مطرقة القانون للمحاماة والاستشارات القانونية | بغداد"
              className="w-full rounded-lg border border-white/15 bg-[#0F1218] px-3.5 py-2.5 text-sm text-[#F7F5F0] focus:border-[#B89A62] focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <label className="text-[#E8E6E1]/90">{isEn ? 'Default Meta Description (AR)' : 'الوصف الافتراضي (Meta Description)'}</label>
              <span className={`font-mono-num ${charCountTone((form.defaultDescription || '').length, 120, 160)}`}>
                {(form.defaultDescription || '').length}/160
              </span>
            </div>
            <textarea
              rows={3}
              maxLength={320}
              value={form.defaultDescription || ''}
              onChange={(e) => setForm({ ...form, defaultDescription: e.target.value })}
              placeholder="مكتب محاماة واستشارات قانونية في بغداد..."
              className="w-full rounded-lg border border-white/15 bg-[#0F1218] px-3.5 py-2.5 text-sm text-[#F7F5F0] focus:border-[#B89A62] focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs text-[#E8E6E1]/90">{isEn ? 'Keywords (AR)' : 'الكلمات المفتاحية (عربي)'}</label>
            <input
              type="text"
              maxLength={500}
              value={form.keywords || ''}
              onChange={(e) => setForm({ ...form, keywords: e.target.value })}
              placeholder="مطرقة القانون للمحاماة، مكتب محاماة في بغداد، محامي في بغداد، استشارات قانونية في العراق"
              className="w-full rounded-lg border border-white/15 bg-[#0F1218] px-3.5 py-2.5 text-xs text-[#F7F5F0] focus:border-[#B89A62] focus:outline-none"
            />
          </div>
        </div>

        <div className="rounded-xl border border-white/10 bg-[#161920] p-5 space-y-4">
          <div className="flex items-center gap-2 text-sm font-bold text-[#B89A62]">
            <Globe className="h-4 w-4" />
            <span>{isEn ? 'Default English Metadata' : 'البيانات الافتراضية باللغة الإنجليزية'}</span>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <label className="text-[#E8E6E1]/90">{isEn ? 'Default Meta Title (EN)' : 'العنوان الإنجليزي الافتراضي'}</label>
              <span className={`font-mono-num ${charCountTone((form.defaultTitleEn || '').length, 30, 60)}`}>
                {(form.defaultTitleEn || '').length}/60
              </span>
            </div>
            <input
              type="text"
              dir="ltr"
              maxLength={160}
              value={form.defaultTitleEn || ''}
              onChange={(e) => setForm({ ...form, defaultTitleEn: e.target.value })}
              placeholder="Law Hammer Legal | Law Firm & Consultancy in Baghdad"
              className="w-full rounded-lg border border-white/15 bg-[#0F1218] px-3.5 py-2.5 text-sm text-[#F7F5F0] focus:border-[#B89A62] focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <label className="text-[#E8E6E1]/90">{isEn ? 'Default Meta Description (EN)' : 'الوصف الإنجليزي الافتراضي'}</label>
              <span className={`font-mono-num ${charCountTone((form.defaultDescriptionEn || '').length, 120, 160)}`}>
                {(form.defaultDescriptionEn || '').length}/160
              </span>
            </div>
            <textarea
              rows={3}
              dir="ltr"
              maxLength={320}
              value={form.defaultDescriptionEn || ''}
              onChange={(e) => setForm({ ...form, defaultDescriptionEn: e.target.value })}
              placeholder="Law Hammer Legal is a Baghdad-based law firm..."
              className="w-full rounded-lg border border-white/15 bg-[#0F1218] px-3.5 py-2.5 text-sm text-[#F7F5F0] focus:border-[#B89A62] focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs text-[#E8E6E1]/90">{isEn ? 'Keywords (EN)' : 'الكلمات المفتاحية (إنجليزي)'}</label>
            <input
              type="text"
              dir="ltr"
              maxLength={500}
              value={form.keywordsEn || ''}
              onChange={(e) => setForm({ ...form, keywordsEn: e.target.value })}
              placeholder="Law Hammer Legal, law firm Baghdad, Iraq lawyers, legal consultancy Iraq"
              className="w-full rounded-lg border border-white/15 bg-[#0F1218] px-3.5 py-2.5 text-xs text-[#F7F5F0] focus:border-[#B89A62] focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Verification, Analytics & Sharing Media */}
      <div className="rounded-xl border border-white/10 bg-[#161920] p-5 space-y-4">
        <div className="flex items-center gap-2 text-sm font-bold text-[#B89A62]">
          <ShieldCheck className="h-4 w-4" />
          <span>{isEn ? 'Branding Assets, Google Search Console & GA4' : 'الشعار وصورة المشاركة وربط Google'}</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs text-[#E8E6E1]/90">{isEn ? 'Site Logo URL (Schema.org)' : 'رابط شعار الموقع (Schema.org)'}</label>
            <input
              type="text"
              dir="ltr"
              value={form.logoUrl || ''}
              onChange={(e) => setForm({ ...form, logoUrl: e.target.value })}
              placeholder="/assets/law_hammer_emblem_transparent.png"
              className="w-full rounded-lg border border-white/15 bg-[#0F1218] px-3.5 py-2 text-xs font-mono-num text-[#F7F5F0] focus:border-[#B89A62] focus:outline-none"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs text-[#E8E6E1]/90">{isEn ? 'Social Sharing Image (og:image)' : 'صورة المشاركة الاجتماعية (OG Image)'}</label>
            <input
              type="text"
              dir="ltr"
              value={form.ogImageUrl || ''}
              onChange={(e) => setForm({ ...form, ogImageUrl: e.target.value })}
              placeholder="/pwa-512x512.png"
              className="w-full rounded-lg border border-white/15 bg-[#0F1218] px-3.5 py-2 text-xs font-mono-num text-[#F7F5F0] focus:border-[#B89A62] focus:outline-none"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs text-[#E8E6E1]/90">Google Analytics 4 Measurement ID</label>
            <input
              type="text"
              dir="ltr"
              value={form.gaMeasurementId || ''}
              onChange={(e) => setForm({ ...form, gaMeasurementId: e.target.value })}
              placeholder="G-XXXXXXXXXX"
              className="w-full rounded-lg border border-white/15 bg-[#0F1218] px-3.5 py-2 text-xs font-mono-num text-[#F7F5F0] focus:border-[#B89A62] focus:outline-none"
            />
            <p className="text-[11px] text-[#E8E6E1]/55">
              {isEn
                ? 'Loaded only after visitor analytics consent.'
                : 'لا يتم تحميل سكربت GA4 إلا بعد موافقة الزائر على التحليلات.'}
            </p>
          </div>
          <div className="space-y-1.5">
            <label className="text-xs text-[#E8E6E1]/90">Google Search Console Verification Code</label>
            <input
              type="text"
              dir="ltr"
              value={form.googleSiteVerification || ''}
              onChange={(e) => setForm({ ...form, googleSiteVerification: e.target.value })}
              placeholder="content value only (without meta tag)"
              className="w-full rounded-lg border border-white/15 bg-[#0F1218] px-3.5 py-2 text-xs font-mono-num text-[#F7F5F0] focus:border-[#B89A62] focus:outline-none"
            />
          </div>
        </div>

        <div className="rounded-lg border border-white/10 bg-[#0F1218] p-3 text-xs text-[#E8E6E1]/75 flex flex-wrap items-center justify-between gap-2">
          <span>
            {isEn ? 'Canonical Site URL:' : 'النطاق المعتمد (Canonical):'}{' '}
            <strong dir="ltr" className="font-mono-num text-[#B89A62]">{siteUrl}</strong>
          </span>
          {updatedAt && (
            <span className="font-mono-num text-[11px] text-[#E8E6E1]/55">
              {isEn ? 'Last updated:' : 'آخر تحديث:'} {updatedAt.slice(0, 16).replace('T', ' ')}
            </span>
          )}
        </div>
      </div>

      {/* Per-Page SEO Overrides & Index/Noindex Control */}
      <div className="rounded-xl border border-white/10 bg-[#161920] p-5 space-y-4">
        <div className="space-y-1">
          <h3 className="text-sm font-bold text-[#B89A62]">
            {isEn ? 'Per-Page Titles, Descriptions & Indexing Control' : 'تحكم SEO لكل صفحة (Index / Noindex)'}
          </h3>
          <p className="text-xs text-[#E8E6E1]/65">
            {isEn
              ? 'Private portals (/admin, /team-portal, /team-login, /track) are permanently locked to noindex, nofollow.'
              : 'الصفحات الداخلية (/admin، /team-portal، /team-login، /track) محمية دائماً بـ noindex, nofollow ومستبعدة من خريطة الموقع.'}
          </p>
        </div>

        <div className="space-y-2">
          {SEO_MANAGED_PAGES.map((page) => {
            const ov = form.pageOverrides?.[page.path] || {};
            const isNoindex = Boolean(ov.noindex);
            const isExpanded = expandedPage === page.path;
            return (
              <div key={page.path} className="rounded-lg border border-white/10 bg-[#0F1218] overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                  <button
                    type="button"
                    onClick={() => setExpandedPage(isExpanded ? null : page.path)}
                    className="flex items-center gap-3 text-start cursor-pointer"
                  >
                    <span className="font-mono-num text-xs text-[#B89A62]">{page.path}</span>
                    <span className="text-sm font-semibold text-[#F7F5F0]">
                      {isEn ? page.labelEn : page.labelAr}
                    </span>
                  </button>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => updateOverride(page.path, { noindex: !isNoindex })}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                        isNoindex
                          ? 'bg-red-900/50 text-red-200 border border-red-400/30'
                          : 'bg-emerald-900/40 text-emerald-300 border border-emerald-400/30'
                      }`}
                    >
                      {isNoindex ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                      {isNoindex ? 'Noindex' : 'Index'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setExpandedPage(isExpanded ? null : page.path)}
                      className="rounded-lg border border-white/15 px-3 py-1.5 text-xs text-[#E8E6E1]/80 hover:border-[#B89A62] cursor-pointer"
                    >
                      {isExpanded ? (isEn ? 'Close' : 'إغلاق') : isEn ? 'Customize' : 'تخصيص'}
                    </button>
                  </div>
                </div>

                {isExpanded && (
                  <div className="border-t border-white/10 p-4 grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <label className="text-[11px] text-[#E8E6E1]/75">
                        {isEn ? 'Custom Title (AR)' : 'عنوان مخصص (عربي)'}
                      </label>
                      <input
                        type="text"
                        maxLength={160}
                        value={ov.titleAr || ''}
                        placeholder={page.titleAr}
                        onChange={(e) => updateOverride(page.path, { titleAr: e.target.value })}
                        className="w-full rounded-lg border border-white/15 bg-[#161920] px-3 py-2 text-xs text-[#F7F5F0]"
                      />
                      <label className="block text-[11px] text-[#E8E6E1]/75">
                        {isEn ? 'Custom Description (AR)' : 'وصف مخصص (عربي)'}
                      </label>
                      <textarea
                        rows={2}
                        maxLength={320}
                        value={ov.descriptionAr || ''}
                        placeholder={page.descriptionAr}
                        onChange={(e) => updateOverride(page.path, { descriptionAr: e.target.value })}
                        className="w-full rounded-lg border border-white/15 bg-[#161920] px-3 py-2 text-xs text-[#F7F5F0]"
                      />
                    </div>
                    <div className="space-y-2">
                      <label className="text-[11px] text-[#E8E6E1]/75">
                        {isEn ? 'Custom Title (EN)' : 'عنوان مخصص (إنجليزي)'}
                      </label>
                      <input
                        type="text"
                        dir="ltr"
                        maxLength={160}
                        value={ov.titleEn || ''}
                        placeholder={page.titleEn}
                        onChange={(e) => updateOverride(page.path, { titleEn: e.target.value })}
                        className="w-full rounded-lg border border-white/15 bg-[#161920] px-3 py-2 text-xs text-[#F7F5F0]"
                      />
                      <label className="block text-[11px] text-[#E8E6E1]/75">
                        {isEn ? 'Custom Description (EN)' : 'وصف مخصص (إنجليزي)'}
                      </label>
                      <textarea
                        rows={2}
                        dir="ltr"
                        maxLength={320}
                        value={ov.descriptionEn || ''}
                        placeholder={page.descriptionEn}
                        onChange={(e) => updateOverride(page.path, { descriptionEn: e.target.value })}
                        className="w-full rounded-lg border border-white/15 bg-[#161920] px-3 py-2 text-xs text-[#F7F5F0]"
                      />
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Honest Manual Setup Checklist (GSC & GBP) */}
      <div className="rounded-xl border border-[#B89A62]/25 bg-[#161920] p-5 space-y-3">
        <div className="flex items-center gap-2 text-sm font-bold text-[#B89A62]">
          <Info className="h-4 w-4" />
          <span>
            {isEn
              ? 'External Google Setup Checklist (Manual Actions Required)'
              : 'خطوات الربط الخارجي مع Google (تتطلب إجراءً يدوياً من المالك)'}
          </span>
        </div>
        <ul className="space-y-2 text-xs text-[#E8E6E1]/80 leading-relaxed">
          <li className="flex items-start gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#B89A62] mt-0.5" />
            <span>
              <strong>Google Search Console:</strong>{' '}
              {isEn
                ? `Add Domain property (${siteUrl.replace(/^https?:\/\//, '')}) via DNS TXT record on Hostinger (or paste the HTML meta token above), then submit ${sitemapUrl}.`
                : `أضف النطاق (${siteUrl.replace(/^https?:\/\//, '')}) في Google Search Console وأثبت الملكية عبر سجل DNS TXT في Hostinger (أو أدخل رمز التحقق أعلاه)، ثم أرسل خريطة الموقع ${sitemapUrl} وفحص robots عبر ${robotsUrl}.`}
            </span>
          </li>
          <li className="flex items-start gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#B89A62] mt-0.5" />
            <span>
              <strong>Google Business Profile:</strong>{' '}
              {isEn
                ? 'Verify the Baghdad office profile with matching name, Harithiya Al-Zaytoun St. address, official phone, working hours, and website link.'
                : 'أنشئ/وثّق ملف النشاط التجاري في خرائط Google باسم الشركة الرسمي وعنوان بغداد – الحارثية – شارع الزيتون – خلف مديرية تحقيقات بغداد، مع رقم الهاتف الرسمي وأوقات العمل.'}
            </span>
          </li>
        </ul>
      </div>
    </form>
  );
};
