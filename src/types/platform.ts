import type {
  ApplicantType,
  BookingStatus,
  GlossaryCategory,
  Locale,
  PhotoMatchStatus,
  TranslationStatus,
  UrgencyLevel,
  UserRole,
  WorkflowStatus,
} from '../lib/domain';

export interface BrandingSettings {
  firmNameAr: string;
  firmNameEn: string;
  logoUrl: string;
  primaryColor: string;
  accentColor: string;
  ivoryColor: string;
  domain: string;
  email: string;
  phone: string;
  address: string;
  addressEn?: string;
  coverageNote: string;
  coverageNoteEn?: string;
  socialLinks: {
    linkedin?: string;
    x?: string;
    facebook?: string;
    instagram?: string;
  };
  abrazCredit: string;
  abrazUrl: string;
}

export interface IntroSettings {
  enabled: boolean;
  durationMs: number;
  titleAr: string;
  titleEn: string;
  taglineAr: string;
  taglineEn?: string;
  logoUrl: string;
}

export interface SiteSection {
  id: string;
  page_slug: string;
  section_key: string;
  title_ar: string;
  title_en?: string;
  subtitle_ar: string;
  subtitle_en?: string;
  body_ar: string;
  body_en?: string;
  media_url: string;
  video_url: string;
  mobile_video_url?: string;
  poster_url: string;
  config_json: Record<string, any>;
  config_json_en?: Record<string, any>;
  display_order: number;
  is_visible: number;
  translation_status?: TranslationStatus;
  en_published?: number;
}

export interface NavItem {
  id: string;
  label_ar: string;
  label_en?: string;
  href: string;
  location: string;
  display_order: number;
  is_visible: number;
}

export interface LegalService {
  id: string;
  slug: string;
  title_ar: string;
  title_en?: string;
  short_description: string;
  short_description_en?: string;
  detailed_description: string;
  detailed_description_en?: string;
  bullet_points: string[];
  bullet_points_en?: string[];
  legal_specialty: string;
  legal_specialty_en?: string;
  cover_image_url?: string | null;
  gallery_urls?: string[];
  icon_name: string;
  faqs: Array<{ q?: string; a?: string; question_ar?: string; answer_ar?: string }>;
  faqs_en?: Array<{ q?: string; a?: string; question_en?: string; answer_en?: string }>;
  allowed_lawsuit_types?: string[];
  allowed_lawsuit_types_en?: string[];
  seo_title?: string;
  seo_title_en?: string;
  seo_description?: string;
  seo_description_en?: string;
  display_order: number;
  view_count: number;
  is_published: number;
  translation_status?: TranslationStatus;
  en_published?: number;
  source_hash?: string;
}

export interface TeamMember {
  id: string;
  profile_id?: string | null;
  slug: string;
  full_name: string;
  full_name_en?: string;
  job_title: string;
  job_title_en?: string;
  is_director: number;
  qualifications: string[];
  qualifications_en?: string[];
  specializations: string[];
  specializations_en?: string[];
  specialization_pending?: number;
  bio: string;
  bio_en?: string;
  achievements_summary: string[];
  achievements_summary_en?: string[];
  photo_url?: string | null;
  photo_approved?: number;
  photo_status?: string;
  pending_photo_url?: string | null;
  social_links: Record<string, string>;
  display_order: number;
  is_published: number;
  translation_status?: TranslationStatus;
  en_published?: number;
  source_hash?: string;
}

export interface Achievement {
  id: string;
  title: string;
  title_en?: string;
  description: string;
  description_en?: string;
  achievement_date?: string;
  category: string;
  image_url?: string | null;
  document_url?: string | null;
  display_order: number;
  is_published: number;
  translation_status?: TranslationStatus;
  en_published?: number;
  source_hash?: string;
}

export interface LegalCase {
  id: string;
  slug: string;
  title: string;
  title_en?: string;
  category: string;
  category_en?: string;
  short_description: string;
  short_description_en?: string;
  legal_issue: string;
  legal_issue_en?: string;
  legal_handling: string;
  legal_handling_en?: string;
  published_outcome?: string;
  published_outcome_en?: string;
  attachments: string[];
  case_date?: string;
  is_anonymized_verified: number;
  is_published: number;
  translation_status?: TranslationStatus;
  en_published?: number;
  source_hash?: string;
}

export interface EditorialItem {
  id: string;
  slug: string;
  title: string;
  title_en?: string;
  summary?: string;
  summary_en?: string;
  abstract?: string;
  abstract_en?: string;
  content: string;
  content_en?: string;
  specialty: string;
  specialty_en?: string;
  author_id?: string | null;
  author_name: string;
  author_name_en?: string;
  cover_image_url?: string | null;
  pdf_url?: string | null;
  source_info?: string;
  source_info_en?: string;
  report_date?: string;
  keywords?: string[];
  keywords_en?: string[];
  workflow_status: WorkflowStatus;
  review_notes?: string;
  published_at?: string;
  created_at: string;
  kind?: 'article' | 'research' | 'report';
  translation_status?: TranslationStatus;
  en_published?: number;
  source_hash?: string;
}

export interface LibraryCategory {
  id: string;
  slug: string;
  name_ar: string;
  name_en?: string;
  description_ar?: string;
  description_en?: string;
  display_order: number;
}

export interface LibraryItem {
  id: string;
  category_id: string | null;
  category_name?: string;
  category_name_en?: string;
  category_slug?: string;
  slug: string;
  title: string;
  title_en?: string;
  description: string;
  description_en?: string;
  document_type: string;
  document_type_en?: string;
  specialty: string;
  specialty_en?: string;
  source_info: string;
  source_info_en?: string;
  published_year?: string;
  published_date?: string;
  file_url?: string | null;
  allow_download: number;
  keywords: string[];
  keywords_en?: string[];
  view_count: number;
  download_count: number;
  translation_status?: TranslationStatus;
  en_published?: number;
  source_hash?: string;
}

export interface GlossaryEntry {
  id: string;
  term_ar: string;
  term_en: string;
  explanation_ar: string;
  explanation_en: string;
  category: GlossaryCategory;
  usage_notes: string;
  is_active: number;
  created_at: string;
  updated_at: string;
}

export interface TeamPhotoMatchItem {
  uploadId: string;
  originalFilename: string;
  mimeType: string;
  sizeBytes: number;
  sha256Hash: string;
  previewUrl: string;
  matchStatus: PhotoMatchStatus;
  suggestedMemberId: string | null;
  suggestedMemberName?: string;
  confirmedMemberId?: string | null;
  reasonAr: string;
  reasonEn: string;
}

export interface SiteDataPayload {
  locale?: Locale;
  settings: {
    branding?: BrandingSettings;
    seo?: {
      defaultTitle?: string;
      defaultTitleEn?: string;
      defaultDescription?: string;
      defaultDescriptionEn?: string;
      keywords?: string;
    };
    intro?: IntroSettings;
  };
  sections: SiteSection[];
  navigation: NavItem[];
  services: LegalService[];
  team: TeamMember[];
  achievements: Achievement[];
  cases: LegalCase[];
  articles: EditorialItem[];
  research: EditorialItem[];
  reports: EditorialItem[];
  libraryCategories: LibraryCategory[];
  libraryItems: LibraryItem[];
  customPages: Array<{ id: string; slug: string; title_ar: string; subtitle_ar?: string; content_json: any }>;
  faqs: Array<{
    id: string;
    service_id?: string;
    question_ar: string;
    question_en?: string;
    answer_ar: string;
    answer_en?: string;
    en_published?: number;
  }>;
}

export interface AuthUser {
  id: string;
  username: string;
  fullName: string;
  role: UserRole;
  canPublishDirectly: boolean;
  mustChangePassword?: boolean;
  mfaEnabled: boolean;
}

export interface FollowUpLogEntry {
  id: string;
  actionText: string;
  createdBy: string;
  createdAt: string;
}

export interface AdminBooking {
  id: string;
  reference_code: string;
  service_id?: string;
  service_slug?: string;
  service_title: string;
  applicant_type: ApplicantType;
  applicant_details?: Record<string, any>;
  full_name: string;
  phone: string;
  email?: string;
  legal_specialty: string;
  lawsuit_type?: string;
  issue_details?: Record<string, any>;
  case_details?: Record<string, any>;
  urgency_level: UrgencyLevel;
  urgent_deadline?: string;
  summary: string;
  preferred_contact_method: string;
  preferred_date?: string;
  preferred_time?: string;
  scheduled_review_at?: string;
  status: BookingStatus;
  assigned_lawyer_id?: string | null;
  internal_notes?: string;
  follow_up_logs?: FollowUpLogEntry[];
  status_history: Array<{ status: string; changedAt: string; changedBy?: string; note?: string }>;
  attachments: Array<{ id: string; original_name: string; mime_type: string; size_bytes: number; downloadUrl: string }>;
  created_at: string;
}
