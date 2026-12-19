import { GoogleGenAI } from '@google/genai';
import { db } from '../db/database';

export type TranslatableEntityType =
  | 'article'
  | 'research'
  | 'report'
  | 'service'
  | 'team'
  | 'achievement'
  | 'case'
  | 'library'
  | 'section'
  | 'faq';

const TRANSLATION_MODEL = 'gemini-4-hydrogen';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    const err = new Error(
      'مفتاح واجهة الترجمة الذكية (GEMINI_API_KEY) غير مفعّل في إعدادات الخادم حالياً.'
    ) as Error & { status?: number };
    err.status = 503;
    throw err;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

interface EntityFieldSpec {
  schemaProperties: Record<string, any>;
  required: string[];
  extractSource: (row: any) => Record<string, any>;
  extractExistingEn: (row: any) => Record<string, any>;
}

function parseJsonSafe<T>(raw: unknown, fallback: T): T {
  if (Array.isArray(raw)) return raw as unknown as T;
  if (typeof raw !== 'string') return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export const ENTITY_SPECS: Record<TranslatableEntityType, EntityFieldSpec> = {
  article: {
    schemaProperties: {
      title_en: { type: 'string' },
      summary_en: { type: 'string' },
      content_en: { type: 'string' },
      specialty_en: { type: 'string' },
      author_name_en: { type: 'string' },
      keywords_en: { type: 'array', items: { type: 'string' } },
    },
    required: ['title_en', 'summary_en', 'content_en', 'specialty_en'],
    extractSource: (r) => ({
      title: r.title || '',
      summary: r.summary || '',
      content: r.content || '',
      specialty: r.specialty || '',
      author_name: r.author_name || '',
      keywords: parseJsonSafe<string[]>(r.keywords, []),
    }),
    extractExistingEn: (r) => ({
      title_en: r.title_en || '',
      summary_en: r.summary_en || '',
      content_en: r.content_en || '',
      specialty_en: r.specialty_en || '',
      author_name_en: r.author_name_en || '',
      keywords_en: parseJsonSafe<string[]>(r.keywords_en, []),
    }),
  },
  research: {
    schemaProperties: {
      title_en: { type: 'string' },
      abstract_en: { type: 'string' },
      content_en: { type: 'string' },
      specialty_en: { type: 'string' },
      author_name_en: { type: 'string' },
      source_info_en: { type: 'string' },
      keywords_en: { type: 'array', items: { type: 'string' } },
    },
    required: ['title_en', 'abstract_en', 'content_en', 'specialty_en'],
    extractSource: (r) => ({
      title: r.title || '',
      abstract: r.abstract || '',
      content: r.content || '',
      specialty: r.specialty || '',
      author_name: r.author_name || '',
      source_info: r.source_info || '',
      keywords: parseJsonSafe<string[]>(r.keywords, []),
    }),
    extractExistingEn: (r) => ({
      title_en: r.title_en || '',
      abstract_en: r.abstract_en || '',
      content_en: r.content_en || '',
      specialty_en: r.specialty_en || '',
      author_name_en: r.author_name_en || '',
      source_info_en: r.source_info_en || '',
      keywords_en: parseJsonSafe<string[]>(r.keywords_en, []),
    }),
  },
  report: {
    schemaProperties: {
      title_en: { type: 'string' },
      summary_en: { type: 'string' },
      content_en: { type: 'string' },
      specialty_en: { type: 'string' },
      author_name_en: { type: 'string' },
    },
    required: ['title_en', 'summary_en', 'content_en', 'specialty_en'],
    extractSource: (r) => ({
      title: r.title || '',
      summary: r.summary || '',
      content: r.content || '',
      specialty: r.specialty || '',
      author_name: r.author_name || '',
    }),
    extractExistingEn: (r) => ({
      title_en: r.title_en || '',
      summary_en: r.summary_en || '',
      content_en: r.content_en || '',
      specialty_en: r.specialty_en || '',
      author_name_en: r.author_name_en || '',
    }),
  },
  service: {
    schemaProperties: {
      title_en: { type: 'string' },
      short_description_en: { type: 'string' },
      detailed_description_en: { type: 'string' },
      legal_specialty_en: { type: 'string' },
      bullet_points_en: { type: 'array', items: { type: 'string' } },
      allowed_lawsuit_types_en: { type: 'array', items: { type: 'string' } },
      seo_title_en: { type: 'string' },
      seo_description_en: { type: 'string' },
    },
    required: ['title_en', 'short_description_en', 'detailed_description_en', 'legal_specialty_en', 'bullet_points_en'],
    extractSource: (r) => ({
      title_ar: r.title_ar || '',
      short_description: r.short_description || '',
      detailed_description: r.detailed_description || '',
      legal_specialty: r.legal_specialty || '',
      bullet_points: parseJsonSafe<string[]>(r.bullet_points, []),
      allowed_lawsuit_types: parseJsonSafe<string[]>(r.allowed_lawsuit_types, []),
    }),
    extractExistingEn: (r) => ({
      title_en: r.title_en || '',
      short_description_en: r.short_description_en || '',
      detailed_description_en: r.detailed_description_en || '',
      legal_specialty_en: r.legal_specialty_en || '',
      bullet_points_en: parseJsonSafe<string[]>(r.bullet_points_en, []),
      allowed_lawsuit_types_en: parseJsonSafe<string[]>(r.allowed_lawsuit_types_en, []),
      seo_title_en: r.seo_title_en || '',
      seo_description_en: r.seo_description_en || '',
    }),
  },
  team: {
    schemaProperties: {
      full_name_en: { type: 'string' },
      job_title_en: { type: 'string' },
      qualifications_en: { type: 'array', items: { type: 'string' } },
      specializations_en: { type: 'array', items: { type: 'string' } },
      bio_en: { type: 'string' },
    },
    required: ['full_name_en', 'job_title_en', 'bio_en'],
    extractSource: (r) => ({
      full_name: r.full_name || '',
      job_title: r.job_title || '',
      qualifications: parseJsonSafe<string[]>(r.qualifications, []),
      specializations: r.specialization_pending ? [] : parseJsonSafe<string[]>(r.specializations, []),
      bio: r.bio || '',
    }),
    extractExistingEn: (r) => ({
      full_name_en: r.full_name_en || '',
      job_title_en: r.job_title_en || '',
      qualifications_en: parseJsonSafe<string[]>(r.qualifications_en, []),
      specializations_en: parseJsonSafe<string[]>(r.specializations_en, []),
      bio_en: r.bio_en || '',
    }),
  },
  achievement: {
    schemaProperties: {
      title_en: { type: 'string' },
      description_en: { type: 'string' },
    },
    required: ['title_en', 'description_en'],
    extractSource: (r) => ({
      title: r.title || '',
      description: r.description || '',
    }),
    extractExistingEn: (r) => ({
      title_en: r.title_en || '',
      description_en: r.description_en || '',
    }),
  },
  case: {
    schemaProperties: {
      title_en: { type: 'string' },
      category_en: { type: 'string' },
      short_description_en: { type: 'string' },
      legal_issue_en: { type: 'string' },
      legal_handling_en: { type: 'string' },
      published_outcome_en: { type: 'string' },
    },
    required: ['title_en', 'category_en', 'short_description_en', 'legal_issue_en', 'legal_handling_en'],
    extractSource: (r) => ({
      title: r.title || '',
      category: r.category || '',
      short_description: r.short_description || '',
      legal_issue: r.legal_issue || '',
      legal_handling: r.legal_handling || '',
      published_outcome: r.published_outcome || '',
    }),
    extractExistingEn: (r) => ({
      title_en: r.title_en || '',
      category_en: r.category_en || '',
      short_description_en: r.short_description_en || '',
      legal_issue_en: r.legal_issue_en || '',
      legal_handling_en: r.legal_handling_en || '',
      published_outcome_en: r.published_outcome_en || '',
    }),
  },
  library: {
    schemaProperties: {
      title_en: { type: 'string' },
      description_en: { type: 'string' },
      document_type_en: { type: 'string' },
      specialty_en: { type: 'string' },
      source_info_en: { type: 'string' },
      keywords_en: { type: 'array', items: { type: 'string' } },
    },
    required: ['title_en', 'description_en', 'document_type_en', 'specialty_en'],
    extractSource: (r) => ({
      title: r.title || '',
      description: r.description || '',
      document_type: r.document_type || '',
      specialty: r.specialty || '',
      source_info: r.source_info || '',
      keywords: parseJsonSafe<string[]>(r.keywords, []),
    }),
    extractExistingEn: (r) => ({
      title_en: r.title_en || '',
      description_en: r.description_en || '',
      document_type_en: r.document_type_en || '',
      specialty_en: r.specialty_en || '',
      source_info_en: r.source_info_en || '',
      keywords_en: parseJsonSafe<string[]>(r.keywords_en, []),
    }),
  },
  section: {
    schemaProperties: {
      title_en: { type: 'string' },
      subtitle_en: { type: 'string' },
      body_en: { type: 'string' },
    },
    required: ['title_en', 'body_en'],
    extractSource: (r) => ({
      section_key: r.section_key || '',
      title_ar: r.title_ar || '',
      subtitle_ar: r.subtitle_ar || '',
      body_ar: r.body_ar || '',
    }),
    extractExistingEn: (r) => ({
      title_en: r.title_en || '',
      subtitle_en: r.subtitle_en || '',
      body_en: r.body_en || '',
    }),
  },
  faq: {
    schemaProperties: {
      question_en: { type: 'string' },
      answer_en: { type: 'string' },
    },
    required: ['question_en', 'answer_en'],
    extractSource: (r) => ({
      question_ar: r.question_ar || '',
      answer_ar: r.answer_ar || '',
    }),
    extractExistingEn: (r) => ({
      question_en: r.question_en || '',
      answer_en: r.answer_en || '',
    }),
  },
};

export async function generateLegalEnglishTranslation(params: {
  entityType: TranslatableEntityType;
  sourcePayload: Record<string, any>;
  existingEnPayload?: Record<string, any>;
  preserveManual?: boolean;
}): Promise<{
  translatedFields: Record<string, any>;
  modelName: string;
  glossaryTermsUsed: number;
}> {
  const spec = ENTITY_SPECS[params.entityType];
  if (!spec) {
    throw new Error('نوع المحتوى المطلوب ترجمته غير مدعوم.');
  }

  const ai = getGeminiClient();

  const glossaryRows = db
    .prepare(
      'SELECT term_ar, term_en, category, usage_notes FROM legal_glossary WHERE is_active = 1 AND deleted_at IS NULL ORDER BY category ASC'
    )
    .all() as Array<{ term_ar: string; term_en: string; category: string; usage_notes: string }>;

  const glossaryLines = glossaryRows
    .map(
      (g) =>
        `- "${g.term_ar}" => "${g.term_en}" [${g.category}]${g.usage_notes ? ` (Note: ${g.usage_notes})` : ''}`
    )
    .join('\n');

  const systemInstruction = `You are Senior Legal Translator & Institutional Editor for LAW HAMMER (مطرقة القانون للمحاماة والاستشارات القانونية), a Baghdad-based Iraqi law firm serving clients in the Republic of Iraq (excluding the Kurdistan Region).

STRICT TRANSLATION GUARDRAILS:
1. Produce authoritative Professional Legal English suitable for an institutional Iraqi law firm — never literal word-for-word translation.
2. Preserve all person names, company names, statute numbers, article numbers, dates, monetary values, citations, and legal disclaimers verbatim and accurately.
3. NEVER invent facts, academic degrees, professional titles, court rulings, or legal clauses not explicitly present in the Arabic source.
4. Keep Arabic Iraqi statutory structures faithful to Iraqi law (e.g., Republic of Iraq (excluding the Kurdistan Region), Court of First Instance (Bada'a), Federal Court of Cassation, Investigative Judge, Execution Directorate) rather than mapping inaccurately onto US/UK concepts.
5. Strictly apply the approved Firm Legal Terminology Glossary whenever matching Arabic terms appear:
${glossaryLines || '(No active glossary terms configured.)'}
${
  params.preserveManual && params.existingEnPayload
    ? '6. PRESERVE MANUAL MODE ENABLED: Where an existing English field is non-empty and accurate relative to the Arabic source, preserve manual phrasing as much as possible while updating only missing or modified segments.'
    : ''
}`;

  const promptPayload = {
    entityType: params.entityType,
    arabicSource: params.sourcePayload,
    ...(params.preserveManual && params.existingEnPayload
      ? { existingEnglishDraftToPreserveWhereUnchanged: params.existingEnPayload }
      : {}),
  };

  const interaction = await ai.interactions.create({
    model: TRANSLATION_MODEL,
    system_instruction: systemInstruction,
    input: `Translate the following Arabic legal content into Professional Legal English matching the required JSON schema strictly.\n\n${JSON.stringify(
      promptPayload,
      null,
      2
    )}`,
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: spec.schemaProperties,
        required: spec.required,
      },
    },
  });

  const rawText = interaction.output_text?.trim();
  if (!rawText) {
    throw new Error('لم يُرجِع نموذج الترجمة القانونية أي نص صالح.');
  }

  let parsed: Record<string, any>;
  try {
    parsed = JSON.parse(rawText) as Record<string, any>;
  } catch {
    throw new Error('تعذر تحليل استجابة JSON من خدمة الترجمة القانونية.');
  }

  return {
    translatedFields: parsed,
    modelName: TRANSLATION_MODEL,
    glossaryTermsUsed: glossaryRows.length,
  };
}
