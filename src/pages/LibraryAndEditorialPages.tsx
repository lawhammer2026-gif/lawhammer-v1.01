import React, { useState } from 'react';
import { BookOpen, Bookmark, Download, FileText, Info, Search, Share2, X } from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';
import { Breadcrumbs } from '../components/Breadcrumbs';
import { buildBilingualPath, LEGAL_SPECIALTIES_EN_MAP } from '../lib/domain';
import { UI_STRINGS, pickLocalized } from '../lib/i18n';
import type { EditorialItem, LibraryItem } from '../types/platform';

export const LibraryPage: React.FC = () => {
  const { siteData, locale, favoriteIds, toggleFavorite, trackEvent } = usePlatform();
  const isEn = locale === 'en';
  const ui = UI_STRINGS[locale];

  const [query, setQuery] = useState('');
  const [catSlug, setCatSlug] = useState('all');
  const [specialty, setSpecialty] = useState('all');
  const [year, setYear] = useState('all');
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [previewItem, setPreviewItem] = useState<LibraryItem | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const categories = siteData?.libraryCategories || [];
  const items = siteData?.libraryItems || [];

  const rawSpecialties = Array.from(new Set(items.map((i) => i.specialty).filter(Boolean)));
  const specialtyFilters = ['all', ...rawSpecialties];
  const years = ['all', ...Array.from(new Set(items.map((i) => i.published_year).filter(Boolean) as string[]))];

  const getSpecialtyLabel = (sp: string) => {
    if (sp === 'all') return ui.common.all;
    if (!isEn) return sp;
    const matched = items.find((i) => i.specialty === sp && i.en_published === 1 && i.specialty_en);
    return matched?.specialty_en || LEGAL_SPECIALTIES_EN_MAP[sp] || sp;
  };

  const filtered = items.filter((item) => {
    if (onlyFavorites && !favoriteIds.includes(item.id)) return false;
    if (catSlug !== 'all' && item.category_slug !== catSlug) return false;
    if (specialty !== 'all' && item.specialty !== specialty) return false;
    if (year !== 'all' && item.published_year !== year) return false;
    if (query.trim()) {
      const q = query.trim().toLowerCase();
      const inTitle =
        item.title.toLowerCase().includes(q) ||
        (item.title_en || '').toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        (item.description_en || '').toLowerCase().includes(q);
      const inKw =
        item.keywords.some((k) => k.toLowerCase().includes(q)) ||
        (item.keywords_en || []).some((k) => k.toLowerCase().includes(q));
      if (!inTitle && !inKw) return false;
    }
    return true;
  });

  const handleShare = async (item: LibraryItem) => {
    const title = pickLocalized(locale, item.title, item.title_en, item.en_published);
    trackEvent('library_share', title, item.id);
    const shareUrl = `${window.location.origin}${buildBilingualPath('/library', locale)}?doc=${item.slug}`;
    try {
      if (navigator.share) {
        await navigator.share({ title, url: shareUrl });
      } else {
        await navigator.clipboard.writeText(shareUrl);
        setCopiedId(item.id);
        setTimeout(() => setCopiedId(null), 2000);
      }
    } catch {}
  };

  return (
    <div className="mx-auto max-w-7xl px-6 py-12 md:py-16 space-y-10">
      <Breadcrumbs
        items={[
          { label: isEn ? 'Home' : 'الرئيسية', href: '/' },
          { label: isEn ? 'Legal Library' : 'المكتبة القانونية', href: '/library' },
        ]}
      />
      <div className="space-y-3 max-w-3xl">
        <p className="text-xs font-semibold text-[#B89A62]">
          {isEn ? 'Legislative & Statutory Reference' : 'المرجع التشريعي والبحثي'}
        </p>
        <h1 className="font-display text-3xl md:text-4xl font-bold text-[#111318]">
          {isEn ? 'Digital Legal Library' : 'المكتبة القانونية الرقمية'}
        </h1>
        <p className="text-sm md:text-base text-[#292D33]">
          {isEn
            ? 'Curated Iraqi federal statutes, legislative frameworks, published judicial rulings, legal studies, and authoritative references.'
            : 'تشمل القوانين العراقية والتشريعات والأنظمة والقرارات القضائية المنشورة والبحوث والدراسات والنماذج القانونية المتاحة للنشر العام.'}
        </p>
      </div>

      {/* Search & Filters */}
      <div className="rounded-xl border border-[#E8E6E1] bg-white p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div className="relative md:col-span-2">
            <Search
              className={`absolute ${isEn ? 'left-3.5' : 'right-3.5'} top-1/2 -translate-y-1/2 h-4 w-4 text-[#292D33]/60`}
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={isEn ? 'Search by title or keywords...' : 'ابحث بالعنوان أو الكلمات المفتاحية...'}
              aria-label={isEn ? 'Search Legal Library' : 'ابحث في المكتبة القانونية'}
              className={`w-full rounded-lg border border-[#E8E6E1] ${
                isEn ? 'pl-10 pr-4' : 'pr-10 pl-4'
              } py-2.5 text-sm min-h-[44px] focus:border-[#B89A62] focus:outline-none`}
            />
          </div>
          <select
            aria-label={isEn ? 'Legal Specialty' : 'التخصص القانوني'}
            value={specialty}
            onChange={(e) => setSpecialty(e.target.value)}
            className="rounded-lg border border-[#E8E6E1] px-3 py-2.5 text-sm min-h-[44px] bg-white"
          >
            {specialtyFilters.map((s) => (
              <option key={s} value={s}>
                {isEn ? 'Practice Area:' : 'التخصص:'} {getSpecialtyLabel(s)}
              </option>
            ))}
          </select>
          <div className="flex gap-2">
            <select
              aria-label={isEn ? 'Publication Year' : 'سنة النشر'}
              value={year}
              onChange={(e) => setYear(e.target.value)}
              className="flex-1 rounded-lg border border-[#E8E6E1] px-3 py-2.5 text-sm min-h-[44px] bg-white"
            >
              {years.map((y) => (
                <option key={y} value={y}>
                  {isEn ? 'Year:' : 'السنة:'} {y === 'all' ? ui.common.all : y}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setOnlyFavorites((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-semibold min-h-[44px] cursor-pointer ${
                onlyFavorites
                  ? 'border-[#B89A62] bg-[#111318] text-[#B89A62]'
                  : 'border-[#E8E6E1] text-[#292D33]'
              }`}
            >
              <Bookmark className="h-4 w-4" />
              <span>{isEn ? 'Saved' : 'المفضلة'}</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-2 pt-2 border-t border-[#E8E6E1]">
          <button
            type="button"
            onClick={() => setCatSlug('all')}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium min-h-[36px] cursor-pointer ${
              catSlug === 'all' ? 'bg-[#111318] text-[#B89A62]' : 'bg-[#F7F5F0] text-[#292D33]'
            }`}
          >
            {ui.common.all}
          </button>
          {categories.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setCatSlug(c.slug)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium min-h-[36px] cursor-pointer ${
                catSlug === c.slug ? 'bg-[#111318] text-[#B89A62]' : 'bg-[#F7F5F0] text-[#292D33]'
              }`}
            >
              {isEn && c.name_en ? c.name_en : c.name_ar}
            </button>
          ))}
        </div>
      </div>

      {/* Results */}
      {filtered.length === 0 ? (
        <div className="rounded-xl border border-[#E8E6E1] bg-white p-10 text-center space-y-2">
          <BookOpen className="mx-auto h-9 w-9 text-[#B89A62]" />
          <p className="text-sm font-semibold text-[#111318]">
            {isEn ? 'No legal documents match your filter criteria.' : 'لا توجد وثائق مطابقة لمعايير البحث'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map((item) => {
            const isFav = favoriteIds.includes(item.id);
            const title = pickLocalized(locale, item.title, item.title_en, item.en_published);
            const desc = pickLocalized(locale, item.description, item.description_en, item.en_published);
            const catLabel = isEn
              ? item.category_name_en ||
                (item.en_published === 1 ? item.document_type_en : undefined) ||
                item.category_name ||
                item.document_type
              : item.category_name || item.document_type;
            const sourceInfo = pickLocalized(locale, item.source_info, item.source_info_en, item.en_published);
            const specLabel = pickLocalized(
              locale,
              item.specialty,
              item.specialty_en || LEGAL_SPECIALTIES_EN_MAP[item.specialty],
              item.en_published
            );

            return (
              <article
                key={item.id}
                className="flex flex-col justify-between rounded-xl border border-[#E8E6E1] bg-white p-6 space-y-4"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-xs text-[#292D33]/70">
                    <span className="font-semibold text-[#B89A62]">{catLabel}</span>
                    <span className="font-mono-num">{item.published_year}</span>
                  </div>
                  <h2 className="font-display text-lg font-bold text-[#111318] leading-snug">{title}</h2>
                  <p className="text-sm text-[#292D33] leading-relaxed">{desc}</p>
                  <div className="text-xs text-[#292D33]/75 pt-1">
                    <span>
                      {isEn ? 'Source:' : 'المصدر:'} {sourceInfo}
                    </span>
                    <span className="mx-1.5">·</span>
                    <span>{specLabel}</span>
                  </div>
                </div>

                <div className="pt-4 border-t border-[#E8E6E1] flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        trackEvent('library_open', title, item.id);
                        setPreviewItem(item);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#111318] px-3.5 py-2 text-xs font-semibold text-[#F7F5F0] min-h-[38px] cursor-pointer"
                    >
                      <FileText className="h-3.5 w-3.5 text-[#B89A62]" />
                      <span>{isEn ? 'Preview' : 'معاينة'}</span>
                    </button>
                    {item.file_url && item.allow_download === 1 && (
                      <a
                        href={item.file_url}
                        download
                        onClick={() => trackEvent('file_download', title, item.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#E8E6E1] px-3 py-2 text-xs font-semibold text-[#111318] hover:border-[#B89A62] min-h-[38px]"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>{isEn ? 'Download' : 'تحميل'}</span>
                      </a>
                    )}
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      aria-label={isEn ? `Save ${title}` : `حفظ ${title} في المفضلة`}
                      onClick={() => toggleFavorite(item.id)}
                      className={`flex h-9 w-9 items-center justify-center rounded-lg border cursor-pointer ${
                        isFav ? 'border-[#B89A62] bg-[#B89A62]/15 text-[#B89A62]' : 'border-[#E8E6E1] text-[#292D33]'
                      }`}
                    >
                      <Bookmark className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      aria-label={isEn ? `Share ${title}` : `مشاركة ${title}`}
                      onClick={() => void handleShare(item)}
                      className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#E8E6E1] text-[#292D33] hover:border-[#B89A62] cursor-pointer"
                    >
                      <Share2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
                {copiedId === item.id && (
                  <p className="text-[11px] text-[#B89A62] font-medium">
                    {isEn ? 'Document link copied to clipboard.' : 'تم نسخ رابط الوثيقة'}
                  </p>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Document / PDF Preview Modal */}
      {previewItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-4xl max-h-[90dvh] flex flex-col rounded-2xl bg-white overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between bg-[#111318] px-6 py-4 text-[#F7F5F0]">
              <div>
                <h3 className="font-display text-base font-bold">
                  {pickLocalized(locale, previewItem.title, previewItem.title_en, previewItem.en_published)}
                </h3>
                <p className="text-xs text-[#B89A62]">
                  {pickLocalized(locale, previewItem.source_info, previewItem.source_info_en, previewItem.en_published)}{' '}
                  · {previewItem.published_year}
                </p>
              </div>
              <button
                type="button"
                aria-label={ui.common.close}
                onClick={() => setPreviewItem(null)}
                className="flex h-10 w-10 items-center justify-center rounded-lg hover:bg-white/10 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              {isEn && previewItem.en_published !== 1 && (
                <div className="rounded-xl border border-[#B89A62]/40 bg-amber-50 px-4 py-3 text-xs text-amber-950 flex items-center gap-2">
                  <Info className="h-4 w-4 shrink-0 text-[#B89A62]" />
                  <span>{ui.common.pendingTranslationNotice}</span>
                </div>
              )}
              <p className="text-sm leading-relaxed text-[#292D33]">
                {pickLocalized(locale, previewItem.description, previewItem.description_en, previewItem.en_published)}
              </p>
              {previewItem.file_url ? (
                <iframe
                  title={previewItem.title}
                  src={previewItem.file_url}
                  className="w-full h-[60dvh] rounded-lg border border-[#E8E6E1]"
                />
              ) : (
                <div className="rounded-xl border border-[#E8E6E1] bg-[#F7F5F0] p-6 text-sm text-[#292D33]">
                  {isEn
                    ? 'Statutory summary metadata is displayed above. An official PDF document can be attached by management via the Admin ERP.'
                    : 'البيانات التشريعية الأساسية مرفقة أعلاه. يمكن للإدارة إرفاق ملف PDF الرسمي للعرض المباشر من لوحة التحكم.'}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export const EditorialListPage: React.FC<{ kind: 'articles' | 'research' | 'reports' }> = ({
  kind,
}) => {
  const { siteData, locale, trackEvent } = usePlatform();
  const isEn = locale === 'en';
  const ui = UI_STRINGS[locale];
  const [activeItem, setActiveItem] = useState<EditorialItem | null>(null);

  const meta = {
    articles: {
      title: isEn ? 'Legal Articles & Briefings' : 'المقالات القانونية',
      kicker: isEn ? 'Specialized Legal Insights' : 'رؤى قانونية متخصصة',
      items: siteData?.articles || [],
    },
    research: {
      title: isEn ? 'Legal Research & Studies' : 'الأبحاث والدراسات القانونية',
      kicker: isEn ? 'In-Depth Legal Analysis' : 'دراسات معمقة',
      items: siteData?.research || [],
    },
    reports: {
      title: isEn ? 'Legal & Regulatory Reports' : 'التقارير القانونية',
      kicker: isEn ? 'Legislative & Compliance Briefs' : 'تقارير وتشريعات',
      items: siteData?.reports || [],
    },
  }[kind];

  return (
    <div className="mx-auto max-w-6xl px-6 py-12 md:py-16 space-y-10">
      <Breadcrumbs
        items={[
          { label: isEn ? 'Home' : 'الرئيسية', href: '/' },
          { label: meta.title, href: `/${kind}` },
        ]}
      />
      <div className="space-y-3 max-w-3xl">
        <p className="text-xs font-semibold text-[#B89A62]">{meta.kicker}</p>
        <h1 className="font-display text-3xl md:text-4xl font-bold text-[#111318]">{meta.title}</h1>
      </div>

      {meta.items.length === 0 ? (
        <div className="rounded-2xl border border-[#E8E6E1] bg-white p-10 text-center space-y-2">
          <FileText className="mx-auto h-9 w-9 text-[#B89A62]" />
          <p className="text-sm font-semibold text-[#111318]">
            {isEn ? 'No approved publications are currently listed in this section.' : 'لا توجد منشورات معتمدة في هذا القسم حالياً'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {meta.items.map((item) => {
            const title = pickLocalized(locale, item.title, item.title_en, item.en_published);
            const summary = pickLocalized(
              locale,
              item.summary || item.abstract,
              item.summary_en || item.abstract_en,
              item.en_published
            );
            const specialty = pickLocalized(
              locale,
              item.specialty,
              item.specialty_en || LEGAL_SPECIALTIES_EN_MAP[item.specialty],
              item.en_published
            );
            const author = pickLocalized(locale, item.author_name, item.author_name_en, item.en_published);

            return (
              <article
                key={item.id}
                className="rounded-xl border border-[#E8E6E1] bg-white p-6 flex flex-col justify-between space-y-4"
              >
                <div className="space-y-2">
                  <div className="text-xs text-[#292D33]/75 flex items-center gap-2">
                    <span className="font-semibold text-[#B89A62]">{specialty}</span>
                    <span aria-hidden="true">·</span>
                    <span>{author}</span>
                  </div>
                  <h2 className="font-display text-xl font-bold text-[#111318]">{title}</h2>
                  <p className="text-sm text-[#292D33] leading-relaxed">{summary}</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    trackEvent('editorial_read', title, item.id);
                    setActiveItem(item);
                  }}
                  className="w-fit rounded-lg bg-[#111318] px-4 py-2 text-xs font-semibold text-[#F7F5F0] min-h-[40px] cursor-pointer"
                >
                  {isEn ? 'Read Full Text' : 'قراءة النص الكامل'}
                </button>
              </article>
            );
          })}
        </div>
      )}

      {activeItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-3xl max-h-[90dvh] flex flex-col rounded-2xl bg-white overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between bg-[#111318] px-6 py-4 text-[#F7F5F0]">
              <div>
                <h3 className="font-display text-lg font-bold">
                  {pickLocalized(locale, activeItem.title, activeItem.title_en, activeItem.en_published)}
                </h3>
                <p className="text-xs text-[#B89A62]">
                  {isEn ? 'By:' : 'بقلم:'}{' '}
                  {pickLocalized(locale, activeItem.author_name, activeItem.author_name_en, activeItem.en_published)} ·{' '}
                  {pickLocalized(
                    locale,
                    activeItem.specialty,
                    activeItem.specialty_en || LEGAL_SPECIALTIES_EN_MAP[activeItem.specialty],
                    activeItem.en_published
                  )}
                </p>
              </div>
              <button
                type="button"
                aria-label={ui.common.close}
                onClick={() => setActiveItem(null)}
                className="flex h-10 w-10 items-center justify-center rounded-lg hover:bg-white/10 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-6 md:p-8 space-y-4 whitespace-pre-line text-sm md:text-base leading-[1.85] text-[#292D33]">
              {isEn && activeItem.en_published !== 1 && (
                <div className="rounded-xl border border-[#B89A62]/40 bg-amber-50 px-4 py-3 text-xs text-amber-950 flex items-center gap-2 whitespace-normal">
                  <Info className="h-4 w-4 shrink-0 text-[#B89A62]" />
                  <span>{ui.common.pendingTranslationNotice}</span>
                </div>
              )}
              {pickLocalized(locale, activeItem.content, activeItem.content_en, activeItem.en_published)}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
