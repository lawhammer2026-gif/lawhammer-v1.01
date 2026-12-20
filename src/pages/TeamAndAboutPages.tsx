import React, { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, Award, Briefcase, GraduationCap, Info, MapPin, ShieldCheck } from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';
import { SafeImage } from '../components/ServiceIcon';
import { Breadcrumbs } from '../components/Breadcrumbs';
import { CASE_CATEGORIES, CASE_CATEGORIES_EN_MAP, getPublicMemberSpecializations } from '../lib/domain';
import { UI_STRINGS, pickLocalized } from '../lib/i18n';

export const AboutPage: React.FC = () => {
  const { siteData, locale, navigate } = usePlatform();
  const isEn = locale === 'en';
  const ui = UI_STRINGS[locale];
  const aboutSec = siteData?.sections.find((s) => s.section_key === 'about');

  const title =
    pickLocalized(locale, aboutSec?.title_ar, aboutSec?.title_en, aboutSec?.en_published) ||
    ui.firmName;
  const body =
    pickLocalized(locale, aboutSec?.body_ar, aboutSec?.body_en, aboutSec?.en_published) ||
    (isEn
      ? 'An Iraqi law and consultancy firm providing integrated legal advisory, corporate representation, and litigation advocacy across the Republic of Iraq.'
      : 'شركة محاماة واستشارات قانونية تقدم حلولاً قانونية متكاملة للأفراد والشركات داخل جمهورية العراق.');
  const coverage = isEn
    ? aboutSec?.config_json_en?.coverage || ui.coverageBadge
    : aboutSec?.config_json?.coverage || ui.coverageBadge;
  const vision = isEn
    ? aboutSec?.config_json_en?.vision ||
      'To be the trusted institutional legal counsel for enterprises and individuals safeguarding assets and business continuity.'
    : aboutSec?.config_json?.vision ||
      'أن نكون المرجع القانوني المؤسسي الأكثر موثوقية للشركات والأفراد في حماية مصالحهم وتحصين أعمالهم من المخاطر.';
  const mission = isEn
    ? aboutSec?.config_json_en?.mission ||
      'Delivering accurate, commercially grounded legal opinions and authoritative courtroom and regulatory representation.'
    : aboutSec?.config_json?.mission ||
      'تقديم استشارات وتمثيل قانوني دقيق وعملي يجمع بين العمق التشريعي والفهم التجاري لمتطلبات العمل.';

  return (
    <div className="mx-auto max-w-6xl px-6 py-12 md:py-16 space-y-14">
      <Breadcrumbs
        items={[
          { label: isEn ? 'Home' : 'الرئيسية', href: '/' },
          { label: isEn ? 'About Us' : 'من نحن', href: '/about' },
        ]}
      />
      <section className="rounded-2xl bg-[#111318] p-8 md:p-14 text-[#F7F5F0] space-y-6">
        <p className="text-xs font-semibold text-[#B89A62]">
          {isEn ? 'About Us — LAW HAMMER' : 'من نحن — مطرقة القانون'}
        </p>
        <h1 className="font-display text-3xl md:text-4xl font-bold leading-snug max-w-3xl">{title}</h1>
        <p className="text-base text-[#E8E6E1]/90 leading-relaxed max-w-3xl">{body}</p>
        <div className="inline-flex items-center gap-2 text-xs text-[#B89A62]">
          <MapPin className="h-4 w-4" />
          <span>{coverage}</span>
        </div>
      </section>

      <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="rounded-xl border border-[#E8E6E1] bg-white p-8 space-y-3">
          <h2 className="font-display text-xl font-bold text-[#111318]">{ui.home.visionTitle}</h2>
          <p className="text-sm leading-relaxed text-[#292D33]">{vision}</p>
        </div>
        <div className="rounded-xl border border-[#E8E6E1] bg-white p-8 space-y-3">
          <h2 className="font-display text-xl font-bold text-[#111318]">{ui.home.missionTitle}</h2>
          <p className="text-sm leading-relaxed text-[#292D33]">{mission}</p>
        </div>
        <div className="rounded-xl border border-[#E8E6E1] bg-white p-8 space-y-3">
          <h2 className="font-display text-xl font-bold text-[#111318]">
            {isEn ? 'Core Professional Values' : 'قيمنا المهنية'}
          </h2>
          <ul className="space-y-2 text-sm text-[#292D33]">
            {isEn ? (
              <>
                <li>· Strict attorney-client confidentiality and document security.</li>
                <li>· Statutory precision and adherence to applicable Iraqi legislation.</li>
                <li>· Integrity, transparency, and objective pre-litigation assessment.</li>
              </>
            ) : (
              <>
                <li>· السرية المهنية وحماية معلومات ومستندات الموكلين.</li>
                <li>· الدقة والالتزام بالأنظمة والتشريعات العراقية النافذة.</li>
                <li>· النزاهة والوضوح في تقييم المواقف القانونية.</li>
              </>
            )}
          </ul>
        </div>
        <div className="rounded-xl border border-[#E8E6E1] bg-white p-8 space-y-3">
          <h2 className="font-display text-xl font-bold text-[#111318]">
            {isEn ? 'Operational Methodology' : 'منهجية العمل'}
          </h2>
          <ul className="space-y-2 text-sm text-[#292D33]">
            {isEn ? (
              <>
                <li>01. Comprehensive review of facts, evidence, and contractual exposure.</li>
                <li>02. Preventive advisory and structured risk mitigation prior to disputes.</li>
                <li>03. Direct representation before courts, ministries, and directorates.</li>
              </>
            ) : (
              <>
                <li>01. دراسة دقيقة للملف والوقائع والالتزامات التعاقدية.</li>
                <li>02. تقديم الرأي القانوني الوقائي قبل نشوء النزاعات.</li>
                <li>03. التمثيل والمتابعة المباشرة أمام المحاكم والدوائر المختصة.</li>
              </>
            )}
          </ul>
        </div>
      </section>

      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => navigate('/team')}
          className="rounded-lg bg-[#111318] px-6 py-3 text-sm font-semibold text-[#F7F5F0] min-h-[44px] cursor-pointer"
        >
          {isEn ? 'Meet Our Legal Team' : 'التعرف على فريق العمل'}
        </button>
        <button
          type="button"
          onClick={() => navigate('/book')}
          className="rounded-lg bg-[#B89A62] px-6 py-3 text-sm font-bold text-[#111318] min-h-[44px] cursor-pointer"
        >
          {ui.nav.requestCta}
        </button>
      </div>
    </div>
  );
};

export const TeamPage: React.FC<{ memberSlug?: string; forceDirector?: boolean }> = ({
  memberSlug,
  forceDirector = false,
}) => {
  const { siteData, locale, navigate } = usePlatform();
  const isEn = locale === 'en';
  const ui = UI_STRINGS[locale];
  const DirArrow = isEn ? ArrowRight : ArrowLeft;
  const team = siteData?.team || [];
  const [selectedDetails, setSelectedDetails] = useState<any>(null);

  const targetSlug = forceDirector
    ? team.find((m) => m.is_director === 1)?.slug || 'abdulhamid-khalil-mohammed'
    : memberSlug;

  useEffect(() => {
    if (!targetSlug) {
      setSelectedDetails(null);
      return;
    }
    fetch(`/api/public/team/${encodeURIComponent(targetSlug)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) setSelectedDetails(data);
      })
      .catch(() => {});
  }, [targetSlug]);

  if (targetSlug) {
    const member = selectedDetails || team.find((m) => m.slug === targetSlug);
    if (!member) {
      return (
        <div className="mx-auto max-w-4xl px-6 py-20 text-center space-y-4">
          <h1 className="font-display text-2xl font-bold">
            {isEn ? 'Attorney Profile Not Found' : 'ملف العضو غير موجود'}
          </h1>
          <button
            type="button"
            onClick={() => navigate('/team')}
            className="rounded-lg bg-[#111318] px-5 py-2.5 text-sm text-[#F7F5F0] cursor-pointer"
          >
            {isEn ? 'Back to Legal Team' : 'العودة لفريق العمل'}
          </button>
        </div>
      );
    }

    const name = pickLocalized(locale, member.full_name, member.full_name_en, member.en_published);
    const jobTitle = pickLocalized(locale, member.job_title, member.job_title_en, member.en_published);
    const bio = pickLocalized(locale, member.bio, member.bio_en, member.en_published);
    const quals =
      isEn && member.en_published === 1 && member.qualifications_en?.length
        ? member.qualifications_en
        : member.qualifications || [];
    const specMeta = getPublicMemberSpecializations(member, locale);

    return (
      <div className="mx-auto max-w-5xl px-6 py-12 md:py-16 space-y-10">
        <Breadcrumbs
          items={[
            { label: isEn ? 'Home' : 'الرئيسية', href: '/' },
            { label: isEn ? 'Legal Team' : 'فريق المحامين', href: '/team' },
            { label: name, href: `/team/${member.slug}` },
          ]}
        />
        {isEn && member.en_published !== 1 && (
          <div className="rounded-xl border border-[#B89A62]/40 bg-amber-50 px-4 py-3 text-xs text-amber-950 flex items-center gap-2">
            <Info className="h-4 w-4 shrink-0 text-[#B89A62]" />
            <span>{ui.common.pendingTranslationNotice}</span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-12 gap-8 rounded-2xl bg-[#111318] p-7 md:p-10 text-[#F7F5F0]">
          <div className="md:col-span-4 aspect-[3/4] overflow-hidden rounded-xl bg-[#181B22]">
            <SafeImage
              src={member.photo_url}
              alt={name}
              className="h-full w-full object-cover object-top"
              fallbackTitle={name}
            />
          </div>
          <div className="md:col-span-8 flex flex-col justify-between space-y-5">
            <div className="space-y-3">
              <p className="text-xs font-semibold text-[#B89A62]">
                {member.is_director
                  ? isEn
                    ? 'Managing Director'
                    : 'مدير الشركة'
                  : jobTitle}
              </p>
              <h1 className="font-display text-2xl md:text-4xl font-bold">{name}</h1>
              <p className="text-sm md:text-base leading-relaxed text-[#E8E6E1]/90">{bio}</p>

              <div className={`pt-3 grid grid-cols-1 ${quals.length > 0 ? 'sm:grid-cols-2' : ''} gap-4`}>
                {quals.length > 0 && (
                  <div className="rounded-xl border border-white/10 bg-[#181B22] p-4 space-y-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-[#B89A62]">
                      <GraduationCap className="h-4 w-4" />
                      <span>{isEn ? 'Academic Qualifications' : 'المؤهلات العلمية'}</span>
                    </div>
                    <ul className="space-y-1 text-xs text-[#E8E6E1]">
                      {quals.map((q: string, i: number) => (
                        <li key={i}>· {q}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="rounded-xl border border-white/10 bg-[#181B22] p-4 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#B89A62]">
                    <Briefcase className="h-4 w-4" />
                    <span>{isEn ? 'Legal Specializations' : 'التخصصات القانونية'}</span>
                  </div>
                  {specMeta.isPending ? (
                    <p className="text-xs text-amber-300 leading-relaxed">{specMeta.pendingLabel}</p>
                  ) : (
                    <ul className="space-y-1 text-xs text-[#E8E6E1]">
                      {specMeta.items.map((s: string, i: number) => (
                        <li key={i}>· {s}</li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-3 pt-2">
              <button
                type="button"
                onClick={() => navigate('/book')}
                className="rounded-lg bg-[#B89A62] px-5 py-2.5 text-sm font-bold text-[#111318] min-h-[44px] cursor-pointer"
              >
                {ui.nav.requestCta}
              </button>
              <button
                type="button"
                onClick={() => navigate('/team')}
                className="rounded-lg border border-white/20 px-5 py-2.5 text-sm text-[#F7F5F0] min-h-[44px] cursor-pointer"
              >
                {isEn ? 'All Team Members' : 'جميع أعضاء الفريق'}
              </button>
            </div>
          </div>
        </div>

        {/* Publications authored by this member */}
        {(selectedDetails?.articles?.length > 0 ||
          selectedDetails?.research?.length > 0 ||
          selectedDetails?.reports?.length > 0) && (
          <section className="space-y-4">
            <h2 className="font-display text-2xl font-bold text-[#111318]">
              {isEn ? 'Published Legal Research & Articles' : 'الأبحاث والمقالات والتقارير المنشورة'}
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {selectedDetails.articles?.map((a: any) => (
                <div key={a.id} className="rounded-xl border border-[#E8E6E1] bg-white p-5 space-y-2">
                  <span className="text-xs text-[#B89A62] font-semibold">
                    {ui.home.articleBadge} · {pickLocalized(locale, a.specialty, a.specialty_en, a.en_published)}
                  </span>
                  <h3 className="font-display text-base font-bold text-[#111318]">
                    {pickLocalized(locale, a.title, a.title_en, a.en_published)}
                  </h3>
                  <p className="text-xs text-[#292D33]">
                    {pickLocalized(locale, a.summary, a.summary_en, a.en_published)}
                  </p>
                </div>
              ))}
              {selectedDetails.research?.map((r: any) => (
                <div key={r.id} className="rounded-xl border border-[#E8E6E1] bg-white p-5 space-y-2">
                  <span className="text-xs text-[#B89A62] font-semibold">
                    {ui.home.researchBadge} · {pickLocalized(locale, r.specialty, r.specialty_en, r.en_published)}
                  </span>
                  <h3 className="font-display text-base font-bold text-[#111318]">
                    {pickLocalized(locale, r.title, r.title_en, r.en_published)}
                  </h3>
                  <p className="text-xs text-[#292D33]">
                    {pickLocalized(locale, r.abstract, r.abstract_en, r.en_published)}
                  </p>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    );
  }

  const director = team.find((m) => m.is_director === 1);
  const members = team.filter((m) => m.id !== director?.id);

  return (
    <div className="mx-auto max-w-7xl px-6 py-12 md:py-16 space-y-12">
      <Breadcrumbs
        items={[
          { label: isEn ? 'Home' : 'الرئيسية', href: '/' },
          { label: isEn ? 'Legal Team' : 'فريق المحامين', href: '/team' },
        ]}
      />
      <div className="space-y-3 max-w-3xl">
        <p className="text-xs font-semibold text-[#B89A62]">{ui.home.teamKicker}</p>
        <h1 className="font-display text-3xl md:text-4xl font-bold text-[#111318]">
          {isEn ? 'Our Legal Team' : 'فريقنا القانوني'}
        </h1>
        <p className="text-sm md:text-base text-[#292D33]">
          {isEn
            ? 'LAW HAMMER brings together dedicated attorneys and legal counsel practising across Civil Law, Criminal Law, Corporate Law, and International Law.'
            : 'يضم مكتب مطرقة القانون نخبة من المحامين والمستشارين المتخصصين في القانون المدني والجزائي وقانون الشركات والقانون الدولي.'}
        </p>
      </div>

      {director && (
        <div className="grid grid-cols-1 lg:grid-cols-12 rounded-2xl overflow-hidden bg-[#111318] text-[#F7F5F0] border border-[#B89A62]/30">
          <div className="lg:col-span-4 aspect-[3/4] lg:aspect-auto bg-[#181B22]">
            <SafeImage
              src={director.photo_url}
              alt={pickLocalized(locale, director.full_name, director.full_name_en, director.en_published)}
              className="h-full w-full object-cover object-top"
            />
          </div>
          <div className="lg:col-span-8 p-8 md:p-10 flex flex-col justify-between space-y-5">
            <div className="space-y-3">
              <span className="text-xs font-semibold text-[#B89A62]">{ui.home.managingDirector}</span>
              <h2 className="font-display text-2xl md:text-3xl font-bold">
                {pickLocalized(locale, director.full_name, director.full_name_en, director.en_published)}
              </h2>
              <p className="text-sm text-[#E8E6E1]/85 leading-relaxed">
                {pickLocalized(locale, director.bio, director.bio_en, director.en_published)}
              </p>
              {(() => {
                const specs = getPublicMemberSpecializations(director, locale);
                return (
                  <p className="text-xs text-[#B89A62]">
                    {ui.home.specializationsLabel}{' '}
                    {specs.isPending ? specs.pendingLabel : specs.items.join(' · ')}
                  </p>
                );
              })()}
            </div>
            <button
              type="button"
              onClick={() => navigate(`/team/${director.slug}`)}
              className="inline-flex w-fit items-center gap-2 rounded-lg bg-[#B89A62] px-5 py-2.5 text-sm font-bold text-[#111318] min-h-[44px] cursor-pointer"
            >
              <span>{isEn ? 'View Profile & Publications' : 'عرض السيرة والمنشورات'}</span>
              <DirArrow className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-5">
        {members.map((m) => {
          const name = pickLocalized(locale, m.full_name, m.full_name_en, m.en_published);
          const roleTitle = pickLocalized(locale, m.job_title, m.job_title_en, m.en_published);
          const quals =
            isEn && m.en_published === 1 && m.qualifications_en?.length
              ? m.qualifications_en
              : m.qualifications || [];
          const specMeta = getPublicMemberSpecializations(m, locale);

          return (
            <article
              key={m.id}
              className="flex flex-col overflow-hidden rounded-xl border border-[#E8E6E1] bg-white"
            >
              <div className="aspect-square bg-[#181B22]">
                <SafeImage
                  src={m.photo_url}
                  alt={name}
                  className="h-full w-full object-cover object-top"
                />
              </div>
              <div className="p-5 flex-1 flex flex-col justify-between space-y-3">
                <div className="space-y-1.5">
                  <h3 className="font-display text-base font-bold text-[#111318]">{name}</h3>
                  <p className="text-xs text-[#292D33]/80">{roleTitle}</p>
                  {quals.length > 0 && (
                    <p className="text-xs font-semibold text-[#111318]">{quals.join(' · ')}</p>
                  )}
                  {specMeta.isPending ? (
                    <p className="text-[11px] font-medium text-amber-700 bg-amber-50 border border-amber-200 rounded-md px-2 py-1 leading-snug">
                      {specMeta.pendingLabel}
                    </p>
                  ) : (
                    specMeta.items.length > 0 && (
                      <p className="text-xs text-[#B89A62]">{specMeta.items.join(' · ')}</p>
                    )
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => navigate(`/team/${m.slug}`)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#111318] hover:text-[#B89A62] min-h-[40px] cursor-pointer"
                >
                  <span>{ui.home.viewProfileBtn}</span>
                  <DirArrow className="h-3.5 w-3.5" />
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
};

export const AchievementsPage: React.FC = () => {
  const { siteData, locale } = usePlatform();
  const isEn = locale === 'en';
  const achievements = siteData?.achievements || [];

  return (
    <div className="mx-auto max-w-6xl px-6 py-12 md:py-16 space-y-10">
      <div className="space-y-3 max-w-3xl">
        <p className="text-xs font-semibold text-[#B89A62]">
          {isEn ? 'Institutional Record' : 'السجل المؤسسي'}
        </p>
        <h1 className="font-display text-3xl md:text-4xl font-bold text-[#111318]">
          {isEn ? 'Verified Achievements & Legal Credentials' : 'الإنجازات والخبرات القانونية'}
        </h1>
        <p className="text-sm md:text-base text-[#292D33]">
          {isEn
            ? 'This institutional record is updated solely by management with verified documentation and dates, with zero fabricated statistics.'
            : 'يُحدَّث هذا السجل مباشرة من قبل الإدارة بالوثائق والتواريخ المعتمدة دون أي أرقام أو إنجازات افتراضية.'}
        </p>
      </div>

      {achievements.length === 0 ? (
        <div className="rounded-2xl border border-[#E8E6E1] bg-white p-10 text-center space-y-3">
          <Award className="mx-auto h-10 w-10 text-[#B89A62]" />
          <h2 className="font-display text-lg font-bold text-[#111318]">
            {isEn ? 'No Published Milestones Yet' : 'لا توجد إدخالات منشورة حالياً'}
          </h2>
          <p className="text-sm text-[#292D33] max-w-lg mx-auto">
            {isEn
              ? 'Verified firm milestones, supporting documents, and dates can be published directly by management via the Admin ERP.'
              : 'يمكن للإدارة إضافة الإنجازات الموثقة وصورها ومستنداتها وتواريخها من لوحة التحكم لتظهر هنا مباشرة.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {achievements.map((a) => {
            const title = pickLocalized(locale, a.title, a.title_en, a.en_published);
            const desc = pickLocalized(locale, a.description, a.description_en, a.en_published);
            return (
              <article key={a.id} className="rounded-xl border border-[#E8E6E1] bg-white overflow-hidden">
                {a.image_url && (
                  <div className="aspect-video bg-[#111318]">
                    <SafeImage src={a.image_url} alt={title} />
                  </div>
                )}
                <div className="p-6 space-y-2.5">
                  <div className="text-xs text-[#B89A62] font-mono-num">{a.achievement_date}</div>
                  <h2 className="font-display text-lg font-bold text-[#111318]">{title}</h2>
                  <p className="text-sm text-[#292D33] leading-relaxed">{desc}</p>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};

export const CasesPage: React.FC = () => {
  const { siteData, locale } = usePlatform();
  const isEn = locale === 'en';
  const ui = UI_STRINGS[locale];
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const cases = siteData?.cases || [];

  const filtered = cases.filter(
    (c) => selectedCategory === 'all' || c.category === selectedCategory
  );

  return (
    <div className="mx-auto max-w-6xl px-6 py-12 md:py-16 space-y-10">
      <div className="space-y-3 max-w-3xl">
        <p className="text-xs font-semibold text-[#B89A62]">
          {isEn ? 'Litigation & Advisory Precedents' : 'الخبرات القضائية والاستشارية'}
        </p>
        <h1 className="font-display text-3xl md:text-4xl font-bold text-[#111318]">
          {isEn ? 'Cases & Legal Experience' : 'القضايا والخبرات القانونية'}
        </h1>
        <p className="text-sm md:text-base text-[#292D33]">
          {isEn
            ? 'Legally cleared and anonymized summaries of judicial and advisory mandates handled by the firm, preserving strict client and third-party confidentiality.'
            : 'تعرض هذه الصفحة نماذج الخبرات والمعالجات القانونية المسموح بنشرها قانونياً بعد إخفاء كافة أسماء الموكلين والأطراف وأرقام الدعاوى والبيانات السرية.'}
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {['all', ...CASE_CATEGORIES].map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setSelectedCategory(cat)}
            className={`rounded-lg px-4 py-2 text-xs font-medium min-h-[40px] cursor-pointer ${
              selectedCategory === cat
                ? 'bg-[#111318] text-[#B89A62]'
                : 'bg-white border border-[#E8E6E1] text-[#292D33]'
            }`}
          >
            {cat === 'all' ? ui.common.all : isEn ? CASE_CATEGORIES_EN_MAP[cat] || cat : cat}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-[#E8E6E1] bg-white p-10 text-center space-y-3">
          <ShieldCheck className="mx-auto h-10 w-10 text-[#B89A62]" />
          <h2 className="font-display text-lg font-bold text-[#111318]">
            {isEn
              ? 'Precedent Registry Awaiting Approved Publications'
              : 'السجل بانتظار اعتماد القضايا المصرح بنشرها'}
          </h2>
          <p className="text-sm text-[#292D33] max-w-lg mx-auto">
            {isEn
              ? 'LAW HAMMER strictly prohibits publishing fictional cases or unverified rulings. Only anonymized, management-approved legal engagements appear here.'
              : 'تلتزم المنصة بعدم اختلاق أي قضايا أو أحكام افتراضية. تُضاف المعالجات القانونية المعتمدة والمنزوعة الهوية من قبل المدير عبر لوحة الإدارة.'}
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {filtered.map((c) => {
            const title = pickLocalized(locale, c.title, c.title_en, c.en_published);
            const categoryLabel = pickLocalized(
              locale,
              c.category,
              c.category_en || CASE_CATEGORIES_EN_MAP[c.category],
              c.en_published
            );
            const shortDesc = pickLocalized(locale, c.short_description, c.short_description_en, c.en_published);
            const issue = pickLocalized(locale, c.legal_issue, c.legal_issue_en, c.en_published);
            const handling = pickLocalized(locale, c.legal_handling, c.legal_handling_en, c.en_published);
            const outcome = pickLocalized(locale, c.published_outcome, c.published_outcome_en, c.en_published);

            return (
              <article key={c.id} className="rounded-xl border border-[#E8E6E1] bg-white p-7 space-y-4">
                <div className="flex flex-wrap items-center gap-2 text-xs text-[#292D33]/70">
                  <span className="font-semibold text-[#B89A62]">{categoryLabel}</span>
                  {c.case_date && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-num">{c.case_date}</span>
                    </>
                  )}
                </div>
                <h2 className="font-display text-xl font-bold text-[#111318]">{title}</h2>
                <p className="text-sm text-[#292D33]">{shortDesc}</p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                  <div className="rounded-lg bg-[#F7F5F0] p-4 space-y-1">
                    <h3 className="text-xs font-bold text-[#111318]">
                      {isEn ? 'Legal Issue' : 'الإشكالية القانونية'}
                    </h3>
                    <p className="text-sm text-[#292D33] leading-relaxed">{issue}</p>
                  </div>
                  <div className="rounded-lg bg-[#F7F5F0] p-4 space-y-1">
                    <h3 className="text-xs font-bold text-[#111318]">
                      {isEn ? 'Legal Strategy & Handling' : 'المعالجة القانونية'}
                    </h3>
                    <p className="text-sm text-[#292D33] leading-relaxed">{handling}</p>
                  </div>
                </div>
                {outcome && (
                  <div className="rounded-lg border border-[#B89A62]/30 bg-[#111318] p-4 text-sm text-[#F7F5F0]">
                    <span className="font-semibold text-[#B89A62] me-2">
                      {isEn ? 'Published Outcome:' : 'النتيجة المنشورة:'}
                    </span>
                    {outcome}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
