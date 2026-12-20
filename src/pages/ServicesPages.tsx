import React, { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, Info, Search } from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';
import { ServiceIcon } from '../components/ServiceIcon';
import { Breadcrumbs } from '../components/Breadcrumbs';
import { ArchitecturalReveal, InteractiveCard } from '../components/MotionPrimitives';
import { LEGAL_SPECIALTIES_EN_MAP } from '../lib/domain';
import { UI_STRINGS, pickLocalized } from '../lib/i18n';
import type { LegalService } from '../types/platform';

export const ServicesListPage: React.FC = () => {
  const { siteData, locale, navigate, trackEvent } = usePlatform();
  const isEn = locale === 'en';
  const ui = UI_STRINGS[locale];
  const DirArrow = isEn ? ArrowRight : ArrowLeft;

  const [query, setQuery] = useState('');
  const [specialty, setSpecialty] = useState('all');

  const services = siteData?.services || [];
  const rawSpecialties = Array.from(new Set(services.map((s) => s.legal_specialty).filter(Boolean)));
  const specialtyFilters = ['all', ...rawSpecialties];

  const getSpecialtyDisplay = (sp: string) => {
    if (sp === 'all') return ui.common.all;
    if (!isEn) return sp;
    const srvMatch = services.find((s) => s.legal_specialty === sp && s.en_published === 1 && s.legal_specialty_en);
    return srvMatch?.legal_specialty_en || LEGAL_SPECIALTIES_EN_MAP[sp] || sp;
  };

  const filtered = services.filter((s) => {
    const matchSpec = specialty === 'all' || s.legal_specialty === specialty;
    const q = query.trim().toLowerCase();
    const matchQuery =
      !q ||
      s.title_ar.toLowerCase().includes(q) ||
      (s.title_en || '').toLowerCase().includes(q) ||
      s.short_description.toLowerCase().includes(q) ||
      (s.short_description_en || '').toLowerCase().includes(q) ||
      s.bullet_points.some((b) => b.toLowerCase().includes(q)) ||
      (s.bullet_points_en || []).some((b) => b.toLowerCase().includes(q));
    return matchSpec && matchQuery;
  });

  return (
    <div className="mx-auto max-w-7xl px-6 py-12 md:py-16 space-y-10">
      <Breadcrumbs
        items={[
          { label: isEn ? 'Home' : 'الرئيسية', href: '/' },
          { label: isEn ? 'Legal Services' : 'الخدمات القانونية', href: '/services' },
        ]}
      />
      <div className="space-y-3 max-w-3xl">
        <p className="text-xs font-semibold text-[#B89A62]">
          {isEn ? 'Legal Practice Areas' : 'مجالات الممارسة القانونية'}
        </p>
        <h1 className="font-display text-3xl md:text-4xl font-bold text-[#111318]">
          {isEn ? 'Specialized Legal Services' : 'الخدمات القانونية المتخصصة'}
        </h1>
        <p className="text-sm md:text-base text-[#292D33] leading-relaxed">
          {isEn
            ? 'An integrated suite of corporate advisory, contract structuring, governmental representation, and civil and criminal litigation across the Republic of Iraq.'
            : 'حزمة متكاملة من الاستشارات القانونية، صياغة العقود، تمثيل الشركات أمام الدوائر الحكومية، والتقاضي المدني والجزائي داخل جمهورية العراق.'}
        </p>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col md:flex-row gap-4 items-stretch md:items-center justify-between border-y border-[#E8E6E1] py-4">
        <div className="relative flex-1 max-w-md">
          <Search
            className={`absolute ${isEn ? 'left-3.5' : 'right-3.5'} top-1/2 -translate-y-1/2 h-4 w-4 text-[#292D33]/60`}
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={isEn ? 'Search legal services...' : 'ابحث في الخدمات القانونية...'}
            aria-label={isEn ? 'Search legal services' : 'ابحث في الخدمات القانونية'}
            className={`w-full rounded-lg border border-[#E8E6E1] bg-white ${
              isEn ? 'pl-10 pr-4' : 'pr-10 pl-4'
            } py-2.5 text-sm focus:border-[#B89A62] focus:outline-none min-h-[44px]`}
          />
        </div>
        <div className="flex flex-wrap gap-2">
          {specialtyFilters.map((sp) => (
            <button
              key={sp}
              type="button"
              onClick={() => setSpecialty(sp)}
              className={`rounded-lg px-3.5 py-2 text-xs font-medium transition-colors min-h-[40px] cursor-pointer ${
                specialty === sp
                  ? 'bg-[#111318] text-[#B89A62]'
                  : 'bg-white border border-[#E8E6E1] text-[#292D33] hover:border-[#B89A62]'
              }`}
            >
              {getSpecialtyDisplay(sp)}
            </button>
          ))}
        </div>
      </div>

      {/* Services Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {filtered.map((srv, idx) => {
          const title = pickLocalized(locale, srv.title_ar, srv.title_en, srv.en_published);
          const desc = pickLocalized(locale, srv.short_description, srv.short_description_en, srv.en_published);
          const specLabel = pickLocalized(
            locale,
            srv.legal_specialty,
            srv.legal_specialty_en || LEGAL_SPECIALTIES_EN_MAP[srv.legal_specialty],
            srv.en_published
          );
          const bullets =
            isEn && srv.en_published === 1 && srv.bullet_points_en && srv.bullet_points_en.length > 0
              ? srv.bullet_points_en
              : srv.bullet_points;

          return (
            <ArchitecturalReveal key={srv.id} delay={Math.min(idx * 0.03, 0.2)}>
              <InteractiveCard className="h-full">
                <article className="flex h-full flex-col justify-between rounded-xl border border-[#E8E6E1] bg-white p-7 transition-colors hover:border-[#B89A62]">
                  <div className="space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#111318] text-[#B89A62]">
                        <ServiceIcon name={srv.icon_name} className="h-6 w-6" />
                      </div>
                      <span className="text-xs text-[#292D33]/70 text-end">{specLabel}</span>
                    </div>
                    <h2 className="font-display text-xl font-bold text-[#111318]">
                      {String(idx + 1).padStart(2, '0')}. {title}
                    </h2>
                    <p className="text-sm text-[#292D33] leading-relaxed">{desc}</p>
                    <ul className="space-y-1.5 pt-2">
                      {bullets.slice(0, 3).map((b, i) => (
                        <li key={i} className="flex items-start gap-2 text-xs text-[#292D33]">
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#B89A62] mt-0.5" />
                          <span className="line-clamp-1">{b}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="mt-6 pt-4 border-t border-[#E8E6E1] flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => {
                        trackEvent('service_detail_open', title, srv.slug);
                        navigate(`/services/${srv.slug}`);
                      }}
                      className="inline-flex items-center gap-1.5 text-sm font-bold text-[#111318] hover:text-[#B89A62] min-h-[44px] cursor-pointer"
                    >
                      <span>{isEn ? 'Full Scope' : 'التفاصيل الكاملة'}</span>
                      <DirArrow className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate(`/book?service=${encodeURIComponent(srv.slug)}`)}
                      className="rounded-lg bg-[#111318] px-4 py-2 text-xs font-semibold text-[#F7F5F0] hover:bg-[#292D33] min-h-[40px] cursor-pointer"
                    >
                      {ui.home.requestService}
                    </button>
                  </div>
                </article>
              </InteractiveCard>
            </ArchitecturalReveal>
          );
        })}
      </div>
    </div>
  );
};

export const ServiceDetailPage: React.FC<{ slug: string }> = ({ slug }) => {
  const { siteData, locale, navigate, trackEvent } = usePlatform();
  const isEn = locale === 'en';
  const ui = UI_STRINGS[locale];
  const [service, setService] = useState<LegalService | null>(() => {
    return siteData?.services.find((s) => s.slug === slug) || null;
  });

  useEffect(() => {
    fetch(`/api/public/services/${encodeURIComponent(slug)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) setService(data);
      })
      .catch(() => {});
  }, [slug]);

  if (!service) {
    return (
      <div className="mx-auto max-w-4xl px-6 py-20 text-center space-y-4">
        <h1 className="font-display text-2xl font-bold">
          {isEn ? 'Legal Service Not Found' : 'الخدمة غير موجودة'}
        </h1>
        <button
          type="button"
          onClick={() => navigate('/services')}
          className="rounded-lg bg-[#111318] px-5 py-2.5 text-sm font-semibold text-[#F7F5F0] cursor-pointer"
        >
          {isEn ? 'Return to Practice Areas' : 'العودة إلى الخدمات'}
        </button>
      </div>
    );
  }

  const title = pickLocalized(locale, service.title_ar, service.title_en, service.en_published);
  const detailed = pickLocalized(
    locale,
    service.detailed_description,
    service.detailed_description_en,
    service.en_published
  );
  const specLabel = pickLocalized(
    locale,
    service.legal_specialty,
    service.legal_specialty_en || LEGAL_SPECIALTIES_EN_MAP[service.legal_specialty],
    service.en_published
  );
  const bullets =
    isEn && service.en_published === 1 && service.bullet_points_en && service.bullet_points_en.length > 0
      ? service.bullet_points_en
      : service.bullet_points;
  const faqs =
    isEn && service.en_published === 1 && service.faqs_en && service.faqs_en.length > 0
      ? service.faqs_en
      : service.faqs;

  return (
    <div className="mx-auto max-w-5xl px-6 py-12 md:py-16 space-y-12">
      <Breadcrumbs
        items={[
          { label: isEn ? 'Home' : 'الرئيسية', href: '/' },
          { label: isEn ? 'Legal Services' : 'الخدمات القانونية', href: '/services' },
          { label: title, href: `/services/${service.slug}` },
        ]}
      />
      {isEn && service.en_published !== 1 && (
        <div className="rounded-xl border border-[#B89A62]/40 bg-amber-50 px-4 py-3 text-xs text-amber-950 flex items-center gap-2">
          <Info className="h-4 w-4 shrink-0 text-[#B89A62]" />
          <span>{ui.common.pendingTranslationNotice}</span>
        </div>
      )}

      <div className="rounded-2xl bg-[#111318] p-8 md:p-12 text-[#F7F5F0] space-y-6">
        <div className="flex items-center gap-3 text-xs text-[#B89A62]">
          <ServiceIcon name={service.icon_name} className="h-5 w-5" />
          <span>{specLabel}</span>
        </div>
        <h1 className="font-display text-2xl md:text-4xl font-bold leading-snug">{title}</h1>
        <p className="text-sm md:text-base text-[#E8E6E1]/90 leading-relaxed max-w-3xl">{detailed}</p>
        <div className="flex flex-wrap gap-3 pt-2">
          <button
            type="button"
            onClick={() => {
              trackEvent('service_book_click', title, service.slug);
              navigate(`/book?service=${encodeURIComponent(service.slug)}`);
            }}
            className="rounded-lg bg-[#B89A62] px-6 py-3 text-sm font-bold text-[#111318] hover:bg-[#cbb07d] min-h-[48px] cursor-pointer"
          >
            {isEn ? 'Submit Legal Request for This Service' : 'حجز هذه الخدمة الآن'}
          </button>
          <button
            type="button"
            onClick={() => navigate('/consultation')}
            className="rounded-lg border border-white/20 px-6 py-3 text-sm font-medium text-[#F7F5F0] hover:bg-white/10 min-h-[48px] cursor-pointer"
          >
            {isEn ? 'Request Preliminary Consultation' : 'طلب استشارة أولية'}
          </button>
        </div>
      </div>

      {/* Scope of Work Bullets */}
      <section className="space-y-5">
        <h2 className="font-display text-2xl font-bold text-[#111318]">
          {isEn ? 'Scope of Legal Services & Procedures' : 'نطاق الأعمال والإجراءات المشمولة'}
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {bullets.map((item, i) => (
            <div key={i} className="flex items-start gap-3 rounded-xl border border-[#E8E6E1] bg-white p-5">
              <CheckCircle2 className="h-5 w-5 shrink-0 text-[#B89A62] mt-0.5" />
              <span className="text-sm leading-relaxed text-[#292D33]">{item}</span>
            </div>
          ))}
        </div>
      </section>

      {/* FAQs */}
      {faqs && faqs.length > 0 && (
        <section className="space-y-5">
          <h2 className="font-display text-2xl font-bold text-[#111318]">
            {isEn ? 'Frequently Asked Questions' : 'الأسئلة الشائعة'}
          </h2>
          <div className="space-y-3">
            {faqs.map((faq: any, i: number) => (
              <div key={i} className="rounded-xl border border-[#E8E6E1] bg-white p-6 space-y-2">
                <h3 className="font-display text-base font-bold text-[#111318]">
                  {faq.q || faq.question_en || faq.question_ar}
                </h3>
                <p className="text-sm text-[#292D33] leading-relaxed">
                  {faq.a || faq.answer_en || faq.answer_ar}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
