import type { Locale } from './domain';

export interface UiStrings {
  firmName: string;
  firmSubtitle: string;
  firmShort: string;
  coverageBadge: string;
  langToggleLabel: string;
  langToggleAria: string;
  nav: {
    home: string;
    services: string;
    team: string;
    library: string;
    track: string;
    more: string;
    back: string;
    requestCta: string;
    requestCtaShort: string;
    closeMenu: string;
    sectionsTitle: string;
  };
  pageTitles: {
    home: string;
    services: string;
    team: string;
    director: string;
    library: string;
    about: string;
    consultation: string;
    request: string;
    track: string;
    achievements: string;
    cases: string;
    articles: string;
    research: string;
    reports: string;
    contact: string;
    privacy: string;
    teamLogin: string;
    admin: string;
    teamPortal: string;
    notFound: string;
  };
  footer: {
    tagline: string;
    pagesHeading: string;
    servicesHeading: string;
    contactHeading: string;
    about: string;
    director: string;
    team: string;
    achievements: string;
    cases: string;
    services: string;
    library: string;
    research: string;
    articles: string;
    reports: string;
    submitRequest: string;
    trackRequest: string;
    portalLogin: string;
    portalDashboard: string;
    privacy: string;
    contact: string;
    rights: string;
    privacyBanner: string;
    acceptAnalytics: string;
    essentialOnly: string;
  };
  home: {
    heroAlt: string;
    heroTaglineDefault: string;
    heroSecondaryCta: string;
    heroCorpRep: string;
    heroTrackLink: string;
    aboutKicker: string;
    readFirmProfile: string;
    visionTitle: string;
    missionTitle: string;
    methodologyTitle: string;
    methodologyBody: string;
    jurisdictionTitle: string;
    jurisdictionBody: string;
    servicesKicker: string;
    servicesTitle: string;
    viewAllServices: string;
    detailsShort: string;
    detailsFull: string;
    requestService: string;
    whyKicker: string;
    whyTitle: string;
    whySubtitle: string;
    whyPoints: string[];
    teamKicker: string;
    teamTitle: string;
    allTeamProfiles: string;
    managingDirector: string;
    legalLeadership: string;
    specializationsLabel: string;
    directorBioBtn: string;
    viewProfileBtn: string;
    achievementsKicker: string;
    achievementsTitle: string;
    viewFullRecord: string;
    verifiedRecordTitle: string;
    verifiedRecordDesc: string;
    casesSectionBtn: string;
    libraryKicker: string;
    libraryTitle: string;
    enterDigitalLibrary: string;
    articleBadge: string;
    researchBadge: string;
    readArticle: string;
    readStudy: string;
    browseLegislation: string;
    ctaKicker: string;
    ctaTitle: string;
    ctaBody: string;
  };
  common: {
    all: string;
    search: string;
    backHome: string;
    loading: string;
    close: string;
    pendingTranslationNotice: string;
  };
  intro: {
    enterSite: string;
    dialogAria: string;
    taglineDefault: string;
  };
}

export const UI_STRINGS: Record<Locale, UiStrings> = {
  ar: {
    firmName: 'مطرقة القانون للمحاماة والاستشارات القانونية',
    firmSubtitle: 'LAW HAMMER – LEGAL & CONSULTANCY',
    firmShort: 'مطرقة القانون',
    coverageBadge: 'جمهورية العراق (باستثناء إقليم كوردستان)',
    langToggleLabel: 'English',
    langToggleAria: 'Switch language to English',
    nav: {
      home: 'الرئيسية',
      services: 'الخدمات',
      team: 'فريق العمل',
      library: 'المكتبة',
      track: 'تتبع الطلب',
      more: 'المزيد',
      back: 'الرجوع',
      requestCta: 'طلب خدمة قانونية',
      requestCtaShort: 'تقديم طلب',
      closeMenu: 'إغلاق القائمة',
      sectionsTitle: 'أقسام المنصة',
    },
    pageTitles: {
      home: 'مطرقة القانون',
      services: 'الخدمات القانونية',
      team: 'فريقنا القانوني',
      director: 'المدير العام',
      library: 'المكتبة القانونية',
      about: 'من نحن',
      consultation: 'استشارة أولية',
      request: 'طلب خدمة قانونية',
      track: 'تتبع حالة الطلب',
      achievements: 'الإنجازات والخبرات',
      cases: 'القضايا والخبرات',
      articles: 'المقالات القانونية',
      research: 'الأبحاث والدراسات',
      reports: 'التقارير القانونية',
      contact: 'اتصل بنا',
      privacy: 'سياسة الخصوصية',
      teamLogin: 'دخول الفريق',
      admin: 'لوحة الإدارة',
      teamPortal: 'بوابة المحامي',
      notFound: 'الصفحة غير موجودة',
    },
    footer: {
      tagline:
        'نقدم حلولاً قانونية متكاملة للأفراد والشركات داخل جمهورية العراق باستثناء إقليم كوردستان، وفق أعلى معايير السرية المهنية والدقة القانونية.',
      pagesHeading: 'الصفحات',
      servicesHeading: 'الخدمات والمكتبة',
      contactHeading: 'التواصل والبوابة',
      about: 'من نحن',
      director: 'المدير العام',
      team: 'فريق العمل',
      achievements: 'الإنجازات والخبرات',
      cases: 'القضايا المنشورة',
      services: 'الخدمات القانونية',
      library: 'المكتبة القانونية الرقمية',
      research: 'الأبحاث والدراسات',
      articles: 'المقالات القانونية',
      reports: 'التقارير القانونية',
      submitRequest: 'تقديم طلب خدمة قانونية',
      trackRequest: 'تتبع حالة الطلب',
      portalLogin: 'بوابة أعضاء الفريق والإدارة',
      portalDashboard: 'دخول لوحة التحكم',
      privacy: 'سياسة الخصوصية والشروط والأحكام',
      contact: 'اتصل بنا',
      rights: 'مطرقة القانون للمحاماة والاستشارات القانونية. جميع الحقوق محفوظة.',
      privacyBanner:
        'نستخدم بيانات تشغيلية ضرورية لضمان أمان المنصة، ويمكنك اختيار السماح بتحليلات الزوار المجهولة لتحسين التجربة دون جمع أي معلومات شخصية أو حساسة.',
      acceptAnalytics: 'موافق على التحليلات',
      essentialOnly: 'الضرورية فقط',
    },
    home: {
      heroAlt: 'مقر مطرقة القانون للمحاماة والاستشارات القانونية',
      heroTaglineDefault: 'نحمي مصالحكم القانونية، ونؤسس لاستقرار أعمالكم.',
      heroSecondaryCta: 'استعراض خدماتنا',
      heroCorpRep: 'تمثيل قضائي وحكومي للشركات',
      heroTrackLink: 'تتبع حالة طلب سابق ←',
      aboutKicker: 'من نحن',
      readFirmProfile: 'قراءة الملف المؤسسي الكامل',
      visionTitle: 'رؤيتنا',
      missionTitle: 'رسالتنا',
      methodologyTitle: 'منهجية العمل والقيم',
      methodologyBody: 'دراسة مسبقة للمواقف القانونية، صياغة وقائية، سرية مطلقة، والتزام مهني مستمر تجاه الموكلين.',
      jurisdictionTitle: 'النطاق الجغرافي',
      jurisdictionBody: 'نطاق تقديم الخدمات القانونية والتمثيل القضائي والحكومي داخل جمهورية العراق باستثناء إقليم كوردستان.',
      servicesKicker: 'نطاق الاختصاص',
      servicesTitle: 'خدماتنا القانونية',
      viewAllServices: 'عرض جميع الخدمات والتفاصيل',
      detailsShort: 'التفاصيل ←',
      detailsFull: 'استعراض التفاصيل',
      requestService: 'طلب الخدمة',
      whyKicker: 'مرتكزات الثقة',
      whyTitle: 'لماذا مطرقة القانون؟',
      whySubtitle:
        'نعمل كشريك قانوني وقائي واستراتيجي يضع استقرار نشاطكم وحماية مصالحكم في مقدمة الأولويات، عبر منهجية مؤسسية دقيقة.',
      whyPoints: [
        'فريق قانوني متعدد التخصصات يجمع بين الخبرة القضائية والاستشارية.',
        'دراسة دقيقة للمواقف القانونية قبل اتخاذ أي إجراء قضائي أو تعاقدي.',
        'حلول قانونية عملية مصممة لطبيعة الأعمال والشركات.',
        'متابعة مستمرة لمصالح العملاء أمام الدوائر والجهات المختصة.',
        'السرية المهنية الصارمة وحماية بيانات ومستندات الموكلين.',
        'دعم متكامل للشركات والأعمال في الامتثال والعقود والتأسيس.',
        'الوقاية القانونية وإدارة المخاطر لتفادي النزاعات قبل نشوئها.',
      ],
      teamKicker: 'القيادة والكادر القانوني',
      teamTitle: 'فريقنا القانوني',
      allTeamProfiles: 'ملفات جميع المحامين',
      managingDirector: 'مدير الشركة',
      legalLeadership: 'القيادة القانونية',
      specializationsLabel: 'التخصصات:',
      directorBioBtn: 'السيرة المهنية للمدير',
      viewProfileBtn: 'عرض الملف الشخصي',
      achievementsKicker: 'السجل المؤسسي',
      achievementsTitle: 'الإنجازات والخبرات القانونية',
      viewFullRecord: 'استعراض السجل الكامل',
      verifiedRecordTitle: 'سجل موثق للإنجازات والخبرات المعتمدة',
      verifiedRecordDesc:
        'تلتزم مطرقة القانون بنشر الإنجازات والخبرات القانونية الموثقة فقط عبر لوحة الإدارة، مع احترام سرية الموكلين وعدم عرض أي أرقام أو نتائج غير موثقة.',
      casesSectionBtn: 'قسم القضايا والخبرات',
      libraryKicker: 'المعرفة التشريعية',
      libraryTitle: 'المكتبة والأبحاث والمقالات القانونية',
      enterDigitalLibrary: 'دخول المكتبة القانونية الرقمية',
      articleBadge: 'مقال قانوني',
      researchBadge: 'بحث ودراسة',
      readArticle: 'قراءة المقال',
      readStudy: 'قراءة الدراسة',
      browseLegislation: 'تصفح التشريعات والقوانين العراقية في المكتبة الرقمية.',
      ctaKicker: 'تواصل سري وآمن مع المستشار المختص',
      ctaTitle: 'هل تحتاج إلى استشارة قانونية أو تمثيل لشركتك؟',
      ctaBody:
        'احجز موعداً أو أرسل ملخصاً أولياً دون مشاركة معلومات سرية حساسة في النماذج العامة، وسيتولى الفريق المختص دراسة طلبك والتواصل معك.',
    },
    common: {
      all: 'الكل',
      search: 'بحث',
      backHome: 'العودة إلى الرئيسية',
      loading: 'جاري التحميل...',
      close: 'إغلاق',
      pendingTranslationNotice: 'هذا المحتوى متاح باللغة العربية حالياً، والنص الإنجليزي قيد المراجعة والاعتماد القانوني.',
    },
    intro: {
      enterSite: 'الدخول إلى الموقع',
      dialogAria: 'شاشة الترحيب لمنصة مطرقة القانون',
      taglineDefault: 'حيث تلتقي الخبرة القانونية بالثقة.',
    },
  },
  en: {
    firmName: 'LAW HAMMER – Legal Advocacy & Consultancy',
    firmSubtitle: 'مطرقة القانون للمحاماة والاستشارات القانونية',
    firmShort: 'LAW HAMMER',
    coverageBadge: 'Republic of Iraq (excluding the Kurdistan Region)',
    langToggleLabel: 'العربية',
    langToggleAria: 'التبديل إلى اللغة العربية',
    nav: {
      home: 'Home',
      services: 'Services',
      team: 'Legal Team',
      library: 'Library',
      track: 'Track Request',
      more: 'More',
      back: 'Back',
      requestCta: 'Request Legal Service',
      requestCtaShort: 'Request',
      closeMenu: 'Close Menu',
      sectionsTitle: 'Platform Directory',
    },
    pageTitles: {
      home: 'LAW HAMMER',
      services: 'Legal Services',
      team: 'Our Legal Team',
      director: 'Managing Director',
      library: 'Legal Library',
      about: 'About the Firm',
      consultation: 'Legal Consultation',
      request: 'Legal Service Request',
      track: 'Track Request Status',
      achievements: 'Achievements & Credentials',
      cases: 'Cases & Legal Experience',
      articles: 'Legal Articles',
      research: 'Research & Studies',
      reports: 'Legal Reports',
      contact: 'Contact Us',
      privacy: 'Privacy Policy & Terms',
      teamLogin: 'Team Portal Login',
      admin: 'Admin ERP',
      teamPortal: 'Counsel Portal',
      notFound: 'Page Not Found',
    },
    footer: {
      tagline:
        'Delivering integrated legal counsel, corporate representation, and litigation advocacy for businesses and individuals across the Republic of Iraq (excluding the Kurdistan Region), governed by strict professional confidentiality.',
      pagesHeading: 'Firm',
      servicesHeading: 'Practice & Knowledge',
      contactHeading: 'Contact & Access',
      about: 'About the Firm',
      director: 'Managing Director',
      team: 'Our Legal Team',
      achievements: 'Achievements',
      cases: 'Cases & Experience',
      services: 'Legal Services',
      library: 'Digital Legal Library',
      research: 'Research & Studies',
      articles: 'Legal Articles',
      reports: 'Legal Reports',
      submitRequest: 'Submit Legal Service Request',
      trackRequest: 'Track Request Status',
      portalLogin: 'Counsel & Management Portal',
      portalDashboard: 'Open Management Console',
      privacy: 'Privacy Policy & Legal Terms',
      contact: 'Contact Us',
      rights: 'LAW HAMMER – Legal Advocacy & Consultancy. All rights reserved.',
      privacyBanner:
        'We use strictly necessary operational storage to protect platform security. You may optionally permit anonymized visitor analytics to help us improve our legal services without collecting sensitive personal data.',
      acceptAnalytics: 'Accept Analytics',
      essentialOnly: 'Essential Only',
    },
    home: {
      heroAlt: 'LAW HAMMER Legal Advocacy and Consultancy Headquarters',
      heroTaglineDefault: 'Safeguarding Your Legal Interests. Structuring Business Continuity.',
      heroSecondaryCta: 'Explore Legal Services',
      heroCorpRep: 'Corporate, Judicial & Governmental Representation',
      heroTrackLink: 'Track an Existing Request →',
      aboutKicker: 'About the Firm',
      readFirmProfile: 'Read Full Institutional Profile',
      visionTitle: 'Our Vision',
      missionTitle: 'Our Mission',
      methodologyTitle: 'Methodology & Values',
      methodologyBody:
        'Rigorous pre-action legal assessment, preventive contract structuring, uncompromising client confidentiality, and continuous representation.',
      jurisdictionTitle: 'Jurisdictional Scope',
      jurisdictionBody:
        'Practicing across courts, ministries, and regulatory directorates within the Republic of Iraq (excluding the Kurdistan Region).',
      servicesKicker: 'Practice Areas',
      servicesTitle: 'Our Legal Services',
      viewAllServices: 'View All Practice Areas',
      detailsShort: 'Details →',
      detailsFull: 'View Scope & Details',
      requestService: 'Request Service',
      whyKicker: 'Institutional Standards',
      whyTitle: 'Why LAW HAMMER?',
      whySubtitle:
        'We operate as a preventive and strategic legal partner, aligning deep statutory command of Iraqi law with practical commercial insight.',
      whyPoints: [
        'Multi-disciplinary legal team combining litigation advocacy with corporate advisory.',
        'Thorough legal assessment prior to initiating judicial or contractual commitments.',
        'Pragmatic legal strategies calibrated to commercial operations and enterprises.',
        'Dedicated follow-up before Iraqi courts, ministries, and regulatory bodies.',
        'Strict client-attorney confidentiality and encrypted document safeguarding.',
        'End-to-end corporate support in formation, governance, contracts, and compliance.',
        'Preventive legal risk management to resolve exposures before disputes escalate.',
      ],
      teamKicker: 'Leadership & Counsel',
      teamTitle: 'Our Legal Team',
      allTeamProfiles: 'View All Attorney Profiles',
      managingDirector: 'Managing Director',
      legalLeadership: 'Firm Leadership',
      specializationsLabel: 'Practice Areas:',
      directorBioBtn: 'Managing Director Profile',
      viewProfileBtn: 'View Professional Profile',
      achievementsKicker: 'Institutional Record',
      achievementsTitle: 'Verified Achievements & Credentials',
      viewFullRecord: 'View Full Record',
      verifiedRecordTitle: 'Verified Institutional Credentials Only',
      verifiedRecordDesc:
        'LAW HAMMER publishes strictly verified institutional milestones approved by management, upholding client confidentiality with zero fabricated statistics.',
      casesSectionBtn: 'Cases & Legal Experience',
      libraryKicker: 'Legal Knowledge',
      libraryTitle: 'Digital Legal Library & Publications',
      enterDigitalLibrary: 'Enter Digital Legal Library',
      articleBadge: 'Legal Article',
      researchBadge: 'Research Study',
      readArticle: 'Read Article',
      readStudy: 'Read Study',
      browseLegislation: 'Explore Iraqi statutes and legislative references in our Digital Legal Library.',
      ctaKicker: 'Confidential Counsel Intake',
      ctaTitle: 'Require Specialized Legal Counsel or Corporate Representation?',
      ctaBody:
        'Submit a structured legal service request or preliminary inquiry online. All submissions are assigned a secure reference code for confidential counsel review.',
    },
    common: {
      all: 'All',
      search: 'Search',
      backHome: 'Return to Home',
      loading: 'Loading...',
      close: 'Close',
      pendingTranslationNotice:
        'This item is currently available in Arabic; its official Legal English edition is pending review and approval.',
    },
    intro: {
      enterSite: 'Enter Platform',
      dialogAria: 'LAW HAMMER Welcome Screen',
      taglineDefault: 'Where Legal Precision Meets Institutional Trust.',
    },
  },
};

export function pickLocalized<T extends string | undefined | null>(
  locale: Locale,
  arVal: T,
  enVal?: string | null,
  enPublished?: number | boolean
): string {
  if (locale === 'en' && (enPublished === undefined || enPublished === 1 || enPublished === true)) {
    if (enVal && enVal.trim().length > 0) return enVal;
  }
  return arVal || '';
}
