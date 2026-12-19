import React, { useEffect, useState, useCallback } from 'react';
import {
  Briefcase,
  Download,
  FileSignature,
  FileText,
  Globe,
  LogOut,
  Plus,
  Save,
  Send,
  Upload,
  User,
} from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';
import {
  APPLICANT_TYPE_LABELS,
  BOOKING_STATUS_LABELS,
  BOOKING_STATUS_LABELS_EN,
  JUDICIAL_STAGES_EN_MAP,
  LAWSUIT_TYPE_EN_MAP,
  LEGAL_SPECIALTIES,
  LEGAL_SPECIALTIES_EN_MAP,
  PRIMARY_REQUEST_STATUSES,
  ROLE_LABELS,
  ROLE_LABELS_EN,
  TRANSLATION_STATUS_LABELS,
  URGENCY_LABELS,
  WORKFLOW_STATUS_LABELS,
  WORKFLOW_STATUS_LABELS_EN,
  type BookingStatus,
  type TranslationStatus,
} from '../lib/domain';
import { OfficialDocumentsCenter } from '../components/documents/OfficialDocumentsCenter';
import type { AdminBooking } from '../types/platform';

export const TeamPortalPage: React.FC = () => {
  const { authToken, authUser, logout, navigate, locale, setLocale } = usePlatform();
  const isEn = locale === 'en';
  const isLawyer = authUser?.role === 'LAWYER';
  const [tab, setTab] = useState<'requests' | 'publications' | 'documents' | 'profile'>(
    isLawyer ? 'requests' : 'publications'
  );
  const [editorial, setEditorial] = useState<{ articles: any[]; research: any[]; reports: any[] }>({
    articles: [],
    research: [],
    reports: [],
  });
  const [assignedRequests, setAssignedRequests] = useState<AdminBooking[]>([]);
  const [selectedReq, setSelectedReq] = useState<AdminBooking | null>(null);
  const [reqStatusDraft, setReqStatusDraft] = useState<BookingStatus>('under_review');
  const [reqNotesDraft, setReqNotesDraft] = useState('');
  const [reqFollowUpDraft, setReqFollowUpDraft] = useState('');
  const [reqScheduledDraft, setReqScheduledDraft] = useState('');

  const [member, setMember] = useState<any>(null);
  const [message, setMessage] = useState('');

  // New submission state
  const [kind, setKind] = useState<'article' | 'research' | 'report'>('article');
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [specialty, setSpecialty] = useState<string>(LEGAL_SPECIALTIES[0]);
  const [content, setContent] = useState('');

  // Self profile state
  const [bio, setBio] = useState('');
  const [qualifications, setQualifications] = useState('');
  const [specializations, setSpecializations] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');

  const loadData = useCallback(async () => {
    if (!authToken || !authUser) return;
    const h = { Authorization: `Bearer ${authToken}` };
    const requestsFetch =
      authUser.role !== 'EDITOR'
        ? fetch('/api/admin/requests', { headers: h })
        : Promise.resolve(null);

    const [meRes, edRes, reqRes] = await Promise.all([
      fetch('/api/auth/me', { headers: h }),
      fetch('/api/admin/editorial', { headers: h }),
      requestsFetch,
    ]);

    if (meRes.ok) {
      const me = await meRes.json();
      setMember(me.teamMember);
      if (me.teamMember) {
        setBio(me.teamMember.bio || '');
        setQualifications((me.teamMember.qualifications || []).join('، '));
        setSpecializations((me.teamMember.specializations || []).join('، '));
        setPhotoUrl(me.teamMember.photo_url || '');
      }
    }
    if (edRes.ok) setEditorial(await edRes.json());
    if (reqRes && reqRes.ok) {
      const data = await reqRes.json();
      const rows = (data.bookings || []) as AdminBooking[];
      setAssignedRequests(rows);
      if (selectedReq) {
        const refreshed = rows.find((r) => r.id === selectedReq.id) || null;
        setSelectedReq(refreshed);
      }
    }
  }, [authToken, authUser, selectedReq?.id]);

  useEffect(() => {
    if (!authToken || !authUser) {
      navigate('/team-login');
      return;
    }
    void loadData();
  }, [authToken, authUser, navigate]); // eslint-disable-line react-hooks/exhaustive-deps

  const selectRequest = (req: AdminBooking) => {
    setSelectedReq(req);
    setReqStatusDraft(req.status);
    setReqNotesDraft(req.internal_notes || '');
    setReqScheduledDraft(req.scheduled_review_at || '');
    setReqFollowUpDraft('');
  };

  const handleSaveRequestUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authToken || !selectedReq) return;
    setMessage('');
    const res = await fetch(`/api/admin/bookings/${selectedReq.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({
        status: reqStatusDraft,
        internalNotes: reqNotesDraft,
        scheduledReviewAt: reqScheduledDraft || undefined,
        followUpAction: reqFollowUpDraft.trim() || undefined,
      }),
    });
    const data = await res.json();
    if (res.ok) {
      setReqFollowUpDraft('');
      setMessage(
        isEn
          ? 'Request status and follow-up log saved successfully.'
          : 'تم تحديث حالة الطلب وسجل المتابعة بنجاح.'
      );
      await loadData();
    } else {
      setMessage(data.error || (isEn ? 'Unable to save update.' : 'تعذر حفظ التحديث.'));
    }
  };

  const handleSubmitEditorial = async (status: 'draft' | 'pending_review' | 'published') => {
    if (!authToken) return;
    setMessage('');
    const res = await fetch(`/api/admin/editorial/${kind}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ title, summary, specialty, content, workflow_status: status }),
    });
    const data = await res.json();
    if (res.ok) {
      setTitle('');
      setSummary('');
      setContent('');
      setMessage(
        isEn
          ? 'Publication saved and workflow status updated.'
          : 'تم حفظ المنشور وتحديث حالته بنجاح.'
      );
      await loadData();
    } else {
      setMessage(data.error || (isEn ? 'Unable to save publication.' : 'تعذر الحفظ.'));
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !authToken) return;
    const fd = new FormData();
    fd.append('file', file);
    fd.append('usage_slot', 'team');
    const res = await fetch('/api/admin/media/upload', {
      method: 'POST',
      headers: { Authorization: `Bearer ${authToken}` },
      body: fd,
    });
    if (res.ok) {
      const data = await res.json();
      setPhotoUrl(data.url);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authToken) return;
    const res = await fetch('/api/admin/my-profile', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
      body: JSON.stringify({
        bio,
        qualifications: qualifications.split(/[،,]/).map((s) => s.trim()).filter(Boolean),
        specializations: specializations.split(/[،,]/).map((s) => s.trim()).filter(Boolean),
        photo_url: photoUrl,
      }),
    });
    if (res.ok) {
      setMessage(
        isEn
          ? 'Your professional profile has been updated.'
          : 'تم تحديث بيانات ملفك الشخصي بنجاح.'
      );
    }
  };

  if (!authUser) return null;

  const allMine = [...editorial.articles, ...editorial.research, ...editorial.reports];
  const statusMap = isEn ? BOOKING_STATUS_LABELS_EN : BOOKING_STATUS_LABELS;
  const workflowMap = isEn ? WORKFLOW_STATUS_LABELS_EN : WORKFLOW_STATUS_LABELS;
  const roleLabel = isEn ? ROLE_LABELS_EN[authUser.role] : ROLE_LABELS[authUser.role];

  return (
    <div className="min-h-dvh bg-[#111318] text-[#F7F5F0]">
      <header className="border-b border-white/10 bg-[#181B22] px-6 py-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <img
            src="/assets/law_hammer_emblem_transparent.png"
            alt={isEn ? 'LAW HAMMER' : 'مطرقة القانون'}
            className="h-9 w-9 object-contain"
          />
          <div>
            <h1 className="font-display text-base font-bold">
              {isEn ? 'Legal Counsel Portal' : 'بوابة عضو الفريق القانوني'}
            </h1>
            <p className="text-xs text-[#B89A62]">
              {authUser.fullName} · {roleLabel}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setLocale(isEn ? 'ar' : 'en')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#B89A62]/40 px-3 py-2 text-xs text-[#B89A62] hover:bg-white/5 cursor-pointer"
          >
            <Globe className="h-3.5 w-3.5" />
            <span>{isEn ? 'العربية' : 'EN'}</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="rounded-lg border border-white/15 px-3.5 py-2 text-xs hover:bg-white/10 cursor-pointer"
          >
            {isEn ? 'Public Site' : 'الموقع العام'}
          </button>
          <button
            type="button"
            onClick={() => void logout()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#B89A62] px-4 py-2 text-xs font-bold text-[#111318] cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>{isEn ? 'Sign Out' : 'خروج'}</span>
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-8 space-y-6">
        <div className="flex flex-wrap gap-2">
          {authUser.role !== 'EDITOR' && (
            <button
              type="button"
              onClick={() => setTab('requests')}
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-xs font-semibold min-h-[42px] cursor-pointer ${
                tab === 'requests' ? 'bg-[#B89A62] text-[#111318]' : 'bg-[#181B22] text-[#E8E6E1]'
              }`}
            >
              <Briefcase className="h-4 w-4" />
              <span>
                {isEn
                  ? `Assigned Requests (${assignedRequests.length})`
                  : `طلباتي المسندة (${assignedRequests.length})`}
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setTab('publications')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-xs font-semibold min-h-[42px] cursor-pointer ${
              tab === 'publications' ? 'bg-[#B89A62] text-[#111318]' : 'bg-[#181B22] text-[#E8E6E1]'
            }`}
          >
            <FileText className="h-4 w-4" />
            <span>
              {isEn
                ? `Publications & Drafts (${allMine.length})`
                : `منشوراتي ومسوداتي (${allMine.length})`}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setTab('documents')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-xs font-semibold min-h-[42px] cursor-pointer ${
              tab === 'documents' ? 'bg-[#B89A62] text-[#111318]' : 'bg-[#181B22] text-[#E8E6E1]'
            }`}
          >
            <FileSignature className="h-4 w-4" />
            <span>{isEn ? 'Official Documents' : 'المستندات الرسمية'}</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('profile')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-xs font-semibold min-h-[42px] cursor-pointer ${
              tab === 'profile' ? 'bg-[#B89A62] text-[#111318]' : 'bg-[#181B22] text-[#E8E6E1]'
            }`}
          >
            <User className="h-4 w-4" />
            <span>{isEn ? 'Professional Profile' : 'ملفي المهني'}</span>
          </button>
        </div>

        {message && (
          <div className="rounded-lg border border-[#B89A62]/40 bg-[#181B22] px-4 py-3 text-xs text-[#B89A62]">
            {message}
          </div>
        )}

        {/* ASSIGNED REQUESTS TAB (Strictly Scoped by Server to Lawyer's Team Member ID) */}
        {tab === 'requests' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 space-y-3">
              <h2 className="font-display text-base font-bold text-[#B89A62]">
                {isEn ? 'Requests Assigned to You' : 'الطلبات المسندة إليك'}
              </h2>
              {assignedRequests.length === 0 ? (
                <div className="rounded-xl border border-white/10 bg-[#181B22] p-6 text-xs text-[#E8E6E1]/75 leading-relaxed">
                  {isEn
                    ? 'There are currently no requests assigned to your account. For client confidentiality, only matters explicitly assigned by management are visible here.'
                    : 'لا توجد طلبات مسندة لحسابك حالياً. يتم عرض الطلبات الموكلة إليك فقط بواسطة الإدارة وفق مبدأ السرية المهنية.'}
                </div>
              ) : (
                assignedRequests.map((req) => (
                  <button
                    key={req.id}
                    type="button"
                    onClick={() => selectRequest(req)}
                    className={`w-full text-start rounded-xl border p-4 space-y-2 transition-colors cursor-pointer ${
                      selectedReq?.id === req.id
                        ? 'border-[#B89A62] bg-[#1F232C]'
                        : 'border-white/10 bg-[#181B22] hover:border-[#B89A62]/50'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-mono-num font-bold text-[#B89A62]">
                        {req.reference_code}
                      </span>
                      <span className="rounded bg-black/40 px-2 py-0.5 text-[11px] text-[#E8E6E1]">
                        {statusMap[req.status] || req.status}
                      </span>
                    </div>
                    <p className="font-display text-sm font-bold text-[#F7F5F0]">
                      {req.full_name}
                    </p>
                    <p className="text-xs text-[#E8E6E1]/75">
                      {req.service_title} ·{' '}
                      {isEn
                        ? URGENCY_LABELS[req.urgency_level]?.labelEn || req.urgency_level
                        : URGENCY_LABELS[req.urgency_level]?.label || req.urgency_level}
                    </p>
                  </button>
                ))
              )}
            </div>

            <div className="lg:col-span-7">
              {selectedReq ? (
                <form
                  onSubmit={handleSaveRequestUpdate}
                  className="rounded-2xl border border-white/10 bg-[#181B22] p-6 space-y-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-4">
                    <div>
                      <span className="font-mono-num text-xs text-[#B89A62]">
                        {selectedReq.reference_code}
                      </span>
                      <h3 className="font-display text-lg font-bold">{selectedReq.full_name}</h3>
                      <p className="text-xs text-[#E8E6E1]/75">
                        {isEn
                          ? APPLICANT_TYPE_LABELS[selectedReq.applicant_type]?.titleEn
                          : APPLICANT_TYPE_LABELS[selectedReq.applicant_type]?.title}{' '}
                        · {selectedReq.service_title}
                        {selectedReq.lawsuit_type
                          ? ` (${
                              isEn
                                ? LAWSUIT_TYPE_EN_MAP[selectedReq.lawsuit_type] || selectedReq.lawsuit_type
                                : selectedReq.lawsuit_type
                            })`
                          : ''}
                      </p>
                    </div>
                    <span dir="ltr" className="font-mono-num text-xs text-[#B89A62]">
                      {selectedReq.phone}
                    </span>
                  </div>

                  {selectedReq.urgent_deadline && (
                    <div className="rounded-lg border border-amber-400/30 bg-amber-950/30 px-4 py-2.5 text-xs text-amber-200">
                      <strong>{isEn ? 'Urgency / Deadline Alert:' : 'تنبيه استعجال / مهلة:'}</strong>{' '}
                      {selectedReq.urgent_deadline}
                    </div>
                  )}

                  <div className="space-y-2 text-xs text-[#E8E6E1]/90 leading-relaxed">
                    <p className="font-bold text-[#B89A62]">
                      {isEn ? 'Request Summary:' : 'تفاصيل الطلب:'}
                    </p>
                    <p>{selectedReq.summary}</p>
                    {selectedReq.case_details?.courtName && (
                      <p>
                        <strong>{isEn ? 'Court:' : 'المحكمة:'}</strong> {selectedReq.case_details.courtName} (
                        {isEn
                          ? JUDICIAL_STAGES_EN_MAP[selectedReq.case_details.judicialStage] ||
                            selectedReq.case_details.judicialStage
                          : selectedReq.case_details.judicialStage}
                        )
                      </p>
                    )}
                  </div>

                  {selectedReq.attachments?.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-xs font-bold text-[#B89A62]">
                        {isEn ? 'Confidential Attachments:' : 'المرفقات السرية:'}
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {selectedReq.attachments.map((att) => (
                          <a
                            key={att.id}
                            href={att.downloadUrl}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[#B89A62]/40 bg-[#111318] px-3 py-1.5 text-xs text-[#B89A62]"
                          >
                            <Download className="h-3.5 w-3.5" />
                            <span>{att.original_name}</span>
                          </a>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-white/10">
                    <div>
                      <label className="block text-xs mb-1">
                        {isEn ? 'Matter Status' : 'حالة المعالجة'}
                      </label>
                      <select
                        value={reqStatusDraft}
                        onChange={(e) => setReqStatusDraft(e.target.value as BookingStatus)}
                        className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-xs"
                      >
                        {PRIMARY_REQUEST_STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {statusMap[st]}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs mb-1">
                        {isEn ? 'Scheduled Consultation / Review' : 'موعد الاستشارة / المراجعة'}
                      </label>
                      <input
                        value={reqScheduledDraft}
                        onChange={(e) => setReqScheduledDraft(e.target.value)}
                        placeholder={isEn ? 'e.g. 2026-12-22 11:00 AM' : 'مثال: 2026-12-22 11:00 صباحاً'}
                        className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-xs"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs mb-1">
                      {isEn ? 'Internal Counsel Notes (Confidential)' : 'الملاحظات القانونية الداخلية (سرية)'}
                    </label>
                    <textarea
                      rows={3}
                      value={reqNotesDraft}
                      onChange={(e) => setReqNotesDraft(e.target.value)}
                      className="w-full rounded-lg border border-white/15 bg-[#111318] p-3 text-xs"
                    />
                  </div>

                  <div>
                    <label className="block text-xs mb-1">
                      {isEn ? 'Add Follow-up Log Entry (Optional)' : 'إضافة إجراء متابعة جديد للسجل (اختياري)'}
                    </label>
                    <input
                      value={reqFollowUpDraft}
                      onChange={(e) => setReqFollowUpDraft(e.target.value)}
                      placeholder={
                        isEn
                          ? 'e.g. Contacted client and requested copy of the agreement...'
                          : 'مثال: تم الاتصال بالموكل وطلب نسخة العقد...'
                      }
                      className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-xs"
                    />
                  </div>

                  {selectedReq.follow_up_logs && selectedReq.follow_up_logs.length > 0 && (
                    <div className="space-y-1.5 border-t border-white/10 pt-3">
                      <p className="text-xs font-bold text-[#B89A62]">
                        {isEn ? 'Follow-up History:' : 'سجل المتابعات السابق:'}
                      </p>
                      {selectedReq.follow_up_logs.map((log) => (
                        <div
                          key={log.id}
                          className="rounded-lg bg-[#111318] px-3 py-2 text-[11px] flex justify-between gap-2"
                        >
                          <span>{log.actionText}</span>
                          <span className="text-[#E8E6E1]/60 shrink-0">{log.createdBy}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  <button
                    type="submit"
                    className="rounded-lg bg-[#B89A62] px-6 py-2.5 text-xs font-bold text-[#111318] cursor-pointer"
                  >
                    {isEn ? 'Save Update & Follow-up' : 'حفظ التحديث والمتابعة'}
                  </button>
                </form>
              ) : (
                <div className="rounded-2xl border border-white/10 bg-[#181B22] p-10 text-center text-xs text-[#E8E6E1]/70">
                  {isEn
                    ? 'Select a request from the list to inspect confidential files and update its status.'
                    : 'اختر طلباً من القائمة لعرض تفاصيله ومرفقاته وتحديث حالته.'}
                </div>
              )}
            </div>
          </div>
        )}

        {/* PUBLICATIONS TAB */}
        {tab === 'publications' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 rounded-2xl border border-white/10 bg-[#181B22] p-6 space-y-4">
              <h2 className="font-display text-base font-bold text-[#B89A62] flex items-center gap-2">
                <Plus className="h-4 w-4" />
                <span>
                  {isEn ? 'Draft New Article, Research, or Report' : 'إعداد مقال أو بحث أو تقرير جديد'}
                </span>
              </h2>
              <select
                value={kind}
                onChange={(e) => setKind(e.target.value as any)}
                className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2.5 text-sm"
              >
                <option value="article">{isEn ? 'Legal Article' : 'مقال قانوني'}</option>
                <option value="research">{isEn ? 'Legal Research Study' : 'بحث علمي'}</option>
                <option value="report">{isEn ? 'Legal Report' : 'تقرير قانوني'}</option>
              </select>
              <input
                placeholder={isEn ? 'Title (Arabic Source) *' : 'العنوان *'}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full rounded-lg border border-white/15 bg-[#111318] px-4 py-2.5 text-sm"
              />
              <select
                value={specialty}
                onChange={(e) => setSpecialty(e.target.value)}
                className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2.5 text-sm"
              >
                {LEGAL_SPECIALTIES.map((s) => (
                  <option key={s} value={s}>
                    {isEn ? LEGAL_SPECIALTIES_EN_MAP[s] || s : s}
                  </option>
                ))}
              </select>
              <textarea
                rows={2}
                placeholder={isEn ? 'Executive Summary' : 'ملخص تمهيدي'}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                className="w-full rounded-lg border border-white/15 bg-[#111318] p-3 text-sm"
              />
              <textarea
                rows={6}
                placeholder={isEn ? 'Full Legal Content *' : 'المحتوى القانوني الكامل *'}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                className="w-full rounded-lg border border-white/15 bg-[#111318] p-3 text-sm"
              />
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void handleSubmitEditorial('draft')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 px-4 py-2.5 text-xs font-semibold cursor-pointer"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>{isEn ? 'Save Draft' : 'حفظ كمسودة'}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void handleSubmitEditorial(authUser.canPublishDirectly ? 'published' : 'pending_review')
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#B89A62] px-4 py-2.5 text-xs font-bold text-[#111318] cursor-pointer"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>
                    {authUser.canPublishDirectly
                      ? isEn
                        ? 'Publish Directly'
                        : 'نشر مباشر'
                      : isEn
                      ? 'Submit for Approval'
                      : 'إرسال للاعتماد'}
                  </span>
                </button>
              </div>
            </div>

            <div className="lg:col-span-7 space-y-3">
              {allMine.map((item) => {
                const tStatus = (item.translation_status || 'not_created') as TranslationStatus;
                return (
                  <div key={item.id} className="rounded-xl border border-white/10 bg-[#181B22] p-5 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="text-[#B89A62] font-semibold">
                        {item.kind === 'article'
                          ? isEn
                            ? 'Article'
                            : 'مقال'
                          : item.kind === 'research'
                          ? isEn
                            ? 'Research'
                            : 'بحث'
                          : isEn
                          ? 'Report'
                          : 'تقرير'}{' '}
                        · {isEn ? item.specialty_en || LEGAL_SPECIALTIES_EN_MAP[item.specialty] || item.specialty : item.specialty}
                      </span>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded bg-white/10 px-2 py-0.5 text-[11px] font-semibold text-[#E8E6E1]">
                          {workflowMap[item.workflow_status as keyof typeof WORKFLOW_STATUS_LABELS]}
                        </span>
                        <span className="rounded bg-[#B89A62]/15 px-2 py-0.5 text-[11px] text-[#B89A62]">
                          EN:{' '}
                          {item.en_published
                            ? isEn
                              ? 'Published'
                              : 'منشور EN'
                            : isEn
                            ? TRANSLATION_STATUS_LABELS[tStatus]?.en || tStatus
                            : TRANSLATION_STATUS_LABELS[tStatus]?.ar || tStatus}
                        </span>
                      </div>
                    </div>
                    <h3 className="font-display text-base font-bold">
                      {isEn && item.en_published && item.title_en ? item.title_en : item.title}
                    </h3>
                    {item.review_notes && (
                      <p className="text-xs text-amber-300">
                        {isEn ? 'Editorial Note:' : 'ملاحظة المراجعة:'} {item.review_notes}
                      </p>
                    )}
                  </div>
                );
              })}
              {allMine.length === 0 && (
                <div className="rounded-xl border border-white/10 bg-[#181B22] p-8 text-center text-sm text-[#E8E6E1]/70">
                  {isEn ? 'You have not created any articles or studies yet.' : 'لم تقم بإنشاء أي مقالات أو أبحاث بعد.'}
                </div>
              )}
            </div>
          </div>
        )}

        {/* PROFILE TAB */}
        {tab === 'profile' && (
          <form
            onSubmit={handleSaveProfile}
            className="rounded-2xl border border-white/10 bg-[#181B22] p-6 max-w-2xl space-y-4"
          >
            <h2 className="font-display text-lg font-bold text-[#B89A62]">
              {isEn ? 'Update Authorized Profile Details' : 'تحديث البيانات الشخصية المصرح بها'}
            </h2>
            {!member && (
              <p className="text-xs text-amber-300">
                {isEn
                  ? 'Your account is not linked to a public lawyer profile yet. Contact management.'
                  : 'حسابك غير مرتبط ببطاقة عضو عامة بعد. تواصل مع المدير.'}
              </p>
            )}
            {member?.specialization_pending === 1 && (
              <div className="rounded-lg border border-amber-400/30 bg-amber-950/30 px-4 py-2.5 text-xs text-amber-200">
                {isEn
                  ? 'Notice: Your practice specialization is currently marked as Pending Management Assignment.'
                  : 'ملاحظة: تخصصك المهني معروض حالياً كـ «قيد التحديد من الإدارة» حتى اعتماد التخصص رسمياً.'}
              </div>
            )}
            <div>
              <label className="block text-xs mb-1.5">
                {isEn ? 'Upload Portrait Photo' : 'رفع صورة شخصية'}
              </label>
              <label className="inline-flex items-center gap-2 rounded-lg border border-white/20 px-4 py-2 text-xs cursor-pointer">
                <Upload className="h-4 w-4 text-[#B89A62]" />
                <span>{isEn ? 'Choose Image (JPG/PNG)' : 'اختر صورة (JPG/PNG)'}</span>
                <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
              </label>
              {photoUrl && <p dir="ltr" className="mt-1 text-[11px] text-[#B89A62]">{photoUrl}</p>}
            </div>
            <div>
              <label className="block text-xs mb-1.5">
                {isEn ? 'Academic Qualifications (comma-separated)' : 'المؤهلات العلمية (مفصولة بفاصلة عربية ،)'}
              </label>
              <input
                value={qualifications}
                onChange={(e) => setQualifications(e.target.value)}
                className="w-full rounded-lg border border-white/15 bg-[#111318] px-4 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs mb-1.5">
                {isEn ? 'Specializations (comma-separated)' : 'التخصصات (مفصولة بفاصلة ،)'}
              </label>
              <input
                value={specializations}
                onChange={(e) => setSpecializations(e.target.value)}
                className="w-full rounded-lg border border-white/15 bg-[#111318] px-4 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs mb-1.5">
                {isEn ? 'Professional Biography' : 'السيرة المهنية'}
              </label>
              <textarea
                rows={4}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                className="w-full rounded-lg border border-white/15 bg-[#111318] p-3 text-sm"
              />
            </div>
            <button
              type="submit"
              className="rounded-lg bg-[#B89A62] px-6 py-2.5 text-sm font-bold text-[#111318] cursor-pointer"
            >
              {isEn ? 'Save Changes' : 'حفظ التغييرات'}
            </button>
          </form>
        )}

        {tab === 'documents' && authToken && (
          <OfficialDocumentsCenter
            authToken={authToken}
            userRole={authUser.role}
            isEn={isEn}
            onNotify={(msg) => {
              setMessage(msg);
              setTimeout(() => setMessage(''), 4500);
            }}
          />
        )}
      </main>
    </div>
  );
};
