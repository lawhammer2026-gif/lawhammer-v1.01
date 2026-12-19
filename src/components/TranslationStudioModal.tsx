import React, { useEffect, useState } from 'react';
import { Check, History, Sparkles, X } from 'lucide-react';
import { TRANSLATION_STATUS_LABELS, type TranslationStatus } from '../lib/domain';

export type StudioEntityType =
  | 'article'
  | 'research'
  | 'report'
  | 'service'
  | 'team'
  | 'achievement'
  | 'case'
  | 'library'
  | 'section';

interface TranslationStudioModalProps {
  entityType: StudioEntityType;
  entityRow: any;
  authToken: string;
  isEn: boolean;
  canApprove: boolean;
  onClose: () => void;
  onSaved: () => Promise<void>;
}

interface FieldDescriptor {
  arKey: string;
  enKey: string;
  labelAr: string;
  labelEn: string;
  multiline?: boolean;
  isArray?: boolean;
}

const STUDIO_FIELDS: Record<StudioEntityType, FieldDescriptor[]> = {
  service: [
    { arKey: 'title_ar', enKey: 'title_en', labelAr: 'اسم الخدمة', labelEn: 'Service Title' },
    { arKey: 'legal_specialty', enKey: 'legal_specialty_en', labelAr: 'التخصص القانوني', labelEn: 'Legal Specialty' },
    { arKey: 'short_description', enKey: 'short_description_en', labelAr: 'الوصف المختصر', labelEn: 'Short Description', multiline: true },
    { arKey: 'detailed_description', enKey: 'detailed_description_en', labelAr: 'الوصف التفصيلي', labelEn: 'Detailed Description', multiline: true },
    { arKey: 'bullet_points', enKey: 'bullet_points_en', labelAr: 'بنود الخدمة (سطر لكل بند)', labelEn: 'Key Deliverables (1 per line)', multiline: true, isArray: true },
    { arKey: 'allowed_lawsuit_types', enKey: 'allowed_lawsuit_types_en', labelAr: 'أنواع الدعاوى المرتبطة', labelEn: 'Lawsuit Types (1 per line)', multiline: true, isArray: true },
    { arKey: 'seo_title', enKey: 'seo_title_en', labelAr: 'عنوان SEO الإنجليزي', labelEn: 'English SEO Title' },
    { arKey: 'seo_description', enKey: 'seo_description_en', labelAr: 'وصف SEO الإنجليزي', labelEn: 'English SEO Description', multiline: true },
  ],
  team: [
    { arKey: 'full_name', enKey: 'full_name_en', labelAr: 'الاسم الكامل بالإنجليزية', labelEn: 'Full Name (English)' },
    { arKey: 'job_title', enKey: 'job_title_en', labelAr: 'المسمى الوظيفي', labelEn: 'Job Title' },
    { arKey: 'qualifications', enKey: 'qualifications_en', labelAr: 'المؤهلات العلمية (سطر لكل مؤهل)', labelEn: 'Qualifications (1 per line)', multiline: true, isArray: true },
    { arKey: 'specializations', enKey: 'specializations_en', labelAr: 'التخصصات (سطر لكل تخصص)', labelEn: 'Specializations (1 per line)', multiline: true, isArray: true },
    { arKey: 'bio', enKey: 'bio_en', labelAr: 'السيرة المهنية', labelEn: 'Professional Bio', multiline: true },
  ],
  section: [
    { arKey: 'title_ar', enKey: 'title_en', labelAr: 'العنوان الرئيسي', labelEn: 'Section Title' },
    { arKey: 'subtitle_ar', enKey: 'subtitle_en', labelAr: 'العنوان الفرعي', labelEn: 'Subtitle' },
    { arKey: 'body_ar', enKey: 'body_en', labelAr: 'النص الوصفي', labelEn: 'Body Copy', multiline: true },
  ],
  article: [
    { arKey: 'title', enKey: 'title_en', labelAr: 'عنوان المقال', labelEn: 'Article Title' },
    { arKey: 'specialty', enKey: 'specialty_en', labelAr: 'التخصص', labelEn: 'Specialty' },
    { arKey: 'author_name', enKey: 'author_name_en', labelAr: 'اسم الكاتب', labelEn: 'Author Name' },
    { arKey: 'summary', enKey: 'summary_en', labelAr: 'الملخص', labelEn: 'Summary', multiline: true },
    { arKey: 'content', enKey: 'content_en', labelAr: 'المحتوى الكامل', labelEn: 'Full Content', multiline: true },
    { arKey: 'keywords', enKey: 'keywords_en', labelAr: 'الكلمات المفتاحية (سطر لكل كلمة)', labelEn: 'Keywords (1 per line)', multiline: true, isArray: true },
  ],
  research: [
    { arKey: 'title', enKey: 'title_en', labelAr: 'عنوان البحث', labelEn: 'Research Title' },
    { arKey: 'specialty', enKey: 'specialty_en', labelAr: 'التخصص', labelEn: 'Specialty' },
    { arKey: 'author_name', enKey: 'author_name_en', labelAr: 'الباحث', labelEn: 'Author' },
    { arKey: 'source_info', enKey: 'source_info_en', labelAr: 'المصدر', labelEn: 'Source / Citation' },
    { arKey: 'abstract', enKey: 'abstract_en', labelAr: 'الملخص العلمي', labelEn: 'Abstract', multiline: true },
    { arKey: 'content', enKey: 'content_en', labelAr: 'النص الكامل', labelEn: 'Full Research Body', multiline: true },
    { arKey: 'keywords', enKey: 'keywords_en', labelAr: 'الكلمات المفتاحية (سطر لكل كلمة)', labelEn: 'Keywords (1 per line)', multiline: true, isArray: true },
  ],
  report: [
    { arKey: 'title', enKey: 'title_en', labelAr: 'عنوان التقرير', labelEn: 'Report Title' },
    { arKey: 'specialty', enKey: 'specialty_en', labelAr: 'التخصص', labelEn: 'Specialty' },
    { arKey: 'author_name', enKey: 'author_name_en', labelAr: 'المعد', labelEn: 'Author' },
    { arKey: 'summary', enKey: 'summary_en', labelAr: 'الملخص', labelEn: 'Summary', multiline: true },
    { arKey: 'content', enKey: 'content_en', labelAr: 'نص التقرير', labelEn: 'Report Body', multiline: true },
  ],
  library: [
    { arKey: 'title', enKey: 'title_en', labelAr: 'عنوان الوثيقة', labelEn: 'Document Title' },
    { arKey: 'document_type', enKey: 'document_type_en', labelAr: 'نوع الوثيقة', labelEn: 'Document Type' },
    { arKey: 'specialty', enKey: 'specialty_en', labelAr: 'التخصص', labelEn: 'Specialty' },
    { arKey: 'source_info', enKey: 'source_info_en', labelAr: 'المصدر الرسمي', labelEn: 'Official Source' },
    { arKey: 'description', enKey: 'description_en', labelAr: 'الوصف', labelEn: 'Description', multiline: true },
    { arKey: 'keywords', enKey: 'keywords_en', labelAr: 'الكلمات المفتاحية (سطر لكل كلمة)', labelEn: 'Keywords (1 per line)', multiline: true, isArray: true },
  ],
  case: [
    { arKey: 'title', enKey: 'title_en', labelAr: 'عنوان القضية', labelEn: 'Case Title' },
    { arKey: 'category', enKey: 'category_en', labelAr: 'التصنيف', labelEn: 'Category' },
    { arKey: 'short_description', enKey: 'short_description_en', labelAr: 'وصف مختصر', labelEn: 'Short Summary', multiline: true },
    { arKey: 'legal_issue', enKey: 'legal_issue_en', labelAr: 'الإشكالية القانونية', labelEn: 'Legal Issue', multiline: true },
    { arKey: 'legal_handling', enKey: 'legal_handling_en', labelAr: 'المعالجة القانونية', labelEn: 'Legal Approach', multiline: true },
    { arKey: 'published_outcome', enKey: 'published_outcome_en', labelAr: 'النتيجة المنشورة', labelEn: 'Published Outcome', multiline: true },
  ],
  achievement: [
    { arKey: 'title', enKey: 'title_en', labelAr: 'عنوان الإنجاز', labelEn: 'Achievement Title' },
    { arKey: 'description', enKey: 'description_en', labelAr: 'الوصف الموثق', labelEn: 'Verified Description', multiline: true },
  ],
};

function toDisplayString(val: unknown, isArray?: boolean): string {
  if (isArray) {
    if (Array.isArray(val)) return val.map((x) => String(x || '').trim()).filter(Boolean).join('\n');
    if (typeof val === 'string') {
      try {
        const parsed = JSON.parse(val);
        if (Array.isArray(parsed)) return parsed.join('\n');
      } catch {
        return val;
      }
    }
    return '';
  }
  return typeof val === 'string' ? val : String(val || '');
}

export const TranslationStudioModal: React.FC<TranslationStudioModalProps> = ({
  entityType,
  entityRow,
  authToken,
  isEn,
  canApprove,
  onClose,
  onSaved,
}) => {
  const descriptors = STUDIO_FIELDS[entityType];
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [preserveManual, setPreserveManual] = useState(true);
  const [status, setStatus] = useState<TranslationStatus>(
    (entityRow.translation_status as TranslationStatus) || 'not_created'
  );
  const [enPublished, setEnPublished] = useState<boolean>(Boolean(entityRow.en_published));
  const [busyAi, setBusyAi] = useState(false);
  const [busySave, setBusySave] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [history, setHistory] = useState<any[]>([]);

  useEffect(() => {
    const initial: Record<string, string> = {};
    for (const d of descriptors) {
      initial[d.enKey] = toDisplayString(entityRow[d.enKey], d.isArray);
    }
    setDraft(initial);
    setStatus((entityRow.translation_status as TranslationStatus) || 'not_created');
    setEnPublished(Boolean(entityRow.en_published));
    setFeedback(null);

    void fetch(`/api/admin/translations/history/${entityType}/${entityRow.id}`, {
      headers: { Authorization: `Bearer ${authToken}` },
    })
      .then((r) => (r.ok ? r.json() : []))
      .then((rows) => setHistory(Array.isArray(rows) ? rows : []))
      .catch(() => setHistory([]));
  }, [entityType, entityRow, authToken, descriptors]);

  const reloadHistory = async () => {
    const res = await fetch(`/api/admin/translations/history/${entityType}/${entityRow.id}`, {
      headers: { Authorization: `Bearer ${authToken}` },
    });
    if (res.ok) setHistory(await res.json());
  };

  const buildFieldsPayload = () => {
    const out: Record<string, any> = {};
    for (const d of descriptors) {
      const raw = draft[d.enKey] || '';
      out[d.enKey] = d.isArray
        ? raw
            .split('\n')
            .map((line) => line.trim())
            .filter(Boolean)
        : raw.trim();
    }
    return out;
  };

  const handleGenerateAi = async () => {
    setBusyAi(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/admin/translations/generate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          entityType,
          entityId: entityRow.id,
          preserveManual,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ kind: 'err', text: data.error || (isEn ? 'AI translation failed.' : 'تعذر توليد الترجمة الذكية.') });
        return;
      }
      const nextDraft: Record<string, string> = {};
      for (const d of descriptors) {
        nextDraft[d.enKey] = toDisplayString(data.translatedFields?.[d.enKey], d.isArray);
      }
      setDraft(nextDraft);
      setStatus('ai_translated');
      setEnPublished(false);
      setFeedback({
        kind: 'ok',
        text: isEn
          ? 'Legal English draft generated via AI (saved as draft — review and approve to publish).'
          : 'تم توليد المسودة القانونية الإنجليزية وحفظها كمسودة (بانتظار المراجعة والاعتماد قبل النشر).',
      });
      await Promise.all([reloadHistory(), onSaved()]);
    } catch {
      setFeedback({
        kind: 'err',
        text: isEn ? 'Connection error during AI translation.' : 'تعذر الاتصال بمحرك الترجمة.',
      });
    } finally {
      setBusyAi(false);
    }
  };

  const handleSaveTranslation = async (publish: boolean) => {
    setBusySave(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/translations/${entityType}/${entityRow.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          translation_status: publish ? 'published' : 'under_review',
          en_published: publish,
          fields: buildFieldsPayload(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ kind: 'err', text: data.error || (isEn ? 'Save failed.' : 'تعذر حفظ الترجمة.') });
        return;
      }
      setStatus(data.translation_status);
      setEnPublished(Boolean(data.en_published));
      setFeedback({
        kind: 'ok',
        text: publish
          ? isEn
            ? 'English edition approved and published on /en/.'
            : 'تم اعتماد ونشر النسخة الإنجليزية على الموقع بنجاح.'
          : isEn
          ? 'English draft saved for legal review (not published).'
          : 'تم حفظ المسودة الإنجليزية للمراجعة القانونية (غير منشورة بعد).',
      });
      await Promise.all([reloadHistory(), onSaved()]);
    } catch {
      setFeedback({ kind: 'err', text: isEn ? 'Network error while saving.' : 'حدث خطأ أثناء الحفظ.' });
    } finally {
      setBusySave(false);
    }
  };

  const statusMeta = TRANSLATION_STATUS_LABELS[status] || TRANSLATION_STATUS_LABELS.not_created;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isEn ? 'Bilingual Legal Translation Studio' : 'استوديو الترجمة القانونية الذكية'}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
    >
      <div className="w-full max-w-5xl max-h-[92dvh] flex flex-col rounded-2xl border border-[#B89A62]/40 bg-[#161920] overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-[#111318] px-6 py-4 border-b border-white/10">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono-num text-[11px] uppercase tracking-wider text-[#B89A62]">
                {entityType}
              </span>
              <span className="rounded bg-[#B89A62]/15 px-2 py-0.5 text-[11px] font-semibold text-[#B89A62]">
                {isEn ? statusMeta.en : statusMeta.ar}
              </span>
              {enPublished ? (
                <span className="rounded bg-emerald-900/50 px-2 py-0.5 text-[11px] text-emerald-300">
                  {isEn ? 'Published on /en/' : 'منشورة في /en/'}
                </span>
              ) : (
                <span className="rounded bg-white/10 px-2 py-0.5 text-[11px] text-[#E8E6E1]/75">
                  {isEn ? 'Unpublished Draft' : 'مسودة غير منشورة'}
                </span>
              )}
            </div>
            <h3 className="font-display text-base font-bold text-[#F7F5F0]">
              {entityRow.title_ar || entityRow.title || entityRow.full_name || entityRow.section_key}
            </h3>
          </div>
          <button
            type="button"
            aria-label={isEn ? 'Close studio' : 'إغلاق'}
            onClick={onClose}
            className="rounded-lg p-2 hover:bg-white/10 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* AI Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-[#14171D] px-6 py-3 border-b border-white/10 text-xs">
          <label className="flex items-center gap-2 text-[#E8E6E1]/85 cursor-pointer">
            <input
              type="checkbox"
              checked={preserveManual}
              onChange={(e) => setPreserveManual(e.target.checked)}
            />
            <span>
              {isEn
                ? 'Preserve accurate manual English edits when regenerating'
                : 'الحفاظ على الصياغات الإنجليزية اليدوية الدقيقة عند إعادة التوليد'}
            </span>
          </label>
          <button
            type="button"
            disabled={busyAi}
            onClick={() => void handleGenerateAi()}
            className="inline-flex items-center gap-2 rounded-lg border border-[#B89A62]/60 bg-[#B89A62]/15 px-4 py-2 font-bold text-[#B89A62] hover:bg-[#B89A62] hover:text-[#111318] transition-colors disabled:opacity-50 cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>
              {busyAi
                ? isEn
                  ? 'Translating via Legal AI...'
                  : 'جاري الترجمة بالقاموس القانوني...'
                : isEn
                ? 'Generate English Translation (AI)'
                : 'توليد مسودة الترجمة القانونية (AI)'}
            </span>
          </button>
        </div>

        {feedback && (
          <div
            className={`mx-6 mt-4 rounded-xl border px-4 py-2.5 text-xs ${
              feedback.kind === 'err'
                ? 'border-red-400/40 bg-red-950/30 text-red-200'
                : 'border-emerald-400/40 bg-emerald-950/30 text-emerald-200'
            }`}
          >
            {feedback.text}
          </div>
        )}

        {entityType === 'team' && entityRow.specialization_pending === 1 && (
          <div className="mx-6 mt-3 rounded-xl border border-amber-400/35 bg-amber-950/30 px-4 py-2.5 text-xs text-amber-200">
            {isEn
              ? 'Note: Specialization is locked to "Pending Management Assignment" (specialization_pending = 1) until cleared in the Team editor.'
              : 'تنبيه: حقل التخصص لهذا العضو مقفل كـ «يُحدد لاحقاً من الإدارة» ولن يُعرض للجمهور حتى إزالة التقييد من تحرير العضو.'}
          </div>
        )}

        {/* Side-by-Side Editor */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {descriptors.map((d) => {
            const arText = toDisplayString(entityRow[d.arKey], d.isArray);
            const isSpecDisabled = entityType === 'team' && d.enKey === 'specializations_en' && entityRow.specialization_pending === 1;
            return (
              <div key={d.enKey} className="grid grid-cols-1 lg:grid-cols-2 gap-4 rounded-xl border border-white/10 bg-[#111318] p-4">
                <div className="space-y-1.5">
                  <label className="block text-[11px] font-semibold text-[#B89A62]">
                    {isEn ? `${d.labelEn} (Arabic Source)` : `${d.labelAr} (النص العربي المعتمد)`}
                  </label>
                  <div
                    dir="rtl"
                    className="rounded-lg border border-white/5 bg-[#161920] p-3 text-xs text-[#E8E6E1]/80 whitespace-pre-line min-h-[42px]"
                  >
                    {arText || (isEn ? '— Empty —' : '— فارغ —')}
                  </div>
                </div>
                <div className="space-y-1.5">
                  <label className="block text-[11px] font-semibold text-[#E8E6E1]">
                    {isEn ? `${d.labelEn} (Legal English)` : `${d.labelAr} (الترجمة الإنجليزية القانونية)`}
                  </label>
                  {d.multiline ? (
                    <textarea
                      dir="ltr"
                      rows={d.arKey === 'content' || d.arKey === 'detailed_description' ? 5 : 3}
                      disabled={isSpecDisabled}
                      value={draft[d.enKey] || ''}
                      onChange={(e) => setDraft({ ...draft, [d.enKey]: e.target.value })}
                      className="w-full rounded-lg border border-white/15 bg-[#161920] p-3 text-xs text-[#F7F5F0] disabled:opacity-45"
                    />
                  ) : (
                    <input
                      dir="ltr"
                      disabled={isSpecDisabled}
                      value={draft[d.enKey] || ''}
                      onChange={(e) => setDraft({ ...draft, [d.enKey]: e.target.value })}
                      className="w-full rounded-lg border border-white/15 bg-[#161920] px-3 py-2 text-xs text-[#F7F5F0] disabled:opacity-45"
                    />
                  )}
                </div>
              </div>
            );
          })}

          {/* Audit History */}
          {history.length > 0 && (
            <div className="rounded-xl border border-white/10 bg-[#111318] p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-bold text-[#B89A62]">
                <History className="h-4 w-4" />
                <span>{isEn ? 'Translation Audit Trail' : 'سجل مراجعات وتعديلات الترجمة'}</span>
              </div>
              <div className="space-y-1.5 max-h-40 overflow-y-auto text-[11px]">
                {history.map((h) => (
                  <div
                    key={h.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded bg-[#161920] px-3 py-2 text-[#E8E6E1]/80"
                  >
                    <span>
                      <strong className="text-[#B89A62]">{h.actor_username}</strong> · {h.mode} ·{' '}
                      {h.previous_status} → {h.new_status}
                      {h.glossary_terms_used > 0 ? ` (${h.glossary_terms_used} glossary terms)` : ''}
                    </span>
                    <span className="font-mono-num text-[#E8E6E1]/55">{String(h.created_at).slice(0, 16)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-[#111318] px-6 py-4 border-t border-white/10">
          <p className="text-[11px] text-[#E8E6E1]/65">
            {isEn
              ? 'AI translations remain unpublished until explicitly reviewed and approved by management.'
              : 'تبقى الترجمة الآلية مسودة غير ظاهرة للعامة حتى مراجعتها واعتماد نشرها يدوياً.'}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-white/15 px-4 py-2 text-xs hover:bg-white/5 cursor-pointer"
            >
              {isEn ? 'Close' : 'إغلاق'}
            </button>
            <button
              type="button"
              disabled={busySave}
              onClick={() => void handleSaveTranslation(false)}
              className="rounded-lg border border-[#B89A62]/50 px-4 py-2 text-xs font-semibold text-[#B89A62] hover:bg-white/5 disabled:opacity-50 cursor-pointer"
            >
              {isEn ? 'Save EN Draft (Under Review)' : 'حفظ مسودة للمراجعة'}
            </button>
            {canApprove && (
              <button
                type="button"
                disabled={busySave}
                onClick={() => void handleSaveTranslation(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#B89A62] px-5 py-2 text-xs font-bold text-[#111318] hover:bg-[#cbb07d] disabled:opacity-50 cursor-pointer"
              >
                <Check className="h-3.5 w-3.5" />
                <span>{isEn ? 'Approve & Publish EN' : 'اعتماد ونشر بالإنجليزية'}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
