import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  Copy,
  Edit3,
  FileText,
  FileUp,
  Lock,
  MailCheck,
  Scale,
  Search,
  ShieldAlert,
  Trash2,
  User,
  Briefcase,
  Landmark,
} from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';
import {
  APPLICANT_ROLES_EN_MAP,
  APPLICANT_ROLES_IN_CASE,
  APPLICANT_TYPE_LABELS,
  IRAQI_GOVERNORATES,
  IRAQI_GOVERNORATES_EN_MAP,
  JUDICIAL_STAGES,
  JUDICIAL_STAGES_EN_MAP,
  LAWSUIT_TYPE_EN_MAP,
  LEGAL_SPECIALTIES,
  LEGAL_SPECIALTIES_EN_MAP,
  MAX_ATTACHMENTS_COUNT,
  NON_LITIGATION_FOCUS_LABELS,
  URGENCY_LABELS,
  getLawsuitTypesForService,
  validateApplicantData,
  validateAttachmentFilenameAndSize,
  type ApplicantType,
  type UrgencyLevel,
} from '../lib/domain';
import { pickLocalized } from '../lib/i18n';
import { ServiceIcon } from '../components/ServiceIcon';

const STEPS = [
  { num: 1, titleAr: 'صفة مقدم الطلب', titleEn: 'Applicant Category', shortAr: 'صفة الطلب', shortEn: 'Applicant' },
  { num: 2, titleAr: 'الخدمة القانونية', titleEn: 'Legal Service', shortAr: 'الخدمة', shortEn: 'Service' },
  { num: 3, titleAr: 'تفاصيل الطلب والاستعجال', titleEn: 'Matter & Urgency', shortAr: 'التفاصيل', shortEn: 'Matter' },
  { num: 4, titleAr: 'الدعوى والمرفقات', titleEn: 'Case & Documents', shortAr: 'المرفقات', shortEn: 'Files' },
  { num: 5, titleAr: 'مراجعة البيانات', titleEn: 'Review Summary', shortAr: 'المراجعة', shortEn: 'Review' },
  { num: 6, titleAr: 'الإقرار والإرسال', titleEn: 'Acknowledge & Submit', shortAr: 'الإقرار', shortEn: 'Submit' },
];

const COMPANY_TYPES: Array<{ value: string; ar: string; en: string }> = [
  { value: 'شركة محدودة المسؤولية', ar: 'شركة محدودة المسؤولية', en: 'Limited Liability Company (LLC)' },
  { value: 'شركة مساهمة خاصة / مختلطة', ar: 'شركة مساهمة خاصة / مختلطة', en: 'Private / Mixed Joint-Stock Company' },
  { value: 'شركة تضامنية / مشروع فردي', ar: 'شركة تضامنية / مشروع فردي', en: 'General Partnership / Sole Enterprise' },
  { value: 'فرع شركة أجنبية', ar: 'فرع شركة أجنبية', en: 'Foreign Company Branch' },
  { value: 'كيان تجاري آخر', ar: 'كيان تجاري آخر', en: 'Other Commercial Entity' },
];

const PREFERRED_TIMES: Array<{ value: string; ar: string; en: string }> = [
  { value: '10:00 صباحاً', ar: '10:00 صباحاً', en: '10:00 AM' },
  { value: '12:00 ظهراً', ar: '12:00 ظهراً', en: '12:00 PM' },
  { value: '02:00 عصراً', ar: '02:00 عصراً', en: '02:00 PM' },
  { value: '04:00 عصراً', ar: '04:00 عصراً', en: '04:00 PM' },
];

const APPLICANT_ICONS: Record<ApplicantType, any> = {
  company: Building2,
  office: Briefcase,
  individual: User,
  organization: Landmark,
};

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const LegalServiceRequestPage: React.FC = () => {
  const { siteData, locale, navigate, trackEvent } = usePlatform();
  const isEn = locale === 'en';
  const NextArrow = isEn ? ArrowRight : ArrowLeft;
  const PrevArrow = isEn ? ArrowLeft : ArrowRight;
  const services = siteData?.services || [];

  const queryServiceSlug = useMemo(() => {
    if (typeof window === 'undefined') return '';
    return new URLSearchParams(window.location.search).get('service') || '';
  }, []);

  const [step, setStep] = useState<number>(1);
  const [maxReachedStep, setMaxReachedStep] = useState<number>(1);
  const [stepError, setStepError] = useState('');

  // Step 1: Applicant Category & Details (Preserved across AR <-> EN toggles)
  const [applicantType, setApplicantType] = useState<ApplicantType>('company');
  const [companyName, setCompanyName] = useState('');
  const [companyType, setCompanyType] = useState('شركة محدودة المسؤولية');
  const [registrationNumber, setRegistrationNumber] = useState('');
  const [businessActivity, setBusinessActivity] = useState('');
  const [officeName, setOfficeName] = useState('');
  const [officeTypeActivity, setOfficeTypeActivity] = useState('');
  const [entityName, setEntityName] = useState('');
  const [entityType, setEntityType] = useState('');
  const [authorizedPerson, setAuthorizedPerson] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [governorate, setGovernorate] = useState<string>('بغداد');
  const [address, setAddress] = useState('');

  // Step 2: Selected Service
  const [selectedServiceId, setSelectedServiceId] = useState('');
  const [selectedServiceSlug, setSelectedServiceSlug] = useState('');
  const [selectedServiceTitle, setSelectedServiceTitle] = useState('');
  const [legalSpecialty, setLegalSpecialty] = useState<string>(LEGAL_SPECIALTIES[0]);

  useEffect(() => {
    if (services.length === 0) return;
    if (selectedServiceId) return;
    const matched =
      (queryServiceSlug ? services.find((s) => s.slug === queryServiceSlug) : undefined) || services[0];
    if (matched) {
      setSelectedServiceId(matched.id);
      setSelectedServiceSlug(matched.slug);
      setSelectedServiceTitle(matched.title_ar);
      setLegalSpecialty(matched.legal_specialty || LEGAL_SPECIALTIES[0]);
    }
  }, [services, queryServiceSlug, selectedServiceId]);

  // Step 3: Issue details, dynamic lawsuit type & urgency
  const [issueTitle, setIssueTitle] = useState('');
  const [detailedDescription, setDetailedDescription] = useState('');
  const [startedWhen, setStartedWhen] = useState('');
  const [hasActiveCase, setHasActiveCase] = useState(false);
  const [priorLegalAction, setPriorLegalAction] = useState(false);
  const [upcomingDeadlines, setUpcomingDeadlines] = useState(false);
  const [desiredOutcome, setDesiredOutcome] = useState('');
  const [lawsuitType, setLawsuitType] = useState('');
  const [customLawsuitNote, setCustomLawsuitNote] = useState('');
  const [nonLitigationFocus, setNonLitigationFocus] = useState('');
  const [urgencyLevel, setUrgencyLevel] = useState<UrgencyLevel>('normal');
  const [urgentDeadline, setUrgentDeadline] = useState('');

  // Step 4: Court Case Details & Attachments & Contact preferences
  const [caseNumber, setCaseNumber] = useState('');
  const [courtName, setCourtName] = useState('');
  const [courtGovernorate, setCourtGovernorate] = useState<string>('بغداد');
  const [judicialStage, setJudicialStage] = useState<string>(JUDICIAL_STAGES[1]);
  const [nextHearingDate, setNextHearingDate] = useState('');
  const [applicantRole, setApplicantRole] = useState<string>(APPLICANT_ROLES_IN_CASE[0]);
  const [hasExistingLawyer, setHasExistingLawyer] = useState(false);

  const [preferredContactMethod, setPreferredContactMethod] = useState('phone');
  const [preferredDate, setPreferredDate] = useState('');
  const [preferredTime, setPreferredTime] = useState('10:00 صباحاً');
  const [attachments, setAttachments] = useState<File[]>([]);
  const [fileError, setFileError] = useState('');

  // Step 6: Legal Ack & Submit Result
  const [confidentialityAck, setConfidentialityAck] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitResult, setSubmitResult] = useState<{
    referenceCode: string;
    firmEmailTarget?: string;
    firmEmailDeliveryStatus?: string;
  } | null>(null);
  const [copiedRef, setCopiedRef] = useState(false);

  useEffect(() => {
    trackEvent('request_wizard_start', 'بدء نموذج طلب الخدمة القانونية');
  }, [trackEvent]);

  const activeServiceObj = useMemo(
    () => services.find((s) => s.id === selectedServiceId || s.slug === selectedServiceSlug),
    [services, selectedServiceId, selectedServiceSlug]
  );

  const displayServiceTitle = activeServiceObj
    ? pickLocalized(locale, activeServiceObj.title_ar, activeServiceObj.title_en, activeServiceObj.en_published)
    : selectedServiceTitle;

  const displaySpecialty = activeServiceObj
    ? pickLocalized(
        locale,
        activeServiceObj.legal_specialty,
        activeServiceObj.legal_specialty_en || LEGAL_SPECIALTIES_EN_MAP[activeServiceObj.legal_specialty],
        activeServiceObj.en_published
      )
    : isEn
    ? LEGAL_SPECIALTIES_EN_MAP[legalSpecialty] || legalSpecialty
    : legalSpecialty;

  const contextualLawsuitTypes = useMemo(() => {
    if (activeServiceObj?.allowed_lawsuit_types && activeServiceObj.allowed_lawsuit_types.length > 0) {
      return activeServiceObj.allowed_lawsuit_types;
    }
    return getLawsuitTypesForService(selectedServiceSlug);
  }, [activeServiceObj, selectedServiceSlug]);

  const nonLitigationFocusMeta = useMemo(
    () => (selectedServiceSlug ? NON_LITIGATION_FOCUS_LABELS[selectedServiceSlug] : undefined),
    [selectedServiceSlug]
  );

  const getLawsuitDisplay = (lt: string) => {
    if (!isEn) return lt;
    const arList = activeServiceObj?.allowed_lawsuit_types || getLawsuitTypesForService(selectedServiceSlug);
    const enList = activeServiceObj?.allowed_lawsuit_types_en || [];
    const idx = arList.indexOf(lt);
    if (idx >= 0 && enList[idx]) return enList[idx];
    return LAWSUIT_TYPE_EN_MAP[lt] || lt;
  };

  const getNonLitFocusDisplay = (opt: string) => {
    if (!isEn || !nonLitigationFocusMeta) return opt;
    const idx = nonLitigationFocusMeta.options.indexOf(opt);
    return idx >= 0 && nonLitigationFocusMeta.optionsEn[idx] ? nonLitigationFocusMeta.optionsEn[idx] : opt;
  };

  const handleSelectService = (srvId: string) => {
    const found = services.find((s) => s.id === srvId);
    if (!found) return;
    setSelectedServiceId(found.id);
    setSelectedServiceSlug(found.slug);
    setSelectedServiceTitle(found.title_ar);
    setLegalSpecialty(found.legal_specialty || LEGAL_SPECIALTIES[0]);
    setLawsuitType('');
    setCustomLawsuitNote('');
    setNonLitigationFocus('');
  };

  const handleFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFileError('');
    const picked = Array.from(e.target.files || []);
    if (picked.length === 0) return;

    const nextList = [...attachments];
    for (const file of picked) {
      if (nextList.length >= MAX_ATTACHMENTS_COUNT) {
        setFileError(
          isEn
            ? `Maximum limit of ${MAX_ATTACHMENTS_COUNT} attachments reached.`
            : `الحد الأقصى للمرفقات هو ${MAX_ATTACHMENTS_COUNT} ملفات.`
        );
        break;
      }
      const check = validateAttachmentFilenameAndSize(file.name, file.size, locale);
      if (!check.valid) {
        setFileError(check.reason || (isEn ? 'Unsupported file format.' : 'ملف غير مدعوم.'));
        continue;
      }
      const duplicate = nextList.some((x) => x.name === file.name && x.size === file.size);
      if (!duplicate) {
        nextList.push(file);
      }
    }
    setAttachments(nextList);
    e.target.value = '';
  };

  const removeAttachment = (index: number) => {
    setAttachments((prev) => prev.filter((_, i) => i !== index));
    setFileError('');
  };

  const validateCurrentStep = (targetStep: number): boolean => {
    setStepError('');

    if (targetStep === 1) {
      const check = validateApplicantData({
        applicantType,
        companyName,
        companyType,
        authorizedPerson,
        officeName,
        officeTypeActivity,
        entityName,
        entityType,
        fullName,
        phone,
        email,
        governorate,
        locale,
      });
      if (!check.valid) {
        setStepError(check.error || (isEn ? 'Please complete all required fields.' : 'يرجى استكمال البيانات المطلوبة.'));
        return false;
      }
    }

    if (targetStep === 2) {
      if (!selectedServiceTitle) {
        setStepError(isEn ? 'Please select the required legal service.' : 'يرجى اختيار نوع الخدمة القانونية المطلوبة.');
        return false;
      }
    }

    if (targetStep === 3) {
      if (issueTitle.trim().length < 3) {
        setStepError(
          isEn
            ? 'Please enter a concise subject title for your request (at least 3 characters).'
            : 'يرجى إدخال عنوان مختصر واضح للطلب (3 أحرف على الأقل).'
        );
        return false;
      }
      if (detailedDescription.trim().length < 10) {
        setStepError(
          isEn
            ? 'Please provide a clear description of your legal issue or instruction (at least 10 characters).'
            : 'يرجى كتابة وصف واضح للمشكلة أو الطلب (10 أحرف على الأقل).'
        );
        return false;
      }
      if ((urgencyLevel === 'urgent' || urgencyLevel === 'very_urgent') && !urgentDeadline.trim()) {
        setStepError(
          isEn
            ? 'For urgent requests, please state the hearing date, statutory deadline, or urgency reason.'
            : 'عند تحديد درجة استعجال عاجلة، يرجى ذكر موعد الجلسة أو المهلة القانونية أو سبب الاستعجال.'
        );
        return false;
      }
    }

    return true;
  };

  const goToStep = (next: number) => {
    if (next > step && !validateCurrentStep(step)) {
      return;
    }
    setStepError('');
    setStep(next);
    setMaxReachedStep((prev) => Math.max(prev, next));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStepError('');

    if (!confidentialityAck) {
      setStepError(
        isEn
          ? 'Please acknowledge the confidentiality and legal disclaimer terms prior to submission.'
          : 'يرجى الموافقة على الإقرار القانوني وتنبيه السرية قبل الإرسال.'
      );
      return;
    }

    setSubmitting(true);
    try {
      const applicantDetailsPayload =
        applicantType === 'company'
          ? {
              companyName,
              companyType,
              registrationNumber,
              businessActivity,
              authorizedPerson,
              jobTitle,
              phone,
              email,
              governorate,
              address,
            }
          : applicantType === 'office'
          ? {
              officeName,
              officeTypeActivity,
              authorizedPerson,
              phone,
              email,
              governorate,
              address,
            }
          : applicantType === 'organization'
          ? {
              entityName,
              entityType,
              authorizedPerson,
              phone,
              email,
              governorate,
              address,
            }
          : {
              fullName,
              phone,
              email,
              governorate,
              address,
            };

      const resolvedLawsuitType =
        contextualLawsuitTypes.length > 0
          ? lawsuitType === 'أخرى' && customLawsuitNote.trim()
            ? `أخرى: ${customLawsuitNote.trim()}`
            : lawsuitType
          : nonLitigationFocus;

      const issueDetailsPayload = {
        issueTitle: issueTitle.trim(),
        detailedDescription: detailedDescription.trim(),
        startedWhen: startedWhen.trim(),
        hasActiveCase,
        priorLegalAction,
        upcomingDeadlines,
        desiredOutcome: desiredOutcome.trim(),
        nonLitigationFocus: nonLitigationFocus || undefined,
      };

      const caseDetailsPayload = hasActiveCase
        ? {
            caseNumber: caseNumber.trim(),
            courtName: courtName.trim(),
            courtGovernorate,
            judicialStage,
            nextHearingDate,
            applicantRole,
            hasExistingLawyer,
          }
        : {};

      const formData = new FormData();
      formData.append('locale', locale);
      formData.append('applicantType', applicantType);
      formData.append('applicantDetails', JSON.stringify(applicantDetailsPayload));
      formData.append(
        'fullName',
        applicantType === 'individual' ? fullName.trim() : authorizedPerson.trim()
      );
      formData.append('phone', phone.trim());
      if (email.trim()) formData.append('email', email.trim());
      formData.append('governorate', governorate);
      formData.append('serviceId', selectedServiceId);
      formData.append('serviceSlug', selectedServiceSlug);
      formData.append('serviceTitle', selectedServiceTitle);
      formData.append('legalSpecialty', legalSpecialty);
      if (resolvedLawsuitType) formData.append('lawsuitType', resolvedLawsuitType);
      formData.append('issueDetails', JSON.stringify(issueDetailsPayload));
      formData.append('caseDetails', JSON.stringify(caseDetailsPayload));
      formData.append('urgencyLevel', urgencyLevel);
      if (urgentDeadline.trim()) formData.append('urgentDeadline', urgentDeadline.trim());
      formData.append('summary', `${issueTitle.trim()} — ${detailedDescription.trim()}`);
      formData.append('preferredContactMethod', preferredContactMethod);
      if (preferredDate) formData.append('preferredDate', preferredDate);
      if (preferredTime) formData.append('preferredTime', preferredTime);
      formData.append('confidentialityAcknowledged', 'true');

      for (const file of attachments) {
        formData.append('attachments', file);
      }

      const res = await fetch('/api/public/requests', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();

      if (!res.ok) {
        setStepError(
          data.error ||
            (isEn
              ? 'Unable to register your request. Please verify your details and try again.'
              : 'تعذر تسجيل الطلب. يرجى مراجعة البيانات والمحاولة مجدداً.')
        );
      } else {
        trackEvent('legal_request_submitted', data.referenceCode, data.id);
        setSubmitResult({
          referenceCode: data.referenceCode,
          firmEmailTarget: data.firmEmailTarget,
          firmEmailDeliveryStatus: data.firmEmailDeliveryStatus,
        });
      }
    } catch {
      setStepError(
        isEn ? 'Unable to reach the server while submitting your request.' : 'تعذر الاتصال بالخادم أثناء إرسال الطلب.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (submitResult) {
    return (
      <div className="mx-auto max-w-2xl px-6 py-12 md:py-16">
        <div
          data-testid="request-success-card"
          className="rounded-2xl border border-[#B89A62]/45 bg-white p-8 md:p-10 text-center space-y-6 shadow-sm"
        >
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[#111318] text-[#B89A62]">
            <CheckCircle2 className="h-9 w-9" />
          </div>

          <div className="space-y-2">
            <h1 className="font-display text-2xl md:text-3xl font-bold text-[#111318]">
              {isEn ? 'Legal Service Request Submitted Successfully' : 'تم استلام طلب الخدمة القانونية بنجاح'}
            </h1>
            <p className="text-sm text-[#292D33]">
              {isEn
                ? 'Our legal team will review your submission according to its assigned urgency level. Please retain your reference code to track progress:'
                : 'سيتولى فريق مطرقة القانون دراسة الطلب والتواصل معكم وفق الأولوية المحددة. يرجى الاحتفاظ بالرقم المرجعي لمتابعة حالة طلبكم:'}
            </p>
          </div>

          <div className="mx-auto flex items-center justify-center gap-3 rounded-xl bg-[#111318] px-6 py-4 w-fit">
            <span
              data-testid="request-reference-code"
              className="font-mono-num text-xl md:text-2xl font-bold tracking-wider text-[#B89A62]"
            >
              {submitResult.referenceCode}
            </span>
            <button
              type="button"
              aria-label={isEn ? 'Copy Reference Code' : 'نسخ الرقم المرجعي'}
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(submitResult.referenceCode);
                  setCopiedRef(true);
                  setTimeout(() => setCopiedRef(false), 2000);
                } catch {}
              }}
              className="rounded-lg border border-white/15 p-2 text-[#E8E6E1] hover:text-[#B89A62] cursor-pointer"
            >
              <Copy className="h-4 w-4" />
            </button>
          </div>
          {copiedRef && (
            <p className="text-xs font-semibold text-emerald-700">
              {isEn ? 'Reference code copied to clipboard.' : 'تم نسخ الرقم المرجعي'}
            </p>
          )}

          <div className="rounded-xl border border-[#E8E6E1] bg-[#F7F5F0] p-4 text-xs text-[#292D33] flex items-center justify-center gap-2">
            <MailCheck className="h-4 w-4 text-[#B89A62] shrink-0" />
            <span>
              {isEn ? 'Notification routed to official firm inbox ' : 'تم تسجيل الإشعار للبريد الرسمي للشركة '}
              <span dir="ltr" className="font-mono-num font-semibold">
                ({submitResult.firmEmailTarget || 'lawhammer2026@gmail.com'})
              </span>{' '}
              {isEn ? 'with encrypted attachment storage.' : 'وحفظ كافة المرفقات في المخزن السري المحمي.'}
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => navigate(`/track?ref=${encodeURIComponent(submitResult.referenceCode)}`)}
              className="inline-flex items-center gap-2 rounded-lg bg-[#B89A62] px-6 py-3 text-sm font-bold text-[#111318] hover:bg-[#cbb07d] min-h-[46px] cursor-pointer"
            >
              <Search className="h-4 w-4" />
              <span>{isEn ? 'Track Request Status' : 'تتبع حالة الطلب'}</span>
            </button>
            <button
              type="button"
              onClick={() => window.location.assign(`/${locale}/book`)}
              className="rounded-lg border border-[#E8E6E1] px-5 py-3 text-sm font-semibold text-[#111318] hover:bg-[#F7F5F0] min-h-[46px] cursor-pointer"
            >
              {isEn ? 'Submit Another Request' : 'تقديم طلب جديد'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  const applicantLabel = APPLICANT_TYPE_LABELS[applicantType];

  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6 py-8 md:py-14 space-y-8">
      {/* Header */}
      <div className="space-y-2">
        <p className="text-xs font-semibold text-[#B89A62]">
          {isEn ? 'Structured Client Intake System' : 'منظومة استقبال الطلبات القانونية'}
        </p>
        <h1 className="font-display text-2xl sm:text-3xl md:text-4xl font-bold text-[#111318]">
          {isEn ? 'Legal Service Request' : 'طلب خدمة قانونية'}
        </h1>
        <p className="text-xs sm:text-sm text-[#292D33]">
          {isEn
            ? 'Form fields adapt dynamically based on your applicant classification and chosen practice area for faster legal evaluation.'
            : 'تتكيف الحقول تلقائياً بحسب صفة مقدم الطلب ونوع الخدمة المطلوبة لضمان دقة التقييم وسرعة الاستجابة.'}
        </p>
      </div>

      {/* Stepper Bar */}
      <nav
        aria-label={isEn ? 'Request Submission Steps' : 'خطوات تقديم الطلب'}
        className="rounded-2xl border border-[#E8E6E1] bg-white p-4"
      >
        <div className="grid grid-cols-3 md:grid-cols-6 gap-2">
          {STEPS.map((s) => {
            const isCurrent = step === s.num;
            const isCompleted = s.num < step;
            const canClick = s.num <= maxReachedStep;
            return (
              <button
                key={s.num}
                type="button"
                disabled={!canClick}
                onClick={() => canClick && setStep(s.num)}
                className={`flex items-center gap-2 rounded-xl px-3 py-2.5 text-start transition-colors min-h-[44px] ${
                  isCurrent
                    ? 'bg-[#111318] text-[#B89A62] font-bold'
                    : isCompleted
                    ? 'bg-[#F7F5F0] text-[#111318] border border-[#B89A62]/40'
                    : 'bg-[#F7F5F0]/60 text-[#292D33]/60'
                } ${canClick ? 'cursor-pointer' : 'cursor-not-allowed'}`}
              >
                <span
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg font-mono-num text-xs font-bold ${
                    isCurrent
                      ? 'bg-[#B89A62] text-[#111318]'
                      : isCompleted
                      ? 'bg-[#111318] text-[#B89A62]'
                      : 'bg-white text-[#292D33]/70'
                  }`}
                >
                  {s.num}
                </span>
                <span className="text-[11px] sm:text-xs leading-tight">
                  <span className="sm:hidden">{isEn ? s.shortEn : s.shortAr}</span>
                  <span className="hidden sm:inline">{isEn ? s.titleEn : s.titleAr}</span>
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Form Card */}
      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border border-[#E8E6E1] bg-white p-5 sm:p-8 space-y-6 shadow-sm"
      >
        {stepError && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs sm:text-sm text-red-800"
          >
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{stepError}</span>
          </div>
        )}

        {/* STEP 1: Applicant Type & Details */}
        {step === 1 && (
          <div className="space-y-6">
            <div>
              <h2 className="font-display text-xl font-bold text-[#111318]">
                {isEn ? 'Step 1: Applicant Classification' : 'أولاً: تحديد صفة مقدم الطلب'}
              </h2>
              <p className="text-xs text-[#292D33] mt-1">
                {isEn
                  ? 'Select the category that reflects your legal capacity to display only essential fields.'
                  : 'اختر الفئة المناسبة لتظهر لك الحقول الضرورية فقط دون إثقال بالبيانات غير اللازمة.'}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {(['company', 'office', 'individual', 'organization'] as ApplicantType[]).map((typeKey) => {
                const Icon = APPLICANT_ICONS[typeKey];
                const active = applicantType === typeKey;
                const meta = APPLICANT_TYPE_LABELS[typeKey];
                return (
                  <button
                    key={typeKey}
                    type="button"
                    onClick={() => setApplicantType(typeKey)}
                    aria-pressed={active}
                    className={`flex flex-col items-start justify-between rounded-xl border p-4 text-start transition-colors min-h-[112px] cursor-pointer ${
                      active
                        ? 'border-[#B89A62] bg-[#111318] text-[#F7F5F0]'
                        : 'border-[#E8E6E1] bg-[#F7F5F0]/50 text-[#111318] hover:border-[#B89A62]/60'
                    }`}
                  >
                    <div
                      className={`flex h-9 w-9 items-center justify-center rounded-lg ${
                        active ? 'bg-[#B89A62] text-[#111318]' : 'bg-[#111318] text-[#B89A62]'
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="mt-3 space-y-1">
                      <p className="font-display text-sm font-bold">{isEn ? meta.titleEn : meta.title}</p>
                      <p
                        className={`text-[11px] leading-snug ${
                          active ? 'text-[#E8E6E1]/80' : 'text-[#292D33]/75'
                        }`}
                      >
                        {isEn ? meta.subtitleEn : meta.subtitle}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Category Specific Fields */}
            <div className="border-t border-[#E8E6E1] pt-6 space-y-4">
              <h3 className="font-display text-base font-bold text-[#111318]">
                {isEn ? `${applicantLabel.titleEn} Details` : `بيانات ${applicantLabel.title}`}
              </h3>

              {applicantType === 'company' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="req-company-name" className="block text-xs font-semibold mb-1.5">
                      {isEn ? 'Company Name *' : 'اسم الشركة *'}
                    </label>
                    <input
                      id="req-company-name"
                      type="text"
                      value={companyName}
                      onChange={(e) => setCompanyName(e.target.value)}
                      placeholder={
                        isEn
                          ? 'e.g., Al-Rafidain Trading & Contracting Co.'
                          : 'مثال: شركة الرافدين للتجارة والمقاولات'
                      }
                      className="w-full rounded-lg border border-[#E8E6E1] px-4 py-2.5 text-sm min-h-[44px]"
                    />
                  </div>
                  <div>
                    <label htmlFor="req-company-type" className="block text-xs font-semibold mb-1.5">
                      {isEn ? 'Legal Form / Company Type *' : 'نوع الشركة *'}
                    </label>
                    <select
                      id="req-company-type"
                      value={companyType}
                      onChange={(e) => setCompanyType(e.target.value)}
                      className="w-full rounded-lg border border-[#E8E6E1] bg-white px-3 py-2.5 text-sm min-h-[44px]"
                    >
                      {COMPANY_TYPES.map((ct) => (
                        <option key={ct.value} value={ct.value}>
                          {isEn ? ct.en : ct.ar}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="req-reg-num" className="block text-xs font-semibold mb-1.5">
                      {isEn ? 'Registration / Licence Number (Optional)' : 'رقم التسجيل أو الإجازة (اختياري)'}
                    </label>
                    <input
                      id="req-reg-num"
                      type="text"
                      value={registrationNumber}
                      onChange={(e) => setRegistrationNumber(e.target.value)}
                      placeholder={isEn ? 'If available' : 'إن وجد'}
                      className="w-full rounded-lg border border-[#E8E6E1] px-4 py-2.5 text-sm min-h-[44px]"
                    />
                  </div>
                  <div>
                    <label htmlFor="req-activity" className="block text-xs font-semibold mb-1.5">
                      {isEn ? 'Commercial Activity (Optional)' : 'النشاط التجاري (اختياري)'}
                    </label>
                    <input
                      id="req-activity"
                      type="text"
                      value={businessActivity}
                      onChange={(e) => setBusinessActivity(e.target.value)}
                      placeholder={
                        isEn ? 'Contracting, import/export, energy, logistics...' : 'مقاولات، استيراد، طاقة، خدمات لوجستية...'
                      }
                      className="w-full rounded-lg border border-[#E8E6E1] px-4 py-2.5 text-sm min-h-[44px]"
                    />
                  </div>
                  <div>
                    <label htmlFor="req-auth-person" className="block text-xs font-semibold mb-1.5">
                      {isEn ? 'Authorized Contact Person *' : 'اسم الشخص المخوّل بالتواصل *'}
                    </label>
                    <input
                      id="req-auth-person"
                      type="text"
                      value={authorizedPerson}
                      onChange={(e) => setAuthorizedPerson(e.target.value)}
                      className="w-full rounded-lg border border-[#E8E6E1] px-4 py-2.5 text-sm min-h-[44px]"
                    />
                  </div>
                  <div>
                    <label htmlFor="req-job-title" className="block text-xs font-semibold mb-1.5">
                      {isEn ? 'Job Title / Capacity (Optional)' : 'المنصب الوظيفي (اختياري)'}
                    </label>
                    <input
                      id="req-job-title"
                      type="text"
                      value={jobTitle}
                      onChange={(e) => setJobTitle(e.target.value)}
                      placeholder={
                        isEn ? 'Managing Director / Legal Counsel...' : 'المدير المفوض / مدير الشؤون القانونية...'
                      }
                      className="w-full rounded-lg border border-[#E8E6E1] px-4 py-2.5 text-sm min-h-[44px]"
                    />
                  </div>
                </div>
              )}

              {applicantType === 'office' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="req-office-name" className="block text-xs font-semibold mb-1.5">
                      {isEn ? 'Office Name *' : 'اسم المكتب *'}
                    </label>
                    <input
                      id="req-office-name"
                      type="text"
                      value={officeName}
                      onChange={(e) => setOfficeName(e.target.value)}
                      className="w-full rounded-lg border border-[#E8E6E1] px-4 py-2.5 text-sm min-h-[44px]"
                    />
                  </div>
                  <div>
                    <label htmlFor="req-office-type" className="block text-xs font-semibold mb-1.5">
                      {isEn ? 'Office Type & Activity *' : 'نوع المكتب ونشاطه *'}
                    </label>
                    <input
                      id="req-office-type"
                      type="text"
                      value={officeTypeActivity}
                      onChange={(e) => setOfficeTypeActivity(e.target.value)}
                      placeholder={
                        isEn
                          ? 'Engineering bureau / commercial agency / licensed practice...'
                          : 'مكتب استشارات هندسية / مكتب تجاري / صيرفة...'
                      }
                      className="w-full rounded-lg border border-[#E8E6E1] px-4 py-2.5 text-sm min-h-[44px]"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label htmlFor="req-office-auth" className="block text-xs font-semibold mb-1.5">
                      {isEn ? 'Office Principal or Authorized Representative *' : 'اسم صاحب المكتب أو المخوّل بالتواصل *'}
                    </label>
                    <input
                      id="req-office-auth"
                      type="text"
                      value={authorizedPerson}
                      onChange={(e) => setAuthorizedPerson(e.target.value)}
                      className="w-full rounded-lg border border-[#E8E6E1] px-4 py-2.5 text-sm min-h-[44px]"
                    />
                  </div>
                </div>
              )}

              {applicantType === 'individual' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="md:col-span-2">
                    <label htmlFor="req-ind-name" className="block text-xs font-semibold mb-1.5">
                      {isEn ? 'Full Name *' : 'الاسم الكامل *'}
                    </label>
                    <input
                      id="req-ind-name"
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="w-full rounded-lg border border-[#E8E6E1] px-4 py-2.5 text-sm min-h-[44px]"
                    />
                  </div>
                </div>
              )}

              {applicantType === 'organization' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="req-ent-name" className="block text-xs font-semibold mb-1.5">
                      {isEn ? 'Institution / Entity Name *' : 'اسم الجهة أو المؤسسة *'}
                    </label>
                    <input
                      id="req-ent-name"
                      type="text"
                      value={entityName}
                      onChange={(e) => setEntityName(e.target.value)}
                      className="w-full rounded-lg border border-[#E8E6E1] px-4 py-2.5 text-sm min-h-[44px]"
                    />
                  </div>
                  <div>
                    <label htmlFor="req-ent-type" className="block text-xs font-semibold mb-1.5">
                      {isEn ? 'Entity Nature (Optional)' : 'طبيعة الجهة (اختياري)'}
                    </label>
                    <input
                      id="req-ent-type"
                      type="text"
                      value={entityType}
                      onChange={(e) => setEntityType(e.target.value)}
                      placeholder={isEn ? 'NGO / syndicate / association...' : 'منظمة مجتمع مدني / نقابة / جمعية...'}
                      className="w-full rounded-lg border border-[#E8E6E1] px-4 py-2.5 text-sm min-h-[44px]"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label htmlFor="req-ent-auth" className="block text-xs font-semibold mb-1.5">
                      {isEn ? 'Authorized Contact Person *' : 'اسم المخوّل بالتواصل *'}
                    </label>
                    <input
                      id="req-ent-auth"
                      type="text"
                      value={authorizedPerson}
                      onChange={(e) => setAuthorizedPerson(e.target.value)}
                      className="w-full rounded-lg border border-[#E8E6E1] px-4 py-2.5 text-sm min-h-[44px]"
                    />
                  </div>
                </div>
              )}

              {/* Shared Contact Fields */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="req-phone" className="block text-xs font-semibold mb-1.5">
                    {isEn ? 'Phone Number *' : 'رقم الهاتف *'}
                  </label>
                  <input
                    id="req-phone"
                    dir="ltr"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+964 770 000 0000"
                    className={`w-full rounded-lg border border-[#E8E6E1] px-4 py-2.5 text-sm ${
                      isEn ? 'text-left' : 'text-right'
                    } min-h-[44px]`}
                  />
                </div>
                <div>
                  <label htmlFor="req-email" className="block text-xs font-semibold mb-1.5">
                    {isEn ? 'Email Address (Optional)' : 'البريد الإلكتروني (اختياري)'}
                  </label>
                  <input
                    id="req-email"
                    type="email"
                    dir="ltr"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@company.com"
                    className={`w-full rounded-lg border border-[#E8E6E1] px-4 py-2.5 text-sm ${
                      isEn ? 'text-left' : 'text-right'
                    } min-h-[44px]`}
                  />
                </div>
                <div>
                  <label htmlFor="req-gov" className="block text-xs font-semibold mb-1.5">
                    {isEn ? 'Governorate *' : 'المحافظة *'}
                  </label>
                  <select
                    id="req-gov"
                    value={governorate}
                    onChange={(e) => setGovernorate(e.target.value)}
                    className="w-full rounded-lg border border-[#E8E6E1] bg-white px-3 py-2.5 text-sm min-h-[44px]"
                  >
                    {IRAQI_GOVERNORATES.map((g) => (
                      <option key={g} value={g}>
                        {isEn ? IRAQI_GOVERNORATES_EN_MAP[g] || g : g}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="req-address" className="block text-xs font-semibold mb-1.5">
                    {isEn ? 'Address / District (Optional)' : 'العنوان (اختياري)'}
                  </label>
                  <input
                    id="req-address"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder={isEn ? 'District / Street' : 'المنطقة / الشارع'}
                    className="w-full rounded-lg border border-[#E8E6E1] px-4 py-2.5 text-sm min-h-[44px]"
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* STEP 2: Interactive Service Cards */}
        {step === 2 && (
          <div className="space-y-5">
            <div>
              <h2 className="font-display text-xl font-bold text-[#111318]">
                {isEn ? 'Step 2: Select Legal Service Category' : 'ثانياً: تحديد نوع الخدمة القانونية'}
              </h2>
              <p className="text-xs text-[#292D33] mt-1">
                {isEn
                  ? 'Select your required practice area to reveal relevant case or procedural fields in the next step.'
                  : 'اختر الخدمة القانونية المطلوبة لتظهر لك حقول التفاصيل الخاصة بها في الخطوة التالية.'}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {services.map((srv) => {
                const selected = srv.id === selectedServiceId || srv.slug === selectedServiceSlug;
                const title = pickLocalized(locale, srv.title_ar, srv.title_en, srv.en_published);
                const desc = pickLocalized(locale, srv.short_description, srv.short_description_en, srv.en_published);
                const spec = pickLocalized(
                  locale,
                  srv.legal_specialty,
                  srv.legal_specialty_en || LEGAL_SPECIALTIES_EN_MAP[srv.legal_specialty],
                  srv.en_published
                );
                return (
                  <button
                    key={srv.id}
                    type="button"
                    onClick={() => handleSelectService(srv.id)}
                    aria-pressed={selected}
                    className={`flex flex-col items-start justify-between rounded-xl border p-4 text-start transition-colors min-h-[120px] cursor-pointer ${
                      selected
                        ? 'border-[#B89A62] bg-[#111318] text-[#F7F5F0]'
                        : 'border-[#E8E6E1] bg-[#F7F5F0]/50 text-[#111318] hover:border-[#B89A62]/70 hover:bg-white'
                    }`}
                  >
                    <div className="flex w-full items-center justify-between gap-2">
                      <div
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                          selected ? 'bg-[#B89A62] text-[#111318]' : 'bg-[#111318] text-[#B89A62]'
                        }`}
                      >
                        <ServiceIcon name={srv.icon_name} className="h-4 w-4" />
                      </div>
                      <span
                        className={`text-[11px] font-medium text-end ${
                          selected ? 'text-[#B89A62]' : 'text-[#292D33]/70'
                        }`}
                      >
                        {spec}
                      </span>
                    </div>
                    <div className="mt-3 space-y-1">
                      <p className="font-display text-sm font-bold leading-snug">{title}</p>
                      <p
                        className={`text-xs leading-relaxed line-clamp-2 ${
                          selected ? 'text-[#E8E6E1]/80' : 'text-[#292D33]/80'
                        }`}
                      >
                        {desc}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* STEP 3: Problem Details, Dynamic Lawsuit Type & Urgency */}
        {step === 3 && (
          <div className="space-y-6">
            <div>
              <h2 className="font-display text-xl font-bold text-[#111318]">
                {isEn ? 'Step 3: Matter Details & Urgency Level' : 'ثالثاً: تفاصيل المشكلة ودرجة الاستعجال'}
              </h2>
              <p className="text-xs text-[#292D33] mt-1">
                {isEn ? 'Selected Service:' : 'الخدمة المختارة:'}{' '}
                <strong className="text-[#111318]">{displayServiceTitle}</strong>
              </p>
            </div>

            <div className="space-y-4">
              <div>
                <label htmlFor="req-issue-title" className="block text-xs font-semibold mb-1.5">
                  {isEn ? 'Brief Subject Title *' : 'عنوان مختصر للطلب *'}
                </label>
                <input
                  id="req-issue-title"
                  value={issueTitle}
                  onChange={(e) => setIssueTitle(e.target.value)}
                  placeholder={
                    isEn
                      ? 'e.g., Commercial supply contract receivable or LLC formation advisory'
                      : 'مثال: مطالبة بمستحقات عقد توريد أو استشارة حول تأسيس شركة'
                  }
                  className="w-full rounded-lg border border-[#E8E6E1] px-4 py-2.5 text-sm min-h-[44px]"
                />
              </div>

              <div>
                <label htmlFor="req-issue-desc" className="block text-xs font-semibold mb-1.5">
                  {isEn ? 'Detailed Matter Description *' : 'وصف المشكلة بالتفصيل *'}
                </label>
                <textarea
                  id="req-issue-desc"
                  rows={4}
                  value={detailedDescription}
                  onChange={(e) => setDetailedDescription(e.target.value)}
                  placeholder={
                    isEn
                      ? 'Summarize key background facts, contractual context, and the legal support you require...'
                      : 'اشرح الوقائع الأساسية والسياق العام للموضوع وما تحتاجه من المكتب...'
                  }
                  className="w-full rounded-lg border border-[#E8E6E1] p-4 text-sm"
                />
              </div>

              {/* Dynamic Lawsuit Type OR Non-Litigation Focus */}
              {contextualLawsuitTypes.length > 0 ? (
                <div
                  data-testid="contextual-lawsuit-section"
                  className="rounded-xl border border-[#B89A62]/35 bg-[#F7F5F0]/70 p-4 space-y-3"
                >
                  <div className="flex items-center gap-2 text-xs font-bold text-[#111318]">
                    <Scale className="h-4 w-4 text-[#B89A62]" />
                    <span>
                      {isEn
                        ? `Specific Lawsuit / Matter Type (for ${displayServiceTitle})`
                        : `تحديد نوع الدعوى (مخصص لـ ${displayServiceTitle})`}
                    </span>
                  </div>
                  <select
                    id="req-lawsuit-type"
                    aria-label={isEn ? 'Lawsuit Type' : 'نوع الدعوى'}
                    value={lawsuitType}
                    onChange={(e) => setLawsuitType(e.target.value)}
                    className="w-full rounded-lg border border-[#E8E6E1] bg-white px-3 py-2.5 text-sm min-h-[44px]"
                  >
                    <option value="">{isEn ? 'Select matter type (optional)...' : 'اختر نوع الدعوى (اختياري)...'}</option>
                    {contextualLawsuitTypes.map((lt) => (
                      <option key={lt} value={lt}>
                        {getLawsuitDisplay(lt)}
                      </option>
                    ))}
                  </select>
                  {lawsuitType === 'أخرى' && (
                    <input
                      value={customLawsuitNote}
                      onChange={(e) => setCustomLawsuitNote(e.target.value)}
                      placeholder={isEn ? 'Briefly specify lawsuit type...' : 'اذكر نوع الدعوى باختصار...'}
                      className="w-full rounded-lg border border-[#E8E6E1] bg-white px-3.5 py-2 text-sm min-h-[42px]"
                    />
                  )}
                </div>
              ) : nonLitigationFocusMeta ? (
                <div
                  data-testid="non-litigation-focus-section"
                  className="rounded-xl border border-[#E8E6E1] bg-[#F7F5F0]/70 p-4 space-y-3"
                >
                  <label htmlFor="req-nonlit-focus" className="block text-xs font-bold text-[#111318]">
                    {isEn ? `${nonLitigationFocusMeta.fieldLabelEn} (Optional)` : `${nonLitigationFocusMeta.fieldLabel} (اختياري)`}
                  </label>
                  <select
                    id="req-nonlit-focus"
                    value={nonLitigationFocus}
                    onChange={(e) => setNonLitigationFocus(e.target.value)}
                    className="w-full rounded-lg border border-[#E8E6E1] bg-white px-3 py-2.5 text-sm min-h-[44px]"
                  >
                    <option value="">{isEn ? 'Select closest classification...' : 'اختر التصنيف الأقرب...'}</option>
                    {nonLitigationFocusMeta.options.map((opt) => (
                      <option key={opt} value={opt}>
                        {getNonLitFocusDisplay(opt)}
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="req-started-when" className="block text-xs font-semibold mb-1.5">
                    {isEn ? 'When did the issue or transaction begin? (Optional)' : 'متى بدأت المشكلة أو المعاملة؟ (اختياري)'}
                  </label>
                  <input
                    id="req-started-when"
                    value={startedWhen}
                    onChange={(e) => setStartedWhen(e.target.value)}
                    placeholder={isEn ? 'e.g., 3 months ago / October 2026' : 'مثال: قبل 3 أشهر / في تشرين الأول 2026'}
                    className="w-full rounded-lg border border-[#E8E6E1] px-4 py-2.5 text-sm min-h-[44px]"
                  />
                </div>
                <div>
                  <label htmlFor="req-desired-outcome" className="block text-xs font-semibold mb-1.5">
                    {isEn ? 'Desired Legal Outcome (Optional)' : 'ما النتيجة التي تتطلع إليها؟ (اختياري)'}
                  </label>
                  <input
                    id="req-desired-outcome"
                    value={desiredOutcome}
                    onChange={(e) => setDesiredOutcome(e.target.value)}
                    placeholder={
                      isEn ? 'e.g., Amicable settlement / Lawsuit filing / Written opinion' : 'مثال: تسوية ودية / إقامة دعوى / رأي قانوني مكتوب'
                    }
                    className="w-full rounded-lg border border-[#E8E6E1] px-4 py-2.5 text-sm min-h-[44px]"
                  />
                </div>
              </div>

              {/* Quick Boolean Legal Flags */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                <label className="flex items-center gap-2.5 rounded-xl border border-[#E8E6E1] bg-[#F7F5F0]/60 p-3.5 text-xs font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={hasActiveCase}
                    onChange={(e) => setHasActiveCase(e.target.checked)}
                    className="h-4 w-4 accent-[#B89A62]"
                  />
                  <span>{isEn ? 'There is a currently active court case' : 'توجد قضية منظورة حالياً أمام المحكمة'}</span>
                </label>
                <label className="flex items-center gap-2.5 rounded-xl border border-[#E8E6E1] bg-[#F7F5F0]/60 p-3.5 text-xs font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={priorLegalAction}
                    onChange={(e) => setPriorLegalAction(e.target.checked)}
                    className="h-4 w-4 accent-[#B89A62]"
                  />
                  <span>{isEn ? 'Prior legal notice or action taken' : 'سبق اتخاذ إجراء أو إنذار قانوني'}</span>
                </label>
                <label className="flex items-center gap-2.5 rounded-xl border border-[#E8E6E1] bg-[#F7F5F0]/60 p-3.5 text-xs font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={upcomingDeadlines}
                    onChange={(e) => setUpcomingDeadlines(e.target.checked)}
                    className="h-4 w-4 accent-[#B89A62]"
                  />
                  <span>{isEn ? 'Imminent hearing dates or deadlines' : 'توجد مواعيد جلسات أو مهل قانونية قريبة'}</span>
                </label>
              </div>

              {/* Urgency Levels */}
              <div className="border-t border-[#E8E6E1] pt-5 space-y-3">
                <h3 className="font-display text-base font-bold text-[#111318]">
                  {isEn ? 'Urgency Level *' : 'مستوى الاستعجال *'}
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {(['normal', 'important', 'urgent', 'very_urgent'] as UrgencyLevel[]).map((lvl) => {
                    const meta = URGENCY_LABELS[lvl];
                    const active = urgencyLevel === lvl;
                    return (
                      <button
                        key={lvl}
                        type="button"
                        onClick={() => setUrgencyLevel(lvl)}
                        aria-pressed={active}
                        className={`flex flex-col items-start rounded-xl border p-4 text-start transition-colors cursor-pointer ${
                          active
                            ? 'border-[#B89A62] bg-[#111318] text-[#F7F5F0]'
                            : 'border-[#E8E6E1] bg-white text-[#111318] hover:border-[#B89A62]/60'
                        }`}
                      >
                        <span className={`text-sm font-bold ${active ? 'text-[#B89A62]' : 'text-[#111318]'}`}>
                          {isEn ? meta.labelEn : meta.label}
                        </span>
                        <span
                          className={`mt-1 text-xs leading-relaxed ${
                            active ? 'text-[#E8E6E1]/80' : 'text-[#292D33]/75'
                          }`}
                        >
                          {isEn ? meta.descriptionEn : meta.description}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {(urgencyLevel === 'urgent' || urgencyLevel === 'very_urgent') && (
                  <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 space-y-2">
                    <label htmlFor="req-urgent-deadline" className="block text-xs font-bold text-amber-950">
                      {isEn
                        ? 'Specify Hearing Date, Statutory Deadline, or Reason for Urgency *'
                        : 'تحديد موعد الجلسة أو المهلة القانونية أو سبب الاستعجال *'}
                    </label>
                    <input
                      id="req-urgent-deadline"
                      value={urgentDeadline}
                      onChange={(e) => setUrgentDeadline(e.target.value)}
                      placeholder={
                        isEn
                          ? 'e.g., Trial hearing on the 25th / Cassation appeal deadline expires in 5 days'
                          : 'مثال: موعد جلسة المرافعة يوم 25 من هذا الشهر / مهلة الطعن التمييزي تنتهي خلال 5 أيام'
                      }
                      className="w-full rounded-lg border border-amber-300 bg-white px-4 py-2.5 text-sm text-[#111318] min-h-[44px]"
                    />
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* STEP 4: Court Case Details (Conditional) + Attachments + Contact Preferences */}
        {step === 4 && (
          <div className="space-y-6">
            <div>
              <h2 className="font-display text-xl font-bold text-[#111318]">
                {isEn ? 'Step 4: Litigation Status & Confidential Attachments' : 'رابعاً: بيانات الدعوى والمستندات المرفقة'}
              </h2>
            </div>

            {hasActiveCase ? (
              <div className="rounded-xl border border-[#B89A62]/40 bg-[#F7F5F0]/80 p-5 space-y-4">
                <h3 className="font-display text-base font-bold text-[#111318]">
                  {isEn ? 'Active Court Case Details' : 'تفاصيل القضية المنظورة حالياً'}
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="req-case-num" className="block text-xs font-semibold mb-1.5">
                      {isEn ? 'Case Number (Optional)' : 'رقم الدعوى (اختياري)'}
                    </label>
                    <input
                      id="req-case-num"
                      value={caseNumber}
                      onChange={(e) => setCaseNumber(e.target.value)}
                      className="w-full rounded-lg border border-[#E8E6E1] bg-white px-4 py-2.5 text-sm min-h-[44px]"
                    />
                  </div>
                  <div>
                    <label htmlFor="req-court-name" className="block text-xs font-semibold mb-1.5">
                      {isEn ? 'Competent Court (Optional)' : 'المحكمة المختصة (اختياري)'}
                    </label>
                    <input
                      id="req-court-name"
                      value={courtName}
                      onChange={(e) => setCourtName(e.target.value)}
                      placeholder={isEn ? 'e.g., Al-Karkh Court of First Instance' : 'مثال: محكمة بداءة الكرخ'}
                      className="w-full rounded-lg border border-[#E8E6E1] bg-white px-4 py-2.5 text-sm min-h-[44px]"
                    />
                  </div>
                  <div>
                    <label htmlFor="req-court-gov" className="block text-xs font-semibold mb-1.5">
                      {isEn ? 'Court Governorate' : 'محافظة المحكمة'}
                    </label>
                    <select
                      id="req-court-gov"
                      value={courtGovernorate}
                      onChange={(e) => setCourtGovernorate(e.target.value)}
                      className="w-full rounded-lg border border-[#E8E6E1] bg-white px-3 py-2.5 text-sm min-h-[44px]"
                    >
                      {IRAQI_GOVERNORATES.map((g) => (
                        <option key={g} value={g}>
                          {isEn ? IRAQI_GOVERNORATES_EN_MAP[g] || g : g}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="req-stage" className="block text-xs font-semibold mb-1.5">
                      {isEn ? 'Current Judicial Stage' : 'المرحلة الحالية للدعوى'}
                    </label>
                    <select
                      id="req-stage"
                      value={judicialStage}
                      onChange={(e) => setJudicialStage(e.target.value)}
                      className="w-full rounded-lg border border-[#E8E6E1] bg-white px-3 py-2.5 text-sm min-h-[44px]"
                    >
                      {JUDICIAL_STAGES.map((st) => (
                        <option key={st} value={st}>
                          {isEn ? JUDICIAL_STAGES_EN_MAP[st] || st : st}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="req-hearing" className="block text-xs font-semibold mb-1.5">
                      {isEn ? 'Next Hearing Date (if scheduled)' : 'موعد الجلسة القادمة إن وجد'}
                    </label>
                    <input
                      id="req-hearing"
                      type="date"
                      value={nextHearingDate}
                      onChange={(e) => setNextHearingDate(e.target.value)}
                      className="w-full rounded-lg border border-[#E8E6E1] bg-white px-4 py-2.5 text-sm min-h-[44px]"
                    />
                  </div>
                  <div>
                    <label htmlFor="req-role" className="block text-xs font-semibold mb-1.5">
                      {isEn ? 'Your Procedural Capacity in the Action' : 'صفة مقدم الطلب في الدعوى'}
                    </label>
                    <select
                      id="req-role"
                      value={applicantRole}
                      onChange={(e) => setApplicantRole(e.target.value)}
                      className="w-full rounded-lg border border-[#E8E6E1] bg-white px-3 py-2.5 text-sm min-h-[44px]"
                    >
                      {APPLICANT_ROLES_IN_CASE.map((r) => (
                        <option key={r} value={r}>
                          {isEn ? APPLICANT_ROLES_EN_MAP[r] || r : r}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={hasExistingLawyer}
                    onChange={(e) => setHasExistingLawyer(e.target.checked)}
                    className="h-4 w-4 accent-[#B89A62]"
                  />
                  <span>{isEn ? 'Legal counsel is currently retained on this case' : 'يوجد محامٍ متابع للدعوى حالياً'}</span>
                </label>
              </div>
            ) : (
              <div className="rounded-xl border border-[#E8E6E1] bg-[#F7F5F0] p-4 text-xs text-[#292D33]">
                {isEn
                  ? 'No active court litigation was indicated in the previous step. You may proceed directly to attach supporting documents (if any) and specify your contact preferences.'
                  : 'لا توجد دعوى منظورة حالياً حسب اختيارك في الخطوة السابقة، لذا يمكنك المتابعة مباشرة لإرفاق المستندات (إن وجدت) وتحديد موعد التواصل المناسب.'}
              </div>
            )}

            {/* Preferred Contact & Schedule */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label htmlFor="req-contact-method" className="block text-xs font-semibold mb-1.5">
                  {isEn ? 'Preferred Contact Channel' : 'طريقة التواصل المفضلة'}
                </label>
                <select
                  id="req-contact-method"
                  value={preferredContactMethod}
                  onChange={(e) => setPreferredContactMethod(e.target.value)}
                  className="w-full rounded-lg border border-[#E8E6E1] bg-white px-3 py-2.5 text-sm min-h-[44px]"
                >
                  <option value="phone">{isEn ? 'Telephone Call' : 'اتصال هاتفي'}</option>
                  <option value="whatsapp">{isEn ? 'WhatsApp' : 'واتساب'}</option>
                  <option value="email">{isEn ? 'Email' : 'بريد إلكتروني'}</option>
                  <option value="in_person">{isEn ? 'In-Person Office Meeting' : 'مقابلة حضورية في المكتب'}</option>
                </select>
              </div>
              <div>
                <label htmlFor="req-pref-date" className="block text-xs font-semibold mb-1.5">
                  {isEn ? 'Preferred Contact Date (Optional)' : 'التاريخ المفضل للتواصل (اختياري)'}
                </label>
                <input
                  id="req-pref-date"
                  type="date"
                  value={preferredDate}
                  onChange={(e) => setPreferredDate(e.target.value)}
                  className="w-full rounded-lg border border-[#E8E6E1] px-4 py-2.5 text-sm min-h-[44px]"
                />
              </div>
              <div>
                <label htmlFor="req-pref-time" className="block text-xs font-semibold mb-1.5">
                  {isEn ? 'Preferred Time' : 'الوقت المفضل'}
                </label>
                <select
                  id="req-pref-time"
                  value={preferredTime}
                  onChange={(e) => setPreferredTime(e.target.value)}
                  className="w-full rounded-lg border border-[#E8E6E1] bg-white px-3 py-2.5 text-sm min-h-[44px]"
                >
                  {PREFERRED_TIMES.map((pt) => (
                    <option key={pt.value} value={pt.value}>
                      {isEn ? pt.en : pt.ar}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Secure Multi-File Attachment Uploader */}
            <div className="space-y-3 border-t border-[#E8E6E1] pt-5">
              <div className="flex items-center justify-between">
                <label htmlFor="req-attachments" className="text-xs sm:text-sm font-bold text-[#111318]">
                  {isEn ? 'Attach Supporting Documents (Optional)' : 'إرفاق ملفات ومستندات (اختياري)'}
                </label>
                <span className="font-mono-num text-xs text-[#292D33]/75">
                  {attachments.length} / {MAX_ATTACHMENTS_COUNT}
                </span>
              </div>

              <label className="flex flex-col sm:flex-row items-center justify-center gap-3 rounded-xl border-2 border-dashed border-[#B89A62]/60 bg-[#F7F5F0]/70 p-6 text-center cursor-pointer hover:bg-[#F7F5F0]">
                <FileUp className="h-6 w-6 text-[#B89A62]" />
                <div className="space-y-1">
                  <p className="text-xs sm:text-sm font-semibold text-[#111318]">
                    {isEn
                      ? 'Click to select files (PDF, DOC, DOCX, JPG, PNG)'
                      : 'اضغط لاختيار الملفات (PDF, DOC, DOCX, JPG, PNG)'}
                  </p>
                  <p className="text-[11px] text-[#292D33]/75">
                    {isEn
                      ? 'Up to 5 files, max 10 MB per file — stored strictly in private attorney-only storage.'
                      : 'الحد الأقصى 5 ملفات، وبحجم لا يتجاوز 10MB لكل ملف — تُحفظ في مخزن سري خاص بالمحامين.'}
                  </p>
                </div>
                <input
                  id="req-attachments"
                  type="file"
                  multiple
                  accept=".pdf,.doc,.docx,.jpg,.jpeg,.png"
                  onChange={handleFilePick}
                  className="hidden"
                />
              </label>

              {fileError && (
                <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-800">
                  {fileError}
                </div>
              )}

              {attachments.length > 0 && (
                <ul className="space-y-2">
                  {attachments.map((file, idx) => (
                    <li
                      key={`${file.name}-${idx}`}
                      className="flex items-center justify-between gap-3 rounded-xl border border-[#E8E6E1] bg-white px-4 py-2.5 text-xs"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <FileText className="h-4 w-4 shrink-0 text-[#B89A62]" />
                        <span className="truncate font-semibold text-[#111318]">{file.name}</span>
                        <span className="font-mono-num shrink-0 text-[#292D33]/70">
                          {formatFileSize(file.size)}
                        </span>
                      </div>
                      <button
                        type="button"
                        aria-label={isEn ? `Remove ${file.name}` : `حذف ${file.name}`}
                        onClick={() => removeAttachment(idx)}
                        className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-red-700 hover:bg-red-50 shrink-0 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>{isEn ? 'Remove' : 'حذف'}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}

        {/* STEP 5: Full Review Summary with Jump-to-Edit */}
        {step === 5 && (
          <div className="space-y-6">
            <div>
              <h2 className="font-display text-xl font-bold text-[#111318]">
                {isEn ? 'Step 5: Review Request Summary' : 'خامساً: مراجعة ملخص الطلب قبل الإرسال'}
              </h2>
              <p className="text-xs text-[#292D33] mt-1">
                {isEn
                  ? 'Verify all submitted sections and jump directly to any step for amendments prior to final submission.'
                  : 'يمكنك مراجعة كافة الأقسام والعودة لتعديل أي خطوة قبل الاعتماد النهائي.'}
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Applicant Summary */}
              <div className="rounded-xl border border-[#E8E6E1] bg-[#F7F5F0]/60 p-5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-sm font-bold text-[#111318]">
                    {isEn ? 'Applicant Information' : 'بيانات مقدم الطلب'}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#B89A62] hover:underline cursor-pointer"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    <span>{isEn ? 'Edit' : 'تعديل'}</span>
                  </button>
                </div>
                <div className="text-xs space-y-1 text-[#292D33]">
                  <p>
                    <strong>{isEn ? 'Category:' : 'الصفة:'}</strong>{' '}
                    {isEn ? applicantLabel.titleEn : applicantLabel.title}
                  </p>
                  {applicantType === 'company' && (
                    <>
                      <p>
                        <strong>{isEn ? 'Company:' : 'الشركة:'}</strong> {companyName} (
                        {isEn
                          ? COMPANY_TYPES.find((c) => c.value === companyType)?.en || companyType
                          : companyType}
                        )
                      </p>
                      <p>
                        <strong>{isEn ? 'Authorized Person:' : 'المخوّل:'}</strong> {authorizedPerson}{' '}
                        {jobTitle ? `· ${jobTitle}` : ''}
                      </p>
                    </>
                  )}
                  {applicantType === 'office' && (
                    <>
                      <p>
                        <strong>{isEn ? 'Office:' : 'المكتب:'}</strong> {officeName} ({officeTypeActivity})
                      </p>
                      <p>
                        <strong>{isEn ? 'Authorized Person:' : 'المخوّل:'}</strong> {authorizedPerson}
                      </p>
                    </>
                  )}
                  {applicantType === 'organization' && (
                    <>
                      <p>
                        <strong>{isEn ? 'Entity:' : 'الجهة:'}</strong> {entityName}
                      </p>
                      <p>
                        <strong>{isEn ? 'Authorized Person:' : 'المخوّل:'}</strong> {authorizedPerson}
                      </p>
                    </>
                  )}
                  {applicantType === 'individual' && (
                    <p>
                      <strong>{isEn ? 'Full Name:' : 'الاسم الكامل:'}</strong> {fullName}
                    </p>
                  )}
                  <p>
                    <strong>{isEn ? 'Phone:' : 'الهاتف:'}</strong>{' '}
                    <span dir="ltr" className="font-mono-num">
                      {phone}
                    </span>
                  </p>
                  {email && (
                    <p>
                      <strong>{isEn ? 'Email:' : 'البريد:'}</strong> <span dir="ltr">{email}</span>
                    </p>
                  )}
                  <p>
                    <strong>{isEn ? 'Governorate:' : 'المحافظة:'}</strong>{' '}
                    {isEn ? IRAQI_GOVERNORATES_EN_MAP[governorate] || governorate : governorate}{' '}
                    {address ? `— ${address}` : ''}
                  </p>
                </div>
              </div>

              {/* Service & Urgency Summary */}
              <div className="rounded-xl border border-[#E8E6E1] bg-[#F7F5F0]/60 p-5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-sm font-bold text-[#111318]">
                    {isEn ? 'Service & Urgency' : 'الخدمة والاستعجال'}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#B89A62] hover:underline cursor-pointer"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    <span>{isEn ? 'Edit' : 'تعديل'}</span>
                  </button>
                </div>
                <div className="text-xs space-y-1 text-[#292D33]">
                  <p>
                    <strong>{isEn ? 'Service:' : 'الخدمة:'}</strong> {displayServiceTitle}
                  </p>
                  <p>
                    <strong>{isEn ? 'Practice Area:' : 'التخصص:'}</strong> {displaySpecialty}
                  </p>
                  {(lawsuitType || nonLitigationFocus) && (
                    <p>
                      <strong>{isEn ? 'Sub-Classification:' : 'التصنيف الفرعي:'}</strong>{' '}
                      {lawsuitType ? getLawsuitDisplay(lawsuitType) : getNonLitFocusDisplay(nonLitigationFocus)}
                    </p>
                  )}
                  <p>
                    <strong>{isEn ? 'Urgency:' : 'درجة الاستعجال:'}</strong>{' '}
                    {isEn ? URGENCY_LABELS[urgencyLevel].labelEn : URGENCY_LABELS[urgencyLevel].label}
                  </p>
                  {urgentDeadline && (
                    <p>
                      <strong>{isEn ? 'Deadline / Date:' : 'المهلة/الموعد:'}</strong> {urgentDeadline}
                    </p>
                  )}
                </div>
              </div>

              {/* Issue Summary */}
              <div className="md:col-span-2 rounded-xl border border-[#E8E6E1] bg-[#F7F5F0]/60 p-5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-sm font-bold text-[#111318]">
                    {isEn ? 'Matter Summary & Attachments' : 'تفاصيل الموضوع والمرفقات'}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setStep(3)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#B89A62] hover:underline cursor-pointer"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    <span>{isEn ? 'Edit' : 'تعديل'}</span>
                  </button>
                </div>
                <div className="text-xs space-y-1.5 text-[#292D33]">
                  <p>
                    <strong>{isEn ? 'Subject:' : 'العنوان المختصر:'}</strong> {issueTitle}
                  </p>
                  <p className="leading-relaxed">
                    <strong>{isEn ? 'Description:' : 'الوصف:'}</strong> {detailedDescription}
                  </p>
                  <p>
                    <strong>{isEn ? 'Procedural Indicators:' : 'المؤشرات:'}</strong>{' '}
                    {isEn
                      ? `${hasActiveCase ? 'Active court case' : 'No active court case'} · ${
                          priorLegalAction ? 'Prior legal notice/action' : 'No prior action'
                        } · ${upcomingDeadlines ? 'Imminent deadlines' : 'No imminent deadlines'}`
                      : `${hasActiveCase ? 'توجد قضية منظورة' : 'لا توجد قضية منظورة'} · ${
                          priorLegalAction ? 'سبق اتخاذ إجراء قانوني' : 'لم يسبق اتخاذ إجراء'
                        } · ${upcomingDeadlines ? 'توجد مواعيد قريبة' : 'لا توجد مواعيد قريبة'}`}
                  </p>
                  <p>
                    <strong>{isEn ? 'Attachments:' : 'المرفقات:'}</strong>{' '}
                    {attachments.length > 0
                      ? attachments.map((a) => `${a.name} (${formatFileSize(a.size)})`).join(' ، ')
                      : isEn
                      ? 'None attached'
                      : 'لا توجد مرفقات'}
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* STEP 6: Legal Acknowledgment & Final Submit */}
        {step === 6 && (
          <div className="space-y-6">
            <div>
              <h2 className="font-display text-xl font-bold text-[#111318]">
                {isEn
                  ? 'Step 6: Legal Acknowledgment & Professional Confidentiality'
                  : 'سادساً: الإقرار القانوني والسرية المهنية'}
              </h2>
            </div>

            <div className="rounded-xl border border-[#B89A62]/40 bg-[#111318] p-6 text-xs sm:text-sm text-[#E8E6E1] space-y-3">
              <div className="flex items-center gap-2 font-bold text-[#B89A62]">
                <Lock className="h-4 w-4" />
                <span>{isEn ? 'Confidentiality Guarantees & Legal Notice' : 'ضمانات الخصوصية والتنبيه المهني'}</span>
              </div>
              <p className="leading-relaxed">
                {isEn
                  ? 'All information and attached documents submitted through this portal are treated under strict attorney-client confidentiality and are accessible exclusively to authorized LAW HAMMER counsel and management.'
                  : 'تخضع جميع المعلومات والوثائق المرفوعة عبر هذا الطلب لسرية مهنية مشددة، ولا يُطلع عليها سوى المحامين والإدارة المخولين في شركة مطرقة القانون.'}
              </p>
              <p className="leading-relaxed text-[#E8E6E1]/80">
                {isEn
                  ? 'Legal Notice: Submitting this request does not by itself create a formal attorney-client agency or power of attorney prior to conflict-of-interest clearance and execution of an official engagement agreement.'
                  : 'ملاحظة قانونية: إن تقديم هذا الطلب لا يُنشئ بحد ذاته علاقة وكالة قانونية رسمية ولا يُلزم المكتب بالمباشرة القضائية قبل دراسة الطلب والتأكد من عدم تعارض المصالح وتوقيع عقد أو وكالة أصولية.'}
              </p>
            </div>

            <label className="flex items-start gap-3 rounded-xl border border-[#E8E6E1] bg-[#F7F5F0]/60 p-4 text-xs sm:text-sm text-[#111318] cursor-pointer">
              <input
                type="checkbox"
                checked={confidentialityAck}
                onChange={(e) => setConfidentialityAck(e.target.checked)}
                className="mt-1 h-4 w-4 accent-[#B89A62]"
              />
              <span>
                {isEn
                  ? 'I confirm the accuracy of the submitted details, consent to confidential legal review, and acknowledge that submission alone does not constitute formal legal representation.'
                  : 'أقرّ بصحة البيانات المقدمة وأوافق على معالجتها بسرية لغرض التقييم القانوني، وأتفهم أن تقديم الطلب لا يرتب وكالة قانونية قبل الاعتماد الرسمي.'}
              </span>
            </label>
          </div>
        )}

        {/* Navigation Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E8E6E1] pt-6">
          {step > 1 ? (
            <button
              type="button"
              onClick={() => goToStep(step - 1)}
              className="inline-flex items-center gap-2 rounded-lg border border-[#E8E6E1] px-5 py-3 text-sm font-semibold text-[#111318] hover:bg-[#F7F5F0] min-h-[46px] cursor-pointer"
            >
              <PrevArrow className="h-4 w-4" />
              <span>{isEn ? 'Previous Step' : 'الخطوة السابقة'}</span>
            </button>
          ) : (
            <div className="flex items-center gap-2 text-xs text-[#292D33]/80">
              <ShieldAlert className="h-4 w-4 text-[#B89A62]" />
              <span>{isEn ? 'Your submission is encrypted and confidential' : 'بياناتك محمية ومشفرة'}</span>
            </div>
          )}

          {step < 6 ? (
            <button
              type="button"
              onClick={() => goToStep(step + 1)}
              className="inline-flex items-center gap-2 rounded-lg bg-[#111318] px-6 py-3 text-sm font-bold text-[#F7F5F0] hover:bg-[#292D33] min-h-[46px] cursor-pointer"
            >
              <span>{isEn ? 'Continue to Next Step' : 'متابعة للخطوة التالية'}</span>
              <NextArrow className="h-4 w-4 text-[#B89A62]" />
            </button>
          ) : (
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-lg bg-[#B89A62] px-8 py-3.5 text-sm font-bold text-[#111318] hover:bg-[#cbb07d] disabled:opacity-60 min-h-[48px] cursor-pointer"
            >
              <span>
                {submitting
                  ? isEn
                    ? 'Submitting Request...'
                    : 'جاري إرسال الطلب...'
                  : isEn
                  ? 'Confirm & Submit Legal Request'
                  : 'تأكيد وإرسال الطلب القانوني'}
              </span>
              <NextArrow className="h-4 w-4" />
            </button>
          )}
        </div>
      </form>
    </div>
  );
};
