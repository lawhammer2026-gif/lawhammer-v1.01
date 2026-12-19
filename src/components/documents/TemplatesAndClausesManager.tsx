import React, { useEffect, useState } from 'react';
import {
  CloudUpload,
  FileCode2,
  History,
  Image as ImageIcon,
  ListChecks,
  Plus,
  Save,
  Scale,
  X,
} from 'lucide-react';
import {
  CLAUSE_CATEGORIES,
  DOCUMENT_CATEGORY_META,
  OFFICIAL_LETTERHEAD_PATH,
  canManageDocumentsSettings,
  canManageTemplatesAndClauses,
  type DocumentCategory,
} from '../../lib/documents';
import type { UserRole } from '../../lib/domain';
import { RichTextEditor } from './RichTextEditor';

interface TemplatesAndClausesManagerProps {
  authToken: string;
  userRole: UserRole;
  isEn: boolean;
  templates: any[];
  clauses: any[];
  lookups: any[];
  onRefresh: () => Promise<void>;
  onNotify: (msg: string) => void;
}

export const TemplatesAndClausesManager: React.FC<TemplatesAndClausesManagerProps> = ({
  authToken,
  userRole,
  isEn,
  templates,
  clauses,
  lookups,
  onRefresh,
  onNotify,
}) => {
  const canEditTemplates = canManageTemplatesAndClauses(userRole);
  const canEditClauses = ['SUPER_ADMIN', 'DIRECTOR', 'ADMIN', 'LAWYER', 'EDITOR'].includes(userRole);
  const canEditLookups = ['SUPER_ADMIN', 'DIRECTOR', 'ADMIN'].includes(userRole);
  const canManageSettings = canManageDocumentsSettings(userRole);
  const headers = { Authorization: `Bearer ${authToken}`, 'Content-Type': 'application/json' };

  const [section, setSection] = useState<'templates' | 'clauses' | 'lookups' | 'letterhead'>('templates');
  const [err, setErr] = useState('');

  // Template form
  const [editingTplId, setEditingTplId] = useState<string | null>(null);
  const [tplForm, setTplForm] = useState({
    category: 'correspondence' as DocumentCategory,
    subtype: '',
    title_ar: '',
    title_en: '',
    language: 'bilingual' as 'ar' | 'en' | 'bilingual',
    orientation: 'portrait' as 'portrait' | 'landscape',
    use_letterhead: true,
    body_template_ar: '',
    body_template_en: '',
    required_fields_csv: 'client_name, document_date',
    topMm: 56,
    bottomMm: 43,
    leftMm: 16,
    rightMm: 16,
    change_note: '',
  });
  const [tplVersions, setTplVersions] = useState<{ title: string; items: any[] } | null>(null);

  // Clause form
  const [editingClauseId, setEditingClauseId] = useState<string | null>(null);
  const [clauseForm, setClauseForm] = useState({
    category_key: CLAUSE_CATEGORIES[0].key,
    title_ar: '',
    title_en: '',
    body_ar: '',
    body_en: '',
    is_default_selected: false,
    is_active: true,
    display_order: 10,
    change_note: '',
  });

  // Lookup form
  const [lookupForm, setLookupForm] = useState({
    lookup_group: 'receipt_reason' as 'receipt_reason' | 'expense_type',
    label_ar: '',
    label_en: '',
    fund_bucket: 'firm_fee' as 'firm_fee' | 'client_trust_fund',
  });

  // Letterhead info
  const [letterheadInfo, setLetterheadInfo] = useState<any | null>(null);
  const [syncing, setSyncing] = useState(false);

  const loadLetterheadInfo = async () => {
    const res = await fetch('/api/admin/documents/letterhead', {
      headers: { Authorization: `Bearer ${authToken}` },
    });
    if (res.ok) setLetterheadInfo(await res.json());
  };

  useEffect(() => {
    if (section === 'letterhead') {
      void loadLetterheadInfo();
    }
  }, [section]);

  const resetTplForm = () => {
    setEditingTplId(null);
    setTplForm({
      category: 'correspondence',
      subtype: '',
      title_ar: '',
      title_en: '',
      language: 'bilingual',
      orientation: 'portrait',
      use_letterhead: true,
      body_template_ar: '',
      body_template_en: '',
      required_fields_csv: 'client_name, document_date',
      topMm: 56,
      bottomMm: 43,
      leftMm: 16,
      rightMm: 16,
      change_note: '',
    });
  };

  const startEditTemplate = (t: any) => {
    setEditingTplId(t.id);
    const m = t.margins_json || {};
    setTplForm({
      category: t.category,
      subtype: t.subtype || '',
      title_ar: t.title_ar || '',
      title_en: t.title_en || '',
      language: t.language || 'bilingual',
      orientation: t.orientation || 'portrait',
      use_letterhead: t.use_letterhead !== 0,
      body_template_ar: t.body_template_ar || '',
      body_template_en: t.body_template_en || '',
      required_fields_csv: Array.isArray(t.required_fields) ? t.required_fields.join(', ') : '',
      topMm: Number(m.topMm) || 56,
      bottomMm: Number(m.bottomMm) || 43,
      leftMm: Number(m.leftMm) || 16,
      rightMm: Number(m.rightMm) || 16,
      change_note: '',
    });
  };

  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    const required_fields = tplForm.required_fields_csv
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const payload = {
      category: tplForm.category,
      subtype: tplForm.subtype,
      title_ar: tplForm.title_ar,
      title_en: tplForm.title_en,
      language: tplForm.language,
      orientation: tplForm.orientation,
      use_letterhead: tplForm.use_letterhead,
      body_template_ar: tplForm.body_template_ar,
      body_template_en: tplForm.body_template_en,
      required_fields,
      margins_json: {
        topMm: Number(tplForm.topMm) || 56,
        bottomMm: Number(tplForm.bottomMm) || 43,
        leftMm: Number(tplForm.leftMm) || 16,
        rightMm: Number(tplForm.rightMm) || 16,
      },
      change_note: tplForm.change_note || (isEn ? 'Updated template' : 'تحديث القالب'),
    };
    const res = await fetch(
      editingTplId ? `/api/admin/documents/templates/${editingTplId}` : '/api/admin/documents/templates',
      {
        method: editingTplId ? 'PUT' : 'POST',
        headers,
        body: JSON.stringify(payload),
      }
    );
    const data = await res.json();
    if (!res.ok) {
      setErr(data.error || 'Failed to save template.');
      return;
    }
    onNotify(
      editingTplId
        ? isEn
          ? `Template updated (v${data.current_version}).`
          : `تم تحديث القالب وحفظ الإصدار رقم ${data.current_version}.`
        : isEn
        ? 'New template created.'
        : 'تم إنشاء القالب الرسمي بنجاح.'
    );
    resetTplForm();
    await onRefresh();
  };

  const handleToggleTemplateActive = async (t: any) => {
    const res = await fetch(`/api/admin/documents/templates/${t.id}`, {
      method: 'PUT',
      headers,
      body: JSON.stringify({
        is_active: t.is_active === 1 ? false : true,
        change_note: t.is_active === 1 ? 'Deactivated template' : 'Reactivated template',
      }),
    });
    if (res.ok) {
      onNotify(isEn ? 'Template status updated.' : 'تم تحديث حالة تفعيل القالب.');
      await onRefresh();
    }
  };

  const viewTemplateVersions = async (t: any) => {
    const res = await fetch(`/api/admin/documents/templates/${t.id}/versions`, {
      headers: { Authorization: `Bearer ${authToken}` },
    });
    if (res.ok) {
      setTplVersions({
        title: isEn && t.title_en ? t.title_en : t.title_ar,
        items: await res.json(),
      });
    }
  };

  const resetClauseForm = () => {
    setEditingClauseId(null);
    setClauseForm({
      category_key: CLAUSE_CATEGORIES[0].key,
      title_ar: '',
      title_en: '',
      body_ar: '',
      body_en: '',
      is_default_selected: false,
      is_active: true,
      display_order: 10,
      change_note: '',
    });
  };

  const handleSaveClause = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    const res = await fetch(
      editingClauseId ? `/api/admin/documents/clauses/${editingClauseId}` : '/api/admin/documents/clauses',
      {
        method: editingClauseId ? 'PUT' : 'POST',
        headers,
        body: JSON.stringify(clauseForm),
      }
    );
    const data = await res.json();
    if (!res.ok) {
      setErr(data.error || 'Failed to save clause.');
      return;
    }
    onNotify(
      editingClauseId
        ? isEn
          ? 'Clause updated as new version. Existing contracts remain unchanged.'
          : 'تم تحديث الشرط كإصدار جديد دون المساس بالعقود السابقة المحفوظة.'
        : isEn
        ? 'Contract clause added to library.'
        : 'تمت إضافة البند الجديد إلى مكتبة شروط العقود.'
    );
    resetClauseForm();
    await onRefresh();
  };

  const handleToggleClause = async (c: any, field: 'is_active' | 'is_default_selected') => {
    const res = await fetch(`/api/admin/documents/clauses/${c.id}`, {
      method: 'PUT',
      headers,
      body: JSON.stringify({ [field]: c[field] === 1 ? false : true }),
    });
    if (res.ok) await onRefresh();
  };

  const handleCreateLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    const res = await fetch('/api/admin/documents/lookups', {
      method: 'POST',
      headers,
      body: JSON.stringify(lookupForm),
    });
    const data = await res.json();
    if (!res.ok) {
      setErr(data.error || 'Failed to add lookup item.');
      return;
    }
    onNotify(isEn ? 'Lookup item added.' : 'تمت إضافة البند بنجاح.');
    setLookupForm({ ...lookupForm, label_ar: '', label_en: '' });
    await onRefresh();
  };

  const handleToggleLookup = async (l: any) => {
    const res = await fetch(`/api/admin/documents/lookups/${l.id}`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ is_active: l.is_active === 1 ? false : true }),
    });
    if (res.ok) await onRefresh();
  };

  const handleSyncLetterhead = async () => {
    setSyncing(true);
    setErr('');
    try {
      const res = await fetch('/api/admin/documents/letterhead/sync-supabase', {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const data = await res.json();
      if (data.synced) {
        onNotify(isEn ? 'Letterhead synced to Supabase Storage.' : 'تمت مزامنة الكليشة الرسمية مع Supabase Storage بنجاح.');
      } else {
        onNotify(data.reason || (isEn ? 'Supabase Storage is not configured yet.' : 'لم تتم المزامنة: يرجى تهيئة مفاتيح Supabase Storage.'));
      }
      await loadLetterheadInfo();
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'templates', icon: FileCode2, ar: 'قوالب المستندات الرسمية', en: 'Document Templates' },
          { id: 'clauses', icon: Scale, ar: 'مكتبة شروط العقود (17 فئة)', en: 'Contract Clauses (17 Categories)' },
          { id: 'lookups', icon: ListChecks, ar: 'أسباب القبض وأنواع المصروفات', en: 'Receipt Reasons & Expense Types' },
          { id: 'letterhead', icon: ImageIcon, ar: 'الكليشة الرسمية A4 والمزامنة', en: 'Official A4 Letterhead' },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = section === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSection(tab.id as any)}
              className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold cursor-pointer ${
                active
                  ? 'border-[#B89A62] bg-[#B89A62] text-[#111318] font-bold'
                  : 'border-white/10 bg-[#161920] text-[#E8E6E1] hover:border-[#B89A62]/40'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{isEn ? tab.en : tab.ar}</span>
            </button>
          );
        })}
      </div>

      {err && (
        <div role="alert" className="rounded-xl border border-red-400/40 bg-red-950/50 px-4 py-2.5 text-xs text-red-200">
          {err}
        </div>
      )}

      {/* TEMPLATES */}
      {section === 'templates' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          {canEditTemplates && (
            <form onSubmit={handleSaveTemplate} className="xl:col-span-6 rounded-2xl border border-white/10 bg-[#161920] p-5 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-sm text-[#B89A62]">
                  {editingTplId
                    ? isEn ? 'Edit Template (Creates New Version)' : 'تعديل القالب (يُحفظ كإصدار جديد)'
                    : isEn ? 'Create Document Template' : 'إنشاء قالب مستند رسمي جديد'}
                </h3>
                {editingTplId && (
                  <button type="button" onClick={resetTplForm} className="text-[#E8E6E1]/70 hover:text-white cursor-pointer">
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[#E8E6E1]/80 mb-1">{isEn ? 'Document Category' : 'فئة المستند'}</label>
                  <select
                    value={tplForm.category}
                    disabled={Boolean(editingTplId)}
                    onChange={(e) => setTplForm({ ...tplForm, category: e.target.value as DocumentCategory })}
                    className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white disabled:opacity-60"
                  >
                    {Object.entries(DOCUMENT_CATEGORY_META).map(([k, m]) => (
                      <option key={k} value={k}>
                        {isEn ? m.en : m.ar}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[#E8E6E1]/80 mb-1">{isEn ? 'Orientation' : 'اتجاه الورقة'}</label>
                  <select
                    value={tplForm.orientation}
                    onChange={(e) => setTplForm({ ...tplForm, orientation: e.target.value as 'portrait' | 'landscape' })}
                    className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white"
                  >
                    <option value="portrait">{isEn ? 'A4 Portrait' : 'A4 عمودي'}</option>
                    <option value="landscape">{isEn ? 'A4 Landscape' : 'A4 أفقي'}</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[#E8E6E1]/80 mb-1">{isEn ? 'Title (Arabic) *' : 'عنوان القالب (عربي) *'}</label>
                  <input
                    required
                    type="text"
                    value={tplForm.title_ar}
                    onChange={(e) => setTplForm({ ...tplForm, title_ar: e.target.value })}
                    className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block text-[#E8E6E1]/80 mb-1">{isEn ? 'Title (English)' : 'عنوان القالب (إنجليزي)'}</label>
                  <input
                    dir="ltr"
                    type="text"
                    value={tplForm.title_en}
                    onChange={(e) => setTplForm({ ...tplForm, title_en: e.target.value })}
                    className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block text-[#E8E6E1]/80 mb-1">{isEn ? 'Required Fields (CSV)' : 'الحقول المطلوبة (مفصولة بفاصلة)'}</label>
                  <input
                    dir="ltr"
                    type="text"
                    value={tplForm.required_fields_csv}
                    onChange={(e) => setTplForm({ ...tplForm, required_fields_csv: e.target.value })}
                    className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white font-mono"
                  />
                </div>
                <label className="flex items-center gap-2 pt-5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={tplForm.use_letterhead}
                    onChange={(e) => setTplForm({ ...tplForm, use_letterhead: e.target.checked })}
                    className="accent-[#B89A62]"
                  />
                  <span>{isEn ? 'Use Official Letterhead by Default' : 'إظهار الكليشة الرسمية افتراضياً'}</span>
                </label>
              </div>

              <div className="grid grid-cols-4 gap-2">
                {(['topMm', 'bottomMm', 'leftMm', 'rightMm'] as const).map((k) => (
                  <div key={k}>
                    <label className="block text-[10px] text-[#E8E6E1]/70 mb-0.5">{k}</label>
                    <input
                      type="number"
                      min="0"
                      max="100"
                      value={tplForm[k]}
                      onChange={(e) => setTplForm({ ...tplForm, [k]: Number(e.target.value) })}
                      className="w-full rounded border border-white/15 bg-[#111318] px-2 py-1 text-white font-mono"
                    />
                  </div>
                ))}
              </div>

              <div>
                <label className="block text-[#E8E6E1]/80 mb-1">{isEn ? 'Arabic Template Body (HTML / Variables)' : 'نص القالب العربي (مع المتغيرات الديناميكية)'}</label>
                <RichTextEditor
                  value={tplForm.body_template_ar}
                  onChange={(val) => setTplForm({ ...tplForm, body_template_ar: val })}
                  language="ar"
                  minHeightClass="min-h-[150px]"
                />
              </div>

              <div>
                <label className="block text-[#E8E6E1]/80 mb-1">{isEn ? 'English Template Body' : 'نص القالب الإنجليزي'}</label>
                <RichTextEditor
                  value={tplForm.body_template_en}
                  onChange={(val) => setTplForm({ ...tplForm, body_template_en: val })}
                  language="en"
                  minHeightClass="min-h-[120px]"
                />
              </div>

              {editingTplId && (
                <input
                  type="text"
                  placeholder={isEn ? 'Version change note...' : 'سبب التعديل / ملاحظة الإصدار...'}
                  value={tplForm.change_note}
                  onChange={(e) => setTplForm({ ...tplForm, change_note: e.target.value })}
                  className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white"
                />
              )}

              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#B89A62] py-2.5 text-xs font-bold text-[#111318] hover:bg-[#cbb07d] cursor-pointer"
              >
                <Save className="h-4 w-4" />
                <span>{editingTplId ? (isEn ? 'Save New Version' : 'حفظ إصدار جديد للقالب') : isEn ? 'Create Template' : 'إنشاء القالب'}</span>
              </button>
            </form>
          )}

          <div className={`${canEditTemplates ? 'xl:col-span-6' : 'xl:col-span-12'} space-y-2.5`}>
            {templates.map((t) => (
              <div key={t.id} className="rounded-xl border border-white/10 bg-[#161920] p-4 text-xs space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-bold text-white">{isEn && t.title_en ? t.title_en : t.title_ar}</p>
                    <p className="text-[#E8E6E1]/70">
                      <span dir="ltr" className="font-mono text-[#B89A62]">{t.template_code}</span> ·{' '}
                      {isEn ? DOCUMENT_CATEGORY_META[t.category as DocumentCategory]?.en : DOCUMENT_CATEGORY_META[t.category as DocumentCategory]?.ar} · v{t.current_version}
                    </p>
                  </div>
                  <span className={`rounded px-2 py-0.5 text-[10px] font-bold ${t.is_active === 1 ? 'bg-emerald-900/50 text-emerald-300' : 'bg-white/10 text-[#E8E6E1]/60'}`}>
                    {t.is_active === 1 ? (isEn ? 'Active' : 'مفعل') : isEn ? 'Inactive' : 'معطل'}
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {canEditTemplates && (
                    <>
                      <button
                        type="button"
                        onClick={() => startEditTemplate(t)}
                        className="rounded-lg border border-[#B89A62]/40 px-2.5 py-1 text-[11px] font-semibold text-[#B89A62] cursor-pointer"
                      >
                        {isEn ? 'Edit' : 'تعديل'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleToggleTemplateActive(t)}
                        className="rounded-lg border border-white/15 px-2.5 py-1 text-[11px] text-[#E8E6E1] cursor-pointer"
                      >
                        {t.is_active === 1 ? (isEn ? 'Disable' : 'تعطيل') : isEn ? 'Enable' : 'تفعيل'}
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => void viewTemplateVersions(t)}
                    className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-2.5 py-1 text-[11px] text-[#E8E6E1] cursor-pointer"
                  >
                    <History className="h-3 w-3" />
                    <span>{isEn ? 'Version History' : 'سجل الإصدارات'}</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Version History Drawer */}
      {tplVersions && (
        <div className="rounded-xl border border-[#B89A62]/40 bg-[#161920] p-4 space-y-2 text-xs">
          <div className="flex items-center justify-between">
            <h4 className="font-bold text-[#B89A62]">
              {isEn ? `Versions — ${tplVersions.title}` : `سجل إصدارات القالب — ${tplVersions.title}`}
            </h4>
            <button type="button" onClick={() => setTplVersions(null)} className="text-[#E8E6E1]/70 cursor-pointer">
              <X className="h-4 w-4" />
            </button>
          </div>
          {tplVersions.items.map((v) => (
            <div key={v.id} className="rounded-lg border border-white/10 bg-[#111318] p-2.5 flex justify-between gap-3">
              <span><strong>v{v.version_number}</strong> — {v.change_note}</span>
              <span dir="ltr" className="font-mono text-[#E8E6E1]/60">{String(v.created_at).slice(0, 16).replace('T', ' ')}</span>
            </div>
          ))}
        </div>
      )}

      {/* CONTRACT CLAUSES LIBRARY (17 CATEGORIES) */}
      {section === 'clauses' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          {canEditClauses && (
            <form onSubmit={handleSaveClause} className="xl:col-span-5 rounded-2xl border border-white/10 bg-[#161920] p-5 space-y-3 text-xs h-fit">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-sm text-[#B89A62]">
                  {editingClauseId
                    ? isEn ? 'Edit Library Clause (New Version)' : 'تعديل البند (إصدار جديد)'
                    : isEn ? 'Add Contract Clause' : 'إضافة شرط إلى مكتبة العقود'}
                </h3>
                {editingClauseId && (
                  <button type="button" onClick={resetClauseForm} className="text-[#E8E6E1]/70 cursor-pointer">
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
              <p className="text-[11px] text-[#E8E6E1]/70">
                {isEn
                  ? 'Safety guarantee: Editing a clause in this library NEVER modifies clauses already snapshotted inside historical contracts.'
                  : 'ضمان تعاقدي: تعديل أي شرط هنا ينشئ إصداراً جديداً ولا يغيّر العقود السابقة أبداً.'}
              </p>

              <select
                value={clauseForm.category_key}
                onChange={(e) => setClauseForm({ ...clauseForm, category_key: e.target.value })}
                className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white"
              >
                {CLAUSE_CATEGORIES.map((cat) => (
                  <option key={cat.key} value={cat.key}>
                    {isEn ? cat.en : cat.ar}
                  </option>
                ))}
              </select>
              <input
                required
                placeholder={isEn ? 'Clause Title (Arabic) *' : 'عنوان الشرط (عربي) *'}
                value={clauseForm.title_ar}
                onChange={(e) => setClauseForm({ ...clauseForm, title_ar: e.target.value })}
                className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white"
              />
              <input
                dir="ltr"
                placeholder={isEn ? 'Clause Title (English)' : 'عنوان الشرط (إنجليزي)'}
                value={clauseForm.title_en}
                onChange={(e) => setClauseForm({ ...clauseForm, title_en: e.target.value })}
                className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white"
              />
              <textarea
                required
                rows={4}
                placeholder={isEn ? 'Arabic Clause Wording *' : 'نص الشرط بالعربية *'}
                value={clauseForm.body_ar}
                onChange={(e) => setClauseForm({ ...clauseForm, body_ar: e.target.value })}
                className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white"
              />
              <textarea
                dir="ltr"
                rows={3}
                placeholder={isEn ? 'English Clause Wording' : 'نص الشرط بالإنجليزية'}
                value={clauseForm.body_en}
                onChange={(e) => setClauseForm({ ...clauseForm, body_en: e.target.value })}
                className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white"
              />
              <div className="flex items-center gap-4">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={clauseForm.is_default_selected}
                    onChange={(e) => setClauseForm({ ...clauseForm, is_default_selected: e.target.checked })}
                    className="accent-[#B89A62]"
                  />
                  <span>{isEn ? 'Default Selected' : 'محدد افتراضياً'}</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={clauseForm.is_active}
                    onChange={(e) => setClauseForm({ ...clauseForm, is_active: e.target.checked })}
                    className="accent-[#B89A62]"
                  />
                  <span>{isEn ? 'Active' : 'مفعل'}</span>
                </label>
              </div>
              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#B89A62] py-2.5 text-xs font-bold text-[#111318] cursor-pointer"
              >
                <Save className="h-4 w-4" />
                <span>{editingClauseId ? (isEn ? 'Save Clause Version' : 'حفظ إصدار جديد للشرط') : isEn ? 'Add Clause' : 'إضافة الشرط'}</span>
              </button>
            </form>
          )}

          <div className={`${canEditClauses ? 'xl:col-span-7' : 'xl:col-span-12'} space-y-2 max-h-[680px] overflow-y-auto pe-1`}>
            {clauses.map((c) => {
              const cat = CLAUSE_CATEGORIES.find((x) => x.key === c.category_key);
              return (
                <div key={c.id} className="rounded-xl border border-white/10 bg-[#161920] p-4 text-xs space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-bold text-white">{isEn && c.title_en ? c.title_en : c.title_ar}</p>
                      <p className="text-[11px] text-[#B89A62]">{isEn ? cat?.en : cat?.ar} · v{c.current_version}</p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {c.is_default_selected === 1 && (
                        <span className="rounded bg-[#B89A62]/20 px-2 py-0.5 text-[10px] text-[#B89A62]">
                          {isEn ? 'Default' : 'افتراضي'}
                        </span>
                      )}
                      <span className={`rounded px-2 py-0.5 text-[10px] ${c.is_active === 1 ? 'bg-emerald-900/50 text-emerald-300' : 'bg-white/10 text-[#E8E6E1]/60'}`}>
                        {c.is_active === 1 ? (isEn ? 'Active' : 'مفعل') : isEn ? 'Disabled' : 'معطل'}
                      </span>
                    </div>
                  </div>
                  <p className="text-[#E8E6E1]/75 line-clamp-2">{isEn && c.body_en ? c.body_en : c.body_ar}</p>
                  {canEditClauses && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingClauseId(c.id);
                          setClauseForm({
                            category_key: c.category_key,
                            title_ar: c.title_ar,
                            title_en: c.title_en || '',
                            body_ar: c.body_ar,
                            body_en: c.body_en || '',
                            is_default_selected: c.is_default_selected === 1,
                            is_active: c.is_active === 1,
                            display_order: c.display_order || 10,
                            change_note: '',
                          });
                        }}
                        className="rounded border border-[#B89A62]/40 px-2.5 py-1 text-[11px] text-[#B89A62] cursor-pointer"
                      >
                        {isEn ? 'Edit' : 'تعديل'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleToggleClause(c, 'is_default_selected')}
                        className="rounded border border-white/15 px-2.5 py-1 text-[11px] text-[#E8E6E1] cursor-pointer"
                      >
                        {c.is_default_selected === 1 ? (isEn ? 'Unset Default' : 'إزالة الافتراضي') : isEn ? 'Set Default' : 'جعله افتراضياً'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleToggleClause(c, 'is_active')}
                        className="rounded border border-white/15 px-2.5 py-1 text-[11px] text-[#E8E6E1] cursor-pointer"
                      >
                        {c.is_active === 1 ? (isEn ? 'Disable' : 'تعطيل') : isEn ? 'Enable' : 'تفعيل'}
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* LOOKUPS: RECEIPT REASONS & EXPENSE TYPES */}
      {section === 'lookups' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {canEditLookups && (
            <form onSubmit={handleCreateLookup} className="lg:col-span-4 rounded-2xl border border-white/10 bg-[#161920] p-5 space-y-3 text-xs h-fit">
              <h3 className="font-bold text-sm text-[#B89A62]">
                {isEn ? 'Add Dropdown Option' : 'إضافة سبب قبض أو نوع مصروف'}
              </h3>
              <select
                value={lookupForm.lookup_group}
                onChange={(e) => setLookupForm({ ...lookupForm, lookup_group: e.target.value as any })}
                className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white"
              >
                <option value="receipt_reason">{isEn ? 'Receipt Reason' : 'سبب قبض'}</option>
                <option value="expense_type">{isEn ? 'Expense / Disbursement Type' : 'نوع مصروف / رسم'}</option>
              </select>
              <input
                required
                placeholder={isEn ? 'Arabic Label *' : 'التسمية بالعربية *'}
                value={lookupForm.label_ar}
                onChange={(e) => setLookupForm({ ...lookupForm, label_ar: e.target.value })}
                className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white"
              />
              <input
                dir="ltr"
                placeholder={isEn ? 'English Label' : 'التسمية بالإنجليزية'}
                value={lookupForm.label_en}
                onChange={(e) => setLookupForm({ ...lookupForm, label_en: e.target.value })}
                className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white"
              />
              {lookupForm.lookup_group === 'receipt_reason' && (
                <select
                  value={lookupForm.fund_bucket}
                  onChange={(e) => setLookupForm({ ...lookupForm, fund_bucket: e.target.value as any })}
                  className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white"
                >
                  <option value="firm_fee">{isEn ? 'Firm Legal Fee' : 'أتعاب الشركة'}</option>
                  <option value="client_trust_fund">{isEn ? 'Client Trust Fund / Gov Fees' : 'أمانات رسوم لحساب العميل'}</option>
                </select>
              )}
              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#B89A62] py-2.5 text-xs font-bold text-[#111318] cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                <span>{isEn ? 'Add Item' : 'إضافة للقائمة'}</span>
              </button>
            </form>
          )}

          <div className={`${canEditLookups ? 'lg:col-span-8' : 'lg:col-span-12'} grid grid-cols-1 md:grid-cols-2 gap-4 text-xs`}>
            {(['receipt_reason', 'expense_type'] as const).map((group) => (
              <div key={group} className="rounded-2xl border border-white/10 bg-[#161920] p-4 space-y-2.5">
                <h4 className="font-bold text-[#B89A62]">
                  {group === 'receipt_reason'
                    ? isEn ? 'Receipt Reasons' : 'أسباب وصل القبض'
                    : isEn ? 'Expense & Disbursement Types' : 'أنواع المصروفات والرسوم الحكومية'}
                </h4>
                {lookups
                  .filter((l) => l.lookup_group === group)
                  .map((l) => (
                    <div key={l.id} className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#111318] px-3 py-2">
                      <div>
                        <p className="font-semibold text-white">{isEn && l.label_en ? l.label_en : l.label_ar}</p>
                        {group === 'receipt_reason' && (
                          <p className="text-[10px] text-[#E8E6E1]/60">
                            {l.fund_bucket === 'client_trust_fund'
                              ? isEn ? 'Client Trust Fund' : 'أمانات عميل'
                              : isEn ? 'Firm Fee Revenue' : 'أتعاب الشركة'}
                          </p>
                        )}
                      </div>
                      {canEditLookups && (
                        <button
                          type="button"
                          onClick={() => void handleToggleLookup(l)}
                          className={`rounded px-2 py-0.5 text-[10px] cursor-pointer ${
                            l.is_active === 1 ? 'bg-emerald-900/50 text-emerald-300' : 'bg-white/10 text-[#E8E6E1]/60'
                          }`}
                        >
                          {l.is_active === 1 ? (isEn ? 'Active' : 'مفعل') : isEn ? 'Off' : 'معطل'}
                        </button>
                      )}
                    </div>
                  ))}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* OFFICIAL LETTERHEAD ASSET & SUPABASE SYNC */}
      {section === 'letterhead' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 rounded-2xl border border-white/10 bg-[#161920] p-5 space-y-4 text-xs h-fit">
            <h3 className="font-bold text-sm text-[#B89A62]">
              {isEn ? 'Official Approved A4 Letterhead' : 'الكليشة الرسمية المعتمدة (A4)'}
            </h3>
            <p className="text-[#E8E6E1]/80 leading-relaxed">
              {isEn
                ? 'This system preserves the exact original attached Law Hammer Co. letterhead without redrawing, altering colors, or modifying contact text.'
                : 'يعتمد النظام ملف الكليشة الرسمية الأصلي المرفق لشركة مطرقة القانون دون أي تعديل في الشعار أو النصوص أو الألوان أو الإطار أو العنوان.'}
            </p>
            {letterheadInfo && (
              <div className="rounded-xl border border-white/10 bg-[#111318] p-3 space-y-1.5 font-mono text-[11px]">
                <p><strong>Paper:</strong> {letterheadInfo.paperSize}</p>
                <p><strong>Path:</strong> {letterheadInfo.url}</p>
                <p><strong>Bucket:</strong> {letterheadInfo.storageBucket}</p>
                <p><strong>Supabase Configured:</strong> {letterheadInfo.supabaseConfigured ? 'Yes' : 'No'}</p>
                <p><strong>File Size:</strong> {Math.round((letterheadInfo.fileSizeBytes || 0) / 1024)} KB</p>
                <p>
                  <strong>Safe Margins (mm):</strong> T:{letterheadInfo.safeMarginsMm?.topMm} / B:{letterheadInfo.safeMarginsMm?.bottomMm} / L:{letterheadInfo.safeMarginsMm?.leftMm} / R:{letterheadInfo.safeMarginsMm?.rightMm}
                </p>
              </div>
            )}
            {canManageSettings && (
              <button
                type="button"
                disabled={syncing}
                onClick={() => void handleSyncLetterhead()}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#B89A62] py-2.5 text-xs font-bold text-[#111318] hover:bg-[#cbb07d] disabled:opacity-60 cursor-pointer"
              >
                <CloudUpload className="h-4 w-4" />
                <span>
                  {syncing
                    ? isEn ? 'Syncing...' : 'جارٍ المزامنة...'
                    : isEn ? 'Sync Letterhead to Supabase Storage' : 'مزامنة الكليشة مع Supabase Storage'}
                </span>
              </button>
            )}
          </div>

          <div className="lg:col-span-7 flex justify-center rounded-2xl border border-white/10 bg-[#0F1116] p-6">
            <img
              src={OFFICIAL_LETTERHEAD_PATH}
              alt="Law Hammer Co. Official A4 Letterhead"
              className="w-full max-w-[440px] rounded border border-[#B89A62]/40 bg-white shadow-2xl object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );
};
