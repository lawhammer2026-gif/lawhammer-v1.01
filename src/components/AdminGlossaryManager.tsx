import React, { useState } from 'react';
import { BookMarked, Edit3, Plus, Search, Trash2 } from 'lucide-react';
import { GLOSSARY_CATEGORIES, type GlossaryCategory } from '../lib/domain';
import type { GlossaryEntry } from '../types/platform';

interface AdminGlossaryManagerProps {
  authToken: string;
  isEn: boolean;
  glossaryList: GlossaryEntry[];
  onRefresh: () => Promise<void>;
  notify: (msg: string) => void;
}

export const AdminGlossaryManager: React.FC<AdminGlossaryManagerProps> = ({
  authToken,
  isEn,
  glossaryList,
  onRefresh,
  notify,
}) => {
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState<string>('all');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState({
    term_ar: '',
    term_en: '',
    category: GLOSSARY_CATEGORIES[0].value as GlossaryCategory,
    explanation_ar: '',
    explanation_en: '',
    usage_notes: '',
    is_active: true,
  });

  const resetForm = () => {
    setEditingId(null);
    setForm({
      term_ar: '',
      term_en: '',
      category: GLOSSARY_CATEGORIES[0].value,
      explanation_ar: '',
      explanation_en: '',
      usage_notes: '',
      is_active: true,
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const url = editingId ? `/api/admin/glossary/${editingId}` : '/api/admin/glossary';
    const method = editingId ? 'PUT' : 'POST';
    const res = await fetch(url, {
      method,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify(form),
    });
    const data = await res.json();
    if (res.ok) {
      resetForm();
      notify(
        editingId
          ? isEn
            ? 'Glossary term updated and active for AI translation.'
            : 'تم تحديث المصطلح القانوني واعتماده في القاموس.'
          : isEn
          ? 'Glossary term added to active terminology database.'
          : 'تمت إضافة المصطلح إلى القاموس القانوني المعتمد.'
      );
      await onRefresh();
    } else {
      notify(data.error || (isEn ? 'Failed to save glossary term.' : 'تعذر حفظ المصطلح.'));
    }
  };

  const startEdit = (entry: GlossaryEntry) => {
    setEditingId(entry.id);
    setForm({
      term_ar: entry.term_ar,
      term_en: entry.term_en,
      category: entry.category,
      explanation_ar: entry.explanation_ar || '',
      explanation_en: entry.explanation_en || '',
      usage_notes: entry.usage_notes || '',
      is_active: Boolean(entry.is_active),
    });
  };

  const toggleActive = async (entry: GlossaryEntry) => {
    const res = await fetch(`/api/admin/glossary/${entry.id}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({
        ...entry,
        is_active: entry.is_active ? 0 : 1,
      }),
    });
    if (res.ok) {
      notify(isEn ? 'Glossary status updated.' : 'تم تحديث حالة تفعيل المصطلح.');
      await onRefresh();
    }
  };

  const handleDelete = async (id: string) => {
    const res = await fetch(`/api/admin/glossary/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${authToken}` },
    });
    if (res.ok) {
      if (editingId === id) resetForm();
      notify(isEn ? 'Glossary entry removed.' : 'تم حذف المصطلح من القاموس.');
      await onRefresh();
    }
  };

  const q = search.trim().toLowerCase();
  const filtered = glossaryList.filter((g) => {
    const matchCat = catFilter === 'all' || g.category === catFilter;
    const matchQ =
      !q ||
      g.term_ar.toLowerCase().includes(q) ||
      g.term_en.toLowerCase().includes(q) ||
      (g.explanation_ar || '').toLowerCase().includes(q) ||
      (g.explanation_en || '').toLowerCase().includes(q);
    return matchCat && matchQ;
  });

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-[#B89A62]/30 bg-[#161920] p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <BookMarked className="h-5 w-5 text-[#B89A62]" />
          <div>
            <h2 className="font-display text-base font-bold text-[#F7F5F0]">
              {isEn ? 'Approved Legal Terminology Glossary' : 'القاموس القانوني المعتمد للترجمة المؤسسية'}
            </h2>
            <p className="text-xs text-[#E8E6E1]/70">
              {isEn
                ? 'Active entries are injected directly into AI Legal Translation prompts to enforce Iraqi statutory accuracy.'
                : 'تُحقن جميع المصطلحات المفعّلة تلقائياً في محرك الترجمة القانونية لضمان توحيد المصطلحات العراقية.'}
            </p>
          </div>
        </div>
        <span className="font-mono-num text-xs text-[#B89A62]">
          {filtered.length} / {glossaryList.length}
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-5 rounded-xl border border-white/10 bg-[#161920] p-5 space-y-3 h-fit"
        >
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-bold text-[#B89A62] flex items-center gap-2">
              <Plus className="h-4 w-4" />
              <span>
                {editingId
                  ? isEn
                    ? 'Edit Glossary Entry'
                    : 'تعديل مصطلح قانوني'
                  : isEn
                  ? 'Add Legal Term'
                  : 'إضافة مصطلح قانوني جديد'}
              </span>
            </h3>
            {editingId && (
              <button type="button" onClick={resetForm} className="text-xs text-[#E8E6E1]/70 hover:text-white cursor-pointer">
                {isEn ? 'Cancel' : 'إلغاء'}
              </button>
            )}
          </div>

          <input
            required
            placeholder={isEn ? 'Arabic Legal Term *' : 'المصطلح القانوني بالعربية *'}
            value={form.term_ar}
            onChange={(e) => setForm({ ...form, term_ar: e.target.value })}
            className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-xs"
          />
          <input
            required
            dir="ltr"
            placeholder={isEn ? 'Approved Legal English Equivalent *' : 'المقابل القانوني بالإنجليزية *'}
            value={form.term_en}
            onChange={(e) => setForm({ ...form, term_en: e.target.value })}
            className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-xs"
          />
          <select
            value={form.category}
            onChange={(e) => setForm({ ...form, category: e.target.value as GlossaryCategory })}
            className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-xs"
          >
            {GLOSSARY_CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {isEn ? c.en : `${c.ar} (${c.en})`}
              </option>
            ))}
          </select>
          <textarea
            rows={2}
            placeholder={isEn ? 'Arabic Legal Explanation' : 'الشرح القانوني بالعربية'}
            value={form.explanation_ar}
            onChange={(e) => setForm({ ...form, explanation_ar: e.target.value })}
            className="w-full rounded-lg border border-white/15 bg-[#111318] p-2.5 text-xs"
          />
          <textarea
            rows={2}
            dir="ltr"
            placeholder={isEn ? 'English Context / Legal Definition' : 'الشرح القانوني بالإنجليزية'}
            value={form.explanation_en}
            onChange={(e) => setForm({ ...form, explanation_en: e.target.value })}
            className="w-full rounded-lg border border-white/15 bg-[#111318] p-2.5 text-xs"
          />
          <input
            placeholder={isEn ? 'Translator Usage Notes (e.g. Iraqi statutory reference)' : 'ملاحظات الاستخدام للترجمة'}
            value={form.usage_notes}
            onChange={(e) => setForm({ ...form, usage_notes: e.target.value })}
            className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-xs"
          />
          <label className="flex items-center gap-2 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={form.is_active}
              onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
            />
            <span>{isEn ? 'Active in AI Legal Translation Engine' : 'مفعّل في محرك الترجمة الذكية'}</span>
          </label>
          <button
            type="submit"
            className="w-full rounded-lg bg-[#B89A62] py-2.5 text-xs font-bold text-[#111318] cursor-pointer"
          >
            {editingId ? (isEn ? 'Save Term Changes' : 'حفظ التعديلات') : isEn ? 'Add Glossary Entry' : 'حفظ المصطلح'}
          </button>
        </form>

        <div className="lg:col-span-7 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div className="relative">
              <Search className={`absolute top-2.5 h-4 w-4 text-[#B89A62] ${isEn ? 'left-3' : 'right-3'}`} />
              <input
                placeholder={isEn ? 'Search AR or EN term...' : 'ابحث في المصطلحات...'}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className={`w-full rounded-lg border border-white/15 bg-[#161920] py-2 text-xs ${
                  isEn ? 'pl-9 pr-3' : 'pr-9 pl-3'
                }`}
              />
            </div>
            <select
              value={catFilter}
              onChange={(e) => setCatFilter(e.target.value)}
              className="rounded-lg border border-white/15 bg-[#161920] px-3 py-2 text-xs"
            >
              <option value="all">{isEn ? 'All 10 Legal Categories' : 'جميع التصنيفات القانونية (10)'}</option>
              {GLOSSARY_CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {isEn ? c.en : c.ar}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2.5 max-h-[640px] overflow-y-auto pr-1">
            {filtered.map((entry) => {
              const catMeta = GLOSSARY_CATEGORIES.find((c) => c.value === entry.category);
              return (
                <div
                  key={entry.id}
                  className="rounded-xl border border-white/10 bg-[#161920] p-4 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="rounded bg-[#B89A62]/15 px-2 py-0.5 text-[11px] font-semibold text-[#B89A62]">
                        {isEn ? catMeta?.en || entry.category : catMeta?.ar || entry.category}
                      </span>
                      <span
                        className={`rounded px-2 py-0.5 text-[10px] ${
                          entry.is_active ? 'bg-emerald-900/50 text-emerald-300' : 'bg-white/10 text-white/60'
                        }`}
                      >
                        {entry.is_active ? (isEn ? 'Active' : 'مفعّل') : isEn ? 'Paused' : 'معطل'}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void toggleActive(entry)}
                        className="rounded border border-white/15 px-2 py-1 text-[11px] hover:border-[#B89A62] cursor-pointer"
                      >
                        {entry.is_active ? (isEn ? 'Pause' : 'تعطيل') : isEn ? 'Activate' : 'تفعيل'}
                      </button>
                      <button
                        type="button"
                        onClick={() => startEdit(entry)}
                        className="inline-flex items-center gap-1 rounded border border-white/15 px-2 py-1 text-[11px] hover:border-[#B89A62] cursor-pointer"
                      >
                        <Edit3 className="h-3 w-3 text-[#B89A62]" />
                        <span>{isEn ? 'Edit' : 'تعديل'}</span>
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete ${entry.term_en}`}
                        onClick={() => void handleDelete(entry.id)}
                        className="p-1 text-red-400 hover:text-red-300 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                    <div>
                      <p dir="rtl" className="font-bold text-[#F7F5F0]">{entry.term_ar}</p>
                      {entry.explanation_ar && (
                        <p dir="rtl" className="text-[11px] text-[#E8E6E1]/70 mt-0.5">{entry.explanation_ar}</p>
                      )}
                    </div>
                    <div>
                      <p dir="ltr" className="font-bold text-[#B89A62]">{entry.term_en}</p>
                      {entry.explanation_en && (
                        <p dir="ltr" className="text-[11px] text-[#E8E6E1]/70 mt-0.5">{entry.explanation_en}</p>
                      )}
                    </div>
                  </div>
                  {entry.usage_notes && (
                    <p className="text-[11px] text-[#E8E6E1]/60 border-t border-white/5 pt-1.5">
                      {entry.usage_notes}
                    </p>
                  )}
                </div>
              );
            })}
            {filtered.length === 0 && (
              <div className="rounded-xl border border-white/10 bg-[#161920] p-8 text-center text-xs text-[#E8E6E1]/65">
                {isEn ? 'No glossary entries match the current filter.' : 'لا توجد مصطلحات مطابقة للبحث الحالي.'}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
