import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  FileSignature,
  Lock,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  CONTRACT_STATUS_LABELS,
  ENGAGEMENT_SCOPE_OPTIONS,
  amountToArabicWords,
  amountToEnglishWords,
  formatMoney,
  type ContractStatus,
  type CurrencyCode,
} from '../../lib/documents';
import type { UserRole } from '../../lib/domain';
import { DocumentA4Preview } from './DocumentA4Preview';

interface ContractsModuleProps {
  authToken: string;
  userRole: UserRole;
  isEn: boolean;
  clients: any[];
  clauses: any[];
  contracts: any[];
  onRefresh: () => Promise<void>;
  onNotify: (msg: string) => void;
}

export const ContractsModule: React.FC<ContractsModuleProps> = ({
  authToken,
  userRole,
  isEn,
  clients,
  clauses,
  contracts,
  onRefresh,
  onNotify,
}) => {
  const isDirector = ['SUPER_ADMIN', 'DIRECTOR'].includes(userRole);
  const authHeaders = { Authorization: `Bearer ${authToken}`, 'Content-Type': 'application/json' };

  const [form, setForm] = useState({
    client_id: '',
    title: 'عقد تقديم خدمات قانونية',
    subject: 'تقديم الاستشارات والتمثيل القانوني',
    language: 'ar' as 'ar' | 'en',
    contract_date: new Date().toISOString().slice(0, 10),
    execution_place: 'بغداد — جمهورية العراق',
    start_date: new Date().toISOString().slice(0, 10),
    end_date: '',
    fee_amount: '',
    currency: 'IQD' as CurrencyCode,
    payment_method: 'bank_transfer',
    custom_scope: '',
    service_scope: ['consultations'] as string[],
  });

  const [selectedClauses, setSelectedClauses] = useState<any[]>(() =>
    clauses.filter((c) => c.is_active === 1 && c.is_default_selected === 1)
  );
  const [customClauseTitle, setCustomClauseTitle] = useState('');
  const [customClauseBody, setCustomClauseBody] = useState('');
  const [activeContract, setActiveContract] = useState<any | null>(null);
  const [useLetterhead, setUseLetterhead] = useState(true);
  const [err, setErr] = useState('');

  React.useEffect(() => {
    if (selectedClauses.length === 0 && clauses.length > 0) {
      setSelectedClauses(clauses.filter((c) => c.is_active === 1 && c.is_default_selected === 1));
    }
  }, [clauses]);

  const toggleScope = (key: string) => {
    setForm((prev) => ({
      ...prev,
      service_scope: prev.service_scope.includes(key)
        ? prev.service_scope.filter((x) => x !== key)
        : [...prev.service_scope, key],
    }));
  };

  const addLibraryClause = (cl: any) => {
    if (selectedClauses.some((s) => s.id === cl.id || s.source_clause_id === cl.id)) return;
    setSelectedClauses((prev) => [...prev, { ...cl, source_clause_id: cl.id }]);
  };

  const addCustomClause = () => {
    if (!customClauseTitle.trim() || !customClauseBody.trim()) return;
    setSelectedClauses((prev) => [
      ...prev,
      {
        id: `custom-${Date.now()}`,
        category_key: 'client_special_terms',
        title_ar: customClauseTitle.trim(),
        title_en: customClauseTitle.trim(),
        body_ar: customClauseBody.trim(),
        body_en: customClauseBody.trim(),
        is_custom: true,
      },
    ]);
    setCustomClauseTitle('');
    setCustomClauseBody('');
  };

  const moveClause = (idx: number, dir: -1 | 1) => {
    const next = [...selectedClauses];
    const target = idx + dir;
    if (target < 0 || target >= next.length) return;
    [next[idx], next[target]] = [next[target], next[idx]];
    setSelectedClauses(next);
  };

  const handleCreateContract = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    if (!form.client_id) {
      setErr(isEn ? 'Please select a client.' : 'يرجى اختيار العميل أولاً.');
      return;
    }
    const res = await fetch('/api/admin/documents/contracts', {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        ...form,
        fee_amount: Number(form.fee_amount) || 0,
        clauses: selectedClauses,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setErr(data.error || 'Error creating contract');
      return;
    }
    onNotify(
      isEn
        ? 'Contract draft created with independent snapshotted clauses.'
        : 'تم إنشاء مسودة العقد مع حفظ نسخة مستقلة من نصوص الشروط المختارة.'
    );
    setActiveContract(data);
    await onRefresh();
  };

  const handleWorkflow = async (id: string, targetStatus: string) => {
    setErr('');
    const res = await fetch(`/api/admin/documents/contracts/${id}/workflow`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ targetStatus }),
    });
    const data = await res.json();
    if (!res.ok) {
      setErr(data.error || 'Workflow error');
      return;
    }
    onNotify(
      isEn
        ? 'Contract status updated and clause snapshot preserved.'
        : 'تم تحديث حالة العقد وتجميد الشروط وإصدار الرقم الرسمي عند الاعتماد.'
    );
    await onRefresh();
    const updated = contracts.find((c) => c.id === id);
    setActiveContract({ ...(updated || {}), ...data });
  };

  return (
    <div className="space-y-6">
      {err && (
        <div role="alert" className="rounded-xl border border-red-400/40 bg-red-950/50 px-4 py-2.5 text-xs text-red-200">
          {err}
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Contract Builder Form */}
        <form onSubmit={handleCreateContract} className="xl:col-span-7 rounded-2xl border border-white/10 bg-[#161920] p-5 space-y-4">
          <div className="flex items-center gap-2 text-sm font-bold text-[#B89A62]">
            <FileSignature className="h-4 w-4" />
            <span>{isEn ? 'Legal Engagement Agreement Builder (LH-CON)' : 'منشئ عقود الخدمات القانونية (LH-CON)'}</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="sm:col-span-2">
              <label className="block text-[#E8E6E1]/80 mb-1">{isEn ? 'First Party (Client) *' : 'الطرف الأول (العميل) *'}</label>
              <select
                required
                value={form.client_id}
                onChange={(e) => setForm({ ...form, client_id: e.target.value })}
                className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white"
              >
                <option value="">{isEn ? '— Select registered client —' : '— اختر العميل المسجل —'}</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.full_name} {c.company_name ? `(${c.company_name})` : ''}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[#E8E6E1]/80 mb-1">{isEn ? 'Agreement Title' : 'عنوان العقد'}</label>
              <input
                type="text"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white"
              />
            </div>
            <div>
              <label className="block text-[#E8E6E1]/80 mb-1">{isEn ? 'Language' : 'لغة العقد'}</label>
              <select
                value={form.language}
                onChange={(e) => setForm({ ...form, language: e.target.value as 'ar' | 'en' })}
                className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white"
              >
                <option value="ar">العربية (RTL)</option>
                <option value="en">English (LTR)</option>
              </select>
            </div>
            <div>
              <label className="block text-[#E8E6E1]/80 mb-1">{isEn ? 'Start Date' : 'تاريخ بداية العقد'}</label>
              <input
                type="date"
                value={form.start_date}
                onChange={(e) => setForm({ ...form, start_date: e.target.value })}
                className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white"
              />
            </div>
            <div>
              <label className="block text-[#E8E6E1]/80 mb-1">{isEn ? 'End Date' : 'تاريخ انتهاء العقد'}</label>
              <input
                type="date"
                value={form.end_date}
                onChange={(e) => setForm({ ...form, end_date: e.target.value })}
                className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white"
              />
            </div>
            <div>
              <label className="block text-[#E8E6E1]/80 mb-1">{isEn ? 'Agreed Fee Amount' : 'قيمة الأتعاب'}</label>
              <input
                type="number"
                min="0"
                step="any"
                value={form.fee_amount}
                onChange={(e) => setForm({ ...form, fee_amount: e.target.value })}
                className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white font-mono"
              />
            </div>
            <div>
              <label className="block text-[#E8E6E1]/80 mb-1">{isEn ? 'Currency' : 'العملة'}</label>
              <select
                value={form.currency}
                onChange={(e) => setForm({ ...form, currency: e.target.value as CurrencyCode })}
                className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white"
              >
                <option value="IQD">IQD</option>
                <option value="USD">USD</option>
              </select>
            </div>
          </div>

          {/* Scope checkboxes */}
          <div className="space-y-2">
            <p className="text-xs font-semibold text-[#B89A62]">{isEn ? 'Scope of Services' : 'نطاق الخدمات القانونية المتفق عليها'}</p>
            <div className="flex flex-wrap gap-2">
              {ENGAGEMENT_SCOPE_OPTIONS.map((sc) => {
                const active = form.service_scope.includes(sc.key);
                return (
                  <button
                    key={sc.key}
                    type="button"
                    onClick={() => toggleScope(sc.key)}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] cursor-pointer ${
                      active ? 'border-[#B89A62] bg-[#B89A62] text-[#111318] font-bold' : 'border-white/15 text-[#E8E6E1]'
                    }`}
                  >
                    {isEn ? sc.en : sc.ar}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Clause Selector & Snapshot List */}
          <div className="space-y-2.5 border-t border-white/10 pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-[#B89A62]">
                {isEn ? `Selected Contract Clauses (${selectedClauses.length}) — Snapshotted Independently` : `البنود المختارة (${selectedClauses.length}) — تُحفظ كنسخة مستقلة داخل العقد`}
              </p>
              <select
                onChange={(e) => {
                  const found = clauses.find((c) => c.id === e.target.value);
                  if (found) addLibraryClause(found);
                  e.target.value = '';
                }}
                className="rounded-lg border border-[#B89A62]/40 bg-[#111318] px-2.5 py-1 text-[11px] text-[#B89A62]"
                defaultValue=""
              >
                <option value="">{isEn ? '+ Add clause from library...' : '+ إضافة بند من المكتبة...'}</option>
                {clauses
                  .filter((c) => c.is_active === 1)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {isEn && c.title_en ? c.title_en : c.title_ar}
                    </option>
                  ))}
              </select>
            </div>

            <div className="space-y-2 max-h-72 overflow-y-auto pe-1">
              {selectedClauses.map((cl, idx) => (
                <div key={cl.id} className="rounded-lg border border-white/10 bg-[#111318] p-3 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[#F7F5F0]">
                      {idx + 1}. {isEn && cl.title_en ? cl.title_en : cl.title_ar}
                    </span>
                    <div className="flex items-center gap-1">
                      <button type="button" onClick={() => moveClause(idx, -1)} className="p-1 text-[#E8E6E1]/70 hover:text-[#B89A62] cursor-pointer"><ArrowUp className="h-3.5 w-3.5" /></button>
                      <button type="button" onClick={() => moveClause(idx, 1)} className="p-1 text-[#E8E6E1]/70 hover:text-[#B89A62] cursor-pointer"><ArrowDown className="h-3.5 w-3.5" /></button>
                      <button
                        type="button"
                        onClick={() => setSelectedClauses((prev) => prev.filter((_, i) => i !== idx))}
                        className="p-1 text-red-400 hover:text-red-300 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <textarea
                    rows={2}
                    value={form.language === 'en' ? cl.body_en || cl.body_ar : cl.body_ar}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSelectedClauses((prev) =>
                        prev.map((item, i) =>
                          i === idx ? (form.language === 'en' ? { ...item, body_en: val } : { ...item, body_ar: val }) : item
                        )
                      );
                    }}
                    className="w-full rounded border border-white/10 bg-[#161920] px-2.5 py-1.5 text-[11px] text-[#E8E6E1]"
                  />
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-2">
              <input
                type="text"
                placeholder={isEn ? 'Custom clause title' : 'عنوان شرط خاص'}
                value={customClauseTitle}
                onChange={(e) => setCustomClauseTitle(e.target.value)}
                className="sm:col-span-4 rounded-lg border border-white/15 bg-[#111318] px-3 py-1.5 text-xs text-white"
              />
              <input
                type="text"
                placeholder={isEn ? 'Custom clause wording...' : 'نص الشرط الخاص...'}
                value={customClauseBody}
                onChange={(e) => setCustomClauseBody(e.target.value)}
                className="sm:col-span-6 rounded-lg border border-white/15 bg-[#111318] px-3 py-1.5 text-xs text-white"
              />
              <button
                type="button"
                onClick={addCustomClause}
                className="sm:col-span-2 rounded-lg border border-[#B89A62]/50 text-[#B89A62] text-xs font-bold py-1.5 cursor-pointer"
              >
                {isEn ? 'Add' : 'إضافة'}
              </button>
            </div>
          </div>

          <button
            type="submit"
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#B89A62] py-2.5 text-xs font-bold text-[#111318] hover:bg-[#cbb07d] cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>{isEn ? 'Save Contract Draft' : 'حفظ مسودة العقد'}</span>
          </button>
        </form>

        {/* Contracts Directory */}
        <div className="xl:col-span-5 space-y-2.5">
          {contracts.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-white/15 p-10 text-center text-xs text-[#E8E6E1]/60">
              {isEn ? 'No engagement agreements created yet.' : 'لا توجد عقود مسجلة بعد.'}
            </div>
          ) : (
            contracts.map((ct) => (
              <div
                key={ct.id}
                className={`rounded-xl border p-4 space-y-2 ${
                  activeContract?.id === ct.id ? 'border-[#B89A62] bg-[#1A1E27]' : 'border-white/10 bg-[#161920]'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <p className="font-bold text-white flex items-center gap-2">
                      <span>{ct.title}</span>
                      {ct.is_frozen_snapshot === 1 && <Lock className="h-3.5 w-3.5 text-[#B89A62]" aria-label="Frozen Snapshot" />}
                    </p>
                    <p className="text-[#E8E6E1]/70">
                      <span dir="ltr" className="font-mono text-[#B89A62]">{ct.contract_number || 'DRAFT'}</span> · {ct.client_name} ·{' '}
                      <span className="font-mono">{formatMoney(ct.fee_amount, ct.currency)}</span>
                    </p>
                  </div>
                  <span className="rounded bg-white/10 px-2 py-0.5 text-[10px]">
                    {isEn
                      ? CONTRACT_STATUS_LABELS[ct.status as ContractStatus]?.en || ct.status
                      : CONTRACT_STATUS_LABELS[ct.status as ContractStatus]?.ar || ct.status}
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveContract(ct)}
                    className="rounded-lg border border-[#B89A62]/40 px-3 py-1 text-[11px] font-semibold text-[#B89A62] cursor-pointer"
                  >
                    {isEn ? 'Preview / Print A4' : 'معاينة وطباعة A4'}
                  </button>
                  {isDirector && ['draft', 'pending_review', 'pending_client_approval'].includes(ct.status) && (
                    <button
                      type="button"
                      onClick={() => handleWorkflow(ct.id, 'ready_for_signature')}
                      className="rounded-lg bg-[#B89A62] px-3 py-1 text-[11px] font-bold text-[#111318] cursor-pointer"
                    >
                      {isEn ? 'Approve & Number (LH-CON)' : 'اعتماد وإصدار رقم العقد'}
                    </button>
                  )}
                  {isDirector && ct.status === 'ready_for_signature' && (
                    <button
                      type="button"
                      onClick={() => handleWorkflow(ct.id, 'active')}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-3 py-1 text-[11px] font-bold text-white cursor-pointer"
                    >
                      <CheckCircle2 className="h-3 w-3" />
                      <span>{isEn ? 'Activate & Post Fee' : 'تفعيل وتثبيت الأتعاب'}</span>
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* A4 Contract Preview */}
      {activeContract && (
        <DocumentA4Preview
          title={activeContract.title}
          referenceNumber={activeContract.contract_number}
          documentDate={activeContract.contract_date}
          language={activeContract.language || 'ar'}
          useLetterhead={useLetterhead}
          onToggleLetterhead={setUseLetterhead}
          showStamp={activeContract.is_frozen_snapshot === 1}
          statusLabel={
            activeContract.language === 'en'
              ? CONTRACT_STATUS_LABELS[activeContract.status as ContractStatus]?.en
              : CONTRACT_STATUS_LABELS[activeContract.status as ContractStatus]?.ar
          }
          signatureRight={{
            role: activeContract.language === 'en' ? 'First Party (Client)' : 'الطرف الأول (العميل)',
            name: activeContract.party_one_rep_name || activeContract.party_one_name,
          }}
          signatureLeft={{
            role: activeContract.language === 'en' ? 'Second Party (Law Hammer Co.)' : 'الطرف الثاني (مطرقة القانون)',
            name: activeContract.party_two_rep_name || 'عبدالحميد خليل محمد',
          }}
        >
          <div className="space-y-3 text-[12px] leading-relaxed">
            <div className="rounded border border-[#B89A62]/50 bg-[#F7F5F0] p-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
              <p><strong>{activeContract.language === 'en' ? 'First Party:' : 'الطرف الأول:'}</strong> {activeContract.party_one_company || activeContract.party_one_name}</p>
              <p><strong>{activeContract.language === 'en' ? 'Second Party:' : 'الطرف الثاني:'}</strong> {activeContract.language === 'en' ? 'Law Hammer Co. for Law & Legal Consultations' : 'شركة مطرقة القانون للمحاماة والاستشارات القانونية'}</p>
              <p><strong>{activeContract.language === 'en' ? 'Agreed Fees:' : 'قيمة الأتعاب:'}</strong> <span className="font-mono">{formatMoney(activeContract.fee_amount, activeContract.currency)}</span> ({activeContract.language === 'en' ? amountToEnglishWords(activeContract.fee_amount, activeContract.currency) : amountToArabicWords(activeContract.fee_amount, activeContract.currency)})</p>
              <p><strong>{activeContract.language === 'en' ? 'Term:' : 'مدة العقد:'}</strong> {activeContract.start_date || '—'} → {activeContract.end_date || '—'}</p>
            </div>

            {(activeContract.selected_clauses || []).map((cl: any, idx: number) => (
              <div key={cl.id || idx} className="space-y-0.5 break-inside-avoid">
                <h3 className="font-bold text-[#0F223D] text-[12.5px]">
                  {activeContract.language === 'en'
                    ? `Clause ${idx + 1}: ${cl.title_en || cl.title_ar}`
                    : `البند (${idx + 1}): ${cl.title_ar}`}
                </h3>
                <p className="text-[#111318]">
                  {activeContract.language === 'en' ? cl.body_en || cl.body_ar : cl.body_ar}
                </p>
              </div>
            ))}

            <p className="pt-2 text-[10.5px] text-[#292D33]/75 italic">
              {activeContract.language === 'en'
                ? 'Execution Notice: This printed engagement agreement is designed for wet-ink signature by both parties; scan and archive the executed copy in the client file.'
                : 'ملاحظة: يُطبع هذا العقد للتوقيع اليدوي من الطرفين وتُؤرشف النسخة الموقعة ضمن ملف العميل الإلكتروني.'}
            </p>
          </div>
        </DocumentA4Preview>
      )}
    </div>
  );
};
