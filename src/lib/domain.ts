export type Locale = 'ar' | 'en';

export type UserRole = 'SUPER_ADMIN' | 'DIRECTOR' | 'ADMIN' | 'LAWYER' | 'ACCOUNTANT' | 'EDITOR';

export type BookingStatus =
  | 'new'
  | 'under_review'
  | 'contacted'
  | 'consultation_scheduled'
  | 'awaiting_info'
  | 'in_progress'
  | 'accepted'
  | 'rejected'
  | 'completed'
  | 'scheduled'
  | 'archived';

export type WorkflowStatus = 'draft' | 'pending_review' | 'approved' | 'published' | 'archived';

export type TranslationStatus =
  | 'not_created'
  | 'draft'
  | 'ai_translated'
  | 'under_review'
  | 'approved'
  | 'published'
  | 'needs_update';

export type PhotoMatchStatus =
  | 'matched'
  | 'pending_confirmation'
  | 'no_matching_member'
  | 'duplicate_image'
  | 'invalid_file';

export type GlossaryCategory =
  | 'Civil Law'
  | 'Criminal Law'
  | 'Commercial Law'
  | 'Corporate Law'
  | 'Administrative Law'
  | 'Labour Law'
  | 'Contracts and Agreements'
  | 'Litigation and Legal Proceedings'
  | 'Tax and Customs'
  | 'Dispute Resolution';

export type ApplicantType = 'company' | 'office' | 'individual' | 'organization';

export type UrgencyLevel = 'normal' | 'important' | 'urgent' | 'very_urgent';

export const GLOSSARY_CATEGORIES: Array<{ value: GlossaryCategory; ar: string; en: string }> = [
  { value: 'Civil Law', ar: 'القانون المدني', en: 'Civil Law' },
  { value: 'Criminal Law', ar: 'القانون الجزائي', en: 'Criminal Law' },
  { value: 'Commercial Law', ar: 'القانون التجاري', en: 'Commercial Law' },
  { value: 'Corporate Law', ar: 'قانون الشركات', en: 'Corporate Law' },
  { value: 'Administrative Law', ar: 'القانون الإداري', en: 'Administrative Law' },
  { value: 'Labour Law', ar: 'قانون العمل', en: 'Labour Law' },
  { value: 'Contracts and Agreements', ar: 'العقود والاتفاقيات', en: 'Contracts and Agreements' },
  { value: 'Litigation and Legal Proceedings', ar: 'التقاضي والإجراءات القانونية', en: 'Litigation and Legal Proceedings' },
  { value: 'Tax and Customs', ar: 'الضرائب والكمارك', en: 'Tax and Customs' },
  { value: 'Dispute Resolution', ar: 'تسوية المنازعات', en: 'Dispute Resolution' },
];

export const TRANSLATION_STATUS_LABELS: Record<TranslationStatus, { ar: string; en: string }> = {
  not_created: { ar: 'غير منشأة بعد', en: 'Not Created' },
  draft: { ar: 'مسودة إنجليزية', en: 'Draft' },
  ai_translated: { ar: 'مترجمة بالذكاء الاصطناعي', en: 'AI Translated' },
  under_review: { ar: 'قيد المراجعة القانونية', en: 'Under Review' },
  approved: { ar: 'معتمدة قانونياً', en: 'Approved' },
  published: { ar: 'منشورة بالإنجليزية', en: 'Published' },
  needs_update: { ar: 'تحتاج تحديث (تغيّر المصدر العربي)', en: 'Needs Update' },
};

export const PHOTO_MATCH_STATUS_LABELS: Record<PhotoMatchStatus, { ar: string; en: string }> = {
  matched: { ar: 'مطابقة تامة — جاهزة للاعتماد', en: 'Matched — Ready to Confirm' },
  pending_confirmation: { ar: 'بانتظار تأكيد المدير', en: 'Pending Confirmation' },
  no_matching_member: { ar: 'لا يوجد عضو مطابق', en: 'No Matching Member' },
  duplicate_image: { ar: 'صورة مكررة', en: 'Duplicate Image' },
  invalid_file: { ar: 'ملف غير صالح', en: 'Invalid File' },
};

export const APPLICANT_TYPE_LABELS: Record<ApplicantType, { title: string; subtitle: string; titleEn: string; subtitleEn: string }> = {
  company: {
    title: 'شركة',
    subtitle: 'الشركات المسجلة والمؤسسات التجارية والاستثمارية',
    titleEn: 'Company',
    subtitleEn: 'Registered companies, commercial corporations, and investment entities',
  },
  office: {
    title: 'مكتب تجاري أو مهني',
    subtitle: 'المكاتب التجارية، الهندسية، المقاولات، أو العيادات والمهن الحرة',
    titleEn: 'Commercial or Professional Office',
    subtitleEn: 'Commercial bureaus, engineering/contracting offices, and licensed practices',
  },
  individual: {
    title: 'شخص طبيعي (فرد)',
    subtitle: 'الأفراد والطلبات والاستشارات الشخصية',
    titleEn: 'Individual',
    subtitleEn: 'Natural persons seeking legal consultations or representation',
  },
  organization: {
    title: 'جهة أو مؤسسة أخرى',
    subtitle: 'الجمعيات، المنظمات، الجهات غير الربحية، أو الكيانات الخاصة',
    titleEn: 'Institution or Other Entity',
    subtitleEn: 'Associations, NGOs, syndicates, or special legal entities',
  },
};

export const URGENCY_LABELS: Record<
  UrgencyLevel,
  { label: string; labelEn: string; description: string; descriptionEn: string; requiresDeadline: boolean }
> = {
  normal: {
    label: 'عادي',
    labelEn: 'Standard',
    description: 'معالجة اعتيادية وفق جدول المراجعات القانونية',
    descriptionEn: 'Standard legal intake and scheduled counsel review',
    requiresDeadline: false,
  },
  important: {
    label: 'مهم',
    labelEn: 'Important',
    description: 'أولوية متقدمة دون مهلة قضائية وشيكة',
    descriptionEn: 'Elevated priority without an imminent statutory deadline',
    requiresDeadline: false,
  },
  urgent: {
    label: 'عاجل',
    labelEn: 'Urgent',
    description: 'يتطلب تدخلاً أو رأياً قانونياً سريعاً خلال أيام محددة',
    descriptionEn: 'Requires prompt legal intervention within a narrow timeframe',
    requiresDeadline: true,
  },
  very_urgent: {
    label: 'عاجل جداً – توجد جلسة أو مهلة قانونية قريبة',
    labelEn: 'Critical – Imminent Hearing or Statutory Deadline',
    description: 'مهلة استئناف أو تبليغ قضائي أو جلسة وشيكة تتطلب مراجعة فورية',
    descriptionEn: 'Upcoming court hearing, appeal deadline, or formal notice requiring immediate attention',
    requiresDeadline: true,
  },
};

export const BOOKING_STATUS_LABELS: Record<BookingStatus, string> = {
  new: 'جديد',
  under_review: 'قيد المراجعة',
  contacted: 'تم التواصل',
  consultation_scheduled: 'تم تحديد استشارة',
  awaiting_info: 'بانتظار معلومات إضافية',
  in_progress: 'قيد المعالجة',
  accepted: 'مقبول',
  rejected: 'مرفوض',
  completed: 'مكتمل',
  scheduled: 'تم تحديد موعد',
  archived: 'مؤرشف',
};

export const BOOKING_STATUS_LABELS_EN: Record<BookingStatus, string> = {
  new: 'New',
  under_review: 'Under Legal Review',
  contacted: 'Client Contacted',
  consultation_scheduled: 'Consultation Scheduled',
  awaiting_info: 'Awaiting Additional Information',
  in_progress: 'In Progress',
  accepted: 'Accepted',
  rejected: 'Declined',
  completed: 'Completed',
  scheduled: 'Scheduled',
  archived: 'Archived',
};

export const PRIMARY_REQUEST_STATUSES: BookingStatus[] = [
  'new',
  'under_review',
  'contacted',
  'consultation_scheduled',
  'awaiting_info',
  'in_progress',
  'accepted',
  'rejected',
  'completed',
];

export const WORKFLOW_STATUS_LABELS: Record<WorkflowStatus, string> = {
  draft: 'مسودة',
  pending_review: 'بانتظار الاعتماد',
  approved: 'معتمد',
  published: 'منشور',
  archived: 'مؤرشف',
};

export const WORKFLOW_STATUS_LABELS_EN: Record<WorkflowStatus, string> = {
  draft: 'Draft',
  pending_review: 'Pending Approval',
  approved: 'Approved',
  published: 'Published',
  archived: 'Archived',
};

export const ROLE_LABELS: Record<UserRole, string> = {
  SUPER_ADMIN: 'سوبر أدمن (ABRAZ)',
  DIRECTOR: 'المدير العام',
  ADMIN: 'إدارة المنصة',
  LAWYER: 'محامٍ / مستشار',
  ACCOUNTANT: 'محاسب مالي',
  EDITOR: 'محرر قانوني',
};

export const ROLE_LABELS_EN: Record<UserRole, string> = {
  SUPER_ADMIN: 'Super Admin (ABRAZ)',
  DIRECTOR: 'Managing Director',
  ADMIN: 'Platform Administrator',
  LAWYER: 'Attorney / Legal Counsel',
  ACCOUNTANT: 'Financial Accountant',
  EDITOR: 'Legal Editor',
};

export const IRAQI_GOVERNORATES = [
  'بغداد',
  'البصرة',
  'نينوى',
  'النجف الأشرف',
  'كربلاء المقدسة',
  'بابل',
  'الأنبار',
  'ديالى',
  'واسط',
  'ذي قار',
  'ميسان',
  'الديوانية (القادسية)',
  'المثنى',
  'صلاح الدين',
  'كركوك',
  'استشارة إلكترونية / محافظات أخرى',
] as const;

export const IRAQI_GOVERNORATES_EN_MAP: Record<string, string> = {
  'بغداد': 'Baghdad',
  'البصرة': 'Basra',
  'نينوى': 'Nineveh',
  'النجف الأشرف': 'Najaf',
  'كربلاء المقدسة': 'Karbala',
  'بابل': 'Babylon',
  'الأنبار': 'Anbar',
  'ديالى': 'Diyala',
  'واسط': 'Wasit',
  'ذي قار': 'Dhi Qar',
  'ميسان': 'Maysan',
  'الديوانية (القادسية)': 'Al-Qadisiyyah (Diwaniyah)',
  'المثنى': 'Muthanna',
  'صلاح الدين': 'Saladin',
  'كركوك': 'Kirkuk',
  'استشارة إلكترونية / محافظات أخرى': 'Remote Consultation / Other Governorates',
};

export const LEGAL_SPECIALTIES = [
  'الاستشارات القانونية للشركات',
  'القانون المدني',
  'القانون الجزائي',
  'قانون الشركات والأعمال',
  'صياغة ومراجعة العقود',
  'القانون العمالي',
  'المطالبات المالية والديون',
  'القانون الإداري',
  'القانون الدولي',
  'النزاعات التجارية والتعاقدية',
  'التمثيل أمام الجهات الحكومية والقضائية',
] as const;

export const LEGAL_SPECIALTIES_EN_MAP: Record<string, string> = {
  'الاستشارات القانونية للشركات': 'Corporate Legal Advisory',
  'القانون المدني': 'Civil Law',
  'القانون الجزائي': 'Criminal Law',
  'قانون الشركات والأعمال': 'Corporate & Commercial Law',
  'صياغة ومراجعة العقود': 'Contract Drafting & Review',
  'القانون العمالي': 'Labour & Employment Law',
  'المطالبات المالية والديون': 'Financial Claims & Debt Recovery',
  'القانون الإداري': 'Administrative Law',
  'القانون الدولي': 'International Law',
  'النزاعات التجارية والتعاقدية': 'Commercial & Contractual Disputes',
  'التمثيل أمام الجهات الحكومية والقضائية': 'Governmental & Judicial Representation',
};

export const CASE_CATEGORIES = [
  'المدنية والتجارية',
  'الشركات والأعمال',
  'العقود والتحكيم',
  'الجزائية',
  'العمالية والإدارية',
  'التمثيل الحكومي',
] as const;

export const CASE_CATEGORIES_EN_MAP: Record<string, string> = {
  'المدنية والتجارية': 'Civil & Commercial',
  'الشركات والأعمال': 'Corporate & Business',
  'العقود والتحكيم': 'Contracts & Arbitration',
  'الجزائية': 'Criminal Defence & Prosecution',
  'العمالية والإدارية': 'Labour & Administrative',
  'التمثيل الحكومي': 'Government Representation',
};

export const JUDICIAL_STAGES = [
  'أمام قاضي التحقيق / مركز الشرطة',
  'محكمة البداءة',
  'محكمة التحقيق / الجنح / الجنايات',
  'محكمة العمل',
  'محكمة القضاء الإداري / الموظفين',
  'محكمة الاستئناف',
  'محكمة التمييز الاتحادية',
  'دائرة التنفيذ',
  'مرحلة تفاوض أو إنذار قانوني',
] as const;

export const JUDICIAL_STAGES_EN_MAP: Record<string, string> = {
  'أمام قاضي التحقيق / مركز الشرطة': 'Investigative Judge / Police Station',
  'محكمة البداءة': 'Court of First Instance (Bada’a Court)',
  'محكمة التحقيق / الجنح / الجنايات': 'Criminal Investigation / Misdemeanour / Felony Court',
  'محكمة العمل': 'Labour Court',
  'محكمة القضاء الإداري / الموظفين': 'Administrative / Civil Service Court',
  'محكمة الاستئناف': 'Court of Appeal',
  'محكمة التمييز الاتحادية': 'Federal Court of Cassation',
  'دائرة التنفيذ': 'Execution Directorate',
  'مرحلة تفاوض أو إنذار قانوني': 'Pre-Litigation Negotiation / Legal Notice',
};

export const APPLICANT_ROLES_IN_CASE = [
  'مدعي / مشتكي',
  'مدعى عليه / متهم',
  'طالب تنفيذ / محكوم له',
  'منفذ ضده / محكوم عليه',
  'شخص ثالث / متدخل في الدعوى',
  'غير محدد بعد',
] as const;

export const APPLICANT_ROLES_EN_MAP: Record<string, string> = {
  'مدعي / مشتكي': 'Claimant / Complainant',
  'مدعى عليه / متهم': 'Defendant / Accused',
  'طالب تنفيذ / محكوم له': 'Execution Creditor / Judgement Holder',
  'منفذ ضده / محكوم عليه': 'Execution Debtor / Judgement Debtor',
  'شخص ثالث / متدخل في الدعوى': 'Third Party / Intervenor',
  'غير محدد بعد': 'Not Yet Determined',
};

export const SERVICE_LAWSUIT_TYPES_MAP: Record<string, string[]> = {
  'civil-legal-services': [
    'المطالبة بمبلغ مالي',
    'التعويض عن ضرر',
    'فسخ عقد',
    'إخلاء مأجور',
    'نزاع عقاري / ملكية',
    'تنفيذ التزام تعاقدي',
    'منع معارضة / رفع تجاوز',
    'دعوى مدنية أخرى',
  ],
  'criminal-legal-services': [
    'قضية جزائية',
    'احتيال / خيانة أمانة',
    'صك بدون رصيد',
    'اعتداء / تهديد',
    'جرائم إلكترونية / تشهير',
    'قضايا جزائية تخص المندوبين',
    'دعوى جزائية أخرى',
  ],
  'corporate-business-services': [
    'نزاع تجاري',
    'نزاع شركاء',
    'نزاع شركات',
    'إخلال بعقد توريد أو مقاولة',
    'تصفية أو اندماج شركات',
    'نزاع وكالة تجارية',
    'أخرى',
  ],
  'debt-financial-claims': [
    'المطالبة بمبلغ مالي',
    'تحصيل ديون تجارية',
    'صكوك وسندات وأوراق تجارية',
    'تعويض عن تأخر السداد',
    'تنفيذ أحكام ومحررات مالية',
    'أخرى',
  ],
  'labor-cases': [
    'فصل تعسفي',
    'مطالبة بأجور ومستحقات عمالية',
    'تعويض إصابة عمل',
    'نزاع عقد عمل أو عمالة أجنبية',
    'الضمان الاجتماعي والتقاعد',
    'أخرى',
  ],
  'administrative-cases': [
    'الطعن في قرار إداري',
    'عقود المقاولات والتوريد الحكومية',
    'عقوبات انضباطية أو فصل وظيفي',
    'منازعات التراخيص والإجازات الرسمية',
    'ضرائب أو رسوم حكومية',
    'أخرى',
  ],
  'judicial-representation': [
    'دعوى مدنية',
    'دعوى تجارية / شركات',
    'دعوى جزائية',
    'دعوى إدارية',
    'إجراءات تنفيذية',
    'أخرى',
  ],
  'other-legal-services': [
    'نزاع مدني أو مالي',
    'نزاع تجاري أو شركات',
    'موضوع جزائي',
    'موضوع إداري أو عمالي',
    'إجراء قانوني غير قضائي',
    'أخرى',
  ],
  'legal-consultations': [],
  'contract-drafting': [],
  'contract-review': [],
  'company-registration': [],
  'government-representation': [],
  'corporate-retainer': [],
};

export const LAWSUIT_TYPE_EN_MAP: Record<string, string> = {
  'المطالبة بمبلغ مالي': 'Monetary Claim',
  'التعويض عن ضرر': 'Claim for Damages / Tort Compensation',
  'فسخ عقد': 'Contract Rescission / Termination',
  'إخلاء مأجور': 'Eviction of Leased Premises',
  'نزاع عقاري / ملكية': 'Real Estate / Title Dispute',
  'تنفيذ التزام تعاقدي': 'Specific Performance of Contractual Obligation',
  'منع معارضة / رفع تجاوز': 'Injunction Against Interference / Encroachment',
  'دعوى مدنية أخرى': 'Other Civil Claim',
  'قضية جزائية': 'Criminal Proceeding',
  'احتيال / خيانة أمانة': 'Fraud / Breach of Trust',
  'صك بدون رصيد': 'Dishonoured Cheque',
  'اعتداء / تهديد': 'Assault / Criminal Threat',
  'جرائم إلكترونية / تشهير': 'Cybercrime / Defamation',
  'قضايا جزائية تخص المندوبين': 'Criminal Matters Involving Company Representatives',
  'دعوى جزائية أخرى': 'Other Criminal Matter',
  'نزاع تجاري': 'Commercial Dispute',
  'نزاع شركاء': 'Shareholder / Partner Dispute',
  'نزاع شركات': 'Corporate Governance Dispute',
  'إخلال بعقد توريد أو مقاولة': 'Breach of Supply or Contracting Agreement',
  'تصفية أو اندماج شركات': 'Corporate Liquidation or Merger',
  'نزاع وكالة تجارية': 'Commercial Agency Dispute',
  'أخرى': 'Other',
  'تحصيل ديون تجارية': 'Commercial Debt Recovery',
  'صكوك وسندات وأوراق تجارية': 'Negotiable Instruments & Promissory Notes',
  'تعويض عن تأخر السداد': 'Late-Payment Damages',
  'تنفيذ أحكام ومحررات مالية': 'Enforcement of Monetary Judgements & Deeds',
  'فصل تعسفي': 'Unfair Dismissal',
  'مطالبة بأجور ومستحقات عمالية': 'Unpaid Wages & End-of-Service Dues',
  'تعويض إصابة عمل': 'Work Injury Compensation',
  'نزاع عقد عمل أو عمالة أجنبية': 'Employment Contract / Foreign Labour Dispute',
  'الضمان الاجتماعي والتقاعد': 'Social Security & Pension Compliance',
  'الطعن في قرار إداري': 'Judicial Review of Administrative Decision',
  'عقود المقاولات والتوريد الحكومية': 'Public Procurement & Government Contracting Disputes',
  'عقوبات انضباطية أو فصل وظيفي': 'Civil Service Disciplinary Sanctions / Dismissal',
  'منازعات التراخيص والإجازات الرسمية': 'Official Licensing & Permit Disputes',
  'ضرائب أو رسوم حكومية': 'Tax & Statutory Fee Disputes',
  'دعوى مدنية': 'Civil Action',
  'دعوى تجارية / شركات': 'Commercial / Corporate Action',
  'دعوى جزائية': 'Criminal Action',
  'دعوى إدارية': 'Administrative Action',
  'إجراءات تنفيذية': 'Execution Proceedings',
  'نزاع مدني أو مالي': 'Civil or Financial Dispute',
  'موضوع جزائي': 'Criminal Matter',
  'موضوع إداري أو عمالي': 'Administrative or Labour Matter',
  'إجراء قانوني غير قضائي': 'Non-Contentious Legal Procedure',
};

export function getLawsuitTypesForService(serviceSlug?: string | null): string[] {
  if (!serviceSlug) return [];
  if (serviceSlug in SERVICE_LAWSUIT_TYPES_MAP) {
    return SERVICE_LAWSUIT_TYPES_MAP[serviceSlug];
  }
  return [];
}

export const NON_LITIGATION_FOCUS_LABELS: Record<
  string,
  { fieldLabel: string; fieldLabelEn: string; options: string[]; optionsEn: string[] }
> = {
  'legal-consultations': {
    fieldLabel: 'مجال الاستشارة المطلوبة',
    fieldLabelEn: 'Area of Legal Consultation',
    options: ['شركات وأعمال', 'عقود واتفاقيات', 'قضايا مدنية / عقارية', 'أمور جزائية', 'ضرائب وكمارك', 'عمالي وإداري', 'أخرى'],
    optionsEn: [
      'Corporate & Business Law',
      'Contracts & Agreements',
      'Civil & Real Estate Matters',
      'Criminal Law Matters',
      'Tax & Customs',
      'Labour & Administrative Law',
      'Other',
    ],
  },
  'contract-drafting': {
    fieldLabel: 'نوع العقد المراد صياغته',
    fieldLabelEn: 'Type of Contract to Draft',
    options: ['عقد تأسيس / شراكة', 'عقد توريد / مبيعات', 'عقد مقاولات وإنشاءات', 'عقد عمل', 'عقد إيجار / استثمار', 'اتفاقية عدم إفشاء / خدمات', 'عقد آخر'],
    optionsEn: [
      'Articles of Association / Partnership Agreement',
      'Supply / Sales Agreement',
      'Construction & Contracting Agreement',
      'Employment Contract',
      'Lease / Investment Agreement',
      'NDA / Service Agreement',
      'Other Contract',
    ],
  },
  'contract-review': {
    fieldLabel: 'نوع المستند أو العقد المراد مراجعته',
    fieldLabelEn: 'Document or Contract Type for Review',
    options: ['عقد تجاري محلي', 'عقد دولي / عابر للحدود', 'مذكرة تفاهم', 'لائحة داخلية أو سياسة شركة', 'إنذار أو مراسلة قانونية', 'أخرى'],
    optionsEn: [
      'Domestic Commercial Contract',
      'Cross-Border / International Agreement',
      'Memorandum of Understanding (MoU)',
      'Corporate Bylaws / Internal Policy',
      'Legal Notice or Official Correspondence',
      'Other',
    ],
  },
  'company-registration': {
    fieldLabel: 'نوع الإجراء المطلوب',
    fieldLabelEn: 'Required Corporate Procedure',
    options: ['تأسيس شركة جديدة', 'فتح فرع شركة أجنبية', 'تعديل عقد تأسيس / زيادة رأس مال', 'تغيير مدير مفوض أو نقل أسهم', 'الحصول على إجازات وتراخيص', 'تصفية شركة'],
    optionsEn: [
      'Incorporation of a New Company',
      'Registration of a Foreign Company Branch',
      'Amendment of Articles / Capital Increase',
      'Change of Managing Director / Share Transfer',
      'Sectoral Permits & Business Licensing',
      'Corporate Liquidation',
    ],
  },
  'government-representation': {
    fieldLabel: 'الجهة الحكومية المعنية',
    fieldLabelEn: 'Relevant Iraqi Authority / Ministry',
    options: ['الهيئة العامة للضرائب', 'الهيئة العامة للكمارك', 'وزارة التجارة / دائرة تسجيل الشركات', 'وزارة العمل والشؤون الاجتماعية', 'أمانة بغداد / البلديات', 'وزارات أو هيئات أخرى'],
    optionsEn: [
      'General Commission for Taxes',
      'General Authority of Customs',
      'Ministry of Trade / Companies Registrar',
      'Ministry of Labour & Social Affairs',
      'Baghdad Mayoralty / Municipalities',
      'Other Ministries or Regulatory Authorities',
    ],
  },
  'corporate-retainer': {
    fieldLabel: 'نطاق المتابعة الدورية المطلوب',
    fieldLabelEn: 'Preferred Ongoing Retainer Scope',
    options: ['باقة استشارات ومراجعة عقود شهرية', 'تمثيل متكامل أمام الدوائر الحكومية', 'حوكمة وامتثال وإدارة مخاطر شاملة', 'إدارة شؤون المندوبين والمطالبات'],
    optionsEn: [
      'Monthly Legal Advisory & Contract Review Retainer',
      'Comprehensive Governmental Representation',
      'Corporate Governance, Compliance & Risk Management',
      'Corporate Representatives & Claims Administration',
    ],
  },
};

export interface CoreServiceSeed {
  slug: string;
  title_ar: string;
  title_en: string;
  short_description: string;
  short_description_en: string;
  detailed_description: string;
  detailed_description_en: string;
  legal_specialty: string;
  legal_specialty_en: string;
  icon_name: string;
  bullets: string[];
  bullets_en: string[];
  faqs: Array<{ q: string; a: string }>;
  faqs_en: Array<{ q: string; a: string }>;
}

export const CORE_SERVICES_V2: CoreServiceSeed[] = [
  {
    slug: 'legal-consultations',
    title_ar: 'الاستشارات القانونية',
    title_en: 'Legal Consultations',
    short_description: 'تقديم المشورة القانونية المتخصصة للشركات والأفراد ودراسة المواقف القانونية لتفادي المخاطر والنزاعات.',
    short_description_en: 'Institutional legal advisory for corporations and individuals, providing rigorous legal assessments to mitigate regulatory and commercial risk.',
    detailed_description: 'تغطي خدمة الاستشارات القانونية في مطرقة القانون دراسة الوقائع والمستندات وتقديم الرأي القانوني المحكم للشركات والأفراد بشأن القوانين والأنظمة والتعليمات النافذة داخل جمهورية العراق.',
    detailed_description_en: 'Our Legal Consultations practice examines factual records, contractual commitments, and statutory frameworks under Iraqi law (excluding the Kurdistan Region) to deliver clear, actionable written and verbal legal opinions.',
    legal_specialty: 'الاستشارات القانونية للشركات',
    legal_specialty_en: 'Corporate Legal Advisory',
    icon_name: 'Scale',
    bullets: [
      'الاستشارات القانونية المتعلقة بالأنشطة التجارية والشركات.',
      'تحديد المخاطر والبدائل الوقائية قبل اتخاذ أي إجراء قانوني.',
      'إبداء الرأي القانوني بشأن المسائل المعروضة على إدارة الشركة.',
      'توضيح الحقوق والالتزامات تجاه المتعاملين والشركاء.',
    ],
    bullets_en: [
      'Commercial and corporate advisory tailored to business operations.',
      'Pre-action legal risk analysis and preventive structuring.',
      'Formal legal opinions on board and executive management matters.',
      'Clarification of statutory and contractual obligations toward counterparties.',
    ],
    faqs: [
      { q: 'هل تتوفر استشارات حضورية وإلكترونية؟', a: 'نعم، نوفر الاستشارات حضورياً في بغداد وعبر الاجتماعات المرئية أو الهاتفية لعموم المحافظات المشمولة.' },
    ],
    faqs_en: [
      { q: 'Are consultations available both in-person and remotely?', a: 'Yes. Consultations are held in person in Baghdad and remotely via secure video or telephone across all covered Iraqi governorates.' },
    ],
  },
  {
    slug: 'civil-legal-services',
    title_ar: 'القضايا المدنية',
    title_en: 'Civil Litigation & Disputes',
    short_description: 'معالجة القضايا المدنية والمنازعات العقارية والتعويضات وفسخ العقود وتنفيذ الالتزامات المدنية.',
    short_description_en: 'Representation before Iraqi civil courts in property disputes, contractual rescission, tort claims, and enforcement of civil obligations.',
    detailed_description: 'نتولى دراسة وإقامة ومتابعة الدعاوى المدنية أمام محاكم البداءة والاستئناف والتمييز الاتحادية، بما يشمل المنازعات العقارية، الإخلاء، التعويضات، وفسخ أو تنفيذ العقود المدنية.',
    detailed_description_en: 'We represent clients before the Courts of First Instance (Bada’a), Courts of Appeal, and the Federal Court of Cassation across real estate disputes, lease evictions, civil liability compensation, and contractual enforcement.',
    legal_specialty: 'القانون المدني',
    legal_specialty_en: 'Civil Law',
    icon_name: 'FileText',
    bullets: [
      'دعاوى المطالبات المالية والتعويضات المدنية.',
      'منازعات العقارات والملكية والإيجار والإخلاء.',
      'دعاوى فسخ العقود وإبطال التصرفات القانونية.',
      'تمثيل قانوني متكامل في كافة مراحل التقاضي.',
    ],
    bullets_en: [
      'Monetary claims and civil damages actions.',
      'Real estate title, lease, and eviction proceedings.',
      'Contract rescission and annulment actions.',
      'Full advocacy from filing through appellate and cassation stages.',
    ],
    faqs: [
      { q: 'هل يتم فحص الأدلة قبل إقامة الدعوى المدنية؟', a: 'نعم، نجري فحصاً أولياً للوثائق والسندات لتقدير قوة الموقف القانوني قبل مباشرة الدعوى.' },
    ],
    faqs_en: [
      { q: 'Do you evaluate supporting evidence prior to filing a civil lawsuit?', a: 'Yes. Every claim undergoes preliminary evidentiary and statutory assessment before formal court filing.' },
    ],
  },
  {
    slug: 'criminal-legal-services',
    title_ar: 'القضايا الجزائية',
    title_en: 'Criminal Defence & Advisory',
    short_description: 'الاستشارات الجزائية ودراسة الملفات التحقيقية ومتابعة الدعاوى أمام جهات التحقيق والمحاكم الجزائية.',
    short_description_en: 'Representation across criminal investigations and trials, white-collar and commercial criminal matters, and cassation appeals.',
    detailed_description: 'يضطلع القسم الجزائي بتمثيل الموكلين وتقديم الدفاع القانوني ودراسة الملفات التحقيقية ومتابعة الإجراءات أمام مراكز الشرطة وقضاة التحقيق ومحاكم الجنح والجنايات وفق الأصول القانونية.',
    detailed_description_en: 'Our Criminal Law practice provides strategic defence and representation before police stations, investigative judges, Misdemeanour Courts, and Felony Courts in strict accordance with the Iraqi Penal Code and Criminal Procedure Law.',
    legal_specialty: 'القانون الجزائي',
    legal_specialty_en: 'Criminal Law',
    icon_name: 'Shield',
    bullets: [
      'حضور التحقيقات ومتابعة الإجراءات أمام قضاة التحقيق.',
      'قضايا الاحتيال وخيانة الأمانة والصكوك بدون رصيد.',
      'الدفاع في دعاوى الجنح والجنايات والجرائم الاقتصادية.',
      'إعداد اللوائح والطعون التمييزية الجزائية.',
    ],
    bullets_en: [
      'Attendance during investigative hearings before Investigative Judges.',
      'Fraud, breach of trust, and dishonoured cheque proceedings.',
      'Defence in misdemeanour, felony, and economic offences.',
      'Drafting criminal defence pleadings and cassation petitions.',
    ],
    faqs: [
      { q: 'كيف تتم المحافظة على سرية الملفات الجزائية؟', a: 'تخضع كافة المرفقات والتفاصيل لسرية مهنية مشددة ولا يُسمح بالاطلاع عليها إلا للمحامي المكلف.' },
    ],
    faqs_en: [
      { q: 'How is confidentiality maintained for criminal case files?', a: 'All case records and attachments are stored in restricted access storage accessible solely to authorized counsel.' },
    ],
  },
  {
    slug: 'corporate-business-services',
    title_ar: 'قضايا الشركات والأعمال التجارية',
    title_en: 'Corporate & Commercial Disputes',
    short_description: 'إدارة النزاعات التجارية، نزاعات الشركاء، حوكمة الشركات، وإدارة المخاطر القانونية والتعاقدية.',
    short_description_en: 'Commercial litigation, shareholder disputes, corporate governance, and operational risk management for businesses.',
    detailed_description: 'شريك قانوني متخصص لحماية مصالح الشركات والمستثمرين في المنازعات التجارية، خلافات الشركاء، إخلال الموردين والمقاولين، وحوكمة مجالس الإدارة والامتثال التجاري.',
    detailed_description_en: 'Dedicated corporate counsel safeguarding enterprises and investors in commercial litigation, partner exits, supply-chain breaches, board governance, and regulatory compliance.',
    legal_specialty: 'قانون الشركات والأعمال',
    legal_specialty_en: 'Corporate & Commercial Law',
    icon_name: 'Briefcase',
    bullets: [
      'تسوية وتمثيل الشركات في النزاعات التجارية ونزاعات الشركاء.',
      'حوكمة الشركات وتنظيم قرارات الهيئات العامة ومجالس الإدارة.',
      'إدارة المخاطر القانونية والتجارية وتحصين الأنشطة التشغيلية.',
      'تمثيل الشركة في المفاوضات والتحكيم والمحاكم المختصة.',
    ],
    bullets_en: [
      'Resolution and litigation of commercial and shareholder disputes.',
      'Corporate governance and general assembly resolution structuring.',
      'Enterprise legal risk management for operational continuity.',
      'Representation in commercial negotiations, arbitration, and courts.',
    ],
    faqs: [
      { q: 'هل تعالجون نزاعات الشركاء وتسوية التخارج؟', a: 'نعم، نتولى صياغة تسويات التخارج أو التمثيل القضائي لحماية حصص الشركاء وأصول الشركة.' },
    ],
    faqs_en: [
      { q: 'Do you handle shareholder disputes and structured exits?', a: 'Yes, we draft buyout and settlement agreements and represent parties in corporate litigation to protect equity interests.' },
    ],
  },
  {
    slug: 'contract-drafting',
    title_ar: 'صياغة العقود والاتفاقيات',
    title_en: 'Contract Drafting & Agreements',
    short_description: 'إعداد وصياغة العقود التجارية والمدنية واتفاقيات الشراكة والتوريد والمقاولات والعمل بدقة محكمة.',
    short_description_en: 'Precision drafting of bilingual commercial, construction, supply, partnership, and employment contracts aligned with Iraqi law.',
    detailed_description: 'نصوغ العقود والاتفاقيات باللغتين العربية والإنجليزية بصياغة قانونية محكمة تحدد الالتزامات والضمانات وآليات تسوية النزاعات وشروط القوة القاهرة بما يمنع الثغرات مستقبلاً.',
    detailed_description_en: 'We draft clear, enforceable Arabic and English commercial and civil agreements establishing precise obligations, performance guarantees, force majeure clauses, and dispute-resolution frameworks.',
    legal_specialty: 'صياغة ومراجعة العقود',
    legal_specialty_en: 'Contract Drafting & Review',
    icon_name: 'FileText',
    bullets: [
      'صياغة عقود التوريد والتوزيع والوكالات التجارية.',
      'إعداد عقود المقاولات والإنشاءات والشراكات الاستثمارية.',
      'صياغة عقود العمل واللوائح الداخلية واتفاقيات السرية.',
      'تضمين بنود التحكيم والاختصاص القضائي والضمانات المالية.',
    ],
    bullets_en: [
      'Drafting supply, distribution, and commercial agency agreements.',
      'Structuring construction, contracting, and joint-venture contracts.',
      'Employment agreements, company bylaws, and non-disclosure agreements.',
      'Arbitration, governing law, and financial security clauses.',
    ],
    faqs: [
      { q: 'هل تصاغ العقود بما يتوافق مع القانون العراقي؟', a: 'نعم، تُصاغ كافة العقود وفق القوانين العراقية النافذة مع مراعاة الخصوصية التجارية الدولية عند اللزوم.' },
    ],
    faqs_en: [
      { q: 'Are drafted agreements harmonized with Iraqi statutory requirements?', a: 'Yes, all contracts are structured under applicable Iraqi legislation while accommodating cross-border commercial practices.' },
    ],
  },
  {
    slug: 'contract-review',
    title_ar: 'مراجعة العقود والمستندات',
    title_en: 'Contract & Document Review',
    short_description: 'تدقيق العقود والاتفاقيات والمذكرات قبل التوقيع لكشف الثغرات القانونية والالتزامات المجحفة.',
    short_description_en: 'Pre-execution legal due diligence of contracts, addenda, and formal undertakings to identify hidden liabilities and drafting gaps.',
    detailed_description: 'نقدم خدمة فحص وتدقيق العقود والملاحق والخطابات الرسمية لتحديد المخاطر التعاقدية والشروط الجزائية، وتقديم مسودة معدّلة تحمي حقوق الموكل قبل الالتزام التوقيعي.',
    detailed_description_en: 'Comprehensive pre-signing legal review of contracts, schedules, and corporate undertakings to assess indemnity exposure, liquidated damages, and termination terms.',
    legal_specialty: 'صياغة ومراجعة العقود',
    legal_specialty_en: 'Contract Drafting & Review',
    icon_name: 'Scale',
    bullets: [
      'تحليل بنود المسؤولية التعاقدية والشرط الجزائي.',
      'كشف الثغرات القانونية والصياغات المبهمة في العقود المقترحة.',
      'اقتراح صياغات بديلة متوازنة لحماية مصالح العميل.',
      'مراجعة اتفاقيات التسوية والكمبيالات والسندات الملحقة.',
    ],
    bullets_en: [
      'Analysis of contractual liability, indemnities, and penalty clauses.',
      'Identification of legal ambiguities and unbalanced counterparty terms.',
      'Redlined alternative drafting to safeguard client interests.',
      'Review of settlement deeds, guarantees, and ancillary instruments.',
    ],
    faqs: [
      { q: 'ما المدة الاعتيادية لمراجعة العقد؟', a: 'تتراوح عادة بين ٢٤ إلى ٧٢ ساعة عمل بحسب حجم العقد، مع توفر مسار عاجل عند الطلب.' },
    ],
    faqs_en: [
      { q: 'What is the typical turnaround for contract review?', a: 'Standard review takes 24 to 72 business hours depending on document complexity, with expedited review available.' },
    ],
  },
  {
    slug: 'labor-cases',
    title_ar: 'القضايا العمالية',
    title_en: 'Labour & Employment Disputes',
    short_description: 'تمثيل العمال وأصحاب العمل أمام محاكم العمل ودوائر الضمان الاجتماعي في نزاعات العمل والأجور.',
    short_description_en: 'Representation of employers and employees before Labour Courts and Social Security directorates under Iraqi Labour Law.',
    detailed_description: 'نقدم الدعم القانوني في النزاعات الناشئة عن قانون العمل العراقي رقم (37) لسنة 2015، بما يشمل قضايا الفصل التعسفي، مستحقات نهاية الخدمة، إصابات العمل، والامتثال لأنظمة الضمان الاجتماعي.',
    detailed_description_en: 'Representation and compliance counsel under Iraqi Labour Law No. 37 of 2015 covering unfair dismissal, unpaid wage claims, workplace injury compensation, and social security inspections.',
    legal_specialty: 'القانون العمالي',
    legal_specialty_en: 'Labour & Employment Law',
    icon_name: 'Users',
    bullets: [
      'دعاوى الفصل التعسفي واستحصال الحقوق العمالية.',
      'تمثيل الشركات في تنظيم عقود العمل والضوابط الداخلية.',
      'متابعة قضايا إصابات العمل والضمان الاجتماعي.',
      'التمثيل أمام محاكم العمل المختصة والهيئات التفتيشية.',
    ],
    bullets_en: [
      'Unfair termination claims and statutory employment entitlements.',
      'Employer advisory on compliant labour contracts and internal policies.',
      'Work injury and Social Security Directorate proceedings.',
      'Advocacy before Labour Courts and Ministry inspection panels.',
    ],
    faqs: [
      { q: 'هل تمثلون الشركات وأصحاب العمل أيضاً؟', a: 'نعم، نمثل الشركات في الامتثال لقانون العمل والدفاع أمام محاكم العمل، كما نمثل الأفراد في مطالباتهم المشروعة.' },
    ],
    faqs_en: [
      { q: 'Do you advise and represent corporate employers as well?', a: 'Yes, we represent corporate employers in compliance and defence, as well as individuals in lawful employment claims.' },
    ],
  },
  {
    slug: 'debt-financial-claims',
    title_ar: 'المطالبات المالية والديون',
    title_en: 'Financial Claims & Debt Recovery',
    short_description: 'استحصال الديون التجارية والشخصية وملاحقة الصكوك والسندات وتنفيذ الأحكام القضائية المالية.',
    short_description_en: 'Structured recovery of commercial receivables, negotiable instruments, legal notices, and execution of financial judgements.',
    detailed_description: 'متابعة ممنهجة لاستحصال الديون التجارية والمستحقات المتعثرة عبر الإنذارات الرسمية، والمحاكم المدنية والتجارية، ودوائر التنفيذ، بما يحفظ التدفق المالي للموكلين.',
    detailed_description_en: 'Systematic debt recovery through formal notary notices, commercial and civil litigation, provisional attachments, and enforcement before Iraqi Execution Directorates.',
    legal_specialty: 'المطالبات المالية والديون',
    legal_specialty_en: 'Financial Claims & Debt Recovery',
    icon_name: 'Landmark',
    bullets: [
      'توجيه الإنذارات القانونية والتسويات الودية الموثقة.',
      'إقامة دعاوى المطالبة بالديون والأوراق التجارية والصكوك.',
      'تنفيذ الأحكام والسندات المالية أمام دوائر التنفيذ.',
      'متابعة إجراءات الحجز الاحتياطي وتحصيل المستحقات.',
    ],
    bullets_en: [
      'Formal legal demand notices and documented amicable settlements.',
      'Commercial debt, cheque, and promissory note litigation.',
      'Enforcement of judgements and financial deeds before Execution Directorates.',
      'Provisional attachment and asset recovery proceedings.',
    ],
    faqs: [
      { q: 'هل تبدؤون بالوسائل الودية قبل التقاضي؟', a: 'نعم، نبدأ بتقييم الضمانات وتوجيه إنذارات رسمية قبل الانتقال إلى التقاضي والحجز التنفيذي عند التعذر.' },
    ],
    faqs_en: [
      { q: 'Do you pursue amicable settlement notices prior to litigation?', a: 'Yes, we evaluate security documentation and issue formal demand notices before commencing court enforcement where appropriate.' },
    ],
  },
  {
    slug: 'administrative-cases',
    title_ar: 'القضايا الإدارية',
    title_en: 'Administrative Law & Public Contracts',
    short_description: 'الطعن بالقرارات الإدارية ومنازعات العقود الحكومية وقضايا الموظفين أمام محاكم القضاء الإداري.',
    short_description_en: 'Judicial review of administrative decisions, public tender disputes, and civil service proceedings before Administrative Courts.',
    detailed_description: 'نتولى تمثيل الموظفين والمواطنين والشركات المتعاقدة مع الدولة في الطعون الإدارية، نزاعات المناقصات والعقود الحكومية، الغرامات التأخيرية، والتراخيص الرسمية.',
    detailed_description_en: 'Representation before the Administrative Courts and State Council in administrative appeals, government contracting and tender disputes, delay penalties, and licensing matters.',
    legal_specialty: 'القانون الإداري',
    legal_specialty_en: 'Administrative Law',
    icon_name: 'Building2',
    bullets: [
      'الطعون في القرارات الإدارية أمام محكمة القضاء الإداري.',
      'دعاوى الموظفين العموميين والعقوبات الانضباطية.',
      'نزاعات العقود الحكومية والمقاولات العامة والغرامات.',
      'التمثيل أمام مجلس الدولة والهيئات الرقابية.',
    ],
    bullets_en: [
      'Appeals against administrative orders before Administrative Courts.',
      'Public employee disciplinary and employment disputes.',
      'Government procurement, public works, and liquidated damages claims.',
      'Representation before the State Council and regulatory bodies.',
    ],
    faqs: [
      { q: 'هل توجد مدد قانونية قصيرة للطعن الإداري؟', a: 'نعم، التظلم والطعن الإداري يخضعان لمدد قانونية دقيقة، لذا ننصح بتحديد درجة الاستعجال عند تقديم الطلب.' },
    ],
    faqs_en: [
      { q: 'Are administrative appeals subject to strict statutory deadlines?', a: 'Yes, administrative grievances and judicial appeals carry short statutory limitation periods; please mark urgency accordingly.' },
    ],
  },
  {
    slug: 'company-registration',
    title_ar: 'تسجيل الشركات والإجراءات القانونية',
    title_en: 'Company Formation & Corporate Registration',
    short_description: 'تأسيس وتسجيل الشركات الوطنية والأجنبية وتعديل عقود التأسيس وإصدار الإجازات والتراخيص التجارية.',
    short_description_en: 'Incorporation of Iraqi companies, registration of foreign branches, corporate amendments, and commercial licensing.',
    detailed_description: 'إنجاز جميع إجراءات تأسيس الشركات، فروع الشركات الأجنبية، المكاتب التمثيلية، وتحديث السجلات لدى دائرة تسجيل الشركات ووزارة التجارة وغرف التجارة واتحاد المقاولين.',
    detailed_description_en: 'End-to-end corporate formation, foreign branch and representative office registration, share transfers, and corporate filings before the Companies Registrar and Ministry of Trade.',
    legal_specialty: 'قانون الشركات والأعمال',
    legal_specialty_en: 'Corporate & Commercial Law',
    icon_name: 'Building2',
    bullets: [
      'تأسيس الشركات المساهمة والمحدودة والتضامنية.',
      'تسجيل فروع ومكاتب الشركات الأجنبية في العراق.',
      'تعديل رأس المال، تغيير المدير المفوض، وبيع الحصص.',
      'متابعة الإجازات القطاعية والتصنيفات التجارية.',
    ],
    bullets_en: [
      'Incorporation of limited liability, joint-stock, and partnership entities.',
      'Registration of foreign company branches and representative offices in Iraq.',
      'Capital increases, appointment of managing directors, and share transfers.',
      'Sectoral regulatory approvals and chamber of commerce classifications.',
    ],
    faqs: [
      { q: 'كم تستغرق إجراءات تسجيل الشركة؟', a: 'تختلف المدة باختلاف نوع الكيان والموافقات القطاعية، ويتم متابعة المعاملة يومياً لتسريع الإنجاز.' },
    ],
    faqs_en: [
      { q: 'How long does company registration take?', a: 'Timelines depend on corporate structure and sectoral clearances; our team actively tracks filings daily until issuance.' },
    ],
  },
  {
    slug: 'government-representation',
    title_ar: 'التمثيل أمام الجهات الحكومية',
    title_en: 'Governmental & Regulatory Representation',
    short_description: 'متابعة معاملات وإجراءات الشركات لدى الدوائر الضريبية والكمركية والتجارية والعمالية وتوثيق شؤون المندوبين.',
    short_description_en: 'Institutional representation before Iraqi tax, customs, trade, and labour authorities, including formal oversight of corporate representatives.',
    detailed_description: 'نتولى تمثيل الشركات ومتابعة مصالحها ومعاملاتها الرسمية أمام الدوائر والوزارات والهيئات الحكومية المختصة، مع تنظيم وتوثيق شؤون المندوبين ومتابعة الحالات الطارئة.',
    detailed_description_en: 'Representing corporate interests before Iraqi ministries and directorates—including tax, customs, trade, and labour departments—while structuring oversight of authorized company representatives and emergency interventions.',
    legal_specialty: 'التمثيل أمام الجهات الحكومية والقضائية',
    legal_specialty_en: 'Governmental & Judicial Representation',
    icon_name: 'Gavel',
    bullets: [
      'متابعة المعاملات لدى الهيئة العامة للضرائب والهيئة العامة للكمارك.',
      'إنجاز المتطلبات لدى وزارة التجارة ووزارة العمل والشؤون الاجتماعية.',
      'تنظيم وتوثيق الأمور المالية والقانونية الخاصة بالمندوبين.',
      'الحضور الفوري لمتابعة الطوارئ الرسمية التي تخص الشركة وممتلكاتها.',
    ],
    bullets_en: [
      'Filings and follow-up before the General Commission for Taxes and Customs Authority.',
      'Regulatory compliance before the Ministries of Trade and Labour & Social Affairs.',
      'Legal structuring and documentation of corporate representatives and delegates.',
      'Immediate representation in urgent administrative or operational incidents.',
    ],
    faqs: [
      { q: 'هل تشمل الخدمة تخليص المعاملات الضريبية والاعتراضات؟', a: 'نعم، تشمل المتابعة القانونية للملفات الضريبية وتقديم الاعتراضات النظامية عند الاقتضاء.' },
    ],
    faqs_en: [
      { q: 'Does this cover tax clearances and statutory tax objections?', a: 'Yes, it covers formal follow-up on corporate tax files and filing statutory objections where legally warranted.' },
    ],
  },
  {
    slug: 'corporate-retainer',
    title_ar: 'المتابعة القانونية الدورية للشركات',
    title_en: 'Ongoing Corporate Legal Retainer',
    short_description: 'شراكة قانونية مستمرة عبر باقات شهرية أو سنوية لتغطية الاستشارات والعقود والامتثال والتمثيل المستمر.',
    short_description_en: 'Continuous monthly or annual corporate counsel covering daily advisory, contract vetting, governance, and regulatory follow-up.',
    detailed_description: 'نوفر للشركات والمؤسسات ذراعاً قانونياً متكاملاً على مدار العام يتولى التدقيق الوقائي اليومي، مراجعة العقود، متابعة الالتزامات الحكومية، ودعم الإدارة في القرارات التشغيلية.',
    detailed_description_en: 'A dedicated year-round external legal department delivering continuous preventive compliance, contract drafting and review, government liaison, and executive legal support.',
    legal_specialty: 'الاستشارات القانونية للشركات',
    legal_specialty_en: 'Corporate Legal Advisory',
    icon_name: 'Shield',
    bullets: [
      'استشارات قانونية يومية غير محدودة لإدارة الشركة.',
      'صياغة ومراجعة العقود والمخاطبات والإنذارات الدورية.',
      'مراجعة الامتثال العمالي والضريبي والتجاري دورياً.',
      'تمثيل الشركة في الحالات الطارئة والنزاعات المستجدة.',
    ],
    bullets_en: [
      'Ongoing executive legal advisory tailored to daily business needs.',
      'Continuous drafting and vetting of commercial contracts and formal notices.',
      'Periodic labour, tax, and corporate compliance audits.',
      'Rapid legal representation in emergent operational disputes.',
    ],
    faqs: [
      { q: 'هل تصمم باقة المتابعة حسب حجم الشركة؟', a: 'نعم، تُصمم بنود الاتفاق الدوري وفق حجم النشاط وعدد المعاملات والفروع.' },
    ],
    faqs_en: [
      { q: 'Are retainer engagements tailored to company size and transaction volume?', a: 'Yes, scope and service tiers are calibrated to operational scale and branch footprint.' },
    ],
  },
  {
    slug: 'other-legal-services',
    title_ar: 'خدمات قانونية أخرى',
    title_en: 'Bespoke & Specialized Legal Services',
    short_description: 'طلبات قانونية خاصة أو مركبة تتطلب دراسة مخصصة من فريق المحامين والمستشارين.',
    short_description_en: 'Specialized or multi-disciplinary legal instructions evaluated directly by our senior legal counsel.',
    detailed_description: 'إذا كان طلبك يجمع بين أكثر من اختصاص أو يندرج ضمن معاملة قانونية خاصة غير مدرجة أعلاه، سيتولى فريقنا مراجعة التفاصيل وتوجيهها للمستشار الأنسب.',
    detailed_description_en: 'For cross-disciplinary or specialized legal instructions not listed above, our team conducts a bespoke assessment and assigns the appropriate lead counsel.',
    legal_specialty: 'الاستشارات القانونية للشركات',
    legal_specialty_en: 'Corporate Legal Advisory',
    icon_name: 'Scale',
    bullets: [
      'تقييم القضايا المركبة متعددة الاختصاصات.',
      'خدمات التوثيق والتصديق والوكالات الخاصة.',
      'متابعة الإجراءات القانونية في المحافظات العراقية.',
    ],
    bullets_en: [
      'Assessment of complex multi-jurisdictional or cross-practice matters.',
      'Notarization, attestation, and specialized power-of-attorney procedures.',
      'Coordination of legal formalities across covered Iraqi governorates.',
    ],
    faqs: [
      { q: 'كيف يُعامل الطلب عند اختيار خدمات أخرى؟', a: 'يتم فرزه خلال ساعات العمل وتوجيهه فوراً إلى القسم القانوني الأقرب لطبيعة الطلب.' },
    ],
    faqs_en: [
      { q: 'How are bespoke instructions routed after submission?', a: 'Submissions are triaged during business hours and routed to the most relevant legal practice group.' },
    ],
  },
];

export const BLOCKED_ATTACHMENT_EXTS = new Set([
  '.exe',
  '.bat',
  '.cmd',
  '.com',
  '.msi',
  '.sh',
  '.bash',
  '.ps1',
  '.js',
  '.mjs',
  '.cjs',
  '.ts',
  '.php',
  '.py',
  '.rb',
  '.pl',
  '.jar',
  '.dll',
  '.scr',
  '.vbs',
  '.vbe',
  '.wsf',
  '.svg',
  '.html',
  '.htm',
  '.hta',
]);

export const ALLOWED_REQUEST_EXTS = new Set(['.pdf', '.doc', '.docx', '.jpg', '.jpeg', '.png']);
export const ALLOWED_TEAM_PHOTO_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp']);
export const MAX_ATTACHMENT_SIZE_BYTES = 10 * 1024 * 1024;
export const MAX_ATTACHMENTS_COUNT = 5;

export function validateAttachmentFilenameAndSize(
  filename: string,
  sizeBytes: number,
  locale: Locale = 'ar'
): { valid: boolean; reason?: string } {
  const lower = filename.trim().toLowerCase();
  const dotIdx = lower.lastIndexOf('.');
  const ext = dotIdx >= 0 ? lower.slice(dotIdx) : '';
  if (!ext || BLOCKED_ATTACHMENT_EXTS.has(ext) || !ALLOWED_REQUEST_EXTS.has(ext)) {
    return {
      valid: false,
      reason:
        locale === 'en'
          ? `File "${filename}" is not permitted. Allowed formats: PDF, DOC, DOCX, JPG, PNG.`
          : `الملف "${filename}" غير مدعوم أو غير مسموح أمنياً. الصيغ المسموحة: PDF, DOC, DOCX, JPG, PNG.`,
    };
  }
  const parts = lower.split('.');
  if (parts.length > 2) {
    for (let i = 1; i < parts.length - 1; i++) {
      if (BLOCKED_ATTACHMENT_EXTS.has(`.${parts[i]}`)) {
        return {
          valid: false,
          reason:
            locale === 'en'
              ? `Filename "${filename}" contains a disallowed embedded extension.`
              : `اسم الملف "${filename}" يحتوي امتداداً غير مسموح.`,
        };
      }
    }
  }
  if (sizeBytes <= 0 || sizeBytes > MAX_ATTACHMENT_SIZE_BYTES) {
    return {
      valid: false,
      reason:
        locale === 'en'
          ? `File "${filename}" exceeds the 10 MB maximum limit.`
          : `حجم الملف "${filename}" يجب ألا يتجاوز 10 ميغابايت.`,
    };
  }
  return { valid: true };
}

export interface ApplicantValidationInput {
  applicantType: ApplicantType;
  companyName?: string;
  companyType?: string;
  authorizedPerson?: string;
  officeName?: string;
  officeTypeActivity?: string;
  entityName?: string;
  entityType?: string;
  fullName?: string;
  phone?: string;
  email?: string;
  governorate?: string;
  locale?: Locale;
}

export function validateApplicantData(
  input: ApplicantValidationInput
): { valid: boolean; error?: string; normalizedDisplayName: string } {
  const isEn = input.locale === 'en';
  const phone = (input.phone || '').trim();
  if (!isValidIraqiOrIntlPhone(phone)) {
    return {
      valid: false,
      error: isEn
        ? 'Please enter a valid phone number (9 to 15 digits).'
        : 'يرجى إدخال رقم هاتف صحيح (9 إلى 15 رقماً).',
      normalizedDisplayName: '',
    };
  }
  const gov = (input.governorate || '').trim();
  if (!gov) {
    return {
      valid: false,
      error: isEn ? 'Please select the governorate.' : 'يرجى تحديد المحافظة.',
      normalizedDisplayName: '',
    };
  }

  if (input.email && input.email.trim()) {
    const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email.trim());
    if (!emailOk) {
      return {
        valid: false,
        error: isEn ? 'Invalid email address format.' : 'صيغة البريد الإلكتروني غير صحيحة.',
        normalizedDisplayName: '',
      };
    }
  }

  if (input.applicantType === 'company') {
    if (!(input.companyName || '').trim() || !(input.companyType || '').trim() || !(input.authorizedPerson || '').trim()) {
      return {
        valid: false,
        error: isEn
          ? 'Please enter the company name, company type, and authorized contact person.'
          : 'يرجى استكمال اسم الشركة ونوعها واسم الشخص المخوّل بالتواصل.',
        normalizedDisplayName: '',
      };
    }
    return {
      valid: true,
      normalizedDisplayName: `${input.companyName!.trim()} (${input.authorizedPerson!.trim()})`,
    };
  }

  if (input.applicantType === 'office') {
    if (!(input.officeName || '').trim() || !(input.officeTypeActivity || '').trim() || !(input.authorizedPerson || '').trim()) {
      return {
        valid: false,
        error: isEn
          ? 'Please enter the office name, business activity, and authorized representative.'
          : 'يرجى استكمال اسم المكتب ونوعه واسم المسؤول المخوّل.',
        normalizedDisplayName: '',
      };
    }
    return {
      valid: true,
      normalizedDisplayName: `${input.officeName!.trim()} (${input.authorizedPerson!.trim()})`,
    };
  }

  if (input.applicantType === 'organization') {
    if (!(input.entityName || '').trim() || !(input.authorizedPerson || '').trim()) {
      return {
        valid: false,
        error: isEn
          ? 'Please enter the entity name and authorized representative.'
          : 'يرجى استكمال اسم الجهة واسم المخوّل بالتواصل.',
        normalizedDisplayName: '',
      };
    }
    return {
      valid: true,
      normalizedDisplayName: `${input.entityName!.trim()} (${input.authorizedPerson!.trim()})`,
    };
  }

  if ((input.fullName || '').trim().length < 3) {
    return {
      valid: false,
      error: isEn ? 'Please enter the applicant’s full name.' : 'يرجى إدخال الاسم الكامل لمقدم الطلب.',
      normalizedDisplayName: '',
    };
  }
  return { valid: true, normalizedDisplayName: input.fullName!.trim() };
}

export function generateBookingReference(date = new Date(), randomSuffix?: string): string {
  const yyyy = date.getUTCFullYear();
  const mm = String(date.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(date.getUTCDate()).padStart(2, '0');
  const suffix = (randomSuffix || Math.random().toString(36).slice(2, 7)).toUpperCase();
  return `LH-${yyyy}${mm}${dd}-${suffix}`;
}

export function canAssignRole(actorRole: UserRole, targetRole: UserRole, targetUsername: string): boolean {
  if (targetRole === 'SUPER_ADMIN') return false;
  if (targetUsername === 'abraz_superadmin') return false;
  if (actorRole === 'SUPER_ADMIN') return true;
  if (actorRole === 'DIRECTOR') {
    return (
      targetRole === 'ADMIN' ||
      targetRole === 'LAWYER' ||
      targetRole === 'ACCOUNTANT' ||
      targetRole === 'EDITOR'
    );
  }
  return false;
}

export function canTransitionWorkflow(
  actorRole: UserRole,
  canPublishDirectly: boolean,
  currentStatus: WorkflowStatus,
  nextStatus: WorkflowStatus
): boolean {
  const isAdmin = actorRole === 'SUPER_ADMIN' || actorRole === 'DIRECTOR' || actorRole === 'ADMIN';
  if (isAdmin) return true;

  if (nextStatus === 'draft' || nextStatus === 'pending_review') {
    return currentStatus === 'draft' || currentStatus === 'pending_review';
  }
  if (nextStatus === 'published' && canPublishDirectly) {
    return currentStatus === 'draft' || currentStatus === 'pending_review' || currentStatus === 'approved';
  }
  return false;
}

export function isValidIraqiOrIntlPhone(phone: string): boolean {
  const digits = phone.replace(/[\s\-()+]/g, '');
  return digits.length >= 9 && digits.length <= 15 && /^\d+$/.test(digits);
}

export function slugifyArabicOrLatin(input: string): string {
  const cleaned = input
    .trim()
    .toLowerCase()
    .replace(/[^\u0621-\u064Aa-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
  return cleaned || `item-${Date.now()}`;
}

/**
 * Deterministic source hash for Arabic CMS/Editorial/Service content.
 * Whenever Arabic source changes vs saved `source_hash`, English translation automatically marks `needs_update`.
 */
export function computeSourceHash(parts: Array<string | string[] | null | undefined>): string {
  const normalized = parts
    .map((p) => (Array.isArray(p) ? p.map((x) => String(x || '').trim()).join('|') : String(p || '').trim()))
    .join('\u0001');
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + ((h2 << 6) + (h2 >> 2));
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

export function normalizeNameToken(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/\.[^.]+$/, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[\u064B-\u0652]/g, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\b(portrait|photo|img|image|headshot|v\d+|[a-f0-9]{6,10})\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface TeamMatchCandidate {
  id: string;
  full_name: string;
  full_name_en?: string;
  slug?: string;
}

export interface PhotoMatchResult {
  status: PhotoMatchStatus;
  suggestedMemberId: string | null;
  suggestedMemberName?: string;
  reasonAr: string;
  reasonEn: string;
}

/**
 * Deterministic Lawyer Portrait Filename Matcher.
 * Never guesses when multiple members match or similarity is partial/ambiguous.
 */
export function matchTeamPhotoFilename(
  filename: string,
  members: TeamMatchCandidate[],
  options?: { isDuplicateHash?: boolean; isValidImageFile?: boolean }
): PhotoMatchResult {
  const lower = filename.trim().toLowerCase();
  const dotIdx = lower.lastIndexOf('.');
  const ext = dotIdx >= 0 ? lower.slice(dotIdx) : '';

  if (options?.isValidImageFile === false || !ALLOWED_TEAM_PHOTO_EXTS.has(ext)) {
    return {
      status: 'invalid_file',
      suggestedMemberId: null,
      reasonAr: 'صيغة الملف غير مدعومة لصور المحامين (يُسمح بـ JPG, JPEG, PNG, WEBP فقط).',
      reasonEn: 'Invalid portrait format (allowed: JPG, JPEG, PNG, WEBP).',
    };
  }

  if (options?.isDuplicateHash) {
    return {
      status: 'duplicate_image',
      suggestedMemberId: null,
      reasonAr: 'هذه الصورة مطابقة لملف تم رفعه مسبقاً في نفس الدفعة أو السجل.',
      reasonEn: 'Duplicate image detected with an identical cryptographic hash.',
    };
  }

  const baseNorm = normalizeNameToken(filename);
  if (!baseNorm) {
    return {
      status: 'no_matching_member',
      suggestedMemberId: null,
      reasonAr: 'اسم الملف لا يحتوي اسماً واضحاً لمطابقته مع أي محامٍ.',
      reasonEn: 'Filename does not contain an identifiable lawyer name.',
    };
  }

  const exactMatches: TeamMatchCandidate[] = [];
  const tokenMatches: TeamMatchCandidate[] = [];

  for (const m of members) {
    const arNorm = normalizeNameToken(m.full_name || '');
    const enNorm = normalizeNameToken(m.full_name_en || '');
    const slugNorm = normalizeNameToken((m.slug || '').replace(/-/g, ' '));

    if ((arNorm && baseNorm === arNorm) || (enNorm && baseNorm === enNorm) || (slugNorm && baseNorm === slugNorm)) {
      exactMatches.push(m);
      continue;
    }

    const enTokens = enNorm ? enNorm.split(' ').filter((t) => t.length > 2) : [];
    const arTokens = arNorm ? arNorm.split(' ').filter((t) => t.length > 1) : [];
    const allEnPresent = enTokens.length >= 2 && enTokens.every((t) => baseNorm.includes(t));
    const allArPresent = arTokens.length >= 2 && arTokens.every((t) => baseNorm.includes(t));

    if (allEnPresent || allArPresent) {
      tokenMatches.push(m);
    }
  }

  if (exactMatches.length === 1) {
    const m = exactMatches[0];
    return {
      status: 'matched',
      suggestedMemberId: m.id,
      suggestedMemberName: m.full_name,
      reasonAr: `مطابقة تامة بالاسم مع ${m.full_name} (${m.full_name_en || ''}) — بانتظار تأكيد المدير.`,
      reasonEn: `Exact filename match for ${m.full_name_en || m.full_name} — awaiting Director confirmation.`,
    };
  }

  if (tokenMatches.length === 1 && exactMatches.length === 0) {
    const m = tokenMatches[0];
    return {
      status: 'pending_confirmation',
      suggestedMemberId: m.id,
      suggestedMemberName: m.full_name,
      reasonAr: `تطابق أجزاء الاسم مع ${m.full_name} — يتطلب مراجعة وتأكيد المدير قبل الربط.`,
      reasonEn: `Name tokens match ${m.full_name_en || m.full_name} — requires Director confirmation before binding.`,
    };
  }

  return {
    status: 'no_matching_member',
    suggestedMemberId: null,
    reasonAr:
      exactMatches.length > 1 || tokenMatches.length > 1
        ? 'تم العثور على أكثر من عضو محتمل — لم يتم التخمين ويجب الاختيار يدوياً.'
        : 'لم يُعثر على عضو مطابق في قاعدة البيانات — يرجى اختيار المحامي يدوياً أو تجاهل الملف.',
    reasonEn:
      exactMatches.length > 1 || tokenMatches.length > 1
        ? 'Multiple candidates matched — automatic guessing blocked; select manually.'
        : 'No matching team member found in the database — select manually or skip.',
  };
}

/**
 * Strips optional /ar or /en route prefix so components stay mounted when switching languages.
 */
export function parseBilingualRoute(pathname: string): {
  locale: Locale | null;
  explicitLocale: boolean;
  routePath: string;
} {
  const clean = pathname || '/';
  if (clean === '/en' || clean.startsWith('/en/')) {
    const rest = clean.slice(3) || '/';
    return { locale: 'en', explicitLocale: true, routePath: rest.startsWith('/') ? rest : `/${rest}` };
  }
  if (clean === '/ar' || clean.startsWith('/ar/')) {
    const rest = clean.slice(3) || '/';
    return { locale: 'ar', explicitLocale: true, routePath: rest.startsWith('/') ? rest : `/${rest}` };
  }
  return { locale: null, explicitLocale: false, routePath: clean };
}

export function buildBilingualPath(routePath: string, locale: Locale): string {
  const { routePath: base } = parseBilingualRoute(routePath);
  const normalizedBase = base === '/' ? '' : base.startsWith('/') ? base : `/${base}`;
  // Never prefix admin / login / team-portal internal URLs unless explicitly needed, keep them accessible cleanly
  if (
    normalizedBase.startsWith('/admin') ||
    normalizedBase.startsWith('/team-portal') ||
    normalizedBase.startsWith('/team-login')
  ) {
    return normalizedBase || '/';
  }
  return `/${locale}${normalizedBase}`;
}

export function getPublicMemberSpecializations(
  member: {
    specialization_pending?: number;
    specializations?: string[];
    specializations_en?: string[];
    en_published?: number;
  },
  locale: Locale
): { isPending: boolean; items: string[]; pendingLabel: string } {
  if (member.specialization_pending === 1) {
    return {
      isPending: true,
      items: [],
      pendingLabel: locale === 'en' ? 'Specialization Pending Management Assignment' : 'التخصص يُحدد لاحقاً من الإدارة',
    };
  }
  const items =
    locale === 'en' && member.specializations_en && member.specializations_en.length > 0
      ? member.specializations_en
      : member.specializations || [];
  return { isPending: false, items, pendingLabel: '' };
}
