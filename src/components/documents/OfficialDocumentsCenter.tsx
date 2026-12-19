import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Banknote,
  BarChart3,
  CalendarClock,
  CheckCircle2,
  ExternalLink,
  FileSignature,
  FileText,
  FileUp,
  FolderOpen,
  History,
  Plus,
  Receipt,
  Search,
  Settings2,
  ShieldCheck,
  Wallet,
  X,
} from 'lucide-react';
import {
  DOCUMENT_CATEGORY_META,
  DOCUMENT_STATUS_LABELS,
  PLEADING_SUBTYPES,
  canAccessFinancialModule,
  canApproveLegalDocument,
  canRequestDisbursement,
  findUnresolvedVariables,
  formatMoney,
  interpolateDocumentTemplate,
  type ClientType,
  type DocumentCategory,
  type DocumentStatus,
} from '../../lib/documents';
import { canViewFinancialReports } from '../../lib/accounting';
import { canAccessFinancialVouchers } from '../../lib/vouchers';
import {
  DEFAULT_DISBURSEMENT_TABLE_SETTINGS,
  computeDisbursementTable,
  createEmptyRow,
  validateDisbursementTable,
  type DisbursementTableRowInput,
  type DisbursementTableSettings,
} from '../../lib/disbursementTable';
import type { UserRole } from '../../lib/domain';
import { AdvancedAccountingModule } from './AdvancedAccountingModule';
import { ContractsModule } from './ContractsModule';
import { DisbursementItemsTableBuilder } from './DisbursementItemsTableBuilder';
import { buildDisbursementTablePrintBlocks } from './DisbursementTablePrintView';
import { DocumentA4Preview, splitRichHtmlToBlocks } from './DocumentA4Preview';
import { ClientStatementView, FinancialModules } from './FinancialModules';
import { RichTextEditor } from './RichTextEditor';
import { TemplatesAndClausesManager } from './TemplatesAndClausesManager';

const FinancialVouchersModule = React.lazy(() =>
  import('../vouchers/FinancialVouchersModule').then((m) => ({
    default: m.FinancialVouchersModule,
  }))
);

type DocCenterTab =
  | 'vouchers'
  | 'documents'
  | 'receipts'
  | 'disbursements'
  | 'recurring'
  | 'reports'
  | 'contracts'
  | 'clients'
  | 'templates'
  | 'audit';

interface OfficialDocumentsCenterProps {
  authToken: string;
  userRole: UserRole;
  isEn: boolean;
  onNotify: (msg: string) => void;
}

export const OfficialDocumentsCenter: React.FC<OfficialDocumentsCenterProps> = ({
  authToken,
  userRole,
  isEn,
  onNotify,
}) => {
  const canDocs = ['SUPER_ADMIN', 'DIRECTOR', 'ADMIN', 'LAWYER'].includes(userRole);
  const canVouchers = canAccessFinancialVouchers(userRole);
  const canFinance = canAccessFinancialModule(userRole);
  const canDisburse = canRequestDisbursement(userRole);
  const canReports = canViewFinancialReports(userRole);
  const canClients = ['SUPER_ADMIN', 'DIRECTOR', 'ADMIN', 'LAWYER', 'ACCOUNTANT'].includes(userRole);
  const canAudit = ['SUPER_ADMIN', 'DIRECTOR'].includes(userRole);
  const canApproveDoc = canApproveLegalDocument(userRole);

  const defaultTab: DocCenterTab = canDocs
    ? 'documents'
    : canFinance
    ? 'receipts'
    : 'templates';

  const [subTab, setSubTab] = useState<DocCenterTab>(defaultTab);
  const [clients, setClients] = useState<any[]>([]);
  const [templates, setTemplates] = useState<any[]>([]);
  const [clauses, setClauses] = useState<any[]>([]);
  const [documents, setDocuments] = useState<any[]>([]);
  const [contracts, setContracts] = useState<any[]>([]);
  const [receipts, setReceipts] = useState<any[]>([]);
  const [disbursements, setDisbursements] = useState<any[]>([]);
  const [lookups, setLookups] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');

  // Unified Search state
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<any | null>(null);
  const [searching, setSearching] = useState(false);

  // Legal Documents composer state
  const [editingDocId, setEditingDocId] = useState<string | null>(null);
  const [selectedDoc, setSelectedDoc] = useState<any | null>(null);
  const [docForm, setDocForm] = useState({
    category: 'correspondence' as DocumentCategory,
    subtype: 'official_letter',
    template_id: '',
    client_id: '',
    title: '',
    subject: '',
    language: 'ar' as 'ar' | 'en',
    document_date: new Date().toISOString().slice(0, 10),
    recipient_entity: '',
    recipient_name: '',
    legal_capacity: '',
    case_reference: '',
    court_name: '',
    lawyer_name: '',
    director_name: '',
    facts_text: '',
    legal_reasons_text: '',
    relief_requests_text: '',
    attachments_summary: '',
    body_html: '',
    use_letterhead: true,
    paper_orientation: 'portrait' as 'portrait' | 'landscape',
  });
  const [cancelReason, setCancelReason] = useState('');

  // Dynamic Disbursement Table Builder state (normalized structured rows — no HTML!)
  const [disbRows, setDisbRows] = useState<DisbursementTableRowInput[]>(() => [createEmptyRow()]);
  const [disbSettings, setDisbSettings] = useState<DisbursementTableSettings>(() => ({
    ...DEFAULT_DISBURSEMENT_TABLE_SETTINGS,
  }));
  const [loadingDisbTable, setLoadingDisbTable] = useState(false);

  // Client & Unified Dossier state
  const [clientForm, setClientForm] = useState({
    client_type: 'company' as ClientType,
    full_name: '',
    company_name: '',
    registration_number: '',
    representative_name: '',
    representative_title: '',
    phone: '',
    email: '',
    governorate: 'بغداد',
    address: '',
    notes: '',
  });
  const [activeDossier, setActiveDossier] = useState<any | null>(null);
  const [uploadingClientDoc, setUploadingClientDoc] = useState(false);

  const authHeaders = useMemo(
    () => ({ Authorization: `Bearer ${authToken}`, 'Content-Type': 'application/json' }),
    [authToken]
  );

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const h = { Authorization: `Bearer ${authToken}` };
      const reqs: Promise<Response | null>[] = [
        fetch('/api/admin/documents/templates', { headers: h }),
        fetch('/api/admin/documents/clauses', { headers: h }),
        fetch('/api/admin/documents/lookups', { headers: h }),
        canClients ? fetch('/api/admin/documents/clients', { headers: h }) : Promise.resolve(null),
        canDocs ? fetch('/api/admin/documents/documents', { headers: h }) : Promise.resolve(null),
        canClients ? fetch('/api/admin/documents/contracts', { headers: h }) : Promise.resolve(null),
        canFinance ? fetch('/api/admin/documents/receipts', { headers: h }) : Promise.resolve(null),
        canDisburse ? fetch('/api/admin/documents/disbursements', { headers: h }) : Promise.resolve(null),
        canAudit ? fetch('/api/admin/documents/audit-logs', { headers: h }) : Promise.resolve(null),
      ];
      const [tplRes, clRes, lkRes, cliRes, docRes, conRes, recRes, disRes, audRes] = await Promise.all(reqs);

      if (tplRes?.ok) setTemplates(await tplRes.json());
      if (clRes?.ok) setClauses(await clRes.json());
      if (lkRes?.ok) setLookups(await lkRes.json());
      if (cliRes?.ok) setClients(await cliRes.json());
      if (docRes?.ok) setDocuments(await docRes.json());
      if (conRes?.ok) setContracts(await conRes.json());
      if (recRes?.ok) setReceipts(await recRes.json());
      if (disRes?.ok) setDisbursements(await disRes.json());
      if (audRes?.ok) setAuditLogs(await audRes.json());
    } finally {
      setLoading(false);
    }
  }, [authToken, canAudit, canClients, canDisburse, canDocs, canFinance]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleGlobalSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) {
      setSearchResults(null);
      return;
    }
    setSearching(true);
    try {
      const res = await fetch(`/api/admin/documents/search?q=${encodeURIComponent(q)}`, {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.ok) setSearchResults(await res.json());
    } finally {
      setSearching(false);
    }
  };

  const applyTemplateToComposer = (templateId: string) => {
    const tpl = templates.find((t) => t.id === templateId);
    if (!tpl) {
      setDocForm((prev) => ({ ...prev, template_id: '' }));
      return;
    }
    const chosenClient = clients.find((c) => c.id === docForm.client_id);
    const rawBody = docForm.language === 'en' ? tpl.body_template_en || tpl.body_template_ar : tpl.body_template_ar;
    const { rendered } = interpolateDocumentTemplate(rawBody || '', {
      client_name: chosenClient?.full_name || '',
      client_type: chosenClient?.client_type || '',
      company_name: chosenClient?.company_name || '',
      document_date: docForm.document_date,
      case_number: docForm.case_reference,
      court_name: docForm.court_name,
      lawyer_name: docForm.lawyer_name,
    });
    setDocForm((prev) => ({
      ...prev,
      template_id: tpl.id,
      category: tpl.category,
      subtype: tpl.subtype || prev.subtype,
      title: prev.title || (docForm.language === 'en' && tpl.title_en ? tpl.title_en : tpl.title_ar),
      use_letterhead: tpl.use_letterhead !== 0,
      paper_orientation: tpl.orientation || 'portrait',
      body_html: rendered,
    }));
  };

  const liveDocVariables = useMemo(() => {
    const chosenClient = clients.find((c) => c.id === docForm.client_id);
    return {
      client_name: chosenClient?.full_name || '',
      client_type: chosenClient?.client_type || '',
      company_name: chosenClient?.company_name || '',
      document_number: selectedDoc?.document_number || '',
      document_date: docForm.document_date,
      case_number: docForm.case_reference,
      court_name: docForm.court_name,
      lawyer_name: docForm.lawyer_name,
    };
  }, [clients, docForm, selectedDoc]);

  const renderedBodyHtml = useMemo(() => {
    return interpolateDocumentTemplate(docForm.body_html || '', liveDocVariables).rendered;
  }, [docForm.body_html, liveDocVariables]);

  const unresolvedVars = useMemo(() => {
    return findUnresolvedVariables(
      `${renderedBodyHtml} ${docForm.facts_text} ${docForm.legal_reasons_text} ${docForm.relief_requests_text}`
    );
  }, [renderedBodyHtml, docForm.facts_text, docForm.legal_reasons_text, docForm.relief_requests_text]);

  const isDisbursementSchedule = docForm.category === 'disbursement_schedule';
  const isDocLocked = Boolean(selectedDoc && ['approved', 'issued', 'archived', 'cancelled'].includes(selectedDoc.status));

  const computedDisbTable = useMemo(
    () => computeDisbursementTable(disbRows, disbSettings),
    [disbRows, disbSettings]
  );

  const disbTableIssues = useMemo(
    () =>
      isDisbursementSchedule
        ? validateDisbursementTable(disbRows, disbSettings, { requireNonEmpty: false })
        : [],
    [isDisbursementSchedule, disbRows, disbSettings]
  );

  const disbApprovalIssues = useMemo(
    () =>
      isDisbursementSchedule
        ? validateDisbursementTable(disbRows, disbSettings, { requireNonEmpty: true })
        : [],
    [isDisbursementSchedule, disbRows, disbSettings]
  );

  const handleSaveDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    if (!docForm.title.trim()) {
      setErr(isEn ? 'Document title is required.' : 'عنوان المستند مطلوب.');
      return;
    }

    if (isDisbursementSchedule && disbTableIssues.length > 0) {
      setErr(isEn ? disbTableIssues[0].messageEn : disbTableIssues[0].messageAr);
      return;
    }

    const payload = {
      ...docForm,
      body_html: renderedBodyHtml,
      variables_json: liveDocVariables,
    };
    const res = await fetch(
      editingDocId ? `/api/admin/documents/documents/${editingDocId}` : '/api/admin/documents/documents',
      {
        method: editingDocId ? 'PUT' : 'POST',
        headers: authHeaders,
        body: JSON.stringify(payload),
      }
    );
    const data = await res.json();
    if (!res.ok) {
      setErr(data.error || 'Error saving document.');
      return;
    }

    // Persist structured normalized disbursement rows & settings via server-recalculated API
    if (isDisbursementSchedule && !['approved', 'issued', 'archived', 'cancelled'].includes(data.status)) {
      const tblRes = await fetch(`/api/admin/disbursement-tables/${data.id}`, {
        method: 'PUT',
        headers: authHeaders,
        body: JSON.stringify({
          rows: disbRows,
          settings: disbSettings,
        }),
      });
      const tblData = await tblRes.json();
      if (!tblRes.ok) {
        setErr(tblData.error || (isEn ? 'Failed to save disbursement table items.' : 'تعذر حفظ بنود جدول الصرف.'));
        setSelectedDoc(data);
        setEditingDocId(data.id);
        await loadAll();
        return;
      }
      if (tblData.settings) setDisbSettings(tblData.settings);
      setDisbRows(Array.isArray(tblData.rows) && tblData.rows.length > 0 ? tblData.rows : [createEmptyRow()]);
    }

    setSelectedDoc(data);
    setEditingDocId(data.id);
    onNotify(
      editingDocId
        ? isEn ? 'Document draft updated (new version saved).' : 'تم تحديث مسودة المستند وحفظ إصدار جديد.'
        : isEn ? 'Document draft created.' : 'تم إنشاء مسودة المستند الرسمي بنجاح.'
    );
    await loadAll();
  };

  const handleDocWorkflow = async (docId: string, targetStatus: DocumentStatus) => {
    if (targetStatus === 'cancelled' && cancelReason.trim().length < 3) {
      setErr(isEn ? 'Enter a cancellation reason first.' : 'يرجى كتابة سبب إلغاء المستند أولاً.');
      return;
    }
    setErr('');
    const res = await fetch(`/api/admin/documents/documents/${docId}/workflow`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ targetStatus, comment: cancelReason.trim() }),
    });
    const data = await res.json();
    if (!res.ok) {
      setErr(data.error || 'Workflow error');
      return;
    }
    setCancelReason('');
    setSelectedDoc(data);
    onNotify(
      data.document_number
        ? isEn ? `Status updated (${data.document_number}).` : `تم تحديث الحالة وإصدار الرقم الرسمي (${data.document_number}).`
        : isEn ? 'Document workflow updated.' : 'تم تحديث حالة المستند بنجاح.'
    );
    await loadAll();
  };

  const handleLogPrint = async () => {
    if (!selectedDoc?.id) return;
    await fetch(`/api/admin/documents/documents/${selectedDoc.id}/print-log`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ mode: docForm.use_letterhead ? 'letterhead' : 'white_paper' }),
    });
  };

  const handleLoadDocument = (d: any) => {
    setSelectedDoc(d);
    setEditingDocId(d.id);
    setErr('');
    setDocForm({
      category: d.category,
      subtype: d.subtype || 'official_letter',
      template_id: d.template_id || '',
      client_id: d.client_id || '',
      title: d.title || '',
      subject: d.subject || '',
      language: d.language || 'ar',
      document_date: d.document_date || new Date().toISOString().slice(0, 10),
      recipient_entity: d.recipient_entity || '',
      recipient_name: d.recipient_name || '',
      legal_capacity: d.legal_capacity || '',
      case_reference: d.case_reference || '',
      court_name: d.court_name || '',
      lawyer_name: d.lawyer_name || '',
      director_name: d.director_name || '',
      facts_text: d.facts_text || '',
      legal_reasons_text: d.legal_reasons_text || '',
      relief_requests_text: d.relief_requests_text || '',
      attachments_summary: d.attachments_summary || '',
      body_html: d.body_html || '',
      use_letterhead: d.use_letterhead !== 0,
      paper_orientation: d.paper_orientation || 'portrait',
    });

    if (d.category === 'disbursement_schedule') {
      setLoadingDisbTable(true);
      fetch(`/api/admin/disbursement-tables/${d.id}`, {
        headers: { Authorization: `Bearer ${authToken}` },
      })
        .then(async (r) => {
          if (!r.ok) return;
          const tbl = await r.json();
          if (tbl.settings) setDisbSettings(tbl.settings);
          setDisbRows(Array.isArray(tbl.rows) && tbl.rows.length > 0 ? tbl.rows : [createEmptyRow()]);
        })
        .finally(() => setLoadingDisbTable(false));
    } else {
      setDisbRows([createEmptyRow()]);
      setDisbSettings({ ...DEFAULT_DISBURSEMENT_TABLE_SETTINGS });
    }
  };

  const handleResetDocComposer = () => {
    setSelectedDoc(null);
    setEditingDocId(null);
    setErr('');
    setDisbRows([createEmptyRow()]);
    setDisbSettings({ ...DEFAULT_DISBURSEMENT_TABLE_SETTINGS });
    setDocForm({
      category: 'correspondence',
      subtype: 'official_letter',
      template_id: '',
      client_id: '',
      title: '',
      subject: '',
      language: isEn ? 'en' : 'ar',
      document_date: new Date().toISOString().slice(0, 10),
      recipient_entity: '',
      recipient_name: '',
      legal_capacity: '',
      case_reference: '',
      court_name: '',
      lawyer_name: '',
      director_name: '',
      facts_text: '',
      legal_reasons_text: '',
      relief_requests_text: '',
      attachments_summary: '',
      body_html: '',
      use_letterhead: true,
      paper_orientation: 'portrait',
    });
  };

  const handleCreateClient = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    const res = await fetch('/api/admin/documents/clients', {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify(clientForm),
    });
    const data = await res.json();
    if (!res.ok) {
      setErr(data.error || 'Error creating client.');
      return;
    }
    onNotify(isEn ? `Client file ${data.client_code} created.` : `تم إنشاء ملف العميل برقم ${data.client_code}.`);
    setClientForm({
      client_type: 'company',
      full_name: '',
      company_name: '',
      registration_number: '',
      representative_name: '',
      representative_title: '',
      phone: '',
      email: '',
      governorate: 'بغداد',
      address: '',
      notes: '',
    });
    await loadAll();
  };

  const openClientDossier = async (clientId: string) => {
    const res = await fetch(`/api/admin/documents/clients/${clientId}/dossier`, {
      headers: { Authorization: `Bearer ${authToken}` },
    });
    if (res.ok) {
      setActiveDossier(await res.json());
      setSubTab('clients');
      setSearchResults(null);
    }
  };

  const handleUploadClientAttachment = async (clientId: string, file: File) => {
    setUploadingClientDoc(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('entity_type', 'client');
      fd.append('entity_id', clientId);
      fd.append('attachment_kind', 'supporting');
      const res = await fetch('/api/admin/documents/attachments/upload', {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
        body: fd,
      });
      if (res.ok) {
        onNotify(isEn ? 'Attachment uploaded privately.' : 'تم رفع المرفق وحمايته برابط موقع.');
        await openClientDossier(clientId);
      }
    } finally {
      setUploadingClientDoc(false);
    }
  };

  const tabs: Array<{ id: DocCenterTab; icon: any; ar: string; en: string; show: boolean }> = [
    { id: 'vouchers', icon: Banknote, ar: 'السندات المالية (قبض / صرف)', en: 'Financial Vouchers', show: canVouchers },
    { id: 'documents', icon: FileText, ar: 'المستندات والمذكرات والكتب الرسمية', en: 'Legal Docs & Pleadings', show: canDocs },
    { id: 'receipts', icon: Receipt, ar: 'وصولات القبض', en: 'Cash Receipts', show: canFinance },
    { id: 'disbursements', icon: Wallet, ar: 'سندات الصرف المتقدمة', en: 'Disbursements', show: canDisburse },
    { id: 'recurring', icon: CalendarClock, ar: 'المصروفات الدورية', en: 'Recurring Expenses', show: canReports },
    { id: 'reports', icon: BarChart3, ar: 'التقارير والحسابات (12)', en: 'Reports & Accounting', show: canReports },
    { id: 'contracts', icon: FileSignature, ar: 'العقود والاتفاقيات', en: 'Contracts', show: canClients },
    { id: 'clients', icon: FolderOpen, ar: 'ملفات العملاء وكشف الحساب', en: 'Client Dossiers & Statements', show: canClients },
    { id: 'templates', icon: Settings2, ar: 'القوالب والشروط والإعدادات', en: 'Templates & Clauses', show: true },
    { id: 'audit', icon: History, ar: 'سجل تدقيق المستندات', en: 'Document Audit Log', show: canAudit },
  ];

  const isPleadingStyle = docForm.category === 'pleading' || docForm.category === 'correspondence';

  return (
    <div className="space-y-6">
      {/* Header & Unified Search */}
      <div className="lh-no-print rounded-2xl border border-[#B89A62]/30 bg-[#161920] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-[#B89A62]">
              <ShieldCheck className="h-5 w-5" />
              <h2 className="font-display text-lg font-bold text-white">
                {isEn ? 'Official Documents, Contracts & Financial Printing Center' : 'مركز المستندات الرسمية والعقود والطباعة المالية'}
              </h2>
            </div>
            <p className="text-xs text-[#E8E6E1]/70">
              {isEn
                ? 'Powered by the exact approved Law Hammer Co. A4 letterhead, transactional numbering, and strict role-based controls.'
                : 'مرتبط بالكليشة الرسمية المعتمدة لشركة مطرقة القانون مع ترقيم تسلسلي تلقائي وصلاحيات صارمة وفصل محاسبي للأمانات.'}
            </p>
          </div>

          {canClients && (
            <form onSubmit={handleGlobalSearch} className="flex w-full sm:w-auto items-center gap-2">
              <div className="relative flex-1 sm:w-72">
                <Search className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#B89A62]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={isEn ? 'Search client, phone, LH-REC, LH-CON...' : 'بحث شامل: عميل، هاتف، LH-REC، LH-CON...'}
                  className="w-full rounded-lg border border-white/15 bg-[#111318] ps-9 pe-3 py-2 text-xs text-white"
                />
              </div>
              <button
                type="submit"
                disabled={searching}
                className="rounded-lg bg-[#B89A62] px-3.5 py-2 text-xs font-bold text-[#111318] cursor-pointer"
              >
                {isEn ? 'Search' : 'بحث'}
              </button>
            </form>
          )}
        </div>

        {/* Search Results Panel */}
        {searchResults && (
          <div className="rounded-xl border border-[#B89A62]/40 bg-[#111318] p-4 space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-bold text-[#B89A62]">{isEn ? 'Search Results' : 'نتائج البحث الشامل'}</span>
              <button type="button" onClick={() => setSearchResults(null)} className="text-[#E8E6E1]/70 cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {searchResults.clients?.map((c: any) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => void openClientDossier(c.id)}
                  className="text-start rounded-lg border border-white/10 bg-[#161920] p-2.5 hover:border-[#B89A62] cursor-pointer"
                >
                  <p className="font-bold text-white">{c.full_name}</p>
                  <p className="font-mono text-[10px] text-[#B89A62]">{c.client_code} · {c.phone}</p>
                </button>
              ))}
              {searchResults.documents?.map((d: any) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => {
                    const full = documents.find((x) => x.id === d.id) || d;
                    handleLoadDocument(full);
                    setSubTab('documents');
                    setSearchResults(null);
                  }}
                  className="text-start rounded-lg border border-white/10 bg-[#161920] p-2.5 hover:border-[#B89A62] cursor-pointer"
                >
                  <p className="font-bold text-white">{d.title}</p>
                  <p className="font-mono text-[10px] text-[#B89A62]">{d.document_number || 'DRAFT'} · {d.status}</p>
                </button>
              ))}
              {searchResults.contracts?.map((ct: any) => (
                <div key={ct.id} className="rounded-lg border border-white/10 bg-[#161920] p-2.5">
                  <p className="font-bold text-white">{ct.title}</p>
                  <p className="font-mono text-[10px] text-[#B89A62]">{ct.contract_number || 'DRAFT'} · {formatMoney(ct.fee_amount, ct.currency)}</p>
                </div>
              ))}
              {searchResults.receipts?.map((r: any) => (
                <div key={r.id} className="rounded-lg border border-white/10 bg-[#161920] p-2.5">
                  <p className="font-bold text-white">{r.client_name}</p>
                  <p className="font-mono text-[10px] text-emerald-300">{r.receipt_number} · {formatMoney(r.amount, r.currency)}</p>
                </div>
              ))}
              {searchResults.disbursements?.map((v: any) => (
                <div key={v.id} className="rounded-lg border border-white/10 bg-[#161920] p-2.5">
                  <p className="font-bold text-white">{v.beneficiary_name}</p>
                  <p className="font-mono text-[10px] text-amber-300">{v.voucher_number} · {formatMoney(v.amount, v.currency)}</p>
                </div>
              ))}
            </div>
            {!searchResults.clients?.length &&
              !searchResults.documents?.length &&
              !searchResults.contracts?.length &&
              !searchResults.receipts?.length &&
              !searchResults.disbursements?.length && (
                <p className="text-[#E8E6E1]/60">{isEn ? 'No matching records found.' : 'لا توجد سجلات مطابقة لعبارة البحث.'}</p>
              )}
          </div>
        )}

        {/* Sub-tabs */}
        <div className="flex flex-wrap gap-2 border-t border-white/10 pt-3">
          {tabs
            .filter((t) => t.show)
            .map((t) => {
              const Icon = t.icon;
              const active = subTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  data-testid={`doc-tab-${t.id}`}
                  onClick={() => setSubTab(t.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer ${
                    active ? 'bg-[#B89A62] text-[#111318] font-bold' : 'bg-[#111318] text-[#E8E6E1] hover:bg-white/5'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{isEn ? t.en : t.ar}</span>
                </button>
              );
            })}
        </div>
      </div>

      {err && (
        <div role="alert" className="lh-no-print rounded-xl border border-red-400/40 bg-red-950/50 px-4 py-2.5 text-xs text-red-200 flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{err}</span>
        </div>
      )}

      {loading && (
        <div className="rounded-xl border border-white/10 bg-[#161920] p-6 text-center text-xs text-[#E8E6E1]/70">
          {isEn ? 'Loading Official Documents Center...' : 'جارٍ تحميل مركز المستندات الرسمية...'}
        </div>
      )}

      {/* TAB: OFFICIAL RECEIPT & PAYMENT VOUCHERS GENERATOR */}
      {!loading && subTab === 'vouchers' && canVouchers && (
        <React.Suspense
          fallback={
            <div className="rounded-xl border border-white/10 bg-[#161920] p-6 text-center text-xs text-[#E8E6E1]/70">
              {isEn ? 'Loading Financial Vouchers...' : 'جارٍ تحميل وحدة السندات المالية...'}
            </div>
          }
        >
          <FinancialVouchersModule
            authToken={authToken}
            userRole={userRole}
            isEn={isEn}
            onRefreshParent={loadAll}
            onNotify={onNotify}
          />
        </React.Suspense>
      )}

      {/* TAB: LEGAL DOCUMENTS, PLEADINGS & OFFICIAL CORRESPONDENCE */}
      {!loading && subTab === 'documents' && canDocs && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
            {/* Composer */}
            <form onSubmit={handleSaveDocument} className="lh-no-print xl:col-span-6 rounded-2xl border border-white/10 bg-[#161920] p-5 space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-bold text-sm text-[#B89A62]">
                  {editingDocId
                    ? isEn ? 'Edit Official Document Draft' : 'تعديل مسودة المستند الرسمي'
                    : isEn ? 'Create Official Legal Document / Pleading' : 'إنشاء مستند قانوني أو مذكرة أو كتاب رسمي'}
                </h3>
                <button
                  type="button"
                  onClick={handleResetDocComposer}
                  className="inline-flex items-center gap-1 rounded border border-white/15 px-2.5 py-1 text-[11px] text-[#E8E6E1] cursor-pointer"
                >
                  <Plus className="h-3 w-3" />
                  <span>{isEn ? 'New Draft' : 'مسودة جديدة'}</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[#E8E6E1]/80 mb-1">{isEn ? 'Document Category (11)' : 'نوع المستند الرسمي'}</label>
                  <select
                    value={docForm.category}
                    onChange={(e) => setDocForm({ ...docForm, category: e.target.value as DocumentCategory })}
                    className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white"
                  >
                    {Object.entries(DOCUMENT_CATEGORY_META).map(([k, m]) => (
                      <option key={k} value={k}>
                        {isEn ? m.en : m.ar}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[#E8E6E1]/80 mb-1">{isEn ? 'Start From Template' : 'اختيار قالب جاهز'}</label>
                  <select
                    value={docForm.template_id}
                    onChange={(e) => applyTemplateToComposer(e.target.value)}
                    className="w-full rounded-lg border border-[#B89A62]/40 bg-[#111318] px-3 py-2 text-[#B89A62]"
                  >
                    <option value="">{isEn ? '— Blank / Manual —' : '— مستند فارغ / يدوي —'}</option>
                    {templates
                      .filter((t) => t.is_active === 1)
                      .map((t) => (
                        <option key={t.id} value={t.id}>
                          {isEn && t.title_en ? t.title_en : t.title_ar}
                        </option>
                      ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[#E8E6E1]/80 mb-1">{isEn ? 'Linked Client' : 'العميل المرتبط'}</label>
                  <select
                    value={docForm.client_id}
                    onChange={(e) => setDocForm({ ...docForm, client_id: e.target.value })}
                    className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white"
                  >
                    <option value="">{isEn ? '— Optional —' : '— اختياري —'}</option>
                    {clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.full_name} ({c.client_code})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[#E8E6E1]/80 mb-1">{isEn ? 'Document Language' : 'لغة المستند'}</label>
                  <select
                    value={docForm.language}
                    onChange={(e) => setDocForm({ ...docForm, language: e.target.value as 'ar' | 'en' })}
                    className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white"
                  >
                    <option value="ar">العربية (RTL)</option>
                    <option value="en">English (LTR)</option>
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[#E8E6E1]/80 mb-1">{isEn ? 'Document Title *' : 'عنوان المستند *'}</label>
                  <input
                    required
                    type="text"
                    value={docForm.title}
                    onChange={(e) => setDocForm({ ...docForm, title: e.target.value })}
                    className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white"
                  />
                </div>

                <div>
                  <label className="block text-[#E8E6E1]/80 mb-1">{isEn ? 'Date' : 'التاريخ'}</label>
                  <input
                    type="date"
                    value={docForm.document_date}
                    onChange={(e) => setDocForm({ ...docForm, document_date: e.target.value })}
                    className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block text-[#E8E6E1]/80 mb-1">{isEn ? 'Paper Orientation' : 'اتجاه الورقة'}</label>
                  <select
                    value={docForm.paper_orientation}
                    onChange={(e) => setDocForm({ ...docForm, paper_orientation: e.target.value as 'portrait' | 'landscape' })}
                    className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white"
                  >
                    <option value="portrait">{isEn ? 'A4 Portrait' : 'A4 عمودي'}</option>
                    <option value="landscape">{isEn ? 'A4 Landscape' : 'A4 أفقي'}</option>
                  </select>
                </div>
              </div>

              {/* Structured Legal Pleadings & Official Correspondence Fields */}
              {isPleadingStyle && (
                <div className="rounded-xl border border-white/10 bg-[#111318] p-3.5 space-y-2.5">
                  <p className="font-bold text-[#B89A62] text-[11px]">
                    {isEn ? 'Structured Legal Pleading & Official Correspondence Fields' : 'حقول المذكرات والطلبات القضائية والمخاطبات الرسمية'}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <select
                      value={docForm.subtype}
                      onChange={(e) => setDocForm({ ...docForm, subtype: e.target.value })}
                      className="rounded border border-white/15 bg-[#161920] px-2.5 py-1.5 text-white"
                    >
                      {PLEADING_SUBTYPES.map((st) => (
                        <option key={st.id} value={st.id}>
                          {isEn ? st.en : st.ar}
                        </option>
                      ))}
                    </select>
                    <input
                      placeholder={isEn ? 'Case / Reference No.' : 'رقم الدعوى / الإضبارة'}
                      value={docForm.case_reference}
                      onChange={(e) => setDocForm({ ...docForm, case_reference: e.target.value })}
                      className="rounded border border-white/15 bg-[#161920] px-2.5 py-1.5 text-white"
                    />
                    <input
                      placeholder={isEn ? 'Court / Government Entity' : 'اسم المحكمة أو الدائرة الحكومية'}
                      value={docForm.court_name}
                      onChange={(e) => setDocForm({ ...docForm, court_name: e.target.value })}
                      className="rounded border border-white/15 bg-[#161920] px-2.5 py-1.5 text-white"
                    />
                    <input
                      placeholder={isEn ? 'Addressee Name / Title' : 'الجهة الموجه إليها / السيد'}
                      value={docForm.recipient_name}
                      onChange={(e) => setDocForm({ ...docForm, recipient_name: e.target.value })}
                      className="rounded border border-white/15 bg-[#161920] px-2.5 py-1.5 text-white"
                    />
                    <input
                      placeholder={isEn ? 'Legal Capacity' : 'الصفة القانونية للمتقدم'}
                      value={docForm.legal_capacity}
                      onChange={(e) => setDocForm({ ...docForm, legal_capacity: e.target.value })}
                      className="rounded border border-white/15 bg-[#161920] px-2.5 py-1.5 text-white"
                    />
                    <input
                      placeholder={isEn ? 'Attorney Name' : 'اسم المحامي المكلف'}
                      value={docForm.lawyer_name}
                      onChange={(e) => setDocForm({ ...docForm, lawyer_name: e.target.value })}
                      className="rounded border border-white/15 bg-[#161920] px-2.5 py-1.5 text-white"
                    />
                  </div>
                  <textarea
                    rows={2}
                    placeholder={isEn ? 'Facts / Background' : 'الوقائع / خلاصة الموضوع'}
                    value={docForm.facts_text}
                    onChange={(e) => setDocForm({ ...docForm, facts_text: e.target.value })}
                    className="w-full rounded border border-white/15 bg-[#161920] px-2.5 py-1.5 text-white"
                  />
                  <textarea
                    rows={2}
                    placeholder={isEn ? 'Legal Basis & Arguments (Verified by Counsel)' : 'الأسباب القانونية والدفوع (يدخلها المحامي المختص)'}
                    value={docForm.legal_reasons_text}
                    onChange={(e) => setDocForm({ ...docForm, legal_reasons_text: e.target.value })}
                    className="w-full rounded border border-white/15 bg-[#161920] px-2.5 py-1.5 text-white"
                  />
                  <textarea
                    rows={2}
                    placeholder={isEn ? 'Relief Requested' : 'الطلبات الختامية'}
                    value={docForm.relief_requests_text}
                    onChange={(e) => setDocForm({ ...docForm, relief_requests_text: e.target.value })}
                    className="w-full rounded border border-white/15 bg-[#161920] px-2.5 py-1.5 text-white"
                  />
                  <input
                    placeholder={isEn ? 'Attachments Summary' : 'المرفقات المشار إليها'}
                    value={docForm.attachments_summary}
                    onChange={(e) => setDocForm({ ...docForm, attachments_summary: e.target.value })}
                    className="w-full rounded border border-white/15 bg-[#161920] px-2.5 py-1.5 text-white"
                  />
                </div>
              )}

              {/* Interactive Dynamic Disbursement Table Builder (NO manual HTML required!) */}
              {isDisbursementSchedule && (
                loadingDisbTable ? (
                  <div className="rounded-xl border border-[#B89A62]/30 bg-[#111318] p-4 text-center text-[#E8E6E1]/70">
                    {isEn ? 'Loading disbursement items...' : 'جارٍ تحميل بنود جدول الصرف...'}
                  </div>
                ) : (
                  <DisbursementItemsTableBuilder
                    rows={disbRows}
                    settings={disbSettings}
                    computed={computedDisbTable}
                    issues={disbTableIssues}
                    onChangeRows={setDisbRows}
                    onChangeSettings={setDisbSettings}
                    language={docForm.language}
                    disabled={isDocLocked}
                  />
                )
              )}

              <div>
                <label className="block text-[#E8E6E1]/80 mb-1">
                  {isDisbursementSchedule
                    ? isEn ? 'Optional Introductory Note' : 'مقدمة أو نص تمهيدي قبل جدول الصرف (اختياري)'
                    : isEn ? 'Document Body (Rich Text)' : 'متن المستند الرسمي'}
                </label>
                <RichTextEditor
                  value={docForm.body_html}
                  onChange={(val) => setDocForm({ ...docForm, body_html: val })}
                  language={docForm.language}
                />
              </div>

              <button
                type="submit"
                className="w-full rounded-lg bg-[#B89A62] py-2.5 text-xs font-bold text-[#111318] hover:bg-[#cbb07d] cursor-pointer"
              >
                {editingDocId ? (isEn ? 'Update Draft (Save Version)' : 'حفظ التعديلات كإصدار جديد') : isEn ? 'Save Document Draft' : 'حفظ كمسودة مستند رسمي'}
              </button>

              {/* Saved Documents List */}
              <div className="border-t border-white/10 pt-3 space-y-2 max-h-60 overflow-y-auto pe-1">
                <p className="font-bold text-[#E8E6E1]/80">{isEn ? `Saved Documents (${documents.length})` : `المستندات المحفوظة (${documents.length})`}</p>
                {documents.length === 0 ? (
                  <p className="text-[#E8E6E1]/50 text-[11px]">{isEn ? 'No documents created yet.' : 'لا توجد مستندات مسجلة بعد.'}</p>
                ) : (
                  documents.map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => handleLoadDocument(d)}
                      className={`w-full text-start rounded-lg border p-2.5 cursor-pointer ${
                        selectedDoc?.id === d.id ? 'border-[#B89A62] bg-[#1D212B]' : 'border-white/10 bg-[#111318]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-white truncate">{d.title}</span>
                        <span className="font-mono text-[10px] text-[#B89A62]">{d.document_number || 'DRAFT'}</span>
                      </div>
                      <p className="text-[10px] text-[#E8E6E1]/60">
                        {isEn ? DOCUMENT_STATUS_LABELS[d.status as DocumentStatus]?.en : DOCUMENT_STATUS_LABELS[d.status as DocumentStatus]?.ar} · {d.document_date}
                      </p>
                    </button>
                  ))
                )}
              </div>
            </form>

            {/* Live A4 Preview & Workflow */}
            <div className="xl:col-span-6 space-y-3">
              {selectedDoc && (
                <div className="lh-no-print rounded-xl border border-white/10 bg-[#161920] p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex flex-wrap gap-1.5">
                    {selectedDoc.status === 'draft' && (
                      <button
                        type="button"
                        onClick={() => void handleDocWorkflow(selectedDoc.id, 'under_review')}
                        className="rounded-lg border border-[#B89A62]/50 px-2.5 py-1 text-[11px] text-[#B89A62] cursor-pointer"
                      >
                        {isEn ? 'Submit for Review' : 'إرسال للمراجعة'}
                      </button>
                    )}
                    {canApproveDoc && ['draft', 'under_review', 'director_review'].includes(selectedDoc.status) && (
                      <button
                        type="button"
                        disabled={unresolvedVars.length > 0 || disbApprovalIssues.length > 0}
                        title={
                          disbApprovalIssues.length > 0
                            ? isEn
                              ? disbApprovalIssues[0].messageEn
                              : disbApprovalIssues[0].messageAr
                            : undefined
                        }
                        onClick={() => void handleDocWorkflow(selectedDoc.id, 'approved')}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#B89A62] px-2.5 py-1 text-[11px] font-bold text-[#111318] disabled:opacity-40 cursor-pointer"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>{isEn ? 'Approve & Issue No.' : 'اعتماد وإصدار رقم رسمي'}</span>
                      </button>
                    )}
                    {canApproveDoc && selectedDoc.status === 'approved' && (
                      <button
                        type="button"
                        onClick={() => void handleDocWorkflow(selectedDoc.id, 'issued')}
                        className="rounded-lg bg-emerald-700 px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer"
                      >
                        {isEn ? 'Mark Officially Issued' : 'تثبيت كصادر رسمي'}
                      </button>
                    )}
                  </div>
                  {canApproveDoc && !['cancelled', 'archived'].includes(selectedDoc.status) && (
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={cancelReason}
                        onChange={(e) => setCancelReason(e.target.value)}
                        placeholder={isEn ? 'Cancel reason...' : 'سبب الإلغاء...'}
                        className="w-32 rounded border border-red-400/30 bg-[#111318] px-2 py-1 text-[11px] text-white"
                      />
                      <button
                        type="button"
                        onClick={() => void handleDocWorkflow(selectedDoc.id, 'cancelled')}
                        className="rounded bg-red-800 px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer"
                      >
                        {isEn ? 'Cancel' : 'إلغاء'}
                      </button>
                    </div>
                  )}
                </div>
              )}

              <DocumentA4Preview
                title={docForm.title || (docForm.language === 'en' ? 'Official Document' : 'مستند رسمي')}
                referenceNumber={selectedDoc?.document_number || null}
                documentDate={docForm.document_date}
                language={docForm.language}
                useLetterhead={docForm.use_letterhead}
                onToggleLetterhead={(next) => setDocForm((prev) => ({ ...prev, use_letterhead: next }))}
                orientation={docForm.paper_orientation}
                showStamp={selectedDoc?.status === 'approved' || selectedDoc?.status === 'issued'}
                unresolvedVariables={unresolvedVars}
                statusLabel={
                  selectedDoc
                    ? docForm.language === 'en'
                      ? DOCUMENT_STATUS_LABELS[selectedDoc.status as DocumentStatus]?.en
                      : DOCUMENT_STATUS_LABELS[selectedDoc.status as DocumentStatus]?.ar
                    : docForm.language === 'en'
                    ? 'Draft Preview'
                    : 'معاينة مسودة'
                }
                signatureRight={{
                  role: docForm.language === 'en' ? 'Prepared By (Attorney)' : 'توقيع المحامي',
                  name: docForm.lawyer_name,
                }}
                signatureLeft={{
                  role: docForm.language === 'en' ? 'Managing Director' : 'المدير العام',
                  name: docForm.director_name,
                }}
                onPrint={() => void handleLogPrint()}
                firstPageHeader={
                  docForm.court_name || docForm.recipient_name || docForm.case_reference ? (
                    <div className="rounded border border-[#D8D3C8] bg-[#F7F5F0] p-3 text-[11.5px] space-y-1">
                      {docForm.court_name && <p><strong>{docForm.language === 'en' ? 'To / Court:' : 'إلى / المحكمة أو الدائرة:'}</strong> {docForm.court_name}</p>}
                      {docForm.recipient_name && <p><strong>{docForm.language === 'en' ? 'Addressee:' : 'السيد / الجهة:'}</strong> {docForm.recipient_name}</p>}
                      {docForm.case_reference && <p><strong>{docForm.language === 'en' ? 'Case Reference:' : 'رقم الدعوى / الإضبارة:'}</strong> <span className="font-mono">{docForm.case_reference}</span></p>}
                      {docForm.legal_capacity && <p><strong>{docForm.language === 'en' ? 'Capacity:' : 'الصفة القانونية:'}</strong> {docForm.legal_capacity}</p>}
                    </div>
                  ) : undefined
                }
                paginatedBlocks={[
                  ...splitRichHtmlToBlocks(renderedBodyHtml),
                  ...(isDisbursementSchedule
                    ? buildDisbursementTablePrintBlocks({
                        computed: computedDisbTable,
                        settings: disbSettings,
                        language: docForm.language,
                        rowsPerSlice: 6,
                      })
                    : []),
                  ...(docForm.facts_text
                    ? [
                        <div key="sec-facts" className="space-y-1 break-inside-avoid pt-1">
                          <h3 className="font-bold text-[#0F223D] text-[13px] border-b border-[#B89A62]/30 pb-0.5">
                            {docForm.language === 'en' ? 'Facts' : 'الوقائع'}
                          </h3>
                          <p className="whitespace-pre-wrap leading-relaxed text-[12px]">{docForm.facts_text}</p>
                        </div>,
                      ]
                    : []),
                  ...(docForm.legal_reasons_text
                    ? [
                        <div key="sec-legal" className="space-y-1 break-inside-avoid pt-1">
                          <h3 className="font-bold text-[#0F223D] text-[13px] border-b border-[#B89A62]/30 pb-0.5">
                            {docForm.language === 'en' ? 'Legal Grounds' : 'الأسباب القانونية'}
                          </h3>
                          <p className="whitespace-pre-wrap leading-relaxed text-[12px]">{docForm.legal_reasons_text}</p>
                        </div>,
                      ]
                    : []),
                  ...(docForm.relief_requests_text
                    ? [
                        <div key="sec-relief" className="space-y-1 break-inside-avoid pt-1">
                          <h3 className="font-bold text-[#0F223D] text-[13px] border-b border-[#B89A62]/30 pb-0.5">
                            {docForm.language === 'en' ? 'Relief Requested' : 'الطلبات الختامية'}
                          </h3>
                          <p className="whitespace-pre-wrap leading-relaxed text-[12px]">{docForm.relief_requests_text}</p>
                        </div>,
                      ]
                    : []),
                  ...(docForm.attachments_summary
                    ? [
                        <p key="sec-atts" className="text-[11px] text-[#292D33] pt-1">
                          <strong>{docForm.language === 'en' ? 'Attachments:' : 'المرفقات:'}</strong> {docForm.attachments_summary}
                        </p>,
                      ]
                    : []),
                ]}
              />
            </div>
          </div>
        </div>
      )}

      {/* TAB: CASH RECEIPTS */}
      {!loading && subTab === 'receipts' && canFinance && (
        <FinancialModules
          mode="receipts"
          authToken={authToken}
          userRole={userRole}
          isEn={isEn}
          clients={clients}
          contracts={contracts}
          lookups={lookups}
          receipts={receipts}
          disbursements={disbursements}
          onRefresh={loadAll}
          onNotify={onNotify}
        />
      )}

      {/* TAB: ADVANCED DISBURSEMENT VOUCHERS */}
      {!loading && subTab === 'disbursements' && canDisburse && (
        <AdvancedAccountingModule
          initialTab="disbursements"
          authToken={authToken}
          userRole={userRole}
          isEn={isEn}
          clients={clients}
          contracts={contracts}
          onRefreshParent={loadAll}
          onNotify={onNotify}
        />
      )}

      {/* TAB: RECURRING EXPENSES */}
      {!loading && subTab === 'recurring' && canReports && (
        <AdvancedAccountingModule
          initialTab="recurring"
          authToken={authToken}
          userRole={userRole}
          isEn={isEn}
          clients={clients}
          contracts={contracts}
          onRefreshParent={loadAll}
          onNotify={onNotify}
        />
      )}

      {/* TAB: FINANCIAL REPORTS & ACCOUNTING DASHBOARD */}
      {!loading && subTab === 'reports' && canReports && (
        <AdvancedAccountingModule
          initialTab="reports"
          authToken={authToken}
          userRole={userRole}
          isEn={isEn}
          clients={clients}
          contracts={contracts}
          onRefreshParent={loadAll}
          onNotify={onNotify}
        />
      )}

      {/* TAB: CONTRACTS */}
      {!loading && subTab === 'contracts' && canClients && (
        <ContractsModule
          authToken={authToken}
          userRole={userRole}
          isEn={isEn}
          clients={clients}
          clauses={clauses}
          contracts={contracts}
          onRefresh={loadAll}
          onNotify={onNotify}
        />
      )}

      {/* TAB: CLIENT DOSSIERS & FINANCIAL STATEMENTS */}
      {!loading && subTab === 'clients' && canClients && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
            <form onSubmit={handleCreateClient} className="lh-no-print xl:col-span-4 rounded-2xl border border-white/10 bg-[#161920] p-5 space-y-3 text-xs h-fit">
              <h3 className="font-bold text-sm text-[#B89A62]">
                {isEn ? 'Register New Client File' : 'فتح ملف عميل جديد'}
              </h3>
              <select
                value={clientForm.client_type}
                onChange={(e) => setClientForm({ ...clientForm, client_type: e.target.value as ClientType })}
                className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white"
              >
                <option value="company">{isEn ? 'Company' : 'شركة'}</option>
                <option value="office">{isEn ? 'Commercial / Professional Office' : 'مكتب تجاري أو مهني'}</option>
                <option value="individual">{isEn ? 'Individual' : 'شخص طبيعي'}</option>
                <option value="organization">{isEn ? 'Organization / Institution' : 'جهة أو مؤسسة أخرى'}</option>
              </select>
              <input
                required
                placeholder={isEn ? 'Full Name / Contact *' : 'الاسم الكامل / اسم العميل *'}
                value={clientForm.full_name}
                onChange={(e) => setClientForm({ ...clientForm, full_name: e.target.value })}
                className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white"
              />
              {clientForm.client_type !== 'individual' && (
                <>
                  <input
                    placeholder={isEn ? 'Company / Entity Name' : 'اسم الشركة أو المكتب'}
                    value={clientForm.company_name}
                    onChange={(e) => setClientForm({ ...clientForm, company_name: e.target.value })}
                    className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white"
                  />
                  <input
                    placeholder={isEn ? 'Registration / License No.' : 'رقم التسجيل أو الإجازة'}
                    value={clientForm.registration_number}
                    onChange={(e) => setClientForm({ ...clientForm, registration_number: e.target.value })}
                    className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white"
                  />
                  <input
                    placeholder={isEn ? 'Authorized Representative' : 'الممثل القانوني / المخوّل'}
                    value={clientForm.representative_name}
                    onChange={(e) => setClientForm({ ...clientForm, representative_name: e.target.value })}
                    className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white"
                  />
                </>
              )}
              <input
                required
                dir="ltr"
                placeholder={isEn ? 'Phone Number *' : 'رقم الهاتف *'}
                value={clientForm.phone}
                onChange={(e) => setClientForm({ ...clientForm, phone: e.target.value })}
                className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white"
              />
              <input
                dir="ltr"
                type="email"
                placeholder={isEn ? 'Email (Optional)' : 'البريد الإلكتروني (اختياري)'}
                value={clientForm.email}
                onChange={(e) => setClientForm({ ...clientForm, email: e.target.value })}
                className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white"
              />
              <input
                placeholder={isEn ? 'Governorate' : 'المحافظة'}
                value={clientForm.governorate}
                onChange={(e) => setClientForm({ ...clientForm, governorate: e.target.value })}
                className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white"
              />
              <input
                placeholder={isEn ? 'Address' : 'العنوان'}
                value={clientForm.address}
                onChange={(e) => setClientForm({ ...clientForm, address: e.target.value })}
                className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white"
              />
              <button
                type="submit"
                className="w-full rounded-lg bg-[#B89A62] py-2.5 text-xs font-bold text-[#111318] cursor-pointer"
              >
                {isEn ? 'Create Client File' : 'حفظ ملف العميل'}
              </button>
            </form>

            <div className="lh-no-print xl:col-span-8 space-y-2.5">
              {clients.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-white/15 p-10 text-center text-xs text-[#E8E6E1]/60">
                  {isEn ? 'No clients registered yet.' : 'لا توجد ملفات عملاء مسجلة بعد.'}
                </div>
              ) : (
                clients.map((c) => (
                  <div
                    key={c.id}
                    className={`rounded-xl border p-4 flex flex-wrap items-center justify-between gap-3 text-xs ${
                      activeDossier?.client?.id === c.id ? 'border-[#B89A62] bg-[#1A1E27]' : 'border-white/10 bg-[#161920]'
                    }`}
                  >
                    <div>
                      <p className="font-bold text-white">
                        {c.full_name} {c.company_name ? `— ${c.company_name}` : ''}
                      </p>
                      <p className="text-[#E8E6E1]/70">
                        <span dir="ltr" className="font-mono text-[#B89A62]">{c.client_code}</span> · {c.phone} · {c.governorate || '—'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void openClientDossier(c.id)}
                      className="rounded-lg border border-[#B89A62]/40 px-3 py-1.5 text-xs font-semibold text-[#B89A62] cursor-pointer"
                    >
                      {isEn ? 'Open Unified Dossier' : 'فتح الملف الموحد وكشف الحساب'}
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>

          {activeDossier && (
            <div className="rounded-2xl border border-[#B89A62]/40 bg-[#161920] p-5 space-y-5">
              <div className="lh-no-print flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
                <div>
                  <h3 className="font-display text-base font-bold text-[#B89A62]">
                    {activeDossier.client.full_name} ({activeDossier.client.client_code})
                  </h3>
                  <p className="text-xs text-[#E8E6E1]/70">
                    {isEn
                      ? `Contracts: ${activeDossier.contracts.length} · Documents: ${activeDossier.documents.length} · Requests: ${activeDossier.bookings.length} · Attachments: ${activeDossier.attachments.length}`
                      : `العقود: ${activeDossier.contracts.length} · المستندات: ${activeDossier.documents.length} · الطلبات: ${activeDossier.bookings.length} · المرفقات: ${activeDossier.attachments.length}`}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-1.5 text-xs text-[#E8E6E1] hover:border-[#B89A62] cursor-pointer">
                    <FileUp className="h-3.5 w-3.5 text-[#B89A62]" />
                    <span>{uploadingClientDoc ? '...' : isEn ? 'Upload Private Attachment' : 'رفع مرفق خاص'}</span>
                    <input
                      type="file"
                      accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void handleUploadClientAttachment(activeDossier.client.id, f);
                        e.target.value = '';
                      }}
                    />
                  </label>
                  <button type="button" onClick={() => setActiveDossier(null)} className="text-[#E8E6E1]/70 cursor-pointer">
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {activeDossier.attachments.length > 0 && (
                <div className="lh-no-print space-y-2 text-xs">
                  <p className="font-bold text-[#E8E6E1]">{isEn ? 'Protected Signed Attachments' : 'المرفقات الخاصة المحمية بروابط موقعة'}</p>
                  <div className="flex flex-wrap gap-2">
                    {activeDossier.attachments.map((att: any) => (
                      <a
                        key={att.id}
                        href={att.signedUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#B89A62]/40 bg-[#111318] px-3 py-1.5 text-[#B89A62] hover:bg-[#B89A62]/10"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        <span>{att.original_name}</span>
                      </a>
                    ))}
                  </div>
                </div>
              )}

              {canFinance && (
                <ClientStatementView
                  client={activeDossier.client}
                  authToken={authToken}
                  isEn={isEn}
                  onNotify={onNotify}
                />
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB: TEMPLATES, CLAUSES & SETTINGS */}
      {!loading && subTab === 'templates' && (
        <TemplatesAndClausesManager
          authToken={authToken}
          userRole={userRole}
          isEn={isEn}
          templates={templates}
          clauses={clauses}
          lookups={lookups}
          onRefresh={loadAll}
          onNotify={onNotify}
        />
      )}

      {/* TAB: DOCUMENT AUDIT LOGS */}
      {!loading && subTab === 'audit' && canAudit && (
        <div className="rounded-2xl border border-white/10 bg-[#161920] overflow-x-auto">
          <table className="w-full text-xs text-start">
            <thead className="bg-[#111318] text-[#B89A62]">
              <tr>
                <th className="px-4 py-3 text-start">{isEn ? 'Time' : 'الوقت'}</th>
                <th className="px-4 py-3 text-start">{isEn ? 'Actor' : 'المستخدم'}</th>
                <th className="px-4 py-3 text-start">{isEn ? 'Role' : 'الدور'}</th>
                <th className="px-4 py-3 text-start">{isEn ? 'Action' : 'الإجراء'}</th>
                <th className="px-4 py-3 text-start">{isEn ? 'Ref' : 'الرقم المرجعي'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {auditLogs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-[#E8E6E1]/60">
                    {isEn ? 'No document audit logs recorded yet.' : 'لا توجد سجلات تدقيق للمستندات بعد.'}
                  </td>
                </tr>
              ) : (
                auditLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-white/5">
                    <td dir="ltr" className="px-4 py-2.5 font-mono text-[11px]">{String(log.created_at).slice(0, 19).replace('T', ' ')}</td>
                    <td className="px-4 py-2.5">{log.actor_username}</td>
                    <td className="px-4 py-2.5 font-mono text-[10px] text-[#B89A62]">{log.actor_role}</td>
                    <td className="px-4 py-2.5 font-mono text-[11px]">{log.action}</td>
                    <td dir="ltr" className="px-4 py-2.5 font-mono text-[11px]">{log.reference_number || '—'}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
