import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileUp,
  Plus,
  Receipt,
  RotateCcw,
  Wallet,
  FileSpreadsheet,
  ExternalLink,
} from 'lucide-react';
import {
  FINANCIAL_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
  amountToArabicWords,
  amountToEnglishWords,
  canApproveFinancial,
  formatMoney,
  type CurrencyCode,
  type FinancialStatus,
  type PaymentMethod,
} from '../../lib/documents';
import {
  EXTENDED_PAYMENT_METHOD_LABELS,
  type ExtendedPaymentMethod,
} from '../../lib/accounting';
import type { UserRole } from '../../lib/domain';
import { DocumentA4Preview } from './DocumentA4Preview';
import { OfficialReceiptVoucherCard } from './OfficialReceiptVoucherCard';

interface FinancialModulesProps {
  mode: 'receipts' | 'disbursements';
  authToken: string;
  userRole: UserRole;
  isEn: boolean;
  clients: any[];
  contracts: any[];
  lookups: any[];
  receipts: any[];
  disbursements: any[];
  onRefresh: () => Promise<void>;
  onNotify: (msg: string) => void;
}

export const FinancialModules: React.FC<FinancialModulesProps> = ({
  mode,
  authToken,
  userRole,
  isEn,
  clients,
  contracts,
  lookups,
  receipts,
  disbursements,
  onRefresh,
  onNotify,
}) => {
  const canApprove = canApproveFinancial(userRole);
  const authHeaders = { Authorization: `Bearer ${authToken}`, 'Content-Type': 'application/json' };
  const receiptReasons = lookups.filter((l) => l.lookup_group === 'receipt_reason' && l.is_active === 1);
  const expenseTypes = lookups.filter((l) => l.lookup_group === 'expense_type' && l.is_active === 1);

  // Receipt creation state
  const [recForm, setRecForm] = useState({
    client_id: '',
    contract_id: '',
    fund_bucket: 'firm_fee' as 'firm_fee' | 'client_trust_fund',
    amount: '',
    currency: 'IQD' as CurrencyCode,
    payment_method: 'cash' as ExtendedPaymentMethod,
    receipt_reason: receiptReasons[0]?.label_ar || 'أتعاب استشارة قانونية',
    description: '',
    period_label: '',
    issue_date: new Date().toISOString().slice(0, 10),
    language: 'ar' as 'ar' | 'en',
    issue_immediately: false,
  });

  // Disbursement creation state
  const [disForm, setDisForm] = useState({
    client_id: '',
    contract_id: '',
    beneficiary_name: '',
    government_entity: '',
    expense_type: expenseTypes[0]?.label_ar || 'رسوم المحاكم',
    description: '',
    amount: '',
    currency: 'IQD' as CurrencyCode,
    payment_method: 'cash' as PaymentMethod,
    disbursement_date: new Date().toISOString().slice(0, 10),
    language: 'ar' as 'ar' | 'en',
    visible_to_client: true,
  });

  const [selectedReceipt, setSelectedReceipt] = useState<any | null>(null);
  const [selectedDis, setSelectedDis] = useState<any | null>(null);
  const [useLetterhead, setUseLetterhead] = useState(true);
  const [compactSlip, setCompactSlip] = useState(false);
  const [useOfficialVoucherCard, setUseOfficialVoucherCard] = useState(true);
  const [reversalReason, setReversalReason] = useState('');
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const [formErr, setFormErr] = useState('');

  const handleCreateReceipt = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormErr('');
    const amt = Number(recForm.amount);
    if (!recForm.client_id || !Number.isFinite(amt) || amt <= 0) {
      setFormErr(isEn ? 'Select a client and enter a valid positive amount.' : 'يرجى اختيار العميل وإدخال مبلغ صحيح أكبر من صفر.');
      return;
    }
    const res = await fetch('/api/admin/documents/receipts', {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ ...recForm, amount: amt }),
    });
    const data = await res.json();
    if (!res.ok) {
      setFormErr(data.error || 'Error creating receipt');
      return;
    }
    onNotify(isEn ? `Receipt ${data.receipt_number} created.` : `تم إنشاء وصل القبض برقم ${data.receipt_number}.`);
    setRecForm((prev) => ({ ...prev, amount: '', description: '', period_label: '' }));
    setSelectedReceipt(data);
    await onRefresh();
  };

  const handleReceiptWorkflow = async (id: string, targetStatus: string) => {
    if (['reversed', 'cancelled'].includes(targetStatus) && reversalReason.trim().length < 3) {
      setFormErr(
        isEn
          ? 'Enter a clear reversal/cancellation reason first.'
          : 'يرجى كتابة سبب الإلغاء أو العكس أولاً (لا يُسمح بالتعديل الصامت).'
      );
      return;
    }
    setFormErr('');
    const res = await fetch(`/api/admin/documents/receipts/${id}/workflow`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ targetStatus, reason: reversalReason.trim() }),
    });
    const data = await res.json();
    if (!res.ok) {
      setFormErr(data.error || 'Workflow error');
      return;
    }
    setReversalReason('');
    setSelectedReceipt(data);
    onNotify(isEn ? 'Receipt status updated.' : 'تم تحديث حالة وصل القبض وتوثيقها في سجل التدقيق.');
    await onRefresh();
  };

  const handleCreateDisbursement = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormErr('');
    const amt = Number(disForm.amount);
    if (!disForm.client_id || !Number.isFinite(amt) || amt <= 0) {
      setFormErr(isEn ? 'Select a client and enter a valid amount.' : 'يرجى اختيار العميل وإدخال مبلغ صحيح.');
      return;
    }
    const res = await fetch('/api/admin/documents/disbursements', {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ ...disForm, amount: amt }),
    });
    const data = await res.json();
    if (!res.ok) {
      setFormErr(data.error || 'Error creating disbursement');
      return;
    }
    onNotify(isEn ? `Voucher ${data.voucher_number} created.` : `تم إنشاء وصل الصرف الداخلي برقم ${data.voucher_number}.`);
    setDisForm((prev) => ({ ...prev, amount: '', description: '', beneficiary_name: '', government_entity: '' }));
    setSelectedDis(data);
    await onRefresh();
  };

  const handleDisWorkflow = async (id: string, targetStatus: string) => {
    if (['reversed', 'cancelled'].includes(targetStatus) && reversalReason.trim().length < 3) {
      setFormErr(isEn ? 'Enter cancellation reason first.' : 'يرجى كتابة سبب الإلغاء أو العكس أولاً.');
      return;
    }
    setFormErr('');
    const res = await fetch(`/api/admin/documents/disbursements/${id}/workflow`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ targetStatus, reason: reversalReason.trim() }),
    });
    const data = await res.json();
    if (!res.ok) {
      setFormErr(data.error || 'Workflow error');
      return;
    }
    setReversalReason('');
    setSelectedDis(data);
    onNotify(isEn ? 'Voucher status updated.' : 'تم تحديث حالة وصل الصرف بنجاح.');
    await onRefresh();
  };

  const handleUploadGovReceipt = async (disId: string, file: File) => {
    setUploadingId(disId);
    const fd = new FormData();
    fd.append('file', file);
    fd.append('entity_type', 'disbursement_vouchers');
    fd.append('entity_id', disId);
    fd.append('attachment_kind', 'gov_receipt');
    const res = await fetch('/api/admin/documents/attachments/upload', {
      method: 'POST',
      headers: { Authorization: `Bearer ${authToken}` },
      body: fd,
    });
    setUploadingId(null);
    if (res.ok) {
      onNotify(
        isEn
          ? 'Original government receipt attached securely.'
          : 'تم إرفاق صورة الإيصال الحكومي الأصلي وحمايتها بنجاح.'
      );
      await onRefresh();
    }
  };

  const liveAmountNum = Number(recForm.amount) || 0;
  const activeClientForPreview = (id: string) => clients.find((c) => c.id === id);

  if (mode === 'receipts') {
    const clientObj = selectedReceipt ? activeClientForPreview(selectedReceipt.client_id) : null;
    return (
      <div className="space-y-6">
        {formErr && (
          <div role="alert" className="rounded-xl border border-red-400/40 bg-red-950/50 px-4 py-2.5 text-xs text-red-200 flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{formErr}</span>
          </div>
        )}

        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          {/* Create Form */}
          <form onSubmit={handleCreateReceipt} className="xl:col-span-5 rounded-2xl border border-white/10 bg-[#161920] p-5 space-y-3">
            <div className="flex items-center gap-2 text-sm font-bold text-[#B89A62]">
              <Receipt className="h-4 w-4" />
              <span>{isEn ? 'Issue Official Cash Receipt (LH-REC)' : 'إصدار وصل قبض رسمي (LH-REC)'}</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="sm:col-span-2">
                <label className="block text-[#E8E6E1]/80 mb-1">{isEn ? 'Client *' : 'العميل *'}</label>
                <select
                  required
                  value={recForm.client_id}
                  onChange={(e) => setRecForm({ ...recForm, client_id: e.target.value, contract_id: '' })}
                  className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white"
                >
                  <option value="">{isEn ? '— Select client —' : '— اختر العميل —'}</option>
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.full_name} ({c.client_code})
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[#E8E6E1]/80 mb-1">{isEn ? 'Linked Contract (Optional)' : 'العقد المرتبط (اختياري)'}</label>
                <select
                  value={recForm.contract_id}
                  onChange={(e) => setRecForm({ ...recForm, contract_id: e.target.value })}
                  className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white"
                >
                  <option value="">{isEn ? '— None —' : '— دون ربط بعقد —'}</option>
                  {contracts
                    .filter((ct) => !recForm.client_id || ct.client_id === recForm.client_id)
                    .map((ct) => (
                      <option key={ct.id} value={ct.id}>
                        {ct.contract_number || ct.title} ({formatMoney(ct.fee_amount, ct.currency)})
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label className="block text-[#E8E6E1]/80 mb-1">{isEn ? 'Fund Classification *' : 'تصنيف المبلغ *'}</label>
                <select
                  value={recForm.fund_bucket}
                  onChange={(e) => setRecForm({ ...recForm, fund_bucket: e.target.value as any })}
                  className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white"
                >
                  <option value="firm_fee">{isEn ? 'Firm Legal Fee' : 'أتعاب الشركة'}</option>
                  <option value="client_trust_fund">{isEn ? 'Client Trust / Gov Fee Advance' : 'أمانة رسوم لحساب العميل'}</option>
                </select>
              </div>

              <div>
                <label className="block text-[#E8E6E1]/80 mb-1">{isEn ? 'Currency' : 'العملة'}</label>
                <select
                  value={recForm.currency}
                  onChange={(e) => setRecForm({ ...recForm, currency: e.target.value as CurrencyCode })}
                  className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white"
                >
                  <option value="IQD">IQD</option>
                  <option value="USD">USD</option>
                </select>
              </div>

              <div>
                <label className="block text-[#E8E6E1]/80 mb-1">{isEn ? 'Amount Received *' : 'المبلغ المستلم *'}</label>
                <input
                  type="number"
                  min="1"
                  step="any"
                  required
                  value={recForm.amount}
                  onChange={(e) => setRecForm({ ...recForm, amount: e.target.value })}
                  className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white font-mono"
                />
              </div>

              <div>
                <label className="block text-[#E8E6E1]/80 mb-1">{isEn ? 'Payment Method' : 'طريقة الدفع'}</label>
                <select
                  value={recForm.payment_method}
                  onChange={(e) => setRecForm({ ...recForm, payment_method: e.target.value as ExtendedPaymentMethod })}
                  className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white"
                >
                  {Object.entries(EXTENDED_PAYMENT_METHOD_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {isEn ? v.en : v.ar}
                    </option>
                  ))}
                </select>
              </div>

              {liveAmountNum > 0 && (
                <div className="sm:col-span-2 rounded-lg border border-[#B89A62]/30 bg-[#111318] p-2.5 text-[11px] text-[#B89A62] space-y-0.5">
                  <p>{amountToArabicWords(liveAmountNum, recForm.currency)}</p>
                  <p dir="ltr" className="text-[#E8E6E1]/70">{amountToEnglishWords(liveAmountNum, recForm.currency)}</p>
                </div>
              )}

              <div className="sm:col-span-2">
                <label className="block text-[#E8E6E1]/80 mb-1">{isEn ? 'Receipt Reason' : 'سبب القبض'}</label>
                <select
                  value={recForm.receipt_reason}
                  onChange={(e) => {
                    const chosen = receiptReasons.find((r) => r.label_ar === e.target.value);
                    setRecForm({
                      ...recForm,
                      receipt_reason: e.target.value,
                      fund_bucket: chosen?.fund_bucket === 'client_trust_fund' ? 'client_trust_fund' : 'firm_fee',
                    });
                  }}
                  className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white"
                >
                  {receiptReasons.map((r) => (
                    <option key={r.id} value={r.label_ar}>
                      {isEn && r.label_en ? r.label_en : r.label_ar}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[#E8E6E1]/80 mb-1">{isEn ? 'Issue Date' : 'تاريخ الإصدار'}</label>
                <input
                  type="date"
                  value={recForm.issue_date}
                  onChange={(e) => setRecForm({ ...recForm, issue_date: e.target.value })}
                  className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white"
                />
              </div>

              <div>
                <label className="block text-[#E8E6E1]/80 mb-1">{isEn ? 'Print Language' : 'لغة الوصل'}</label>
                <select
                  value={recForm.language}
                  onChange={(e) => setRecForm({ ...recForm, language: e.target.value as 'ar' | 'en' })}
                  className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white"
                >
                  <option value="ar">العربية (RTL)</option>
                  <option value="en">English (LTR)</option>
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[#E8E6E1]/80 mb-1">{isEn ? 'Period / Description' : 'وصف المبلغ أو المرحلة المغطاة'}</label>
                <input
                  type="text"
                  value={recForm.description}
                  onChange={(e) => setRecForm({ ...recForm, description: e.target.value })}
                  className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white"
                />
              </div>

              {canApprove && (
                <label className="sm:col-span-2 flex items-center gap-2 text-[#E8E6E1] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={recForm.issue_immediately}
                    onChange={(e) => setRecForm({ ...recForm, issue_immediately: e.target.checked })}
                    className="accent-[#B89A62]"
                  />
                  <span>{isEn ? 'Approve & Issue Immediately to Client Ledger' : 'اعتماد وإصدار فوري مع ترحيل لكشف الحساب'}</span>
                </label>
              )}
            </div>

            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#B89A62] py-2.5 text-xs font-bold text-[#111318] hover:bg-[#cbb07d] cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>{isEn ? 'Generate Receipt Voucher' : 'إنشاء وصل القبض برقم تسلسلي'}</span>
            </button>
          </form>

          {/* Receipts List */}
          <div className="xl:col-span-7 space-y-2.5">
            {receipts.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-white/15 p-10 text-center text-xs text-[#E8E6E1]/60">
                {isEn ? 'No receipts issued yet.' : 'لا توجد وصولات قبض مسجلة بعد.'}
              </div>
            ) : (
              receipts.map((r) => (
                <div
                  key={r.id}
                  className={`rounded-xl border p-4 flex flex-wrap items-center justify-between gap-3 ${
                    selectedReceipt?.id === r.id ? 'border-[#B89A62] bg-[#1A1E27]' : 'border-white/10 bg-[#161920]'
                  }`}
                >
                  <div className="space-y-1 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span dir="ltr" className="font-mono font-bold text-[#B89A62]">{r.receipt_number}</span>
                      <span className="font-bold text-white">{r.client_name}</span>
                      <span className={`rounded px-2 py-0.5 text-[10px] font-semibold ${
                        r.status === 'issued' ? 'bg-emerald-900/60 text-emerald-300' : r.status === 'reversed' || r.status === 'cancelled' ? 'bg-red-900/60 text-red-300' : 'bg-white/10 text-[#E8E6E1]'
                      }`}>
                        {isEn
                          ? FINANCIAL_STATUS_LABELS[r.status as FinancialStatus]?.en || r.status
                          : FINANCIAL_STATUS_LABELS[r.status as FinancialStatus]?.ar || r.status}
                      </span>
                      <span className="text-[10px] rounded border border-white/15 px-1.5 py-0.5 text-[#E8E6E1]/70">
                        {r.fund_bucket === 'client_trust_fund' ? (isEn ? 'Client Trust' : 'أمانة عميل') : isEn ? 'Firm Fee' : 'أتعاب الشركة'}
                      </span>
                    </div>
                    <p className="text-[#E8E6E1]/70">
                      {r.receipt_reason} · {r.issue_date} · <strong className="text-white font-mono">{formatMoney(r.amount, r.currency)}</strong>
                      {r.remaining_balance > 0 && ` · ${isEn ? 'Remaining:' : 'المتبقي:'} ${formatMoney(r.remaining_balance, r.currency)}`}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setSelectedReceipt(r)}
                    className="rounded-lg border border-[#B89A62]/40 px-3 py-1.5 text-xs font-semibold text-[#B89A62] hover:bg-[#B89A62]/15 cursor-pointer"
                  >
                    {isEn ? 'Preview / Print' : 'معاينة وطباعة'}
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Selected Receipt Preview & Actions */}
        {selectedReceipt && (
          <div className="space-y-3 rounded-2xl border border-[#B89A62]/30 bg-[#161920] p-5">
            <div className="lh-no-print flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => { setUseOfficialVoucherCard(true); setCompactSlip(false); }}
                  className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer ${
                    useOfficialVoucherCard ? 'bg-[#B89A62] text-[#111318] font-bold' : 'border border-white/15 text-[#E8E6E1]'
                  }`}
                >
                  {isEn ? 'Official Receipt Card (A5)' : 'القالب الرسمي لوصل القبض (A5)'}
                </button>
                <button
                  type="button"
                  onClick={() => { setUseOfficialVoucherCard(false); setCompactSlip(false); }}
                  className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer ${
                    !useOfficialVoucherCard && !compactSlip ? 'bg-[#B89A62] text-[#111318] font-bold' : 'border border-white/15 text-[#E8E6E1]'
                  }`}
                >
                  {isEn ? 'A4 Letterhead' : 'ورقة A4 بالكليشة'}
                </button>
                <button
                  type="button"
                  onClick={() => { setUseOfficialVoucherCard(false); setCompactSlip(true); }}
                  className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer ${
                    !useOfficialVoucherCard && compactSlip ? 'bg-[#B89A62] text-[#111318] font-bold' : 'border border-white/15 text-[#E8E6E1]'
                  }`}
                >
                  {isEn ? 'Compact Slip' : 'إيصال مختصر'}
                </button>
                {canApprove && selectedReceipt.status !== 'issued' && !['reversed', 'cancelled'].includes(selectedReceipt.status) && (
                  <button
                    type="button"
                    onClick={() => handleReceiptWorkflow(selectedReceipt.id, 'issued')}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>{isEn ? 'Approve & Issue Receipt' : 'اعتماد وإصدار الوصل'}</span>
                  </button>
                )}
              </div>

              {canApprove && selectedReceipt.status === 'issued' && (
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={reversalReason}
                    onChange={(e) => setReversalReason(e.target.value)}
                    placeholder={isEn ? 'Mandatory reversal reason...' : 'سبب العكس / الإلغاء الإلزامي...'}
                    className="rounded-lg border border-red-400/30 bg-[#111318] px-3 py-1.5 text-xs text-white"
                  />
                  <button
                    type="button"
                    onClick={() => handleReceiptWorkflow(selectedReceipt.id, 'reversed')}
                    className="inline-flex items-center gap-1 rounded-lg bg-red-800 px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>{isEn ? 'Reverse Receipt' : 'عكس الوصل'}</span>
                  </button>
                </div>
              )}
            </div>

            {useOfficialVoucherCard ? (
              <OfficialReceiptVoucherCard
                receipt={selectedReceipt}
                clientObj={clientObj}
                language={selectedReceipt.language || 'ar'}
              />
            ) : (
            <DocumentA4Preview
              title={selectedReceipt.language === 'en' ? 'Receipt Voucher' : 'وصل قبض — Receipt Voucher'}
              referenceNumber={selectedReceipt.receipt_number}
              documentDate={selectedReceipt.issue_date}
              language={selectedReceipt.language || 'ar'}
              useLetterhead={useLetterhead}
              onToggleLetterhead={setUseLetterhead}
              compactSlip={compactSlip}
              showStamp={selectedReceipt.status === 'issued'}
              statusLabel={
                selectedReceipt.language === 'en'
                  ? FINANCIAL_STATUS_LABELS[selectedReceipt.status as FinancialStatus]?.en
                  : FINANCIAL_STATUS_LABELS[selectedReceipt.status as FinancialStatus]?.ar
              }
              signatureRight={{ role: selectedReceipt.language === 'en' ? 'Received By' : 'توقيع المستلم', name: selectedReceipt.received_by_name }}
              signatureLeft={{ role: selectedReceipt.language === 'en' ? 'Accountant / Manager' : 'توقيع المحاسب / المسؤول', name: selectedReceipt.accountant_name }}
            >
              <div className="space-y-4 text-[12.5px]">
                <div className="rounded-lg border border-[#B89A62]/60 bg-[#F7F5F0] p-4 grid grid-cols-2 gap-3">
                  <div>
                    <p className="text-[11px] text-[#292D33]/70">{selectedReceipt.language === 'en' ? 'Received From' : 'استلمنا من السيد / السادة'}</p>
                    <p className="font-bold text-[#0F223D] text-sm">{selectedReceipt.client_name || clientObj?.full_name}</p>
                    {(selectedReceipt.client_phone || clientObj?.phone) && (
                      <p dir="ltr" className="text-[11px] font-mono text-end">{selectedReceipt.client_phone || clientObj?.phone}</p>
                    )}
                  </div>
                  <div className="text-end">
                    <p className="text-[11px] text-[#292D33]/70">{selectedReceipt.language === 'en' ? 'Amount Received' : 'المبلغ المستلم'}</p>
                    <p dir="ltr" className="font-mono text-lg font-bold text-[#0F223D]">
                      {formatMoney(selectedReceipt.amount, selectedReceipt.currency)}
                    </p>
                  </div>
                </div>

                <table className="w-full border-collapse text-[12px]">
                  <tbody>
                    <tr>
                      <td className="border border-[#D8D3C8] bg-[#F7F5F0] px-3 py-2 font-bold w-40">
                        {selectedReceipt.language === 'en' ? 'Amount in Words' : 'المبلغ كتابةً'}
                      </td>
                      <td className="border border-[#D8D3C8] px-3 py-2">
                        {selectedReceipt.language === 'en' ? selectedReceipt.amount_words_en : selectedReceipt.amount_words_ar}
                      </td>
                    </tr>
                    <tr>
                      <td className="border border-[#D8D3C8] bg-[#F7F5F0] px-3 py-2 font-bold">
                        {selectedReceipt.language === 'en' ? 'Payment Method' : 'طريقة الدفع'}
                      </td>
                      <td className="border border-[#D8D3C8] px-3 py-2">
                        {selectedReceipt.language === 'en'
                          ? EXTENDED_PAYMENT_METHOD_LABELS[selectedReceipt.payment_method as ExtendedPaymentMethod]?.en || PAYMENT_METHOD_LABELS[selectedReceipt.payment_method as PaymentMethod]?.en
                          : EXTENDED_PAYMENT_METHOD_LABELS[selectedReceipt.payment_method as ExtendedPaymentMethod]?.ar || PAYMENT_METHOD_LABELS[selectedReceipt.payment_method as PaymentMethod]?.ar}
                      </td>
                    </tr>
                    <tr>
                      <td className="border border-[#D8D3C8] bg-[#F7F5F0] px-3 py-2 font-bold">
                        {selectedReceipt.language === 'en' ? 'Reason / Purpose' : 'وذلك عن / سبب القبض'}
                      </td>
                      <td className="border border-[#D8D3C8] px-3 py-2">
                        {selectedReceipt.receipt_reason} {selectedReceipt.description ? `— ${selectedReceipt.description}` : ''}
                      </td>
                    </tr>
                    <tr>
                      <td className="border border-[#D8D3C8] bg-[#F7F5F0] px-3 py-2 font-bold">
                        {selectedReceipt.language === 'en' ? 'Classification' : 'التبويب المحاسبي'}
                      </td>
                      <td className="border border-[#D8D3C8] px-3 py-2">
                        {selectedReceipt.fund_bucket === 'client_trust_fund'
                          ? selectedReceipt.language === 'en'
                            ? 'Client Trust Fund (Government Fees & Expenses — Separate from Firm Revenue)'
                            : 'أمانات ورسوم حكومية لحساب العميل (منفصلة عن إيرادات الشركة)'
                          : selectedReceipt.language === 'en'
                          ? 'Firm Legal Fee Revenue'
                          : 'أتعاب قانونية خاصة بشركة مطرقة القانون'}
                      </td>
                    </tr>
                    {selectedReceipt.fund_bucket === 'firm_fee' && (
                      <tr>
                        <td className="border border-[#D8D3C8] bg-[#F7F5F0] px-3 py-2 font-bold">
                          {selectedReceipt.language === 'en' ? 'Balance Summary' : 'ملخص الرصيد'}
                        </td>
                        <td className="border border-[#D8D3C8] px-3 py-2 font-mono text-[11.5px]">
                          {selectedReceipt.language === 'en'
                            ? `Prior Balance: ${formatMoney(selectedReceipt.previous_balance, selectedReceipt.currency)} | Remaining: ${formatMoney(selectedReceipt.remaining_balance, selectedReceipt.currency)}`
                            : `الرصيد السابق: ${formatMoney(selectedReceipt.previous_balance, selectedReceipt.currency)} | الرصيد المتبقي بعد القبض: ${formatMoney(selectedReceipt.remaining_balance, selectedReceipt.currency)}`}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>

                {selectedReceipt.reversal_reason && (
                  <div className="rounded border border-red-400 bg-red-50 p-2.5 text-[11px] font-bold text-red-900">
                    {selectedReceipt.language === 'en' ? 'REVERSED / CANCELLED:' : 'سجل معكوس / ملغي:'} {selectedReceipt.reversal_reason}
                  </div>
                )}
              </div>
            </DocumentA4Preview>
            )}
          </div>
        )}
      </div>
    );
  }

  // DISBURSEMENT VOUCHERS MODE
  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-amber-400/35 bg-amber-950/35 px-4 py-3 text-xs text-amber-100 flex items-start gap-2.5">
        <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
        <span>
          {isEn
            ? 'Important Control: Internal disbursement vouchers issued here document Law Hammer Co. expenses paid on behalf of clients and are NOT official government receipts. Always attach a scan of the original government receipt.'
            : 'ضابط رقابي مهم: وصل الصرف الصادر هنا هو وصل صرف داخلي صادر عن مطرقة القانون لإثبات عملية الصرف فقط، ولا يعد وصلاً حكومياً رسمياً. يجب إرفاق صورة الإيصال الحكومي الأصلي ضمن مستندات المصروف.'}
        </span>
      </div>

      {formErr && (
        <div role="alert" className="rounded-xl border border-red-400/40 bg-red-950/50 px-4 py-2.5 text-xs text-red-200">
          {formErr}
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <form onSubmit={handleCreateDisbursement} className="xl:col-span-5 rounded-2xl border border-white/10 bg-[#161920] p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-[#B89A62]">
            <Wallet className="h-4 w-4" />
            <span>{isEn ? 'New Disbursement Voucher (LH-DIS)' : 'إنشاء طلب / وصل صرف داخلي (LH-DIS)'}</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="sm:col-span-2">
              <label className="block text-[#E8E6E1]/80 mb-1">{isEn ? 'Client *' : 'العميل المعني بالمصروف *'}</label>
              <select
                required
                value={disForm.client_id}
                onChange={(e) => setDisForm({ ...disForm, client_id: e.target.value })}
                className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white"
              >
                <option value="">{isEn ? '— Select client —' : '— اختر العميل —'}</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>{c.full_name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[#E8E6E1]/80 mb-1">{isEn ? 'Beneficiary Name *' : 'اسم المستفيد *'}</label>
              <input
                type="text"
                required
                value={disForm.beneficiary_name}
                onChange={(e) => setDisForm({ ...disForm, beneficiary_name: e.target.value })}
                className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white"
              />
            </div>
            <div>
              <label className="block text-[#E8E6E1]/80 mb-1">{isEn ? 'Government Entity' : 'الجهة الحكومية'}</label>
              <input
                type="text"
                value={disForm.government_entity}
                onChange={(e) => setDisForm({ ...disForm, government_entity: e.target.value })}
                className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white"
              />
            </div>
            <div>
              <label className="block text-[#E8E6E1]/80 mb-1">{isEn ? 'Expense Type' : 'نوع الرسم / المصروف'}</label>
              <select
                value={disForm.expense_type}
                onChange={(e) => setDisForm({ ...disForm, expense_type: e.target.value })}
                className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white"
              >
                {expenseTypes.map((et) => (
                  <option key={et.id} value={et.label_ar}>
                    {isEn && et.label_en ? et.label_en : et.label_ar}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[#E8E6E1]/80 mb-1">{isEn ? 'Disbursement Date' : 'تاريخ الصرف'}</label>
              <input
                type="date"
                value={disForm.disbursement_date}
                onChange={(e) => setDisForm({ ...disForm, disbursement_date: e.target.value })}
                className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white"
              />
            </div>
            <div>
              <label className="block text-[#E8E6E1]/80 mb-1">{isEn ? 'Amount *' : 'المبلغ *'}</label>
              <input
                type="number"
                min="1"
                step="any"
                required
                value={disForm.amount}
                onChange={(e) => setDisForm({ ...disForm, amount: e.target.value })}
                className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white font-mono"
              />
            </div>
            <div>
              <label className="block text-[#E8E6E1]/80 mb-1">{isEn ? 'Currency' : 'العملة'}</label>
              <select
                value={disForm.currency}
                onChange={(e) => setDisForm({ ...disForm, currency: e.target.value as CurrencyCode })}
                className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white"
              >
                <option value="IQD">IQD</option>
                <option value="USD">USD</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[#E8E6E1]/80 mb-1">{isEn ? 'Description *' : 'وصف سبب الصرف *'}</label>
              <textarea
                rows={2}
                required
                value={disForm.description}
                onChange={(e) => setDisForm({ ...disForm, description: e.target.value })}
                className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white"
              />
            </div>
          </div>

          <button
            type="submit"
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#B89A62] py-2.5 text-xs font-bold text-[#111318] hover:bg-[#cbb07d] cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>{isEn ? 'Submit Disbursement Voucher' : 'إنشاء وصل صرف داخلي'}</span>
          </button>
        </form>

        <div className="xl:col-span-7 space-y-2.5">
          {disbursements.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-white/15 p-10 text-center text-xs text-[#E8E6E1]/60">
              {isEn ? 'No disbursement vouchers recorded yet.' : 'لا توجد وصولات صرف مسجلة بعد.'}
            </div>
          ) : (
            disbursements.map((d) => (
              <div
                key={d.id}
                className={`rounded-xl border p-4 flex flex-wrap items-center justify-between gap-3 ${
                  selectedDis?.id === d.id ? 'border-[#B89A62] bg-[#1A1E27]' : 'border-white/10 bg-[#161920]'
                }`}
              >
                <div className="space-y-1 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <span dir="ltr" className="font-mono font-bold text-[#B89A62]">{d.voucher_number}</span>
                    <span className="font-bold text-white">{d.client_name}</span>
                    <span className="rounded bg-white/10 px-2 py-0.5 text-[10px]">
                      {isEn
                        ? FINANCIAL_STATUS_LABELS[d.status as FinancialStatus]?.en || d.status
                        : FINANCIAL_STATUS_LABELS[d.status as FinancialStatus]?.ar || d.status}
                    </span>
                    {d.govAttachment && (
                      <a
                        href={d.govAttachment.signedUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded bg-emerald-900/50 px-2 py-0.5 text-[10px] text-emerald-300 hover:underline"
                      >
                        <ExternalLink className="h-3 w-3" />
                        <span>{isEn ? 'Gov Receipt Attached' : 'الإيصال الحكومي مرفق'}</span>
                      </a>
                    )}
                  </div>
                  <p className="text-[#E8E6E1]/70">
                    {d.expense_type} · {d.beneficiary_name} · <strong className="text-white font-mono">{formatMoney(d.amount, d.currency)}</strong>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-2.5 py-1.5 text-[11px] text-[#E8E6E1] hover:border-[#B89A62] cursor-pointer">
                    <FileUp className="h-3.5 w-3.5 text-[#B89A62]" />
                    <span>
                      {uploadingId === d.id
                        ? '...'
                        : isEn
                        ? 'Attach Gov Receipt'
                        : 'إرفاق إيصال حكومي'}
                    </span>
                    <input
                      type="file"
                      accept=".pdf,.jpg,.jpeg,.png,.webp"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void handleUploadGovReceipt(d.id, f);
                        e.target.value = '';
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => setSelectedDis(d)}
                    className="rounded-lg border border-[#B89A62]/40 px-3 py-1.5 text-xs font-semibold text-[#B89A62] cursor-pointer"
                  >
                    {isEn ? 'Preview / Print' : 'معاينة وطباعة'}
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {selectedDis && (
        <div className="space-y-3 rounded-2xl border border-[#B89A62]/30 bg-[#161920] p-5">
          <div className="lh-no-print flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-2">
              {canApprove && selectedDis.status === 'draft' && (
                <button
                  type="button"
                  onClick={() => handleDisWorkflow(selectedDis.id, 'approved')}
                  className="rounded-lg bg-[#B89A62] px-3 py-1.5 text-xs font-bold text-[#111318] cursor-pointer"
                >
                  {isEn ? 'Approve Disbursement' : 'اعتماد الصرف'}
                </button>
              )}
              {canApprove && ['draft', 'reviewed', 'approved'].includes(selectedDis.status) && (
                <button
                  type="button"
                  onClick={() => handleDisWorkflow(selectedDis.id, 'paid')}
                  className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
                >
                  {isEn ? 'Mark Paid & Post to Statement' : 'تسجيل الدفع والترحيل لكشف الحساب'}
                </button>
              )}
            </div>
            {canApprove && !['cancelled', 'reversed'].includes(selectedDis.status) && (
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={reversalReason}
                  onChange={(e) => setReversalReason(e.target.value)}
                  placeholder={isEn ? 'Cancel reason...' : 'سبب الإلغاء...'}
                  className="rounded-lg border border-red-400/30 bg-[#111318] px-3 py-1.5 text-xs text-white"
                />
                <button
                  type="button"
                  onClick={() => handleDisWorkflow(selectedDis.id, 'cancelled')}
                  className="rounded-lg bg-red-800 px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
                >
                  {isEn ? 'Cancel Voucher' : 'إلغاء'}
                </button>
              </div>
            )}
          </div>

          <DocumentA4Preview
            title={isEn ? 'Payment / Disbursement Voucher' : 'وصل صرف داخلي — Disbursement Voucher'}
            referenceNumber={selectedDis.voucher_number}
            documentDate={selectedDis.disbursement_date}
            language={selectedDis.language || 'ar'}
            useLetterhead={useLetterhead}
            onToggleLetterhead={setUseLetterhead}
            showStamp={selectedDis.status === 'paid' || selectedDis.status === 'approved'}
            internalVoucherWarning
            signatureRight={{ role: isEn ? 'Executed By' : 'توقيع المنفذ / المستلم', name: selectedDis.executed_by_name }}
            signatureLeft={{ role: isEn ? 'Approved By' : 'توقيع المسؤول المعتمد', name: selectedDis.approved_by_name || '' }}
          >
            <table className="w-full border-collapse text-[12px]">
              <tbody>
                <tr>
                  <td className="border border-[#D8D3C8] bg-[#F7F5F0] px-3 py-2 font-bold w-44">{isEn ? 'Client Account' : 'حساب العميل'}</td>
                  <td className="border border-[#D8D3C8] px-3 py-2 font-bold">{selectedDis.client_name}</td>
                </tr>
                <tr>
                  <td className="border border-[#D8D3C8] bg-[#F7F5F0] px-3 py-2 font-bold">{isEn ? 'Beneficiary' : 'المستفيد'}</td>
                  <td className="border border-[#D8D3C8] px-3 py-2">{selectedDis.beneficiary_name}</td>
                </tr>
                <tr>
                  <td className="border border-[#D8D3C8] bg-[#F7F5F0] px-3 py-2 font-bold">{isEn ? 'Government Entity' : 'الجهة الحكومية'}</td>
                  <td className="border border-[#D8D3C8] px-3 py-2">{selectedDis.government_entity || '—'}</td>
                </tr>
                <tr>
                  <td className="border border-[#D8D3C8] bg-[#F7F5F0] px-3 py-2 font-bold">{isEn ? 'Expense Type' : 'نوع المصروف'}</td>
                  <td className="border border-[#D8D3C8] px-3 py-2">{selectedDis.expense_type}</td>
                </tr>
                <tr>
                  <td className="border border-[#D8D3C8] bg-[#F7F5F0] px-3 py-2 font-bold">{isEn ? 'Amount' : 'المبلغ'}</td>
                  <td className="border border-[#D8D3C8] px-3 py-2 font-mono font-bold text-[#0F223D]">
                    {formatMoney(selectedDis.amount, selectedDis.currency)}
                  </td>
                </tr>
                <tr>
                  <td className="border border-[#D8D3C8] bg-[#F7F5F0] px-3 py-2 font-bold">{isEn ? 'Amount in Words' : 'المبلغ كتابةً'}</td>
                  <td className="border border-[#D8D3C8] px-3 py-2">
                    {selectedDis.language === 'en' ? selectedDis.amount_words_en : selectedDis.amount_words_ar}
                  </td>
                </tr>
                <tr>
                  <td className="border border-[#D8D3C8] bg-[#F7F5F0] px-3 py-2 font-bold">{isEn ? 'Purpose' : 'وصف سبب الصرف'}</td>
                  <td className="border border-[#D8D3C8] px-3 py-2">{selectedDis.description}</td>
                </tr>
              </tbody>
            </table>
          </DocumentA4Preview>
        </div>
      )}
    </div>
  );
};

export const ClientStatementView: React.FC<{
  client: any;
  authToken: string;
  isEn: boolean;
  onNotify: (msg: string) => void;
}> = ({ client, authToken, isEn, onNotify }) => {
  const [currency, setCurrency] = useState<CurrencyCode>('IQD');
  const [statementData, setStatementData] = useState<any | null>(null);
  const [useLetterhead, setUseLetterhead] = useState(true);
  const [savedRef, setSavedRef] = useState<string | null>(null);

  const loadStatement = async (cur = currency) => {
    const res = await fetch(`/api/admin/documents/clients/${client.id}/statement?currency=${cur}`, {
      headers: { Authorization: `Bearer ${authToken}` },
    });
    if (res.ok) setStatementData(await res.json());
  };

  React.useEffect(() => {
    void loadStatement(currency);
  }, [client.id, currency]);

  const handleSaveSnapshot = async () => {
    const res = await fetch(`/api/admin/documents/clients/${client.id}/statement/save`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${authToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ currency }),
    });
    if (res.ok) {
      const data = await res.json();
      setSavedRef(data.statement_number);
      onNotify(isEn ? `Statement ${data.statement_number} archived.` : `تم حفظ وأرشفة كشف الحساب برقم ${data.statement_number}.`);
    }
  };

  const sum = statementData?.summary;

  return (
    <div className="space-y-4">
      <div className="lh-no-print flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs">
          <FileSpreadsheet className="h-4 w-4 text-[#B89A62]" />
          <select
            value={currency}
            onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
            className="rounded-lg border border-white/15 bg-[#111318] px-3 py-1.5 text-white"
          >
            <option value="IQD">IQD</option>
            <option value="USD">USD</option>
          </select>
        </div>
        <button
          type="button"
          onClick={handleSaveSnapshot}
          className="rounded-lg bg-[#B89A62] px-3.5 py-1.5 text-xs font-bold text-[#111318] cursor-pointer"
        >
          {isEn ? 'Issue & Archive Statement (LH-STM)' : 'إصدار وأرشفة كشف الحساب (LH-STM)'}
        </button>
      </div>

      {sum && (
        <DocumentA4Preview
          title={isEn ? `Client Financial Statement — ${client.full_name}` : `كشف الحساب المالي للعميل — ${client.full_name}`}
          referenceNumber={savedRef}
          documentDate={new Date().toISOString().slice(0, 10)}
          language={isEn ? 'en' : 'ar'}
          useLetterhead={useLetterhead}
          onToggleLetterhead={setUseLetterhead}
          showStamp={Boolean(savedRef)}
          signatureRight={{ role: isEn ? 'Accountant' : 'المحاسب المالي' }}
          signatureLeft={{ role: isEn ? 'Managing Director' : 'المدير العام' }}
        >
          <div className="space-y-4 text-[11.5px]">
            {/* Strict Separation Summary Boxes */}
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded border border-[#0F223D]/30 bg-[#F7F5F0] p-3 space-y-1">
                <p className="font-bold text-[#0F223D] text-[12px]">
                  {isEn ? '1. Firm Legal Fees (Revenue)' : 'أولاً: أتعاب شركة مطرقة القانون'}
                </p>
                <p>{isEn ? 'Agreed Fees:' : 'إجمالي الأتعاب المتفق عليها:'} <strong className="font-mono">{formatMoney(sum.totalAgreedFees, currency)}</strong></p>
                <p>{isEn ? 'Received Fees:' : 'المقبوض من الأتعاب:'} <strong className="font-mono">{formatMoney(sum.totalFeeReceipts, currency)}</strong></p>
                <p className="text-[#0F223D] font-bold">
                  {isEn ? 'Remaining Firm Fees Due:' : 'المتبقي من الأتعاب:'} <span className="font-mono">{formatMoney(sum.remainingFirmFeesDue, currency)}</span>
                </p>
              </div>
              <div className="rounded border border-[#B89A62]/60 bg-amber-50/70 p-3 space-y-1">
                <p className="font-bold text-amber-950 text-[12px]">
                  {isEn ? '2. Client Trust & Gov Expenses (Separate)' : 'ثانياً: أمانات ومصروفات حكومية لحساب العميل'}
                </p>
                <p>{isEn ? 'Client Funds Received:' : 'المبالغ المستلمة لحساب العميل:'} <strong className="font-mono">{formatMoney(sum.totalClientFundsReceived, currency)}</strong></p>
                <p>{isEn ? 'Actual Disbursed:' : 'المصروف فعلياً:'} <strong className="font-mono">{formatMoney(sum.totalActualDisbursed, currency)}</strong></p>
                <p className="font-bold">
                  {sum.clientFundsBalance >= 0
                    ? isEn ? 'Remaining Trust / Refundable:' : 'رصيد أمانات متبقي / مسترد:'
                    : isEn ? 'Client Reimbursement Due:' : 'مستحق للعميل سداده عن مصروفات:'}{' '}
                  <span className="font-mono">{formatMoney(Math.abs(sum.clientFundsBalance), currency)}</span>
                </p>
              </div>
            </div>

            <div className="rounded border border-[#0F223D] bg-[#0F223D] text-white px-4 py-2.5 flex items-center justify-between font-bold text-[12px]">
              <span>{isEn ? 'Net Total Outstanding from Client' : 'صافي إجمالي المبالغ المستحقة بذمة العميل'}</span>
              <span dir="ltr" className="font-mono text-[#B89A62]">{formatMoney(sum.netTotalOutstandingFromClient, currency)}</span>
            </div>

            <table className="w-full border-collapse text-[11px]">
              <thead>
                <tr>
                  <th className="border border-[#0F223D] bg-[#0F223D] text-white px-2 py-1.5 text-start">{isEn ? 'Date' : 'التاريخ'}</th>
                  <th className="border border-[#0F223D] bg-[#0F223D] text-white px-2 py-1.5 text-start">{isEn ? 'Ref' : 'الرقم'}</th>
                  <th className="border border-[#0F223D] bg-[#0F223D] text-white px-2 py-1.5 text-start">{isEn ? 'Description' : 'البيان'}</th>
                  <th className="border border-[#0F223D] bg-[#0F223D] text-white px-2 py-1.5 text-start">{isEn ? 'Amount' : 'المبلغ'}</th>
                  <th className="border border-[#0F223D] bg-[#0F223D] text-white px-2 py-1.5 text-start">{isEn ? 'Status' : 'الحالة'}</th>
                </tr>
              </thead>
              <tbody>
                {(statementData?.transactions || []).length === 0 ? (
                  <tr>
                    <td colSpan={5} className="border border-[#D8D3C8] px-3 py-4 text-center text-[#292D33]/70">
                      {isEn ? 'No financial transactions recorded yet.' : 'لا توجد حركات مالية مسجلة لهذا العميل بعد.'}
                    </td>
                  </tr>
                ) : (
                  statementData.transactions.map((tx: any) => (
                    <tr key={tx.id}>
                      <td className="border border-[#D8D3C8] px-2 py-1.5 font-mono">{tx.transaction_date}</td>
                      <td className="border border-[#D8D3C8] px-2 py-1.5 font-mono">{tx.reference_number || '—'}</td>
                      <td className="border border-[#D8D3C8] px-2 py-1.5">{tx.description}</td>
                      <td className="border border-[#D8D3C8] px-2 py-1.5 font-mono">{formatMoney(tx.amount, tx.currency)}</td>
                      <td className="border border-[#D8D3C8] px-2 py-1.5">{tx.status}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </DocumentA4Preview>
      )}
    </div>
  );
};
