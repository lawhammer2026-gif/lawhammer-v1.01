import type { UserRole } from './domain';

export const OFFICIAL_LETTERHEAD_PATH = '/assets/aistudio/law_hammer_letterhead_A4_d2656ef9.png';

export const OFFICIAL_BRAND_COLORS = {
  gold: '#B89A62',
  navy: '#0F223D',
  obsidian: '#111318',
  white: '#FFFFFF',
  ivory: '#F7F5F0',
};

export type DocumentCategory =
  | 'pleading'
  | 'correspondence'
  | 'power_of_attorney'
  | 'contract'
  | 'receipt'
  | 'disbursement'
  | 'disbursement_schedule'
  | 'statement'
  | 'fee_demand'
  | 'fee_settlement'
  | 'work_report'
  | 'custom';

export type DocumentStatus =
  | 'draft'
  | 'under_review'
  | 'director_review'
  | 'approved'
  | 'issued'
  | 'archived'
  | 'cancelled';

export type SequenceDocType = 'REC' | 'DIS' | 'CON' | 'LEG' | 'LET' | 'POA' | 'STM' | 'CLM' | 'SET' | 'RPT' | 'DOC';

export type ContractStatus =
  | 'draft'
  | 'pending_review'
  | 'pending_client_approval'
  | 'ready_for_signature'
  | 'signed'
  | 'active'
  | 'expired'
  | 'terminated'
  | 'cancelled';

export type FinancialStatus = 'draft' | 'reviewed' | 'approved' | 'paid' | 'issued' | 'reversed' | 'cancelled';

export type ClientType = 'company' | 'office' | 'individual' | 'organization';

export type CurrencyCode = 'IQD' | 'USD';

export type PaymentMethod = 'cash' | 'bank_transfer' | 'electronic' | 'other';

export const DOCUMENT_CATEGORY_META: Record<
  DocumentCategory,
  { ar: string; en: string; seqCode: SequenceDocType; group: 'legal' | 'financial' | 'contract' }
> = {
  pleading: { ar: 'المذكرات والطلبات القانونية', en: 'Legal Pleadings & Court Petitions', seqCode: 'LEG', group: 'legal' },
  correspondence: { ar: 'المخاطبات والكتب الرسمية', en: 'Official Correspondence & Letters', seqCode: 'LET', group: 'legal' },
  power_of_attorney: { ar: 'الوكالات والتفويضات والنماذج القانونية', en: 'Powers of Attorney & Authorizations', seqCode: 'POA', group: 'legal' },
  contract: { ar: 'العقود والاتفاقيات', en: 'Contracts & Agreements', seqCode: 'CON', group: 'contract' },
  receipt: { ar: 'وصولات القبض', en: 'Cash Receipts', seqCode: 'REC', group: 'financial' },
  disbursement: { ar: 'وصولات الصرف', en: 'Disbursement Vouchers', seqCode: 'DIS', group: 'financial' },
  disbursement_schedule: { ar: 'جدول صرف', en: 'Disbursement Schedule', seqCode: 'DIS', group: 'financial' },
  statement: { ar: 'كشوف الحسابات المالية للعملاء', en: 'Client Financial Statements', seqCode: 'STM', group: 'financial' },
  fee_demand: { ar: 'إشعارات المطالبة المالية', en: 'Fee Demand Notices', seqCode: 'CLM', group: 'financial' },
  fee_settlement: { ar: 'إشعارات تسديد الأتعاب', en: 'Fee Settlement Notices', seqCode: 'SET', group: 'financial' },
  work_report: { ar: 'تقارير الأعمال والخدمات القانونية', en: 'Legal Work & Service Reports', seqCode: 'RPT', group: 'legal' },
  custom: { ar: 'مستندات أخرى مخصصة', en: 'Custom Documents', seqCode: 'DOC', group: 'legal' },
};

export const PLEADING_SUBTYPES = [
  { id: 'court_petition', ar: 'طلب إلى المحكمة', en: 'Court Petition' },
  { id: 'statement_of_claim', ar: 'لائحة دعوى', en: 'Statement of Claim' },
  { id: 'defense_brief', ar: 'لائحة جوابية', en: 'Defense / Reply Brief' },
  { id: 'legal_memo', ar: 'مذكرة قانونية', en: 'Legal Memorandum' },
  { id: 'adjournment_request', ar: 'طلب تأجيل أو تحديد موعد', en: 'Adjournment / Scheduling Request' },
  { id: 'certification_request', ar: 'طلب تصديق أو تزويد بمستندات', en: 'Certification / Document Request' },
  { id: 'gov_petition', ar: 'طلب إلى دائرة حكومية', en: 'Government Department Petition' },
  { id: 'official_letter', ar: 'كتاب مخاطبة رسمي', en: 'Official Letter' },
  { id: 'companies_registrar', ar: 'طلب إلى دائرة تسجيل الشركات', en: 'Companies Registrar Petition' },
  { id: 'tax_authority', ar: 'طلب إلى الهيئة العامة للضرائب', en: 'General Commission for Taxes Request' },
  { id: 'customs_authority', ar: 'طلب إلى الهيئة العامة للكمارك', en: 'General Commission for Customs Request' },
  { id: 'labor_ministry', ar: 'مخاطبة وزارة العمل والشؤون الاجتماعية', en: 'Ministry of Labor Correspondence' },
  { id: 'inquiry_followup', ar: 'كتاب استفسار ومتابعة', en: 'Inquiry & Follow-up Letter' },
  { id: 'official_legal_reply', ar: 'رد قانوني رسمي', en: 'Official Legal Reply' },
];

export const DOCUMENT_STATUS_LABELS: Record<DocumentStatus, { ar: string; en: string }> = {
  draft: { ar: 'مسودة', en: 'Draft' },
  under_review: { ar: 'مراجعة المحامي', en: 'Lawyer Review' },
  director_review: { ar: 'مراجعة المدير', en: 'Director Review' },
  approved: { ar: 'معتمد', en: 'Approved' },
  issued: { ar: 'صادر برقم رسمي', en: 'Issued' },
  archived: { ar: 'مؤرشف', en: 'Archived' },
  cancelled: { ar: 'ملغي', en: 'Cancelled' },
};

export const CONTRACT_STATUS_LABELS: Record<ContractStatus, { ar: string; en: string }> = {
  draft: { ar: 'مسودة', en: 'Draft' },
  pending_review: { ar: 'بانتظار المراجعة', en: 'Pending Review' },
  pending_client_approval: { ar: 'بانتظار موافقة العميل', en: 'Pending Client Approval' },
  ready_for_signature: { ar: 'جاهز للتوقيع', en: 'Ready for Signature' },
  signed: { ar: 'موقع', en: 'Signed' },
  active: { ar: 'ساري', en: 'Active' },
  expired: { ar: 'منتهي', en: 'Expired' },
  terminated: { ar: 'مفسوخ', en: 'Terminated' },
  cancelled: { ar: 'ملغي', en: 'Cancelled' },
};

export const FINANCIAL_STATUS_LABELS: Record<FinancialStatus, { ar: string; en: string }> = {
  draft: { ar: 'مسودة', en: 'Draft' },
  reviewed: { ar: 'تمت المراجعة', en: 'Reviewed' },
  approved: { ar: 'معتمد', en: 'Approved' },
  paid: { ar: 'مدفوع', en: 'Paid' },
  issued: { ar: 'صادر', en: 'Issued' },
  reversed: { ar: 'معكوس بقيد تصحيحي', en: 'Reversed' },
  cancelled: { ar: 'ملغي', en: 'Cancelled' },
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, { ar: string; en: string }> = {
  cash: { ar: 'نقداً', en: 'Cash' },
  bank_transfer: { ar: 'تحويل مصرفي', en: 'Bank Transfer' },
  electronic: { ar: 'دفع إلكتروني', en: 'Electronic Payment' },
  other: { ar: 'طريقة أخرى', en: 'Other Method' },
};

export const CLAUSE_CATEGORIES: Array<{ key: string; ar: string; en: string }> = [
  { key: 'scope_of_work', ar: '1. نطاق العمل والخدمات', en: '1. Scope of Work & Services' },
  { key: 'firm_obligations', ar: '2. التزامات الشركة', en: '2. Firm Obligations' },
  { key: 'client_obligations', ar: '3. التزامات العميل', en: '3. Client Obligations' },
  { key: 'fees_and_payment', ar: '4. الأتعاب وطريقة الدفع', en: '4. Fees & Payment Terms' },
  { key: 'gov_expenses', ar: '5. المصروفات والرسوم الحكومية', en: '5. Government Fees & Disbursements' },
  { key: 'required_documents', ar: '6. المستندات والمعلومات المطلوبة', en: '6. Required Documents & Information' },
  { key: 'confidentiality', ar: '7. السرية وحماية المعلومات', en: '7. Confidentiality & Data Protection' },
  { key: 'conflict_of_interest', ar: '8. تعارض المصالح', en: '8. Conflict of Interest' },
  { key: 'liability_limits', ar: '9. حدود المسؤولية وفق القانون', en: '9. Limitation of Liability' },
  { key: 'term_and_renewal', ar: '10. مدة العقد وتجديده', en: '10. Term & Renewal' },
  { key: 'termination', ar: '11. الإنهاء والفسخ', en: '11. Termination' },
  { key: 'information_delay', ar: '12. التأخر في تقديم المعلومات أو المستندات', en: '12. Delay in Providing Information' },
  { key: 'force_majeure', ar: '13. الظروف الطارئة والقوة القاهرة', en: '13. Force Majeure' },
  { key: 'dispute_resolution', ar: '14. تسوية النزاعات', en: '14. Dispute Resolution' },
  { key: 'governing_law', ar: '15. القانون الواجب التطبيق', en: '15. Governing Law' },
  { key: 'general_provisions', ar: '16. أحكام عامة', en: '16. General Provisions' },
  { key: 'client_special_terms', ar: '17. شروط إضافية خاصة بالعميل', en: '17. Client-Specific Special Terms' },
];

export const DYNAMIC_TEMPLATE_VARIABLES: Array<{ key: string; ar: string; en: string }> = [
  { key: 'client_name', ar: 'اسم العميل', en: 'Client Name' },
  { key: 'client_type', ar: 'نوع العميل', en: 'Client Type' },
  { key: 'company_name', ar: 'اسم الشركة', en: 'Company Name' },
  { key: 'document_number', ar: 'رقم المستند', en: 'Document Number' },
  { key: 'document_date', ar: 'تاريخ المستند', en: 'Document Date' },
  { key: 'case_number', ar: 'رقم الدعوى / القضية', en: 'Case Number' },
  { key: 'court_name', ar: 'اسم المحكمة أو الدائرة', en: 'Court / Department Name' },
  { key: 'lawyer_name', ar: 'اسم المحامي', en: 'Attorney Name' },
  { key: 'service_name', ar: 'اسم الخدمة القانونية', en: 'Service Name' },
  { key: 'amount', ar: 'المبلغ بالأرقام', en: 'Amount (Numeric)' },
  { key: 'amount_in_words', ar: 'المبلغ كتابةً', en: 'Amount in Words' },
  { key: 'contract_start_date', ar: 'تاريخ بداية العقد', en: 'Contract Start Date' },
  { key: 'contract_end_date', ar: 'تاريخ انتهاء العقد', en: 'Contract End Date' },
];

export const ENGAGEMENT_SCOPE_OPTIONS = [
  { key: 'consultations', ar: 'الاستشارات القانونية', en: 'Legal Consultations' },
  { key: 'contract_drafting', ar: 'مراجعة وصياغة العقود', en: 'Contract Drafting & Review' },
  { key: 'representation', ar: 'التمثيل القانوني', en: 'Legal Representation' },
  { key: 'litigation', ar: 'متابعة القضايا', en: 'Litigation Management' },
  { key: 'corporate', ar: 'خدمات الشركات', en: 'Corporate Services' },
  { key: 'commercial', ar: 'الخدمات التجارية', en: 'Commercial Advisory' },
  { key: 'claims', ar: 'المطالبات المالية', en: 'Financial Claims & Recovery' },
  { key: 'gov_followup', ar: 'المتابعة أمام الدوائر الحكومية', en: 'Government Department Follow-up' },
  { key: 'other', ar: 'خدمات قانونية أخرى', en: 'Other Legal Services' },
];

// =========================================================================
// Pure Role-Based Access Helpers (Used by both UI and Backend Enforcement)
// =========================================================================
export function canAccessDocumentsCenter(role: UserRole): boolean {
  return ['SUPER_ADMIN', 'DIRECTOR', 'ADMIN', 'LAWYER', 'ACCOUNTANT', 'EDITOR'].includes(role);
}

export function canAccessFinancialModule(role: UserRole): boolean {
  return ['SUPER_ADMIN', 'DIRECTOR', 'ADMIN', 'ACCOUNTANT'].includes(role);
}

export function canRequestDisbursement(role: UserRole): boolean {
  return ['SUPER_ADMIN', 'DIRECTOR', 'ADMIN', 'LAWYER', 'ACCOUNTANT'].includes(role);
}

export function canApproveFinancial(role: UserRole): boolean {
  return ['SUPER_ADMIN', 'DIRECTOR'].includes(role);
}

export function canApproveLegalDocument(role: UserRole): boolean {
  return ['SUPER_ADMIN', 'DIRECTOR', 'ADMIN'].includes(role);
}

export function canManageTemplatesAndClauses(role: UserRole): boolean {
  return ['SUPER_ADMIN', 'DIRECTOR', 'ADMIN', 'EDITOR'].includes(role);
}

export function canManageDocumentsSettings(role: UserRole): boolean {
  return ['SUPER_ADMIN', 'DIRECTOR'].includes(role);
}

// =========================================================================
// Dynamic Template Interpolation & Unresolved Variable Blocker
// =========================================================================
export function extractTemplateVariables(content: string): string[] {
  const regex = /\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g;
  const found = new Set<string>();
  let match: RegExpExecArray | null;
  while ((match = regex.exec(content || '')) !== null) {
    found.add(match[1]);
  }
  return Array.from(found);
}

export function interpolateDocumentTemplate(
  template: string,
  values: Record<string, string | number | null | undefined>
): { rendered: string; unresolved: string[] } {
  const unresolved = new Set<string>();
  const rendered = (template || '').replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_full, key: string) => {
    const raw = values[key];
    if (raw === undefined || raw === null || String(raw).trim() === '') {
      unresolved.add(key);
      return `{{${key}}}`;
    }
    return String(raw).trim();
  });
  return { rendered, unresolved: Array.from(unresolved) };
}

export function findUnresolvedVariables(content: string): string[] {
  return extractTemplateVariables(content);
}

// Safe HTML sanitizer for Rich Text Editor output (strict allowlist, no scripts/events/js URLs)
export function sanitizeRichHtml(input: string): string {
  if (!input) return '';
  let clean = String(input)
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(script|style|iframe|object|embed|form|input|button|meta|link|svg|math)[\s\S]*?<\/\1>/gi, '')
    .replace(/<(script|style|iframe|object|embed|form|input|button|meta|link|svg|math)[^>]*\/?>/gi, '');

  const ALLOWED_TAGS = new Set([
    'p', 'br', 'b', 'strong', 'i', 'em', 'u', 'h1', 'h2', 'h3', 'h4',
    'ul', 'ol', 'li', 'blockquote', 'table', 'thead', 'tbody', 'tr', 'th', 'td',
    'div', 'span', 'hr',
  ]);

  clean = clean.replace(/<\/?([a-zA-Z0-9]+)([^>]*)>/g, (full, tagRaw: string, attrsRaw: string) => {
    const tag = tagRaw.toLowerCase();
    if (!ALLOWED_TAGS.has(tag)) return '';
    if (full.startsWith('</')) return `</${tag}>`;

    const safeAttrs: string[] = [];
    const dirMatch = attrsRaw.match(/\bdir\s*=\s*["']?(rtl|ltr)["']?/i);
    if (dirMatch) safeAttrs.push(`dir="${dirMatch[1].toLowerCase()}"`);
    const alignMatch = attrsRaw.match(/\bstyle\s*=\s*["'][^"']*text-align\s*:\s*(left|right|center|justify)[^"']*["']/i);
    if (alignMatch) safeAttrs.push(`style="text-align:${alignMatch[1].toLowerCase()}"`);
    const colspanMatch = attrsRaw.match(/\bcolspan\s*=\s*["']?(\d{1,2})["']?/i);
    if (colspanMatch && (tag === 'td' || tag === 'th')) safeAttrs.push(`colspan="${colspanMatch[1]}"`);

    return `<${tag}${safeAttrs.length ? ' ' + safeAttrs.join(' ') : ''}>`;
  });

  return clean;
}

// =========================================================================
// Sequence Formatting (Format only; allocation MUST happen inside DB transaction!)
// =========================================================================
export function formatDocumentSequence(docType: SequenceDocType, year: number, seqNumber: number): string {
  return `LH-${docType}-${year}-${String(seqNumber).padStart(5, '0')}`;
}

// =========================================================================
// Arabic & English Number-to-Words (Tafqeet) for Official Receipts/Vouchers
// =========================================================================
const AR_ONES = ['', 'واحد', 'اثنان', 'ثلاثة', 'أربعة', 'خمسة', 'ستة', 'سبعة', 'ثمانية', 'تسعة'];
const AR_TEENS = [
  'عشرة', 'أحد عشر', 'اثنا عشر', 'ثلاثة عشر', 'أربعة عشر',
  'خمسة عشر', 'ستة عشر', 'سبعة عشر', 'ثمانية عشر', 'تسعة عشر',
];
const AR_TENS = ['', '', 'عشرون', 'ثلاثون', 'أربعون', 'خمسون', 'ستون', 'سبعون', 'ثمانون', 'تسعون'];
const AR_HUNDREDS = ['', 'مائة', 'مائتان', 'ثلاثمائة', 'أربعمائة', 'خمسمائة', 'ستمائة', 'سبعمائة', 'ثمانمائة', 'تسعمائة'];

function convertHundredsAr(n: number): string {
  const parts: string[] = [];
  const h = Math.floor(n / 100);
  const rem = n % 100;
  if (h > 0) parts.push(AR_HUNDREDS[h]);
  if (rem > 0) {
    if (rem < 10) parts.push(AR_ONES[rem]);
    else if (rem < 20) parts.push(AR_TEENS[rem - 10]);
    else {
      const o = rem % 10;
      const t = Math.floor(rem / 10);
      if (o > 0) parts.push(`${AR_ONES[o]} و${AR_TENS[t]}`);
      else parts.push(AR_TENS[t]);
    }
  }
  return parts.join(' و');
}

export function amountToArabicWords(amount: number, currency: CurrencyCode = 'IQD'): string {
  if (!Number.isFinite(amount) || amount < 0) return '';
  const integer = Math.floor(amount);
  const fraction = Math.round((amount - integer) * 100);
  const currencyName = currency === 'USD' ? 'دولار أمريكي' : 'دينار عراقي';
  const fracName = currency === 'USD' ? 'سنت' : 'فلس';

  if (integer === 0 && fraction === 0) return `صفر ${currencyName} لا غير`;

  const scales = [
    { val: 1_000_000_000, singular: 'مليار', dual: 'ملياران', plural: 'مليارات' },
    { val: 1_000_000, singular: 'مليون', dual: 'مليونان', plural: 'ملايين' },
    { val: 1_000, singular: 'ألف', dual: 'ألفان', plural: 'آلاف' },
  ];

  const parts: string[] = [];
  let rem = integer;
  for (const s of scales) {
    const q = Math.floor(rem / s.val);
    if (q > 0) {
      rem %= s.val;
      const lastTwo = q % 100;
      if (q === 1) parts.push(s.singular);
      else if (q === 2) parts.push(s.dual);
      else if (lastTwo >= 3 && lastTwo <= 10) parts.push(`${convertHundredsAr(q)} ${s.plural}`);
      else parts.push(`${convertHundredsAr(q)} ${s.singular}`);
    }
  }
  if (rem > 0) parts.push(convertHundredsAr(rem));

  let result = `${parts.join(' و')} ${currencyName}`;
  if (fraction > 0) {
    result += ` و${convertHundredsAr(fraction)} ${fracName}`;
  }
  return `${result} لا غير`;
}

const EN_ONES = [
  '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
  'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen',
  'Seventeen', 'Eighteen', 'Nineteen',
];
const EN_TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function convertHundredsEn(n: number): string {
  const parts: string[] = [];
  if (n >= 100) {
    parts.push(`${EN_ONES[Math.floor(n / 100)]} Hundred`);
    n %= 100;
  }
  if (n >= 20) {
    const t = Math.floor(n / 10);
    const o = n % 10;
    parts.push(o > 0 ? `${EN_TENS[t]}-${EN_ONES[o]}` : EN_TENS[t]);
  } else if (n > 0) {
    parts.push(EN_ONES[n]);
  }
  return parts.join(' ');
}

export function amountToEnglishWords(amount: number, currency: CurrencyCode = 'IQD'): string {
  if (!Number.isFinite(amount) || amount < 0) return '';
  const integer = Math.floor(amount);
  const fraction = Math.round((amount - integer) * 100);
  const currencyLabel = currency === 'USD' ? 'US Dollars' : 'Iraqi Dinars';
  const fracLabel = currency === 'USD' ? 'Cents' : 'Fils';

  if (integer === 0 && fraction === 0) return `Zero ${currencyLabel} Only`;

  const scales = [
    { val: 1_000_000_000, label: 'Billion' },
    { val: 1_000_000, label: 'Million' },
    { val: 1_000, label: 'Thousand' },
  ];

  const parts: string[] = [];
  let rem = integer;
  for (const s of scales) {
    const q = Math.floor(rem / s.val);
    if (q > 0) {
      rem %= s.val;
      parts.push(`${convertHundredsEn(q)} ${s.label}`);
    }
  }
  if (rem > 0) parts.push(convertHundredsEn(rem));

  let result = `${parts.join(' ')} ${currencyLabel}`;
  if (fraction > 0) {
    result += ` and ${convertHundredsEn(fraction)} ${fracLabel}`;
  }
  return `${result} Only`;
}

// =========================================================================
// Client Financial Statement Calculator (Strict Separation of Funds!)
// =========================================================================
export interface LedgerTransactionInput {
  id: string;
  transaction_type:
    | 'fee_agreed'
    | 'fee_receipt'
    | 'client_fund_received'
    | 'gov_expense_recorded'
    | 'disbursement_paid'
    | 'refund_to_client'
    | 'reversal';
  amount: number;
  status: string;
  currency?: string;
}

export interface ClientFinancialSummary {
  totalAgreedFees: number;
  totalFeeReceipts: number;
  totalClientFundsReceived: number;
  totalGovExpensesRecorded: number;
  totalActualDisbursed: number;
  totalRefunds: number;
  remainingFirmFeesDue: number;
  clientFundsBalance: number; // positive = held on behalf of client / refundable; negative = client owes reimbursement
  netTotalOutstandingFromClient: number;
}

export function calculateClientFinancialSummary(transactions: LedgerTransactionInput[]): ClientFinancialSummary {
  let totalAgreedFees = 0;
  let totalFeeReceipts = 0;
  let totalClientFundsReceived = 0;
  let totalGovExpensesRecorded = 0;
  let totalActualDisbursed = 0;
  let totalRefunds = 0;

  for (const tx of transactions) {
    if (tx.status === 'cancelled' || tx.status === 'reversed' || tx.status === 'draft') continue;
    const amt = Number(tx.amount) || 0;
    switch (tx.transaction_type) {
      case 'fee_agreed':
        totalAgreedFees += amt;
        break;
      case 'fee_receipt':
        totalFeeReceipts += amt;
        break;
      case 'client_fund_received':
        totalClientFundsReceived += amt;
        break;
      case 'gov_expense_recorded':
        totalGovExpensesRecorded += amt;
        break;
      case 'disbursement_paid':
        totalActualDisbursed += amt;
        break;
      case 'refund_to_client':
        totalRefunds += amt;
        break;
      default:
        break;
    }
  }

  const remainingFirmFeesDue = Math.max(0, totalAgreedFees - totalFeeReceipts);
  const clientFundsBalance = totalClientFundsReceived - totalActualDisbursed - totalRefunds;
  const reimbursementDue = clientFundsBalance < 0 ? Math.abs(clientFundsBalance) : 0;
  const netTotalOutstandingFromClient = remainingFirmFeesDue + reimbursementDue;

  return {
    totalAgreedFees,
    totalFeeReceipts,
    totalClientFundsReceived,
    totalGovExpensesRecorded,
    totalActualDisbursed,
    totalRefunds,
    remainingFirmFeesDue,
    clientFundsBalance,
    netTotalOutstandingFromClient,
  };
}

export function computeReceiptBalances(
  agreedTotal: number,
  priorPaidTotal: number,
  currentReceiptAmount: number
): { previousBalance: number; remainingBalance: number; isPartial: boolean } {
  const safeTotal = Math.max(0, Number(agreedTotal) || 0);
  const safePrior = Math.max(0, Number(priorPaidTotal) || 0);
  const safeCurrent = Math.max(0, Number(currentReceiptAmount) || 0);
  const previousBalance = Math.max(0, safeTotal - safePrior);
  const remainingBalance = Math.max(0, previousBalance - safeCurrent);
  return {
    previousBalance,
    remainingBalance,
    isPartial: remainingBalance > 0,
  };
}

export function formatMoney(amount: number, currency: CurrencyCode = 'IQD'): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: currency === 'USD' ? 2 : 0,
    maximumFractionDigits: currency === 'USD' ? 2 : 0,
  }).format(safe);
  return `${formatted} ${currency}`;
}
