import React, { useEffect, useState } from 'react';
import { CheckCircle2, Mail, MapPin, Phone, ShieldAlert } from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';
import { LEGAL_SPECIALTIES, LEGAL_SPECIALTIES_EN_MAP } from '../lib/domain';
import { UI_STRINGS } from '../lib/i18n';
import { LegalServiceRequestPage } from './LegalServiceRequestPage';

export const BookingPage = LegalServiceRequestPage;

export const ConsultationPage: React.FC = () => {
  const { locale, trackEvent } = usePlatform();
  const isEn = locale === 'en';

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [legalSpecialty, setLegalSpecialty] = useState<string>(LEGAL_SPECIALTIES[0]);
  const [subject, setSubject] = useState('');
  const [summary, setSummary] = useState('');
  const [preferredContactMethod, setPreferredContactMethod] = useState('phone');
  const [confidentialityAck, setConfidentialityAck] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [referenceCode, setReferenceCode] = useState('');

  useEffect(() => {
    trackEvent('consultation_form_start', 'بدء نموذج الاستشارة');
  }, [trackEvent]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!confidentialityAck) {
      setError(
        isEn
          ? 'Please acknowledge the confidentiality notice and avoid submitting sensitive opposing-party identifiers.'
          : 'يرجى الإقرار بقراءة تنبيه السرية وعدم إدراج بيانات سرية حساسة.'
      );
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch('/api/public/consultations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          locale,
          fullName,
          phone,
          email,
          legalSpecialty,
          subject,
          summary,
          preferredContactMethod,
          confidentialityAcknowledged: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || (isEn ? 'Unable to submit consultation request.' : 'تعذر إرسال الطلب.'));
      } else {
        trackEvent('consultation_form_complete', data.referenceCode, data.id);
        setReferenceCode(data.referenceCode);
      }
    } catch {
      setError(isEn ? 'Server connection error.' : 'حدث خطأ في الاتصال بالخادم.');
    } finally {
      setSubmitting(false);
    }
  };

  if (referenceCode) {
    return (
      <div className="mx-auto max-w-2xl px-6 py-16">
        <div className="rounded-2xl border border-[#B89A62]/40 bg-white p-8 md:p-10 text-center space-y-5">
          <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-700" />
          <h1 className="font-display text-2xl font-bold text-[#111318]">
            {isEn ? 'Consultation Request Received' : 'تم استلام طلب الاستشارة بنجاح'}
          </h1>
          <p className="text-sm text-[#292D33]">
            {isEn
              ? 'Please retain your reference code for confidential follow-up with LAW HAMMER:'
              : 'يرجى الاحتفاظ بالرقم المرجعي لطلبكم للمتابعة مع مكتب مطرقة القانون:'}
          </p>
          <div className="mx-auto w-fit rounded-xl bg-[#111318] px-6 py-3 font-mono-num text-lg font-bold text-[#B89A62]">
            {referenceCode}
          </div>
          <button
            type="button"
            onClick={() => {
              setReferenceCode('');
              setFullName('');
              setPhone('');
              setSubject('');
              setSummary('');
            }}
            className="rounded-lg border border-[#E8E6E1] px-5 py-2.5 text-sm font-medium text-[#111318] cursor-pointer"
          >
            {isEn ? 'Submit Another Consultation' : 'إرسال طلب آخر'}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl px-6 py-12 md:py-16 space-y-8">
      <div className="space-y-2">
        <p className="text-xs font-semibold text-[#B89A62]">
          {isEn ? 'Confidential Preliminary Intake' : 'الاستجابة السرية'}
        </p>
        <h1 className="font-display text-3xl font-bold text-[#111318]">
          {isEn ? 'Request Legal Consultation' : 'طلب استشارة قانونية'}
        </h1>
      </div>

      <div className="rounded-xl border border-[#B89A62]/40 bg-[#111318] p-5 text-xs md:text-sm text-[#E8E6E1] flex items-start gap-3">
        <ShieldAlert className="h-5 w-5 shrink-0 text-[#B89A62] mt-0.5" />
        <p className="leading-relaxed">
          <strong>{isEn ? 'Professional Confidentiality Notice:' : 'تنبيه السرية المهنية:'}</strong>{' '}
          {isEn
            ? 'Please limit your summary to general background facts without disclosing opposing party identities, court docket numbers, or privileged records here; confidential specifics will be discussed directly with assigned counsel.'
            : 'يرجى الاكتفاء بوصف عام ومختصر للموضوع دون إدراج أسماء الخصوم أو أرقام الدعاوى أو المعلومات السرية الحساسة في هذا النموذج العام؛ ستُناقش التفاصيل الدقيقة مباشرة مع المحامي المكلف.'}
        </p>
      </div>

      <form onSubmit={handleSubmit} className="rounded-2xl border border-[#E8E6E1] bg-white p-6 md:p-8 space-y-5">
        {error && (
          <div role="alert" className="rounded-lg bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-800">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div>
            <label htmlFor="c-name" className="block text-xs font-semibold text-[#111318] mb-1.5">
              {isEn ? 'Full Name *' : 'الاسم الكامل *'}
            </label>
            <input
              id="c-name"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full rounded-lg border border-[#E8E6E1] px-4 py-2.5 text-sm min-h-[44px]"
            />
          </div>
          <div>
            <label htmlFor="c-phone" className="block text-xs font-semibold text-[#111318] mb-1.5">
              {isEn ? 'Phone Number *' : 'رقم الهاتف *'}
            </label>
            <input
              id="c-phone"
              required
              dir="ltr"
              placeholder="+964 770 000 0000"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className={`w-full rounded-lg border border-[#E8E6E1] px-4 py-2.5 text-sm ${
                isEn ? 'text-left' : 'text-right'
              } min-h-[44px]`}
            />
          </div>
          <div>
            <label htmlFor="c-email" className="block text-xs font-semibold text-[#111318] mb-1.5">
              {isEn ? 'Email Address (Optional)' : 'البريد الإلكتروني (اختياري)'}
            </label>
            <input
              id="c-email"
              type="email"
              dir="ltr"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={`w-full rounded-lg border border-[#E8E6E1] px-4 py-2.5 text-sm ${
                isEn ? 'text-left' : 'text-right'
              } min-h-[44px]`}
            />
          </div>
          <div>
            <label htmlFor="c-spec" className="block text-xs font-semibold text-[#111318] mb-1.5">
              {isEn ? 'Practice Area *' : 'التخصص القانوني *'}
            </label>
            <select
              id="c-spec"
              value={legalSpecialty}
              onChange={(e) => setLegalSpecialty(e.target.value)}
              className="w-full rounded-lg border border-[#E8E6E1] px-3 py-2.5 text-sm bg-white min-h-[44px]"
            >
              {LEGAL_SPECIALTIES.map((s) => (
                <option key={s} value={s}>
                  {isEn ? LEGAL_SPECIALTIES_EN_MAP[s] || s : s}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div>
            <label htmlFor="c-subject" className="block text-xs font-semibold text-[#111318] mb-1.5">
              {isEn ? 'Consultation Subject *' : 'عنوان الاستشارة *'}
            </label>
            <input
              id="c-subject"
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="w-full rounded-lg border border-[#E8E6E1] px-4 py-2.5 text-sm min-h-[44px]"
            />
          </div>
          <div>
            <label htmlFor="c-method" className="block text-xs font-semibold text-[#111318] mb-1.5">
              {isEn ? 'Preferred Contact Method' : 'طريقة التواصل المفضلة'}
            </label>
            <select
              id="c-method"
              value={preferredContactMethod}
              onChange={(e) => setPreferredContactMethod(e.target.value)}
              className="w-full rounded-lg border border-[#E8E6E1] px-3 py-2.5 text-sm bg-white min-h-[44px]"
            >
              <option value="phone">{isEn ? 'Telephone Call' : 'اتصال هاتفي'}</option>
              <option value="whatsapp">{isEn ? 'WhatsApp' : 'واتساب'}</option>
              <option value="email">{isEn ? 'Email' : 'بريد إلكتروني'}</option>
              <option value="in_person">{isEn ? 'In-Person Office Meeting' : 'مقابلة حضورية'}</option>
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="c-summary" className="block text-xs font-semibold text-[#111318] mb-1.5">
            {isEn ? 'Brief Overview of the Matter *' : 'وصف مختصر للموضوع *'}
          </label>
          <textarea
            id="c-summary"
            required
            rows={4}
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            placeholder={
              isEn
                ? 'Provide a concise, non-confidential overview of the legal consultation sought...'
                : 'اذكر نبذة عامة عن الاستشارة المطلوبة دون معلومات سرية حساسة...'
            }
            className="w-full rounded-lg border border-[#E8E6E1] p-4 text-sm"
          />
        </div>

        <label className="flex items-start gap-2.5 text-xs text-[#292D33] cursor-pointer">
          <input
            type="checkbox"
            checked={confidentialityAck}
            onChange={(e) => setConfidentialityAck(e.target.checked)}
            className="mt-0.5 h-4 w-4 accent-[#B89A62]"
          />
          <span>
            {isEn
              ? 'I acknowledge that this overview excludes sensitive confidential particulars and consent to confidential follow-up by LAW HAMMER.'
              : 'أقر بأن الوصف المختصر لا يتضمن بيانات سرية حساسة وأوافق على تواصل مكتب مطرقة القانون معي.'}
          </span>
        </label>

        <button
          type="submit"
          disabled={submitting}
          className="w-full md:w-auto rounded-lg bg-[#B89A62] px-8 py-3.5 text-sm font-bold text-[#111318] hover:bg-[#cbb07d] disabled:opacity-60 min-h-[48px] cursor-pointer"
        >
          {submitting
            ? isEn
              ? 'Submitting...'
              : 'جاري الإرسال...'
            : isEn
            ? 'Submit Consultation Request'
            : 'إرسال طلب الاستشارة'}
        </button>
      </form>
    </div>
  );
};

export const ContactPage: React.FC = () => {
  const { siteData, locale, navigate, trackEvent } = usePlatform();
  const isEn = locale === 'en';
  const ui = UI_STRINGS[locale];
  const branding = siteData?.settings?.branding;
  const email = branding?.email || 'lawhammer2026@gmail.com';
  const address = isEn
    ? branding?.addressEn || 'Baghdad — Republic of Iraq'
    : branding?.address || 'بغداد — جمهورية العراق';
  const coverage = isEn
    ? branding?.coverageNoteEn || ui.coverageBadge
    : branding?.coverageNote || ui.coverageBadge;

  return (
    <div className="mx-auto max-w-5xl px-6 py-12 md:py-16 space-y-10">
      <div className="space-y-2">
        <p className="text-xs font-semibold text-[#B89A62]">
          {isEn ? 'Official Firm Channels' : 'معلومات التواصل الرسمية'}
        </p>
        <h1 className="font-display text-3xl font-bold text-[#111318]">
          {isEn ? 'Contact LAW HAMMER' : 'اتصل بنا'}
        </h1>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="rounded-xl border border-[#E8E6E1] bg-white p-6 space-y-2">
          <Mail className="h-6 w-6 text-[#B89A62]" />
          <h2 className="font-display text-base font-bold">{isEn ? 'Official Email' : 'البريد الإلكتروني'}</h2>
          <a
            href={`mailto:${email}`}
            onClick={() => trackEvent('click_email', email)}
            className="block text-sm text-[#292D33] hover:text-[#B89A62]"
            dir="ltr"
          >
            {email}
          </a>
        </div>
        <div className="rounded-xl border border-[#E8E6E1] bg-white p-6 space-y-2">
          <Phone className="h-6 w-6 text-[#B89A62]" />
          <h2 className="font-display text-base font-bold">{isEn ? 'Telephone' : 'الهاتف'}</h2>
          <p className="text-sm text-[#292D33] font-mono-num" dir="ltr">
            {branding?.phone || (isEn ? 'Pending official update by management' : 'يتم تحديثه عبر لوحة المدير')}
          </p>
        </div>
        <div className="rounded-xl border border-[#E8E6E1] bg-white p-6 space-y-2">
          <MapPin className="h-6 w-6 text-[#B89A62]" />
          <h2 className="font-display text-base font-bold">
            {isEn ? 'Office Location & Jurisdiction' : 'نطاق التغطية والمقر'}
          </h2>
          <p className="text-sm text-[#292D33]">{address}</p>
          <p className="text-xs text-[#292D33]/75">{coverage}</p>
        </div>
      </div>

      <div className="rounded-2xl bg-[#111318] p-8 text-[#F7F5F0] flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold">
            {isEn
              ? 'Ready to Submit a Legal Service Request or Track an Existing File?'
              : 'هل ترغب بتقديم طلب خدمة قانونية أو تتبع طلب سابق؟'}
          </h2>
          <p className="text-sm text-[#E8E6E1]/80 mt-1">
            {isEn
              ? 'Use our structured legal intake portal to register your request under a secure reference code and monitor progress.'
              : 'استخدم المنظومة الذكية لطلب الخدمات القانونية لتوثيق طلبك برقم مرجعي ومتابعة مراحله.'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => navigate('/book')}
            className="rounded-lg bg-[#B89A62] px-6 py-3 text-sm font-bold text-[#111318] min-h-[44px] cursor-pointer"
          >
            {ui.nav.requestCta}
          </button>
          <button
            type="button"
            onClick={() => navigate('/track')}
            className="rounded-lg border border-white/20 px-5 py-3 text-sm font-semibold text-[#F7F5F0] min-h-[44px] cursor-pointer"
          >
            {ui.nav.track}
          </button>
        </div>
      </div>
    </div>
  );
};

export const PrivacyPage: React.FC = () => {
  const { locale } = usePlatform();
  const isEn = locale === 'en';

  return (
    <div className="mx-auto max-w-4xl px-6 py-12 md:py-16 space-y-8">
      <h1 className="font-display text-3xl font-bold text-[#111318]">
        {isEn ? 'Privacy Policy, Confidentiality & Legal Terms' : 'سياسة الخصوصية والشروط والأحكام'}
      </h1>
      <div className="rounded-2xl border border-[#E8E6E1] bg-white p-8 space-y-6 text-sm leading-[1.85] text-[#292D33]">
        {isEn ? (
          <>
            <section className="space-y-2">
              <h2 className="font-display text-lg font-bold text-[#111318]">
                1. Data Protection & Attorney-Client Confidentiality
              </h2>
              <p>
                LAW HAMMER handles all consultation intakes, service requests, and uploaded supporting files as
                confidential legal information. Uploaded documents are isolated in restricted-access private storage
                inaccessible to the public and open solely to authorized counsel and management personnel.
              </p>
            </section>
            <section className="space-y-2">
              <h2 className="font-display text-lg font-bold text-[#111318]">
                2. Visitor Analytics & Cookie Governance
              </h2>
              <p>
                Our platform uses strictly necessary operational storage to preserve security and language preferences.
                Optional anonymized visitor analytics collect no sensitive personal identifiers and may be declined at
                any time via the consent controls.
              </p>
            </section>
            <section className="space-y-2">
              <h2 className="font-display text-lg font-bold text-[#111318]">
                3. Terms of Engagement & Intellectual Property
              </h2>
              <p>
                Submitting an online consultation or service request does not create an attorney-client agency or power
                of attorney prior to formal conflict clearance and written engagement execution. All platform content,
                legal branding, and software architecture remain the exclusive intellectual property of LAW HAMMER and
                its technology partner ABRAZ (iraqabraz.com).
              </p>
            </section>
          </>
        ) : (
          <>
            <section className="space-y-2">
              <h2 className="font-display text-lg font-bold text-[#111318]">1. حماية البيانات وسرية الموكلين</h2>
              <p>
                تتعامل منصة مطرقة القانون مع كافة بيانات الاستشارات والحجوزات والمستندات المرفقة باعتبارها معلومات قانونية
                محمية. تُخزن المستندات المرفقة في مخازن خاصة غير متاحة للعامة، ولا يطلع عليها سوى الأشخاص المخولين بإدارة
                الطلب.
              </p>
            </section>
            <section className="space-y-2">
              <h2 className="font-display text-lg font-bold text-[#111318]">2. تحليلات الزوار والخصوصية</h2>
              <p>
                تستخدم المنصة معرفات مستعارة مجهولة لتحسين الأداء وجودة المحتوى، ولا تجمع البريد الإلكتروني أو الموقع
                الجغرافي الدقيق (GPS) أو الجنس إلا عند تقديمها طوعاً من الزائر، مع إتاحة خيار رفض التحليلات غير
                الضرورية.
              </p>
            </section>
            <section className="space-y-2">
              <h2 className="font-display text-lg font-bold text-[#111318]">3. الشروط والأحكام والملكية الفكرية</h2>
              <p>
                إن إرسال طلب استشارة عبر الموقع لا ينشئ بحد ذاته علاقة وكالة قانونية رسمية قبل توقيع الوكالة أو الاتفاق
                التحريري المعتمد. جميع حقوق الملكية الفكرية للمحتوى والتصميم والبرمجيات محفوظة لشركة مطرقة القانون
                والشريك التقني ABRAZ (iraqabraz.com).
              </p>
            </section>
          </>
        )}
      </div>
    </div>
  );
};
