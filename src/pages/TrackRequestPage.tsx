import React, { useEffect, useState } from 'react';
import { CalendarClock, CheckCircle2, Lock, Search, ShieldCheck, AlertCircle } from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';
import {
  APPLICANT_TYPE_LABELS,
  BOOKING_STATUS_LABELS,
  BOOKING_STATUS_LABELS_EN,
  LEGAL_SPECIALTIES_EN_MAP,
  URGENCY_LABELS,
  type ApplicantType,
  type BookingStatus,
  type UrgencyLevel,
} from '../lib/domain';
import { pickLocalized } from '../lib/i18n';

interface TrackResponse {
  referenceCode: string;
  serviceTitle: string;
  legalSpecialty: string;
  applicantType: ApplicantType;
  urgencyLevel: UrgencyLevel;
  status: BookingStatus;
  statusLabel: string;
  scheduledReviewAt?: string | null;
  createdAt: string;
  updatedAt: string;
  statusHistory: Array<{ status: BookingStatus; changedAt: string; note?: string }>;
}

const PROGRESS_STAGES: Array<{ keys: BookingStatus[]; labelAr: string; labelEn: string }> = [
  { keys: ['new'], labelAr: 'استلام الطلب', labelEn: 'Request Received' },
  { keys: ['under_review', 'awaiting_info'], labelAr: 'قيد المراجعة القانونية', labelEn: 'Under Legal Review' },
  {
    keys: ['contacted', 'consultation_scheduled', 'in_progress', 'accepted', 'scheduled'],
    labelAr: 'التواصل والمعالجة',
    labelEn: 'Counsel Engagement',
  },
  { keys: ['completed', 'rejected', 'archived'], labelAr: 'المرحلة الختامية', labelEn: 'Concluded' },
];

export const TrackRequestPage: React.FC = () => {
  const { siteData, locale, navigate, trackEvent } = usePlatform();
  const isEn = locale === 'en';

  const [referenceCode, setReferenceCode] = useState(() => {
    if (typeof window === 'undefined') return '';
    return new URLSearchParams(window.location.search).get('ref') || '';
  });
  const [verificationContact, setVerificationContact] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<TrackResponse | null>(null);

  useEffect(() => {
    trackEvent('track_page_visit', 'زيارة صفحة تتبع الطلبات');
  }, [trackEvent]);

  const handleTrack = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setResult(null);
    if (!referenceCode.trim() || !verificationContact.trim()) {
      setError(
        isEn
          ? 'Please enter your reference code along with the registered phone number or email.'
          : 'يرجى إدخال الرقم المرجعي مع رقم الهاتف أو البريد الإلكتروني المسجل في الطلب.'
      );
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/public/requests/track', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          locale,
          referenceCode: referenceCode.trim(),
          verificationContact: verificationContact.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || (isEn ? 'Unable to verify request details.' : 'تعذر التحقق من الطلب.'));
      } else {
        trackEvent('track_request_success', data.referenceCode, data.status);
        setResult(data);
      }
    } catch {
      setError(isEn ? 'Server connection error.' : 'حدث خطأ في الاتصال بالخادم.');
    } finally {
      setLoading(false);
    }
  };

  const activeStageIndex = result
    ? Math.max(
        0,
        PROGRESS_STAGES.findIndex((st) => st.keys.includes(result.status))
      )
    : 0;

  const matchedService = result
    ? siteData?.services?.find(
        (s) => s.title_ar === result.serviceTitle || s.title_en === result.serviceTitle
      )
    : undefined;
  const displayServiceTitle = matchedService
    ? pickLocalized(locale, matchedService.title_ar, matchedService.title_en, matchedService.en_published)
    : result?.serviceTitle || '';
  const displaySpecialty = result
    ? isEn
      ? matchedService?.legal_specialty_en ||
        LEGAL_SPECIALTIES_EN_MAP[result.legalSpecialty] ||
        result.legalSpecialty
      : result.legalSpecialty
    : '';
  const displayStatus = result
    ? (isEn ? BOOKING_STATUS_LABELS_EN[result.status] : BOOKING_STATUS_LABELS[result.status]) || result.statusLabel
    : '';

  return (
    <div className="mx-auto max-w-4xl px-6 py-12 md:py-16 space-y-8">
      <div className="space-y-2 max-w-2xl">
        <p className="text-xs font-semibold text-[#B89A62]">
          {isEn ? 'Case Intake Status' : 'متابعة حالة الطلب'}
        </p>
        <h1 className="font-display text-3xl md:text-4xl font-bold text-[#111318]">
          {isEn ? 'Track Legal Service Request' : 'تتبع طلب الخدمة القانونية'}
        </h1>
        <p className="text-sm text-[#292D33]">
          {isEn
            ? 'Enter the reference code issued upon submission together with your registered phone number or email address for identity verification.'
            : 'أدخل الرقم المرجعي الذي حصلت عليه عند تقديم الطلب مع رقم الهاتف أو البريد الإلكتروني للتحقق من الهوية.'}
        </p>
      </div>

      <div className="rounded-xl border border-[#B89A62]/35 bg-[#111318] p-4 text-xs text-[#E8E6E1] flex items-center gap-3">
        <Lock className="h-4 w-4 text-[#B89A62] shrink-0" />
        <span>
          {isEn
            ? 'To safeguard client confidentiality, internal legal notes and attached documents are never exposed publicly; only official processing status and timeline milestones are displayed.'
            : 'لحماية خصوصية الموكلين، لا تُعرض الملاحظات الداخلية أو المرفقات عبر هذه الصفحة؛ يقتصر العرض على الحالة الرسمية والجدول الزمني للطلب.'}
        </span>
      </div>

      <form
        onSubmit={handleTrack}
        className="rounded-2xl border border-[#E8E6E1] bg-white p-6 md:p-8 space-y-5 shadow-sm"
      >
        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs sm:text-sm text-red-800"
          >
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label htmlFor="track-ref" className="block text-xs font-semibold text-[#111318] mb-1.5">
              {isEn ? 'Request Reference Code *' : 'الرقم المرجعي للطلب *'}
            </label>
            <input
              id="track-ref"
              dir="ltr"
              required
              placeholder="LH-20261218-XXXXX"
              value={referenceCode}
              onChange={(e) => setReferenceCode(e.target.value)}
              className={`w-full rounded-lg border border-[#E8E6E1] px-4 py-2.5 text-sm font-mono-num ${
                isEn ? 'text-left' : 'text-right'
              } min-h-[44px]`}
            />
          </div>
          <div>
            <label htmlFor="track-contact" className="block text-xs font-semibold text-[#111318] mb-1.5">
              {isEn ? 'Registered Phone Number or Email *' : 'رقم الهاتف أو البريد الإلكتروني المسجل *'}
            </label>
            <input
              id="track-contact"
              dir="ltr"
              required
              placeholder={isEn ? '+964 770 ... or email@company.com' : '+964 770 ... أو email@company.com'}
              value={verificationContact}
              onChange={(e) => setVerificationContact(e.target.value)}
              className={`w-full rounded-lg border border-[#E8E6E1] px-4 py-2.5 text-sm ${
                isEn ? 'text-left' : 'text-right'
              } min-h-[44px]`}
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-lg bg-[#B89A62] px-7 py-3 text-sm font-bold text-[#111318] hover:bg-[#cbb07d] disabled:opacity-60 min-h-[46px] cursor-pointer"
        >
          <Search className="h-4 w-4" />
          <span>
            {loading
              ? isEn
                ? 'Verifying...'
                : 'جاري التحقق...'
              : isEn
              ? 'Check Request Status'
              : 'عرض حالة الطلب'}
          </span>
        </button>
      </form>

      {result && (
        <div
          data-testid="track-result-card"
          className="rounded-2xl border border-[#B89A62]/40 bg-white p-6 md:p-8 space-y-6 shadow-sm"
        >
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E8E6E1] pb-5">
            <div className="space-y-1">
              <span className="font-mono-num text-xs font-bold text-[#B89A62]">{result.referenceCode}</span>
              <h2 className="font-display text-xl font-bold text-[#111318]">{displayServiceTitle}</h2>
              <p className="text-xs text-[#292D33]">
                {displaySpecialty} ·{' '}
                {isEn
                  ? APPLICANT_TYPE_LABELS[result.applicantType]?.titleEn || result.applicantType
                  : APPLICANT_TYPE_LABELS[result.applicantType]?.title || result.applicantType}{' '}
                · {isEn ? 'Priority:' : 'الأولوية:'}{' '}
                {isEn
                  ? URGENCY_LABELS[result.urgencyLevel]?.labelEn || result.urgencyLevel
                  : URGENCY_LABELS[result.urgencyLevel]?.label || result.urgencyLevel}
              </p>
            </div>

            <div className="rounded-xl bg-[#111318] px-4 py-2.5 text-center">
              <p className="text-[11px] text-[#E8E6E1]/70">{isEn ? 'Current Status' : 'الحالة الحالية'}</p>
              <p data-testid="track-current-status" className="text-sm font-bold text-[#B89A62]">
                {displayStatus}
              </p>
            </div>
          </div>

          {/* 4-Stage Progress Bar */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {PROGRESS_STAGES.map((stage, idx) => {
              const reached = idx <= activeStageIndex;
              return (
                <div
                  key={stage.labelAr}
                  className={`rounded-xl border p-3.5 text-xs ${
                    reached
                      ? 'border-[#B89A62] bg-[#111318] text-[#F7F5F0]'
                      : 'border-[#E8E6E1] bg-[#F7F5F0] text-[#292D33]/65'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono-num font-bold text-[#B89A62]">0{idx + 1}</span>
                    {reached && <CheckCircle2 className="h-4 w-4 text-[#B89A62]" />}
                  </div>
                  <p className="mt-2 font-semibold">{isEn ? stage.labelEn : stage.labelAr}</p>
                </div>
              );
            })}
          </div>

          {result.scheduledReviewAt && (
            <div className="rounded-xl border border-[#B89A62]/40 bg-[#F7F5F0] p-4 flex items-center gap-3 text-xs sm:text-sm text-[#111318]">
              <CalendarClock className="h-5 w-5 text-[#B89A62] shrink-0" />
              <div>
                <span className="font-bold">
                  {isEn ? 'Scheduled Consultation / Review: ' : 'موعد الاستشارة / المراجعة المحدد: '}
                </span>
                <span className="font-mono-num">{result.scheduledReviewAt}</span>
              </div>
            </div>
          )}

          {/* Status History Timeline */}
          <div className="space-y-3">
            <h3 className="font-display text-sm font-bold text-[#111318] flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[#B89A62]" />
              <span>{isEn ? 'Status Timeline' : 'سجل التحديثات'}</span>
            </h3>
            <div className="space-y-2.5">
              {(result.statusHistory || []).map((item, i) => (
                <div
                  key={i}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border border-[#E8E6E1] bg-[#F7F5F0]/60 px-4 py-3 text-xs"
                >
                  <div className="space-y-0.5">
                    <span className="font-bold text-[#111318]">
                      {(isEn ? BOOKING_STATUS_LABELS_EN[item.status] : BOOKING_STATUS_LABELS[item.status]) ||
                        item.status}
                    </span>
                  </div>
                  <span className="font-mono-num text-[#292D33]/70">
                    {item.changedAt?.slice(0, 16).replace('T', ' ')}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-2 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => navigate('/book')}
              className="rounded-lg bg-[#111318] px-5 py-2.5 text-xs font-semibold text-[#F7F5F0] cursor-pointer"
            >
              {isEn ? 'Submit New Service Request' : 'تقديم طلب خدمة جديد'}
            </button>
            <button
              type="button"
              onClick={() => navigate('/contact')}
              className="rounded-lg border border-[#E8E6E1] px-5 py-2.5 text-xs font-semibold text-[#111318] cursor-pointer"
            >
              {isEn ? 'Contact the Firm' : 'التواصل مع المكتب'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
