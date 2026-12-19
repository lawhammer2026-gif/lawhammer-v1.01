import React from 'react';
import { motion } from 'framer-motion';
import { ArrowLeft, ArrowRight, CheckCircle2, MapPin, ShieldCheck, BookOpen, Award } from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';
import { ArchitecturalReveal, InteractiveCard, ScrollDrivenHeroMedia } from '../components/MotionPrimitives';
import { SafeImage, ServiceIcon } from '../components/ServiceIcon';
import { UI_STRINGS, pickLocalized } from '../lib/i18n';
import { getPublicMemberSpecializations } from '../lib/domain';

export const HomePage: React.FC = () => {
  const { siteData, locale, navigate, trackEvent } = usePlatform();
  const isEn = locale === 'en';
  const ui = UI_STRINGS[locale];
  const t = ui.home;
  const DirArrow = isEn ? ArrowRight : ArrowLeft;

  const heroSec = siteData?.sections.find((s) => s.section_key === 'hero');
  const aboutSec = siteData?.sections.find((s) => s.section_key === 'about');
  const branding = siteData?.settings?.branding;
  const services = siteData?.services || [];
  const team = siteData?.team || [];
  const director = team.find((m) => m.is_director === 1) || team[0];
  const otherMembers = team.filter((m) => m.id !== director?.id);
  const achievements = siteData?.achievements || [];
  const articles = siteData?.articles || [];
  const research = siteData?.research || [];
  const reports = siteData?.reports || [];

  const heroTitle =
    pickLocalized(locale, heroSec?.title_ar, heroSec?.title_en, heroSec?.en_published) || t.heroTaglineDefault;
  const heroBody =
    pickLocalized(locale, heroSec?.body_ar, heroSec?.body_en, heroSec?.en_published) ||
    (isEn
      ? 'Integrated legal advisory and representation for corporations and individuals in the Republic of Iraq (excluding the Kurdistan Region), combining legislative depth with practical commercial insight.'
      : 'نقدم حلولاً قانونية متكاملة للأفراد والشركات، من خلال فريق متخصص يجمع بين الخبرة القانونية والفهم العملي لطبيعة الأعمال، بما يعزز الحماية القانونية ويحد من المخاطر ويدعم استدامة النشاط.');

  const coverageText = isEn
    ? aboutSec?.config_json_en?.coverage || branding?.coverageNoteEn || ui.coverageBadge
    : aboutSec?.config_json?.coverage || branding?.coverageNote || ui.coverageBadge;

  const aboutTitle =
    pickLocalized(locale, aboutSec?.title_ar, aboutSec?.title_en, aboutSec?.en_published) ||
    (isEn
      ? 'Institutional Counsel Combining Statutory Precision with Commercial Insight'
      : 'مؤسسة قانونية تجمع بين الرصانة التشريعية والفهم العملي للأعمال');
  const aboutBody = pickLocalized(locale, aboutSec?.body_ar, aboutSec?.body_en, aboutSec?.en_published);

  const visionText = isEn
    ? aboutSec?.config_json_en?.vision ||
      'To be the trusted institutional legal counsel for enterprises and individuals safeguarding assets and business continuity.'
    : aboutSec?.config_json?.vision ||
      'أن نكون المرجع القانوني المؤسسي الأكثر موثوقية للشركات والأفراد في حماية مصالحهم وتحصين أعمالهم من المخاطر.';

  const missionText = isEn
    ? aboutSec?.config_json_en?.mission ||
      'Delivering accurate, commercially grounded legal opinions and authoritative courtroom and regulatory representation.'
    : aboutSec?.config_json?.mission ||
      'تقديم استشارات وتمثيل قانوني دقيق وعملي يجمع بين العمق التشريعي والفهم التجاري لمتطلبات العمل.';

  const dirName = director ? pickLocalized(locale, director.full_name, director.full_name_en, director.en_published) : '';
  const dirTitle = director ? pickLocalized(locale, director.job_title, director.job_title_en, director.en_published) : '';
  const dirBio = director ? pickLocalized(locale, director.bio, director.bio_en, director.en_published) : '';
  const dirSpecs = director ? getPublicMemberSpecializations(director, locale) : null;

  return (
    <div className="overflow-x-hidden">
      {/* 1. Cinematic Hero Section */}
      <section className="relative min-h-dvh-hero flex items-center bg-[#111318] text-[#F7F5F0]">
        <ScrollDrivenHeroMedia
          imageUrl={heroSec?.media_url || '/src/assets/images/hero_legal_architecture_1797545818756.jpg'}
          videoUrl={heroSec?.video_url || '/media/hero-cinematic.mp4'}
          mobileVideoUrl={heroSec?.mobile_video_url || '/media/hero-cinematic-mobile.mp4'}
          posterUrl={heroSec?.poster_url || heroSec?.media_url || '/src/assets/images/hero_legal_architecture_1797545818756.jpg'}
          alt={t.heroAlt}
        />

        <div className="relative z-10 mx-auto w-full max-w-7xl px-6 py-16 md:py-24">
          <div className="max-w-3xl space-y-6">
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
              className="flex items-center gap-3.5"
            >
              <img
                src={branding?.logoUrl || '/assets/law_hammer_emblem_transparent.png'}
                alt={ui.firmShort}
                className="h-12 w-12 md:h-14 md:w-14 object-contain"
              />
              <div className="text-xs md:text-sm tracking-wide text-[#B89A62] font-medium">
                <span>{ui.firmName}</span>
                <span className="mx-2 text-white/30">·</span>
                <span dir={isEn ? 'rtl' : 'ltr'}>{isEn ? 'مطرقة القانون' : 'LAW HAMMER'}</span>
              </div>
            </motion.div>

            <motion.h1
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
              className="font-display text-3xl sm:text-4xl lg:text-[52px] font-bold leading-[1.22] text-[#F7F5F0]"
            >
              {heroTitle}
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, delay: 0.16, ease: [0.16, 1, 0.3, 1] }}
              className="max-w-2xl text-base md:text-lg leading-[1.75] text-[#E8E6E1]/90"
            >
              {heroBody}
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.65, delay: 0.24, ease: [0.16, 1, 0.3, 1] }}
              className="flex flex-wrap items-center gap-3.5 pt-2"
            >
              <button
                type="button"
                onClick={() => {
                  trackEvent('hero_cta_request', ui.nav.requestCta);
                  navigate('/book');
                }}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#B89A62] px-6 py-3.5 text-sm md:text-base font-bold text-[#111318] transition-colors hover:bg-[#cbb07d] min-h-[48px] cursor-pointer"
              >
                <span>{ui.nav.requestCta}</span>
                <DirArrow className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={() => {
                  trackEvent('hero_cta_services', t.heroSecondaryCta);
                  navigate('/services');
                }}
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#B89A62]/50 bg-white/5 px-6 py-3.5 text-sm md:text-base font-medium text-[#F7F5F0] backdrop-blur-sm transition-colors hover:bg-white/10 min-h-[48px] cursor-pointer"
              >
                <span>{t.heroSecondaryCta}</span>
              </button>
            </motion.div>

            <div className="pt-6 border-t border-white/10 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-[#E8E6E1]/75">
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 text-[#B89A62]" />
                {coverageText}
              </span>
              <span aria-hidden="true">·</span>
              <span>{t.heroCorpRep}</span>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => navigate('/track')}
                className="text-[#B89A62] hover:underline font-medium cursor-pointer"
              >
                {t.heroTrackLink}
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 2. About Section */}
      <section className="bg-[#F7F5F0] py-16 md:py-24 border-b border-[#E8E6E1]">
        <div className="mx-auto max-w-7xl px-6">
          <ArchitecturalReveal>
            <div className="grid grid-cols-1 gap-12 lg:grid-cols-12 items-start">
              <div className="lg:col-span-5 space-y-4">
                <p className="text-xs font-semibold tracking-wide text-[#B89A62]">{t.aboutKicker}</p>
                <h2 className="font-display text-2xl md:text-4xl font-bold leading-snug text-[#111318]">
                  {aboutTitle}
                </h2>
                <p className="text-sm md:text-base leading-relaxed text-[#292D33]">{aboutBody}</p>
                <button
                  type="button"
                  onClick={() => navigate('/about')}
                  className="inline-flex items-center gap-2 pt-2 text-sm font-semibold text-[#111318] hover:text-[#B89A62] transition-colors min-h-[44px] cursor-pointer"
                >
                  <span>{t.readFirmProfile}</span>
                  <DirArrow className="h-4 w-4" />
                </button>
              </div>

              <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-6">
                <div className="rounded-xl border border-[#E8E6E1] bg-white p-6 space-y-2.5">
                  <h3 className="font-display text-base font-bold text-[#111318]">{t.visionTitle}</h3>
                  <p className="text-sm leading-relaxed text-[#292D33]">{visionText}</p>
                </div>
                <div className="rounded-xl border border-[#E8E6E1] bg-white p-6 space-y-2.5">
                  <h3 className="font-display text-base font-bold text-[#111318]">{t.missionTitle}</h3>
                  <p className="text-sm leading-relaxed text-[#292D33]">{missionText}</p>
                </div>
                <div className="rounded-xl border border-[#E8E6E1] bg-white p-6 space-y-2.5">
                  <h3 className="font-display text-base font-bold text-[#111318]">{t.methodologyTitle}</h3>
                  <p className="text-sm leading-relaxed text-[#292D33]">{t.methodologyBody}</p>
                </div>
                <div className="rounded-xl border border-[#B89A62]/30 bg-[#111318] p-6 space-y-2.5 text-[#F7F5F0]">
                  <h3 className="font-display text-base font-bold text-[#B89A62]">{t.jurisdictionTitle}</h3>
                  <p className="text-sm leading-relaxed text-[#E8E6E1]">{t.jurisdictionBody}</p>
                </div>
              </div>
            </div>
          </ArchitecturalReveal>
        </div>
      </section>

      {/* 3. Legal Services */}
      <section className="bg-white py-16 md:py-24 border-b border-[#E8E6E1]">
        <div className="mx-auto max-w-7xl px-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
            <div>
              <p className="text-xs font-semibold text-[#B89A62]">{t.servicesKicker}</p>
              <h2 className="font-display text-2xl md:text-4xl font-bold text-[#111318] mt-1">
                {t.servicesTitle}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => navigate('/services')}
              className="inline-flex items-center gap-2 text-sm font-semibold text-[#111318] hover:text-[#B89A62] min-h-[44px] cursor-pointer"
            >
              <span>{t.viewAllServices}</span>
              <DirArrow className="h-4 w-4" />
            </button>
          </div>

          {/* Mobile Compact Service Grid */}
          <div className="grid grid-cols-2 gap-3 md:hidden">
            {services.map((srv) => {
              const title = pickLocalized(locale, srv.title_ar, srv.title_en, srv.en_published);
              return (
                <button
                  key={srv.id}
                  type="button"
                  onClick={() => {
                    trackEvent('service_card_click_mobile', title, srv.slug);
                    navigate(`/services/${srv.slug}`);
                  }}
                  className="flex flex-col items-start justify-between rounded-2xl border border-[#E8E6E1] bg-[#F7F5F0] p-4 text-start min-h-[124px] active:scale-[0.98] transition-transform cursor-pointer"
                >
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#111318] text-[#B89A62]">
                    <ServiceIcon name={srv.icon_name} className="h-5 w-5" />
                  </div>
                  <div className="mt-3">
                    <h3 className="font-display text-xs font-bold leading-snug text-[#111318] line-clamp-2">
                      {title}
                    </h3>
                    <span className="mt-1 inline-block text-[11px] text-[#B89A62] font-medium">
                      {t.detailsShort}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Desktop Editorial Service Cards */}
          <div className="hidden md:grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {services.map((srv, idx) => {
              const title = pickLocalized(locale, srv.title_ar, srv.title_en, srv.en_published);
              const desc = pickLocalized(locale, srv.short_description, srv.short_description_en, srv.en_published);
              return (
                <ArchitecturalReveal key={srv.id} delay={Math.min(idx * 0.04, 0.25)}>
                  <InteractiveCard className="h-full">
                    <article className="group flex h-full flex-col justify-between rounded-xl border border-[#E8E6E1] bg-[#F7F5F0]/50 p-7 transition-colors hover:border-[#B89A62]/70 hover:bg-white hover:shadow-sm">
                      <div>
                        <div className="flex items-center justify-between">
                          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#111318] text-[#B89A62] transition-colors group-hover:bg-[#1C2029]">
                            <ServiceIcon name={srv.icon_name} className="h-6 w-6" />
                          </div>
                          <span className="font-mono-num text-xs text-[#292D33]/60">
                            {String(idx + 1).padStart(2, '0')}
                          </span>
                        </div>

                        <h3 className="mt-5 font-display text-lg font-bold text-[#111318]">{title}</h3>
                        <p className="mt-2.5 text-sm leading-relaxed text-[#292D33]">{desc}</p>
                      </div>

                      <div className="mt-6 pt-4 border-t border-[#E8E6E1] flex items-center justify-between">
                        <button
                          type="button"
                          onClick={() => {
                            trackEvent('service_card_click', title, srv.slug);
                            navigate(`/services/${srv.slug}`);
                          }}
                          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#111318] group-hover:text-[#B89A62] transition-colors cursor-pointer"
                        >
                          <span>{t.detailsFull}</span>
                          <DirArrow className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => navigate(`/book?service=${encodeURIComponent(srv.slug)}`)}
                          className="text-xs font-semibold text-[#B89A62] hover:underline cursor-pointer"
                        >
                          {t.requestService}
                        </button>
                      </div>
                    </article>
                  </InteractiveCard>
                </ArchitecturalReveal>
              );
            })}
          </div>
        </div>
      </section>

      {/* 4. Why Law Hammer */}
      <section className="bg-[#111318] py-16 md:py-24 text-[#F7F5F0]">
        <div className="mx-auto max-w-7xl px-6">
          <ArchitecturalReveal>
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
              <div className="lg:col-span-5 space-y-4">
                <p className="text-xs font-semibold text-[#B89A62]">{t.whyKicker}</p>
                <h2 className="font-display text-2xl md:text-4xl font-bold leading-snug">{t.whyTitle}</h2>
                <p className="text-sm md:text-base leading-relaxed text-[#E8E6E1]/80">{t.whySubtitle}</p>
              </div>

              <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
                {t.whyPoints.map((point, idx) => (
                  <div
                    key={idx}
                    className="flex items-start gap-3 rounded-xl border border-white/10 bg-[#181B22] p-4"
                  >
                    <CheckCircle2 className="h-5 w-5 shrink-0 text-[#B89A62] mt-0.5" />
                    <span className="text-sm leading-relaxed text-[#E8E6E1]">{point}</span>
                  </div>
                ))}
              </div>
            </div>
          </ArchitecturalReveal>
        </div>
      </section>

      {/* 5. Director & Legal Team (All 6 Members) */}
      <section className="bg-[#F7F5F0] py-16 md:py-24 border-b border-[#E8E6E1]">
        <div className="mx-auto max-w-7xl px-6 space-y-12">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold text-[#B89A62]">{t.teamKicker}</p>
              <h2 className="font-display text-2xl md:text-4xl font-bold text-[#111318] mt-1">
                {t.teamTitle}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => navigate('/team')}
              className="inline-flex items-center gap-2 text-sm font-semibold text-[#111318] hover:text-[#B89A62] min-h-[44px] cursor-pointer"
            >
              <span>{t.allTeamProfiles}</span>
              <DirArrow className="h-4 w-4" />
            </button>
          </div>

          {/* Director Featured Executive Card */}
          {director && (
            <ArchitecturalReveal>
              <div className="grid grid-cols-1 lg:grid-cols-12 overflow-hidden rounded-2xl border border-[#B89A62]/35 bg-[#111318] text-[#F7F5F0]">
                <div className="lg:col-span-4 aspect-[3/4] lg:aspect-auto lg:h-full bg-[#181B22]">
                  <SafeImage
                    src={director.photo_url}
                    alt={dirName}
                    className="h-full w-full object-cover object-top"
                    fallbackTitle={dirName}
                  />
                </div>
                <div className="lg:col-span-8 p-7 md:p-10 flex flex-col justify-between space-y-6">
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#B89A62] font-semibold">
                      <span>{t.managingDirector}</span>
                      <span aria-hidden="true">·</span>
                      <span>{t.legalLeadership}</span>
                    </div>
                    <h3 className="font-display text-2xl md:text-3xl font-bold text-[#F7F5F0]">{dirName}</h3>
                    <p className="text-sm text-[#E8E6E1]/80">{dirTitle}</p>
                    <p className="text-sm md:text-base leading-relaxed text-[#E8E6E1]/90 max-w-2xl">{dirBio}</p>
                    {dirSpecs && (
                      <div className="pt-2 text-xs md:text-sm text-[#B89A62]">
                        <span className="text-[#E8E6E1]/60 me-2">{t.specializationsLabel}</span>
                        {dirSpecs.isPending ? dirSpecs.pendingLabel : dirSpecs.items.join(' · ')}
                      </div>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        trackEvent('team_profile_click', dirName, director.slug);
                        navigate('/director');
                      }}
                      className="inline-flex items-center gap-2 rounded-lg bg-[#B89A62] px-5 py-2.5 text-sm font-bold text-[#111318] min-h-[44px] cursor-pointer"
                    >
                      <span>{t.directorBioBtn}</span>
                      <DirArrow className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            </ArchitecturalReveal>
          )}

          {/* Core Counsel Grid (5 Attorneys) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-5">
            {otherMembers.map((member, idx) => {
              const name = pickLocalized(locale, member.full_name, member.full_name_en, member.en_published);
              const quals =
                isEn && member.en_published === 1 && member.qualifications_en?.length
                  ? member.qualifications_en
                  : member.qualifications || [];
              const specMeta = getPublicMemberSpecializations(member, locale);

              return (
                <ArchitecturalReveal key={member.id} delay={idx * 0.05}>
                  <article className="group flex h-full flex-col overflow-hidden rounded-xl border border-[#E8E6E1] bg-white transition-colors hover:border-[#B89A62]/60">
                    <div className="aspect-square w-full overflow-hidden bg-[#181B22]">
                      <SafeImage
                        src={member.photo_url}
                        alt={name}
                        className="h-full w-full object-cover object-top transition-transform duration-500 group-hover:scale-[1.03]"
                        fallbackTitle={name}
                      />
                    </div>
                    <div className="p-5 flex-1 flex flex-col justify-between space-y-3">
                      <div className="space-y-1.5">
                        <h3 className="font-display text-base font-bold text-[#111318]">{name}</h3>
                        {quals.length > 0 && (
                          <p className="text-xs font-medium text-[#111318]/80">{quals.join(' · ')}</p>
                        )}
                        {specMeta.isPending ? (
                          <p className="text-[11px] font-medium text-amber-700 bg-amber-50 border border-amber-200 rounded-md px-2 py-1 leading-snug">
                            {specMeta.pendingLabel}
                          </p>
                        ) : (
                          specMeta.items.length > 0 && (
                            <p className="text-xs text-[#292D33]/80">{specMeta.items.join(' · ')}</p>
                          )
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          trackEvent('team_profile_click', name, member.slug);
                          navigate(`/team/${member.slug}`);
                        }}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#B89A62] hover:text-[#111318] min-h-[36px] cursor-pointer"
                      >
                        <span>{t.viewProfileBtn}</span>
                        <DirArrow className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </article>
                </ArchitecturalReveal>
              );
            })}
          </div>
        </div>
      </section>

      {/* 6. Achievements & Institutional Expertise */}
      <section className="bg-white py-16 md:py-20 border-b border-[#E8E6E1]">
        <div className="mx-auto max-w-7xl px-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
            <div>
              <p className="text-xs font-semibold text-[#B89A62]">{t.achievementsKicker}</p>
              <h2 className="font-display text-2xl md:text-3xl font-bold text-[#111318] mt-1">
                {t.achievementsTitle}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => navigate('/achievements')}
              className="inline-flex items-center gap-2 text-sm font-semibold text-[#111318] hover:text-[#B89A62] min-h-[44px] cursor-pointer"
            >
              <span>{t.viewFullRecord}</span>
              <DirArrow className="h-4 w-4" />
            </button>
          </div>

          {achievements.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {achievements.slice(0, 3).map((ach) => (
                <article key={ach.id} className="rounded-xl border border-[#E8E6E1] bg-[#F7F5F0] p-6 space-y-3">
                  {ach.achievement_date && (
                    <span className="font-mono-num text-xs text-[#B89A62]">{ach.achievement_date}</span>
                  )}
                  <h3 className="font-display text-base font-bold text-[#111318]">
                    {pickLocalized(locale, ach.title, ach.title_en, ach.en_published)}
                  </h3>
                  <p className="text-sm leading-relaxed text-[#292D33]">
                    {pickLocalized(locale, ach.description, ach.description_en, ach.en_published)}
                  </p>
                </article>
              ))}
            </div>
          ) : (
            <div className="rounded-xl border border-[#E8E6E1] bg-[#F7F5F0] p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
              <div className="flex items-start gap-4">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#111318] text-[#B89A62]">
                  <Award className="h-6 w-6" />
                </div>
                <div>
                  <h3 className="font-display text-base font-bold text-[#111318]">{t.verifiedRecordTitle}</h3>
                  <p className="mt-1 text-sm text-[#292D33] max-w-2xl">{t.verifiedRecordDesc}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => navigate('/cases')}
                className="rounded-lg border border-[#111318]/20 px-4 py-2.5 text-sm font-semibold text-[#111318] hover:bg-white shrink-0 min-h-[44px] cursor-pointer"
              >
                {t.casesSectionBtn}
              </button>
            </div>
          )}
        </div>
      </section>

      {/* 7. Legal Library & Publications Preview */}
      <section className="bg-[#F7F5F0] py-16 md:py-20 border-b border-[#E8E6E1]">
        <div className="mx-auto max-w-7xl px-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
            <div>
              <p className="text-xs font-semibold text-[#B89A62]">{t.libraryKicker}</p>
              <h2 className="font-display text-2xl md:text-3xl font-bold text-[#111318] mt-1">
                {t.libraryTitle}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => navigate('/library')}
              className="inline-flex items-center gap-2 text-sm font-semibold text-[#111318] hover:text-[#B89A62] min-h-[44px] cursor-pointer"
            >
              <span>{t.enterDigitalLibrary}</span>
              <DirArrow className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {articles.slice(0, 2).map((art) => {
              const title = pickLocalized(locale, art.title, art.title_en, art.en_published);
              const summary = pickLocalized(locale, art.summary, art.summary_en, art.en_published);
              const specialty = pickLocalized(locale, art.specialty, art.specialty_en, art.en_published);
              return (
                <article
                  key={art.id}
                  className="rounded-xl border border-[#E8E6E1] bg-white p-6 flex flex-col justify-between space-y-4"
                >
                  <div>
                    <div className="text-xs text-[#292D33]/70 flex items-center gap-2">
                      <span className="text-[#B89A62] font-semibold">{t.articleBadge}</span>
                      <span aria-hidden="true">·</span>
                      <span>{specialty}</span>
                    </div>
                    <h3 className="mt-2 font-display text-base font-bold text-[#111318] leading-snug">{title}</h3>
                    <p className="mt-2 text-sm text-[#292D33] line-clamp-3">{summary}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      trackEvent('article_open', title, art.id);
                      navigate('/articles');
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#111318] hover:text-[#B89A62] cursor-pointer"
                  >
                    <span>{t.readArticle}</span>
                    <DirArrow className="h-3.5 w-3.5" />
                  </button>
                </article>
              );
            })}

            {research.slice(0, 1).map((resItem) => {
              const title = pickLocalized(locale, resItem.title, resItem.title_en, resItem.en_published);
              const abstract = pickLocalized(locale, resItem.abstract, resItem.abstract_en, resItem.en_published);
              const specialty = pickLocalized(locale, resItem.specialty, resItem.specialty_en, resItem.en_published);
              return (
                <article
                  key={resItem.id}
                  className="rounded-xl border border-[#E8E6E1] bg-white p-6 flex flex-col justify-between space-y-4"
                >
                  <div>
                    <div className="text-xs text-[#292D33]/70 flex items-center gap-2">
                      <span className="text-[#B89A62] font-semibold">{t.researchBadge}</span>
                      <span aria-hidden="true">·</span>
                      <span>{specialty}</span>
                    </div>
                    <h3 className="mt-2 font-display text-base font-bold text-[#111318] leading-snug">{title}</h3>
                    <p className="mt-2 text-sm text-[#292D33] line-clamp-3">{abstract}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      trackEvent('research_open', title, resItem.id);
                      navigate('/research');
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#111318] hover:text-[#B89A62] cursor-pointer"
                  >
                    <span>{t.readStudy}</span>
                    <DirArrow className="h-3.5 w-3.5" />
                  </button>
                </article>
              );
            })}

            {articles.length === 0 && research.length === 0 && reports.length === 0 && (
              <div className="md:col-span-3 rounded-xl border border-[#E8E6E1] bg-white p-8 text-center">
                <BookOpen className="mx-auto h-8 w-8 text-[#B89A62]" />
                <p className="mt-3 text-sm text-[#292D33]">{t.browseLegislation}</p>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 8. Consultation Call-To-Action Band */}
      <section className="bg-[#111318] py-16 md:py-20 text-[#F7F5F0]">
        <div className="mx-auto max-w-7xl px-6">
          <div className="rounded-2xl border border-[#B89A62]/30 bg-gradient-to-br from-[#181B22] to-[#111318] p-8 md:p-12 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-8">
            <div className="space-y-3 max-w-2xl">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#B89A62]">
                <ShieldCheck className="h-4 w-4" />
                <span>{t.ctaKicker}</span>
              </div>
              <h2 className="font-display text-2xl md:text-3xl font-bold">{t.ctaTitle}</h2>
              <p className="text-sm md:text-base text-[#E8E6E1]/80 leading-relaxed">{t.ctaBody}</p>
            </div>
            <div className="flex flex-wrap gap-3 shrink-0">
              <button
                type="button"
                onClick={() => {
                  trackEvent('bottom_cta_book', ui.nav.requestCta);
                  navigate('/book');
                }}
                className="rounded-lg bg-[#B89A62] px-6 py-3.5 text-sm font-bold text-[#111318] hover:bg-[#cbb07d] min-h-[48px] cursor-pointer"
              >
                {ui.nav.requestCta}
              </button>
              <button
                type="button"
                onClick={() => {
                  trackEvent('bottom_cta_track', ui.nav.track);
                  navigate('/track');
                }}
                className="rounded-lg border border-white/20 px-6 py-3.5 text-sm font-semibold text-[#F7F5F0] hover:bg-white/10 min-h-[48px] cursor-pointer"
              >
                {ui.nav.track}
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
