import React, { useEffect, useState } from 'react';
import { KeyRound, Lock, ShieldCheck, CheckCircle2 } from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';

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
  const [mfaSetupInfo, setMfaSetupInfo] = useState<{ mfaSecret: string; otpAuthUri: string } | null>(null);

  // Login state
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [mfaToken, setMfaToken] = useState('');
  const [pendingToken, setPendingToken] = useState<string | null>(null);
  const [mustChangePw, setMustChangePw] = useState(false);
  const [newPassword, setNewPassword] = useState('');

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
        setMfaSetupInfo({ mfaSecret: data.mfaSecret, otpAuthUri: data.otpAuthUri });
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
      const res = await fetch('/api/auth/mfa/verify', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${pendingToken}`,
        },
        body: JSON.stringify({ code: mfaToken }),
      });
      const data = await res.json();
      if (!res.ok) {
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
          <div role="alert" className="rounded-lg border border-red-400/40 bg-red-950/60 p-3.5 text-xs text-red-200">
            {error}
          </div>
        )}

        {/* MFA Setup Confirmation after One-Time ABRAZ Super Admin Bootstrap */}
        {mfaSetupInfo && (
          <div className="rounded-xl border border-[#B89A62] bg-[#181B22] p-5 space-y-3">
            <div className="flex items-center gap-2 text-sm font-bold text-[#B89A62]">
              <CheckCircle2 className="h-5 w-5" />
              <span>
                {isEn
                  ? 'ABRAZ Super Admin Provisioned & MFA Enabled'
                  : 'تم تأسيس حساب ABRAZ Super Admin وتفعيل MFA'}
              </span>
            </div>
            <p className="text-xs text-[#E8E6E1] leading-relaxed">
              {isEn
                ? 'Save this TOTP Multi-Factor Authentication secret inside your authenticator app (Google Authenticator / Authy) before signing in:'
                : 'احفظ مفتاح التحقق الثنائي (TOTP) التالي في تطبيق المصادقة (Google Authenticator أو Authy) قبل تسجيل الدخول:'}
            </p>
            <div dir="ltr" className="rounded-lg bg-black/50 p-3 font-mono-num text-xs text-[#B89A62] break-all select-all">
              {mfaSetupInfo.mfaSecret}
            </div>
            <p className="text-[11px] text-[#E8E6E1]/70 break-all" dir="ltr">
              {mfaSetupInfo.otpAuthUri}
            </p>
          </div>
        )}

        {/* First-Run One-Time Bootstrap Form when Super Admin is not yet claimed */}
        {bootstrapStatus?.needsBootstrap && !mfaSetupInfo ? (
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
              {isEn
                ? 'Enter the 6-digit verification code from your authenticator app for '
                : 'أدخل الرمز المكون من 6 أرقام من تطبيق المصادقة الخاص بحساب '}
              <span className="font-mono-num">{username}</span>.
            </p>
            <input
              type="text"
              inputMode="numeric"
              aria-label={isEn ? 'MFA Verification Code' : 'رمز التحقق الثنائي'}
              maxLength={6}
              required
              dir="ltr"
              placeholder="000000"
              value={mfaToken}
              onChange={(e) => setMfaToken(e.target.value)}
              className="w-full rounded-lg border border-[#B89A62]/50 bg-[#181B22] px-4 py-3 text-center font-mono-num text-xl tracking-[0.4em] text-white min-h-[52px]"
            />
            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg bg-[#B89A62] py-3 text-sm font-bold text-[#111318] min-h-[48px] cursor-pointer"
            >
              {loading ? (isEn ? 'Verifying...' : 'جاري التحقق...') : isEn ? 'Confirm Sign-In' : 'تأكيد الدخول'}
            </button>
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
          </form>
        )}
      </div>
    </div>
  );
};
