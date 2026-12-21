import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Download,
  KeyRound,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';

function downloadRecoveryCodesFile(codes: string[], username: string) {
  const content = [
    `LAW HAMMER — MFA Recovery Codes (${username})`,
    `Generated UTC: ${new Date().toISOString()}`,
    `Each code is SINGLE-USE. Store securely offline.`,
    '',
    ...codes,
    '',
  ].join('\n');
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `lawhammer-recovery-codes-${username}.txt`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export const TeamLoginPage: React.FC = () => {
  const { setSession, navigate, authUser, locale, setLocale } = usePlatform();
  const isEn = locale === 'en';
  const [bootstrapStatus, setBootstrapStatus] = useState<{
    needsBootstrap: boolean;
    requiresBootstrapSecret: boolean;
    superAdminUsername: string;
  } | null>(null);

  // Bootstrap state
  const [bootPassword, setBootPassword] = useState('');
  const [bootSecret, setBootSecret] = useState('');
  const [bootEmail, setBootEmail] = useState('');
  const [mfaSetupInfo, setMfaSetupInfo] = useState<{
    mfaSecret: string;
    otpAuthUri: string;
    qrCodeDataUrl?: string;
    recoveryCodes?: string[];
  } | null>(null);

  // Login state
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [mfaToken, setMfaToken] = useState('');
  const [recoveryCodeLogin, setRecoveryCodeLogin] = useState('');
  const [useRecoveryCodeMode, setUseRecoveryCodeMode] = useState(false);
  const [mfaKeyMismatch, setMfaKeyMismatch] = useState(false);
  const [pendingToken, setPendingToken] = useState<string | null>(null);
  const [mustChangePw, setMustChangePw] = useState(false);
  const [newPassword, setNewPassword] = useState('');

  // SUPER_ADMIN Recovery Mode state (restricted strictly by backend)
  const [showRecoveryFlow, setShowRecoveryFlow] = useState(false);
  const [recStep, setRecStep] = useState<'verify' | 'enroll' | 'done'>('verify');
  const [recUsername, setRecUsername] = useState('abraz_superadmin');
  const [recPassword, setRecPassword] = useState('');
  const [recProofType, setRecProofType] = useState<'recovery_code' | 'recovery_secret'>('recovery_code');
  const [recRecoveryCode, setRecRecoveryCode] = useState('');
  const [recServerSecret, setRecServerSecret] = useState('');
  const [recToken, setRecToken] = useState<string | null>(null);
  const [recQrData, setRecQrData] = useState<{
    qrCodeDataUrl: string;
    manualEntryKey: string;
    otpAuthUri: string;
  } | null>(null);
  const [recNewTotp, setRecNewTotp] = useState('');
  const [recNewCodes, setRecNewCodes] = useState<string[]>([]);
  const [recCodesAck, setRecCodesAck] = useState(false);

  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (authUser) {
      navigate(['SUPER_ADMIN', 'DIRECTOR', 'ADMIN', 'ACCOUNTANT'].includes(authUser.role) ? '/admin' : '/team-portal');
      return;
    }
    fetch('/api/auth/bootstrap-status')
      .then((r) => r.json())
      .then((d) => setBootstrapStatus(d))
      .catch(() => {});
  }, [authUser, navigate]);

  const handleBootstrap = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/bootstrap-superadmin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          password: bootPassword,
          email: bootEmail,
          bootstrapSecret: bootSecret,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || (isEn ? 'Unable to provision Super Admin account.' : 'تعذر إنشاء حساب السوبر أدمن.'));
      } else {
        setMfaSetupInfo({
          mfaSecret: data.mfaSecret,
          otpAuthUri: data.otpAuthUri,
          qrCodeDataUrl: data.qrCodeDataUrl,
          recoveryCodes: data.recoveryCodes,
        });
        setBootstrapStatus({ needsBootstrap: false, requiresBootstrapSecret: false, superAdminUsername: 'abraz_superadmin' });
        setUsername('abraz_superadmin');
      }
    } catch {
      setError(isEn ? 'Server connection error.' : 'خطأ في الاتصال بالخادم.');
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setMfaKeyMismatch(false);
    setLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || (isEn ? 'Authentication failed.' : 'فشل تسجيل الدخول.'));
      } else if (data.mfaRequired) {
        setPendingToken(data.token);
        setMfaToken('');
        setRecoveryCodeLogin('');
        setUseRecoveryCodeMode(false);
      } else if (data.mustChangePassword) {
        setPendingToken(data.token);
        setMustChangePw(true);
      } else {
        setSession(data.token, data.user);
        navigate(['SUPER_ADMIN', 'DIRECTOR', 'ADMIN', 'ACCOUNTANT'].includes(data.user.role) ? '/admin' : '/team-portal');
      }
    } catch {
      setError(isEn ? 'Unable to connect to authentication server.' : 'تعذر الاتصال بالخادم.');
    } finally {
      setLoading(false);
    }
  };

  const handleMfaVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingToken) return;
    setError('');
    setLoading(true);
    try {
      const endpoint = useRecoveryCodeMode ? '/api/auth/mfa/verify-recovery-code' : '/api/auth/mfa/verify';
      const body = useRecoveryCodeMode
        ? { recoveryCode: recoveryCodeLogin.trim() }
        : { code: mfaToken.replace(/\D/g, '') };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${pendingToken}`,
        },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.code === 'MFA_KEY_MISMATCH') setMfaKeyMismatch(true);
        setError(data.error || (isEn ? 'Invalid MFA verification code.' : 'رمز التحقق الثنائي غير صحيح.'));
      } else {
        setSession(data.token, data.user);
        navigate(['SUPER_ADMIN', 'DIRECTOR', 'ADMIN', 'ACCOUNTANT'].includes(data.user.role) ? '/admin' : '/team-portal');
      }
    } catch {
      setError(isEn ? 'Unable to verify MFA code.' : 'تعذر التحقق من الرمز.');
    } finally {
      setLoading(false);
    }
  };

  const handleForceChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingToken) return;
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${pendingToken}`,
        },
        body: JSON.stringify({ currentPassword: password, newPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || (isEn ? 'Unable to update password.' : 'تعذر تحديث كلمة المرور.'));
      } else {
        setMustChangePw(false);
        setPassword(newPassword);
        setPendingToken(null);
      }
    } catch {
      setError(isEn ? 'Network error.' : 'خطأ في الشبكة.');
    } finally {
      setLoading(false);
    }
  };

  const handleRecoveryInitiate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const initRes = await fetch('/api/auth/recovery/initiate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: recUsername,
          password: recPassword,
          recoveryCode: recProofType === 'recovery_code' ? recRecoveryCode.trim() : undefined,
          recoverySecret: recProofType === 'recovery_secret' ? recServerSecret.trim() : undefined,
        }),
      });
      const initData = await initRes.json();
      if (!initRes.ok) {
        setError(initData.error || 'تعذر بدء وضع الاستعادة.');
        return;
      }

      const enrollRes = await fetch('/api/auth/recovery/enroll', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ recoveryToken: initData.recoveryToken }),
      });
      const enrollData = await enrollRes.json();
      if (!enrollRes.ok) {
        setError(enrollData.error || 'تعذر توليد رمز QR الجديد.');
        return;
      }

      setRecToken(initData.recoveryToken);
      setRecQrData(enrollData);
      setRecPassword('');
      setRecRecoveryCode('');
      setRecServerSecret('');
      setRecStep('enroll');
    } catch {
      setError(isEn ? 'Server connection error.' : 'تعذر الاتصال بالخادم.');
    } finally {
      setLoading(false);
    }
  };

  const handleRecoveryComplete = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recToken) return;
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/recovery/complete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          recoveryToken: recToken,
          code: recNewTotp.replace(/\D/g, ''),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'الرمز المدخل غير صحيح.');
      } else {
        setRecNewCodes(data.recoveryCodes || []);
        setRecCodesAck(false);
        setRecToken(null);
        setRecQrData(null);
        setRecNewTotp('');
        setRecStep('done');
      }
    } catch {
      setError(isEn ? 'Server connection error.' : 'تعذر الاتصال بالخادم.');
    } finally {
      setLoading(false);
    }
  };

  const resetRecoveryFlow = () => {
    setShowRecoveryFlow(false);
    setRecStep('verify');
    setRecToken(null);
    setRecQrData(null);
    setRecNewTotp('');
    setRecNewCodes([]);
    setRecCodesAck(false);
    setError('');
    setPendingToken(null);
    setMfaKeyMismatch(false);
  };

  return (
    <div className="mx-auto max-w-lg px-6 py-14 md:py-20 space-y-6">
      <div className="rounded-2xl border border-[#B89A62]/30 bg-[#111318] p-7 md:p-9 text-[#F7F5F0] shadow-2xl space-y-6">
        <div className="flex items-center justify-between border-b border-white/10 pb-4">
          <div className="flex items-center gap-3">
            <img
              src="/assets/law_hammer_emblem_transparent.png"
              alt={isEn ? 'LAW HAMMER Logo' : 'شعار مطرقة القانون'}
              className="h-10 w-10 object-contain"
            />
            <div>
              <h1 className="font-display text-xl font-bold">
                {isEn ? 'Counsel & Management Portal' : 'بوابة الفريق والإدارة'}
              </h1>
              <p className="text-xs text-[#B89A62]">LAW HAMMER Secure Access</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setLocale(isEn ? 'ar' : 'en')}
            className="rounded-lg border border-white/15 px-2.5 py-1 text-xs font-semibold text-[#E8E6E1] hover:border-[#B89A62] cursor-pointer"
          >
            {isEn ? 'العربية' : 'EN'}
          </button>
        </div>

        {error && (
          <div role="alert" className="rounded-lg border border-red-400/40 bg-red-950/60 p-3.5 text-xs text-red-200 flex items-start gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {/* MFA Setup Confirmation after One-Time ABRAZ Super Admin Bootstrap */}
        {mfaSetupInfo && (
          <div className="rounded-xl border border-[#B89A62] bg-[#181B22] p-5 space-y-4">
            <div className="flex items-center gap-2 text-sm font-bold text-[#B89A62]">
              <CheckCircle2 className="h-5 w-5" />
              <span>
                {isEn
                  ? 'ABRAZ Super Admin Provisioned & MFA Enabled'
                  : 'تم تأسيس حساب ABRAZ Super Admin وتفعيل MFA'}
              </span>
            </div>
            {mfaSetupInfo.qrCodeDataUrl && (
              <div className="flex justify-center rounded-xl bg-white p-3">
                <img src={mfaSetupInfo.qrCodeDataUrl} alt="MFA Setup QR Code" className="h-44 w-44 object-contain" />
              </div>
            )}
            <p className="text-xs text-[#E8E6E1] leading-relaxed">
              {isEn
                ? 'Scan the QR code (or copy the key below) in Google Authenticator / Authy before signing in:'
                : 'امسح رمز QR (أو انسخ المفتاح التالي) داخل تطبيق المصادقة قبل تسجيل الدخول:'}
            </p>
            <div dir="ltr" className="rounded-lg bg-black/50 p-3 font-mono-num text-xs text-[#B89A62] break-all select-all">
              {mfaSetupInfo.mfaSecret}
            </div>
            {mfaSetupInfo.recoveryCodes && mfaSetupInfo.recoveryCodes.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-white/10">
                <p className="text-xs font-bold text-[#B89A62]">
                  {isEn ? 'Single-Use Recovery Codes (Save Now!):' : 'رموز الاسترداد أحادية الاستخدام (احفظها الآن):'}
                </p>
                <div dir="ltr" className="grid grid-cols-2 gap-1.5">
                  {mfaSetupInfo.recoveryCodes.map((c) => (
                    <div key={c} className="rounded bg-black/50 px-2 py-1.5 text-center font-mono-num text-[11px] select-all">
                      {c}
                    </div>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => downloadRecoveryCodesFile(mfaSetupInfo.recoveryCodes || [], 'abraz_superadmin')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#B89A62]/60 px-3 py-1.5 text-xs text-[#B89A62] cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>{isEn ? 'Download Recovery Codes' : 'تنزيل رموز الاسترداد'}</span>
                </button>
              </div>
            )}
          </div>
        )}

        {/* SUPER_ADMIN Secure Recovery Mode */}
        {showRecoveryFlow ? (
          recStep === 'verify' ? (
            <form onSubmit={handleRecoveryInitiate} className="space-y-4">
              <div className="rounded-xl border border-[#B89A62]/40 bg-[#181B22] p-4 text-xs text-[#E8E6E1] leading-relaxed space-y-1">
                <div className="font-bold text-[#B89A62] flex items-center gap-2">
                  <KeyRound className="h-4 w-4" />
                  <span>{isEn ? 'SUPER_ADMIN Secure Recovery Mode' : 'وضع استعادة حساب SUPER_ADMIN الآمن'}</span>
                </div>
                <p className="text-[11px] text-[#E8E6E1]/75">
                  {isEn
                    ? 'Restricted exclusively to abraz_superadmin. Requires your password plus an independent proof (single-use recovery code or server recovery secret).'
                    : 'محصور حصراً بحساب abraz_superadmin. يتطلب كلمة المرور بالإضافة إلى إثبات ملكية مستقل (رمز استرداد أحادي الاستخدام أو رمز الاسترداد المضبوط في الخادم).'}
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#E8E6E1] mb-1.5">
                  {isEn ? 'Account Username' : 'اسم الحساب'}
                </label>
                <input
                  type="text"
                  required
                  dir="ltr"
                  value={recUsername}
                  onChange={(e) => setRecUsername(e.target.value)}
                  className="w-full rounded-lg border border-white/15 bg-[#181B22] px-4 py-2.5 text-sm font-mono-num text-[#B89A62] min-h-[44px]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#E8E6E1] mb-1.5">
                  {isEn ? 'Account Password' : 'كلمة مرور الحساب'}
                </label>
                <input
                  type="password"
                  required
                  dir="ltr"
                  value={recPassword}
                  onChange={(e) => setRecPassword(e.target.value)}
                  className="w-full rounded-lg border border-white/15 bg-[#181B22] px-4 py-2.5 text-sm text-white min-h-[44px]"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setRecProofType('recovery_code')}
                  className={`rounded-lg border px-3 py-2 text-xs font-semibold cursor-pointer ${
                    recProofType === 'recovery_code'
                      ? 'border-[#B89A62] bg-[#B89A62]/15 text-[#B89A62]'
                      : 'border-white/15 text-[#E8E6E1]/70'
                  }`}
                >
                  {isEn ? 'Recovery Code' : 'رمز استرداد'}
                </button>
                <button
                  type="button"
                  onClick={() => setRecProofType('recovery_secret')}
                  className={`rounded-lg border px-3 py-2 text-xs font-semibold cursor-pointer ${
                    recProofType === 'recovery_secret'
                      ? 'border-[#B89A62] bg-[#B89A62]/15 text-[#B89A62]'
                      : 'border-white/15 text-[#E8E6E1]/70'
                  }`}
                >
                  {isEn ? 'Server Recovery Secret' : 'رمز استرداد الخادم'}
                </button>
              </div>

              {recProofType === 'recovery_code' ? (
                <input
                  type="text"
                  required
                  dir="ltr"
                  placeholder="XXXX-XXXX-XXXX"
                  value={recRecoveryCode}
                  onChange={(e) => setRecRecoveryCode(e.target.value.toUpperCase())}
                  className="w-full rounded-lg border border-[#B89A62]/50 bg-[#181B22] px-4 py-2.5 text-center font-mono-num text-sm tracking-widest text-white min-h-[44px]"
                />
              ) : (
                <input
                  type="password"
                  required
                  dir="ltr"
                  placeholder="SUPER_ADMIN_RECOVERY_SECRET"
                  value={recServerSecret}
                  onChange={(e) => setRecServerSecret(e.target.value)}
                  className="w-full rounded-lg border border-[#B89A62]/50 bg-[#181B22] px-4 py-2.5 text-sm text-white min-h-[44px]"
                />
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-lg bg-[#B89A62] py-3 text-sm font-bold text-[#111318] min-h-[48px] cursor-pointer"
              >
                {loading
                  ? isEn
                    ? 'Verifying Ownership...'
                    : 'جاري التحقق من الملكية...'
                  : isEn
                  ? 'Verify & Start MFA Re-enrollment'
                  : 'التحقق وبدء إعادة تسجيل المصادقة'}
              </button>

              <button
                type="button"
                onClick={resetRecoveryFlow}
                className="w-full rounded-lg border border-white/15 py-2.5 text-xs text-[#E8E6E1]/80 hover:border-white/30 cursor-pointer"
              >
                {isEn ? 'Back to Sign-In' : 'العودة لتسجيل الدخول'}
              </button>
            </form>
          ) : recStep === 'enroll' && recQrData ? (
            <form onSubmit={handleRecoveryComplete} className="space-y-4">
              <div className="flex items-center gap-2 text-sm font-bold text-[#B89A62]">
                <ShieldCheck className="h-5 w-5" />
                <span>{isEn ? 'Scan New Authenticator QR Code' : 'امسح رمز QR الجديد بتطبيق المصادقة'}</span>
              </div>
              <div className="flex justify-center rounded-xl bg-white p-3">
                <img src={recQrData.qrCodeDataUrl} alt="New MFA QR Code" className="h-48 w-48 object-contain" />
              </div>
              <p className="text-xs text-[#E8E6E1]/80 text-center leading-relaxed">
                {isEn
                  ? 'The old MFA factor stays active until you verify a 6-digit code from the new entry.'
                  : 'لن يُلغى عامل المصادقة القديم ولن تُبطل الجلسات السابقة إلا بعد نجاح التحقق من الرمز الجديد.'}
              </p>
              <div dir="ltr" className="rounded-lg bg-black/50 p-2.5 text-center font-mono-num text-[11px] text-[#B89A62] break-all select-all">
                {recQrData.manualEntryKey}
              </div>
              <input
                type="text"
                inputMode="numeric"
                required
                dir="ltr"
                placeholder="000000"
                value={recNewTotp}
                onChange={(e) => setRecNewTotp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                className="w-full rounded-lg border border-[#B89A62]/60 bg-[#181B22] px-4 py-3 text-center font-mono-num text-xl tracking-[0.4em] text-white min-h-[52px]"
              />
              <button
                type="submit"
                disabled={loading || recNewTotp.length !== 6}
                className="w-full rounded-lg bg-[#B89A62] py-3 text-sm font-bold text-[#111318] disabled:opacity-40 min-h-[48px] cursor-pointer"
              >
                {loading
                  ? isEn
                    ? 'Activating...'
                    : 'جاري الاعتماد...'
                  : isEn
                  ? 'Verify & Complete Recovery'
                  : 'تأكيد وإتمام الاستعادة'}
              </button>
              <button
                type="button"
                onClick={resetRecoveryFlow}
                className="w-full rounded-lg border border-white/15 py-2 text-xs text-[#E8E6E1]/75 cursor-pointer"
              >
                {isEn ? 'Cancel Recovery' : 'إلغاء الاستعادة'}
              </button>
            </form>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-sm font-bold text-emerald-400">
                <CheckCircle2 className="h-5 w-5" />
                <span>{isEn ? 'MFA Re-enrolled Successfully' : 'تمت إعادة تسجيل المصادقة الثنائية بنجاح'}</span>
              </div>
              <p className="text-xs text-[#E8E6E1]/85 leading-relaxed">
                {isEn
                  ? 'All previous sessions have been revoked. Save these 10 new single-use recovery codes now — they will NOT be shown again:'
                  : 'تم إبطال جميع الجلسات القديمة. احفظ رموز الاسترداد الجديدة العشرة الآن — تُعرض مرة واحدة فقط:'}
              </p>
              <div dir="ltr" className="grid grid-cols-2 gap-2">
                {recNewCodes.map((code) => (
                  <div key={code} className="rounded-lg border border-white/10 bg-black/50 px-3 py-2 text-center font-mono-num text-xs select-all">
                    {code}
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void navigator.clipboard?.writeText(recNewCodes.join('\n'))}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#B89A62]/60 px-3 py-2 text-xs text-[#B89A62] cursor-pointer"
                >
                  <Copy className="h-3.5 w-3.5" />
                  <span>{isEn ? 'Copy' : 'نسخ'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => downloadRecoveryCodesFile(recNewCodes, 'abraz_superadmin')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#B89A62]/60 px-3 py-2 text-xs text-[#B89A62] cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>{isEn ? 'Download .txt' : 'تنزيل ملف'}</span>
                </button>
              </div>
              <label className="flex items-center gap-2 text-xs text-[#E8E6E1] cursor-pointer">
                <input
                  type="checkbox"
                  checked={recCodesAck}
                  onChange={(e) => setRecCodesAck(e.target.checked)}
                  className="accent-[#B89A62]"
                />
                <span>{isEn ? 'I saved these recovery codes in a safe place' : 'أقرّ بأنني حفظت رموز الاسترداد في مكان آمن'}</span>
              </label>
              <button
                type="button"
                disabled={!recCodesAck}
                onClick={resetRecoveryFlow}
                className="w-full rounded-lg bg-[#B89A62] py-3 text-sm font-bold text-[#111318] disabled:opacity-40 cursor-pointer"
              >
                {isEn ? 'Continue to Sign In' : 'الانتقال لتسجيل الدخول'}
              </button>
            </div>
          )
        ) : bootstrapStatus?.needsBootstrap && !mfaSetupInfo ? (
          <form onSubmit={handleBootstrap} className="space-y-4">
            <div className="rounded-xl border border-[#B89A62]/30 bg-[#181B22] p-4 text-xs text-[#E8E6E1] leading-relaxed">
              <strong className="text-[#B89A62] block mb-1">
                {isEn
                  ? 'Initial One-Time Super Admin Provisioning (ABRAZ Only)'
                  : 'الإعداد الأولي لحساب السوبر أدمن (ABRAZ فقط)'}
              </strong>
              {isEn
                ? 'The exclusive technical Super Admin account is not yet activated. Run this one-time setup to assign a strong password to '
                : 'لم يتم تفعيل حساب المطور الحصري بعد. هذه العملية متاحة لمرة واحدة فقط لتعيين كلمة مرور قوية لحساب '}
              <span className="font-mono-num text-[#B89A62]">abraz_superadmin</span>.
            </div>

            {bootstrapStatus.requiresBootstrapSecret && (
              <div>
                <label className="block text-xs font-medium text-[#E8E6E1] mb-1.5">
                  {isEn ? 'Bootstrap Security Key (ABRAZ_BOOTSTRAP_SECRET)' : 'رمز التهيئة الأمني (ABRAZ_BOOTSTRAP_SECRET)'}
                </label>
                <input
                  type="password"
                  required
                  value={bootSecret}
                  onChange={(e) => setBootSecret(e.target.value)}
                  className="w-full rounded-lg border border-white/15 bg-[#181B22] px-4 py-2.5 text-sm text-white min-h-[44px]"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-[#E8E6E1] mb-1.5">
                {isEn ? 'Exclusive Super Admin Username' : 'اسم المستخدم الحصري'}
              </label>
              <input
                type="text"
                readOnly
                dir="ltr"
                value="abraz_superadmin"
                className="w-full rounded-lg border border-white/10 bg-black/40 px-4 py-2.5 text-sm font-mono-num text-[#B89A62] min-h-[44px]"
              />
            </div>

            <div>
              <label htmlFor="boot-email" className="block text-xs font-medium text-[#E8E6E1] mb-1.5">
                {isEn ? 'Technical Email (Optional)' : 'البريد الإلكتروني التقني (اختياري)'}
              </label>
              <input
                id="boot-email"
                type="email"
                dir="ltr"
                value={bootEmail}
                onChange={(e) => setBootEmail(e.target.value)}
                className="w-full rounded-lg border border-white/15 bg-[#181B22] px-4 py-2.5 text-sm text-white min-h-[44px]"
              />
            </div>

            <div>
              <label htmlFor="boot-pw" className="block text-xs font-medium text-[#E8E6E1] mb-1.5">
                {isEn
                  ? 'Strong Password (10+ chars, upper/lowercase, digits & symbol)'
                  : 'كلمة المرور القوية (10+ خانات، أحرف كبيرة وصغيرة وأرقام ورمز)'}
              </label>
              <input
                id="boot-pw"
                type="password"
                required
                dir="ltr"
                value={bootPassword}
                onChange={(e) => setBootPassword(e.target.value)}
                className="w-full rounded-lg border border-white/15 bg-[#181B22] px-4 py-2.5 text-sm text-white min-h-[44px]"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg bg-[#B89A62] py-3 text-sm font-bold text-[#111318] hover:bg-[#cbb07d] min-h-[48px] cursor-pointer"
            >
              {loading
                ? isEn
                  ? 'Provisioning...'
                  : 'جاري التهيئة...'
                : isEn
                ? 'Activate ABRAZ Super Admin (One-Time)'
                : 'تفعيل حساب ABRAZ Super Admin لمرة واحدة'}
            </button>
          </form>
        ) : pendingToken && mustChangePw ? (
          <form onSubmit={handleForceChangePassword} className="space-y-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#B89A62]">
              <KeyRound className="h-4 w-4" />
              <span>
                {isEn ? 'Mandatory Password Update on First Sign-In' : 'تغيير كلمة المرور إلزامي عند أول دخول'}
              </span>
            </div>
            <div>
              <label className="block text-xs text-[#E8E6E1] mb-1.5">
                {isEn ? 'New Strong Password' : 'كلمة المرور الجديدة القوية'}
              </label>
              <input
                type="password"
                required
                dir="ltr"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full rounded-lg border border-white/15 bg-[#181B22] px-4 py-2.5 text-sm text-white min-h-[44px]"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg bg-[#B89A62] py-3 text-sm font-bold text-[#111318] min-h-[48px] cursor-pointer"
            >
              {isEn ? 'Save New Password' : 'حفظ كلمة المرور الجديدة'}
            </button>
          </form>
        ) : pendingToken ? (
          <form onSubmit={handleMfaVerify} className="space-y-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#B89A62]">
              <ShieldCheck className="h-5 w-5" />
              <span>{isEn ? 'Multi-Factor Verification (MFA)' : 'التحقق الثنائي (MFA)'}</span>
            </div>
            <p className="text-xs text-[#E8E6E1]/80">
              {useRecoveryCodeMode
                ? isEn
                  ? 'Enter one of your single-use recovery codes for '
                  : 'أدخل أحد رموز الاسترداد أحادية الاستخدام الخاصة بحساب '
                : isEn
                ? 'Enter the 6-digit verification code from your authenticator app for '
                : 'أدخل الرمز المكون من 6 أرقام من تطبيق المصادقة الخاص بحساب '}
              <span className="font-mono-num">{username}</span>.
            </p>

            {!useRecoveryCodeMode ? (
              <input
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                aria-label={isEn ? 'MFA Verification Code' : 'رمز التحقق الثنائي'}
                required
                dir="ltr"
                placeholder="000000"
                value={mfaToken}
                onChange={(e) => setMfaToken(e.target.value.replace(/\D/g, '').slice(0, 6))}
                className="w-full rounded-lg border border-[#B89A62]/50 bg-[#181B22] px-4 py-3 text-center font-mono-num text-xl tracking-[0.4em] text-white min-h-[52px]"
              />
            ) : (
              <input
                type="text"
                aria-label={isEn ? 'Recovery Code' : 'رمز الاسترداد'}
                required
                dir="ltr"
                placeholder="XXXX-XXXX-XXXX"
                value={recoveryCodeLogin}
                onChange={(e) => setRecoveryCodeLogin(e.target.value.toUpperCase())}
                className="w-full rounded-lg border border-[#B89A62]/50 bg-[#181B22] px-4 py-3 text-center font-mono-num text-lg tracking-widest text-white min-h-[52px]"
              />
            )}

            <button
              type="submit"
              disabled={loading || (!useRecoveryCodeMode && mfaToken.length !== 6)}
              className="w-full rounded-lg bg-[#B89A62] py-3 text-sm font-bold text-[#111318] disabled:opacity-50 min-h-[48px] cursor-pointer"
            >
              {loading ? (isEn ? 'Verifying...' : 'جاري التحقق...') : isEn ? 'Confirm Sign-In' : 'تأكيد الدخول'}
            </button>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px]">
              <button
                type="button"
                onClick={() => {
                  setUseRecoveryCodeMode((v) => !v);
                  setError('');
                }}
                className="text-[#B89A62] hover:underline cursor-pointer"
              >
                {useRecoveryCodeMode
                  ? isEn
                    ? 'Use 6-digit authenticator code'
                    : 'استخدام رمز تطبيق المصادقة'
                  : isEn
                  ? 'Use single-use recovery code'
                  : 'استخدام رمز استرداد أحادي الاستخدام'}
              </button>

              {(mfaKeyMismatch || username.trim().toLowerCase() === 'abraz_superadmin') && (
                <button
                  type="button"
                  onClick={() => {
                    setRecUsername('abraz_superadmin');
                    setShowRecoveryFlow(true);
                    setRecStep('verify');
                    setError('');
                  }}
                  className="text-[#E8E6E1]/75 hover:text-[#B89A62] cursor-pointer"
                >
                  {isEn ? 'Re-enroll MFA (Recovery Mode)' : 'إعادة تسجيل MFA (وضع الاستعادة)'}
                </button>
              )}
            </div>
          </form>
        ) : (
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label htmlFor="login-user" className="block text-xs font-medium text-[#E8E6E1] mb-1.5">
                {isEn ? 'Username' : 'اسم المستخدم'}
              </label>
              <input
                id="login-user"
                type="text"
                required
                dir="ltr"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full rounded-lg border border-white/15 bg-[#181B22] px-4 py-2.5 text-sm text-white min-h-[44px]"
              />
            </div>

            <div>
              <label htmlFor="login-pw" className="block text-xs font-medium text-[#E8E6E1] mb-1.5">
                {isEn ? 'Password' : 'كلمة المرور'}
              </label>
              <input
                id="login-pw"
                type="password"
                required
                dir="ltr"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-lg border border-white/15 bg-[#181B22] px-4 py-2.5 text-sm text-white min-h-[44px]"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#B89A62] py-3 text-sm font-bold text-[#111318] hover:bg-[#cbb07d] min-h-[48px] cursor-pointer"
            >
              <Lock className="h-4 w-4" />
              <span>
                {loading
                  ? isEn
                    ? 'Authenticating...'
                    : 'جاري التحقق...'
                  : isEn
                  ? 'Secure Sign In'
                  : 'تسجيل الدخول الآمن'}
              </span>
            </button>

            <div className="text-center pt-1">
              <button
                type="button"
                onClick={() => {
                  setShowRecoveryFlow(true);
                  setRecStep('verify');
                  setError('');
                }}
                className="text-[11px] text-[#E8E6E1]/60 hover:text-[#B89A62] cursor-pointer"
              >
                {isEn ? 'SUPER_ADMIN MFA Recovery' : 'استعادة مصادقة SUPER_ADMIN'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
