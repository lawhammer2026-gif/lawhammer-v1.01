import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  KeyRound,
  Laptop,
  Lock,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from 'lucide-react';

interface AdminSecurityManagerProps {
  authToken: string;
  isEn: boolean;
  notify: (msg: string) => void;
  onSessionRevoked?: () => void;
}

interface SecurityOverview {
  account: {
    id: string;
    username: string;
    fullName: string;
    email: string | null;
    role: string;
  };
  mfa: {
    enabled: boolean;
    type: string;
    verifiedAt: string | null;
    lastSuccessAt: string | null;
    lastSuccessfulLoginAt: string | null;
    recoveryCodesRemaining: number;
    encryptionHealth: 'dedicated_v2' | 'legacy_session_key' | 'missing_or_corrupt' | 'not_configured';
    dedicatedKeyConfigured: boolean;
    serverRecoverySecretConfigured: boolean;
    lockedUntil: string | null;
  };
  totpConfig: {
    algorithm: string;
    digits: number;
    periodSeconds: number;
    windowSteps: number;
    serverTimeUtc: string;
  };
  activeSessions: Array<{
    id: string;
    ipAddress: string | null;
    deviceLabel: string;
    mfaVerified: boolean;
    lastSeenAt: string;
    expiresAt: string;
    createdAt: string;
    isCurrent: boolean;
  }>;
  recentLoginEvents: Array<{
    id: string;
    action: string;
    outcome: string;
    ipAddress: string | null;
    createdAt: string;
  }>;
  recentMfaFailures: Array<{
    id: string;
    action: string;
    ipAddress: string | null;
    createdAt: string;
  }>;
}

interface EnrollmentData {
  qrCodeDataUrl: string;
  manualEntryKey: string;
  otpAuthUri: string;
  algorithm: string;
  digits: number;
  period: number;
}

function downloadRecoveryCodes(codes: string[], username: string) {
  const content = [
    `LAW HAMMER — MFA Recovery Codes (${username})`,
    `Generated UTC: ${new Date().toISOString()}`,
    `Each code is SINGLE-USE. Store this file offline in a secure password manager.`,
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

export const AdminSecurityManager: React.FC<AdminSecurityManagerProps> = ({
  authToken,
  isEn,
  notify,
  onSessionRevoked,
}) => {
  const [data, setData] = useState<SecurityOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [busy, setBusy] = useState(false);

  // Re-enroll MFA state
  const [reenrollPassword, setReenrollPassword] = useState('');
  const [reenrollCurrentTotp, setReenrollCurrentTotp] = useState('');
  const [enrollment, setEnrollment] = useState<EnrollmentData | null>(null);
  const [confirmTotp, setConfirmTotp] = useState('');

  // Recovery codes regeneration state
  const [regenPassword, setRegenPassword] = useState('');
  const [regenTotp, setRegenTotp] = useState('');
  const [onceCodes, setOnceCodes] = useState<string[] | null>(null);
  const [codesSavedAck, setCodesSavedAck] = useState(false);

  // Password change state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwTotp, setPwTotp] = useState('');

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await fetch('/api/auth/security/overview', {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const json = await res.json();
      if (!res.ok) {
        setErrorMsg(json.error || (isEn ? 'Unable to load security settings.' : 'تعذر تحميل إعدادات الأمان.'));
      } else {
        setData(json);
      }
    } catch {
      setErrorMsg(isEn ? 'Network error while loading security data.' : 'خطأ في الاتصال بالخادم.');
    } finally {
      setLoading(false);
    }
  }, [authToken, isEn]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const handleRevokeSession = async (sessionId: string) => {
    setBusy(true);
    setErrorMsg('');
    try {
      const res = await fetch(`/api/auth/security/sessions/${encodeURIComponent(sessionId)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const json = await res.json();
      if (!res.ok) {
        setErrorMsg(json.error || 'تعذر إنهاء الجلسة.');
      } else if (json.revokedCurrent) {
        onSessionRevoked?.();
      } else {
        notify(isEn ? 'Session revoked.' : 'تم إنهاء الجلسة بنجاح.');
        await loadOverview();
      }
    } finally {
      setBusy(false);
    }
  };

  const handleRevokeOthers = async () => {
    setBusy(true);
    setErrorMsg('');
    try {
      const res = await fetch('/api/auth/security/sessions/revoke-others', {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const json = await res.json();
      if (!res.ok) {
        setErrorMsg(json.error || 'تعذر إنهاء الجلسات الأخرى.');
      } else {
        notify(isEn ? 'All other sessions revoked.' : 'تم إنهاء جميع الجلسات الأخرى.');
        await loadOverview();
      }
    } finally {
      setBusy(false);
    }
  };

  const handleStartReenroll = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg('');
    try {
      const res = await fetch('/api/auth/security/mfa/start-reenroll', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${authToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          currentPassword: reenrollPassword,
          totpCode: reenrollCurrentTotp,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setErrorMsg(json.error || 'تعذر بدء إعادة تسجيل MFA.');
      } else {
        setEnrollment(json);
        setReenrollPassword('');
        setReenrollCurrentTotp('');
        setConfirmTotp('');
        setOnceCodes(null);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmReenroll = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg('');
    try {
      const res = await fetch('/api/auth/mfa/confirm-setup', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${authToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ code: confirmTotp }),
      });
      const json = await res.json();
      if (!res.ok) {
        setErrorMsg(json.error || 'رمز التحقق الجديد غير صحيح.');
      } else {
        setEnrollment(null);
        setConfirmTotp('');
        setOnceCodes(json.recoveryCodes || []);
        setCodesSavedAck(false);
        notify(isEn ? 'Authenticator re-enrolled & recovery codes rotated.' : 'تم اعتماد تطبيق المصادقة الجديد وتجديد رموز الاسترداد.');
        await loadOverview();
      }
    } finally {
      setBusy(false);
    }
  };

  const handleRegenerateCodes = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg('');
    try {
      const res = await fetch('/api/auth/security/recovery-codes/regenerate', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${authToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          currentPassword: regenPassword,
          totpCode: regenTotp,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setErrorMsg(json.error || 'تعذر توليد رموز استرداد جديدة.');
      } else {
        setOnceCodes(json.recoveryCodes || []);
        setCodesSavedAck(false);
        setRegenPassword('');
        setRegenTotp('');
        notify(isEn ? 'New recovery codes generated.' : 'تم توليد رموز استرداد جديدة.');
        await loadOverview();
      }
    } finally {
      setBusy(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      setErrorMsg(isEn ? 'New passwords do not match.' : 'تأكيد كلمة المرور الجديدة غير متطابق.');
      return;
    }
    setBusy(true);
    setErrorMsg('');
    try {
      const res = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${authToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          currentPassword,
          newPassword,
          totpCode: pwTotp,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setErrorMsg(json.error || 'تعذر تحديث كلمة المرور.');
      } else {
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
        setPwTotp('');
        notify(isEn ? 'Password updated and other sessions revoked.' : 'تم تحديث كلمة المرور وإنهاء الجلسات الأخرى.');
        await loadOverview();
      }
    } finally {
      setBusy(false);
    }
  };

  const copyCodes = async (codes: string[]) => {
    try {
      await navigator.clipboard.writeText(codes.join('\n'));
      notify(isEn ? 'Recovery codes copied.' : 'تم نسخ رموز الاسترداد.');
    } catch {
      notify(isEn ? 'Select and copy the codes manually.' : 'يرجى تحديد الرموز ونسخها يدوياً.');
    }
  };

  if (loading && !data) {
    return (
      <div className="rounded-xl border border-white/10 bg-[#161920] p-8 text-center text-sm text-[#E8E6E1]/70">
        {isEn ? 'Loading Security & Authentication...' : 'جاري تحميل إعدادات الأمان والمصادقة...'}
      </div>
    );
  }

  const healthLabel =
    data?.mfa.encryptionHealth === 'dedicated_v2'
      ? isEn
        ? 'Dedicated Key (v2)'
        : 'مفتاح تشفير مستقل (v2)'
      : data?.mfa.encryptionHealth === 'legacy_session_key'
      ? isEn
        ? 'Legacy Key (Set MFA_ENCRYPTION_KEY)'
        : 'مفتاح قديم (يُنصح بتفعيل MFA_ENCRYPTION_KEY)'
      : data?.mfa.encryptionHealth === 'missing_or_corrupt'
      ? isEn
        ? 'Key Mismatch — Action Required'
        : 'تعارض بمفتاح التشفير — يتطلب إعادة تسجيل'
      : isEn
      ? 'Not configured'
      : 'غير مفعّل';

  const healthTone =
    data?.mfa.encryptionHealth === 'dedicated_v2'
      ? 'text-emerald-400 border-emerald-500/40 bg-emerald-950/30'
      : data?.mfa.encryptionHealth === 'legacy_session_key'
      ? 'text-amber-300 border-amber-500/40 bg-amber-950/30'
      : 'text-red-300 border-red-500/40 bg-red-950/40';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-[#B89A62] flex items-center gap-2">
            <ShieldCheck className="h-5 w-5" />
            <span>{isEn ? 'Security & Authentication' : 'الأمان والمصادقة (Security & Authentication)'}</span>
          </h2>
          <p className="text-xs text-[#E8E6E1]/70 mt-1">
            {isEn
              ? 'Secrets, password hashes, and recovery code hashes are never displayed in this panel.'
              : 'لا يتم عرض مفتاح MFA أو كلمات المرور أو تجزئة رموز الاسترداد في لوحة الإدارة إطلاقاً.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadOverview()}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-[#161920] px-3.5 py-2 text-xs text-[#E8E6E1] hover:border-[#B89A62] cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>{isEn ? 'Refresh' : 'تحديث'}</span>
        </button>
      </div>

      {errorMsg && (
        <div role="alert" className="rounded-xl border border-red-400/40 bg-red-950/50 p-3.5 text-xs text-red-200 flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* One-time Recovery Codes Banner */}
      {onceCodes && onceCodes.length > 0 && (
        <div className="rounded-xl border-2 border-[#B89A62] bg-[#161920] p-5 space-y-4">
          <div className="flex items-start gap-2.5">
            <KeyRound className="h-5 w-5 text-[#B89A62] shrink-0 mt-0.5" />
            <div>
              <h3 className="text-sm font-bold text-[#B89A62]">
                {isEn ? 'Save Your New Single-Use Recovery Codes Now' : 'احفظ رموز الاسترداد الجديدة الآن (تُعرض مرة واحدة فقط)'}
              </h3>
              <p className="text-xs text-[#E8E6E1]/80 mt-1">
                {isEn
                  ? 'Each code works once and is stored only as a cryptographic hash. You will not be able to view these codes again.'
                  : 'كل رمز صالح لاستخدام واحد فقط، ويُحفظ مشفراً بصيغة Hash غير قابلة للعكس. لن تظهر هذه القائمة مجدداً بعد الإغلاق.'}
              </p>
            </div>
          </div>

          <div dir="ltr" className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            {onceCodes.map((code) => (
              <div key={code} className="rounded-lg border border-white/10 bg-[#0E1015] px-3 py-2 text-center font-mono-num text-xs text-[#F7F5F0] select-all">
                {code}
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void copyCodes(onceCodes)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#B89A62]/60 px-3 py-2 text-xs font-semibold text-[#B89A62] hover:bg-[#B89A62]/10 cursor-pointer"
            >
              <Copy className="h-3.5 w-3.5" />
              <span>{isEn ? 'Copy All' : 'نسخ الكل'}</span>
            </button>
            <button
              type="button"
              onClick={() => downloadRecoveryCodes(onceCodes, data?.account.username || 'abraz_superadmin')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#B89A62]/60 px-3 py-2 text-xs font-semibold text-[#B89A62] hover:bg-[#B89A62]/10 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{isEn ? 'Download .txt' : 'تنزيل ملف نصي'}</span>
            </button>
            <label className="inline-flex items-center gap-2 text-xs text-[#E8E6E1] ms-auto cursor-pointer">
              <input
                type="checkbox"
                checked={codesSavedAck}
                onChange={(e) => setCodesSavedAck(e.target.checked)}
                className="accent-[#B89A62]"
              />
              <span>{isEn ? 'I saved these codes securely' : 'أقرّ بأنني حفظت الرموز في مكان آمن'}</span>
            </label>
            <button
              type="button"
              disabled={!codesSavedAck}
              onClick={() => setOnceCodes(null)}
              className="rounded-lg bg-[#B89A62] px-4 py-2 text-xs font-bold text-[#111318] disabled:opacity-40 cursor-pointer"
            >
              {isEn ? 'Hide Codes' : 'إخفاء الرموز'}
            </button>
          </div>
        </div>
      )}

      {/* Status Summary Grid */}
      {data && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-white/10 bg-[#161920] p-4 space-y-1.5">
            <span className="text-[11px] text-[#E8E6E1]/60">{isEn ? 'MFA Status & Factor' : 'حالة ونوع المصادقة الثنائية'}</span>
            <p className="text-sm font-bold flex items-center gap-2 text-emerald-400">
              <CheckCircle2 className="h-4 w-4" />
              <span>{data.mfa.enabled ? `${isEn ? 'Active' : 'مفعّلة'} · ${data.mfa.type.toUpperCase()} (RFC 6238)` : isEn ? 'Disabled' : 'غير مفعّلة'}</span>
            </p>
            <p className="text-[11px] text-[#E8E6E1]/60 font-mono-num" dir="ltr">
              {data.totpConfig.algorithm} · {data.totpConfig.digits} digits · {data.totpConfig.periodSeconds}s (±{data.totpConfig.windowSteps * data.totpConfig.periodSeconds}s)
            </p>
          </div>

          <div className="rounded-xl border border-white/10 bg-[#161920] p-4 space-y-1.5">
            <span className="text-[11px] text-[#E8E6E1]/60">{isEn ? 'Last Successful Sign-In' : 'آخر تسجيل دخول ناجح'}</span>
            <p className="text-xs font-mono-num text-[#F7F5F0]" dir="ltr">
              {data.mfa.lastSuccessfulLoginAt || '—'}
            </p>
            <p className="text-[11px] text-[#E8E6E1]/60 flex items-center gap-1" dir="ltr">
              <Clock className="h-3 w-3 text-[#B89A62]" />
              <span>UTC: {data.totpConfig.serverTimeUtc.slice(0, 19).replace('T', ' ')}</span>
            </p>
          </div>

          <div className="rounded-xl border border-white/10 bg-[#161920] p-4 space-y-1.5">
            <span className="text-[11px] text-[#E8E6E1]/60">{isEn ? 'Recovery Codes Remaining' : 'رموز الاسترداد المتبقية'}</span>
            <p className={`text-xl font-bold font-mono-num ${data.mfa.recoveryCodesRemaining <= 2 ? 'text-amber-300' : 'text-[#B89A62]'}`}>
              {data.mfa.recoveryCodesRemaining}
            </p>
            <p className="text-[11px] text-[#E8E6E1]/60">
              {isEn ? 'Single-use, scrypt-hashed at rest' : 'أحادية الاستخدام ومشفرة بصيغة Hash'}
            </p>
          </div>

          <div className={`rounded-xl border p-4 space-y-1.5 ${healthTone}`}>
            <span className="text-[11px] opacity-80">{isEn ? 'Encryption Key Health' : 'حالة مفتاح تشفير MFA'}</span>
            <p className="text-xs font-bold">{healthLabel}</p>
            <p className="text-[11px] opacity-80">
              {data.mfa.serverRecoverySecretConfigured
                ? isEn
                  ? 'Server recovery secret: configured'
                  : 'رمز الاسترداد بالخادم: مفعّل'
                : isEn
                ? 'Server recovery secret: not set'
                : 'رمز الاسترداد بالخادم: غير مضبوط'}
            </p>
          </div>
        </div>
      )}

      {/* Active Sessions */}
      {data && (
        <div className="rounded-xl border border-white/10 bg-[#161920] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-[#F7F5F0] flex items-center gap-2">
              <Laptop className="h-4 w-4 text-[#B89A62]" />
              <span>
                {isEn ? 'Active Devices & Sessions' : 'الأجهزة والجلسات النشطة'} ({data.activeSessions.length})
              </span>
            </h3>
            {data.activeSessions.length > 1 && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleRevokeOthers()}
                className="rounded-lg border border-red-400/40 px-3 py-1.5 text-xs text-red-300 hover:bg-red-950/40 cursor-pointer"
              >
                {isEn ? 'Revoke All Other Sessions' : 'إنهاء جميع الجلسات الأخرى'}
              </button>
            )}
          </div>

          <div className="space-y-2">
            {data.activeSessions.map((s) => (
              <div
                key={s.id}
                className="rounded-lg border border-white/10 bg-[#0E1015] p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2 font-semibold text-[#F7F5F0]">
                    <span>{s.deviceLabel}</span>
                    {s.isCurrent && (
                      <span className="rounded bg-emerald-900/50 px-2 py-0.5 text-[10px] text-emerald-300">
                        {isEn ? 'Current session' : 'الجلسة الحالية'}
                      </span>
                    )}
                    {s.mfaVerified && (
                      <span className="rounded bg-[#B89A62]/20 px-2 py-0.5 text-[10px] text-[#B89A62]">MFA</span>
                    )}
                  </div>
                  <p className="text-[11px] text-[#E8E6E1]/60 font-mono-num" dir="ltr">
                    IP: {s.ipAddress || '—'} · Last seen: {s.lastSeenAt.slice(0, 19).replace('T', ' ')} UTC
                  </p>
                </div>
                {!s.isCurrent && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleRevokeSession(s.id)}
                    className="inline-flex items-center gap-1 rounded-lg border border-red-400/30 px-2.5 py-1.5 text-[11px] text-red-300 hover:bg-red-950/40 cursor-pointer"
                  >
                    <Trash2 className="h-3 w-3" />
                    <span>{isEn ? 'Revoke' : 'إنهاء'}</span>
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Re-enroll MFA + Regenerate Recovery Codes + Change Password */}
      <div className="grid gap-5 lg:grid-cols-3">
        {/* Re-enroll MFA */}
        <div className="rounded-xl border border-white/10 bg-[#161920] p-5 space-y-4">
          <h3 className="text-sm font-bold text-[#B89A62] flex items-center gap-2">
            <ShieldCheck className="h-4 w-4" />
            <span>{isEn ? 'Re-enroll Authenticator (MFA)' : 'إعادة تسجيل تطبيق المصادقة'}</span>
          </h3>

          {!enrollment ? (
            <form onSubmit={handleStartReenroll} className="space-y-3">
              <p className="text-[11px] text-[#E8E6E1]/70 leading-relaxed">
                {isEn
                  ? 'Your current factor stays active until you scan the new QR code and verify a 6-digit code.'
                  : 'يبقى تطبيق المصادقة الحالي فعالاً ولن يُستبدل حتى تمسح رمز QR الجديد وتتحقق من الرمز المكون من 6 أرقام.'}
              </p>
              <input
                type="password"
                required
                dir="ltr"
                placeholder={isEn ? 'Current password' : 'كلمة المرور الحالية'}
                value={reenrollPassword}
                onChange={(e) => setReenrollPassword(e.target.value)}
                className="w-full rounded-lg border border-white/15 bg-[#0E1015] px-3 py-2 text-xs text-white min-h-[40px]"
              />
              {data?.mfa.enabled && data.mfa.encryptionHealth !== 'missing_or_corrupt' && (
                <input
                  type="text"
                  inputMode="numeric"
                  required
                  dir="ltr"
                  placeholder={isEn ? 'Current 6-digit TOTP code' : 'الرمز الحالي من التطبيق (6 أرقام)'}
                  value={reenrollCurrentTotp}
                  onChange={(e) => setReenrollCurrentTotp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  className="w-full rounded-lg border border-white/15 bg-[#0E1015] px-3 py-2 text-xs font-mono-num tracking-widest text-white min-h-[40px]"
                />
              )}
              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-lg bg-[#B89A62] py-2.5 text-xs font-bold text-[#111318] min-h-[42px] cursor-pointer"
              >
                {isEn ? 'Generate New QR Code' : 'توليد رمز QR جديد'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleConfirmReenroll} className="space-y-3">
              <div className="flex justify-center rounded-xl bg-white p-3">
                <img src={enrollment.qrCodeDataUrl} alt="MFA QR Code" className="h-44 w-44 object-contain" />
              </div>
              <p className="text-[11px] text-[#E8E6E1]/75 text-center">
                {isEn ? 'Scan with Google Authenticator / Authy, then enter the 6-digit code:' : 'امسح الرمز عبر تطبيق المصادقة ثم أدخل الرمز الجديد للتفعيل:'}
              </p>
              <input
                type="text"
                inputMode="numeric"
                required
                dir="ltr"
                placeholder="000000"
                value={confirmTotp}
                onChange={(e) => setConfirmTotp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                className="w-full rounded-lg border border-[#B89A62]/60 bg-[#0E1015] px-3 py-2.5 text-center font-mono-num text-lg tracking-[0.35em] text-white"
              />
              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={busy || confirmTotp.length !== 6}
                  className="flex-1 rounded-lg bg-[#B89A62] py-2.5 text-xs font-bold text-[#111318] disabled:opacity-40 cursor-pointer"
                >
                  {isEn ? 'Verify & Activate' : 'تحقق واعتماد'}
                </button>
                <button
                  type="button"
                  onClick={() => setEnrollment(null)}
                  className="rounded-lg border border-white/15 px-3 py-2 text-xs text-[#E8E6E1] cursor-pointer"
                >
                  {isEn ? 'Cancel' : 'إلغاء'}
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Regenerate Recovery Codes */}
        <div className="rounded-xl border border-white/10 bg-[#161920] p-5 space-y-4">
          <h3 className="text-sm font-bold text-[#B89A62] flex items-center gap-2">
            <KeyRound className="h-4 w-4" />
            <span>{isEn ? 'Manage Recovery Codes' : 'إدارة رموز الاسترداد'}</span>
          </h3>
          <form onSubmit={handleRegenerateCodes} className="space-y-3">
            <p className="text-[11px] text-[#E8E6E1]/70 leading-relaxed">
              {isEn
                ? 'Generating a new batch immediately invalidates all previously unused recovery codes.'
                : 'توليد دفعة جديدة يُلغي فوراً جميع رموز الاسترداد السابقة غير المستخدمة.'}
            </p>
            <input
              type="password"
              required
              dir="ltr"
              placeholder={isEn ? 'Current password' : 'كلمة المرور الحالية'}
              value={regenPassword}
              onChange={(e) => setRegenPassword(e.target.value)}
              className="w-full rounded-lg border border-white/15 bg-[#0E1015] px-3 py-2 text-xs text-white min-h-[40px]"
            />
            <input
              type="text"
              inputMode="numeric"
              required
              dir="ltr"
              placeholder={isEn ? 'Current 6-digit TOTP code' : 'رمز المصادقة الحالي (6 أرقام)'}
              value={regenTotp}
              onChange={(e) => setRegenTotp(e.target.value.replace(/\D/g, '').slice(0, 6))}
              className="w-full rounded-lg border border-white/15 bg-[#0E1015] px-3 py-2 text-xs font-mono-num tracking-widest text-white min-h-[40px]"
            />
            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-lg border border-[#B89A62] py-2.5 text-xs font-bold text-[#B89A62] hover:bg-[#B89A62]/10 min-h-[42px] cursor-pointer"
            >
              {isEn ? 'Regenerate 10 Recovery Codes' : 'إصدار 10 رموز استرداد جديدة'}
            </button>
          </form>
        </div>

        {/* Change Password */}
        <div className="rounded-xl border border-white/10 bg-[#161920] p-5 space-y-4">
          <h3 className="text-sm font-bold text-[#B89A62] flex items-center gap-2">
            <Lock className="h-4 w-4" />
            <span>{isEn ? 'Change Password' : 'تغيير كلمة المرور'}</span>
          </h3>
          <form onSubmit={handleChangePassword} className="space-y-3">
            <input
              type="password"
              required
              dir="ltr"
              placeholder={isEn ? 'Current password' : 'كلمة المرور الحالية'}
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full rounded-lg border border-white/15 bg-[#0E1015] px-3 py-2 text-xs text-white min-h-[40px]"
            />
            <input
              type="password"
              required
              dir="ltr"
              placeholder={isEn ? 'New strong password (10+ chars)' : 'كلمة مرور جديدة قوية (10+ أحرف)'}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full rounded-lg border border-white/15 bg-[#0E1015] px-3 py-2 text-xs text-white min-h-[40px]"
            />
            <input
              type="password"
              required
              dir="ltr"
              placeholder={isEn ? 'Confirm new password' : 'تأكيد كلمة المرور الجديدة'}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full rounded-lg border border-white/15 bg-[#0E1015] px-3 py-2 text-xs text-white min-h-[40px]"
            />
            <input
              type="text"
              inputMode="numeric"
              dir="ltr"
              placeholder={isEn ? '6-digit TOTP (recommended)' : 'رمز المصادقة (موصى به)'}
              value={pwTotp}
              onChange={(e) => setPwTotp(e.target.value.replace(/\D/g, '').slice(0, 6))}
              className="w-full rounded-lg border border-white/15 bg-[#0E1015] px-3 py-2 text-xs font-mono-num tracking-widest text-white min-h-[40px]"
            />
            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-lg bg-[#B89A62] py-2.5 text-xs font-bold text-[#111318] min-h-[42px] cursor-pointer"
            >
              {isEn ? 'Update Password' : 'تحديث كلمة المرور'}
            </button>
          </form>
        </div>
      </div>

      {/* Login History & MFA Failures */}
      {data && (
        <div className="grid gap-5 lg:grid-cols-2">
          <div className="rounded-xl border border-white/10 bg-[#161920] p-5 space-y-3">
            <h3 className="text-sm font-bold text-[#F7F5F0]">
              {isEn ? 'Recent Authentication Activity' : 'سجل محاولات تسجيل الدخول والعمليات الأمنية'}
            </h3>
            <div className="space-y-2 max-h-72 overflow-y-auto">
              {data.recentLoginEvents.length === 0 ? (
                <p className="text-xs text-[#E8E6E1]/60">{isEn ? 'No events recorded yet.' : 'لا توجد سجلات حتى الآن.'}</p>
              ) : (
                data.recentLoginEvents.map((ev) => (
                  <div key={ev.id} className="rounded-lg border border-white/10 bg-[#0E1015] px-3 py-2 flex items-center justify-between gap-2 text-[11px]">
                    <div className="flex items-center gap-2">
                      <span className={ev.outcome === 'success' ? 'text-emerald-400 font-semibold' : 'text-red-400 font-semibold'}>
                        {ev.outcome}
                      </span>
                      <span className="font-mono-num text-[#B89A62]">{ev.action}</span>
                    </div>
                    <span className="font-mono-num text-[#E8E6E1]/60" dir="ltr">
                      {ev.createdAt.slice(0, 19).replace('T', ' ')}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="rounded-xl border border-white/10 bg-[#161920] p-5 space-y-3">
            <h3 className="text-sm font-bold text-red-300 flex items-center gap-2">
              <ShieldAlert className="h-4 w-4" />
              <span>{isEn ? 'Failed MFA & Recovery Attempts' : 'سجل محاولات MFA والاستعادة الفاشلة'}</span>
            </h3>
            <div className="space-y-2 max-h-72 overflow-y-auto">
              {data.recentMfaFailures.length === 0 ? (
                <p className="text-xs text-emerald-300/80">{isEn ? 'No failed MFA attempts recorded.' : 'لا توجد محاولات MFA فاشلة مسجلة.'}</p>
              ) : (
                data.recentMfaFailures.map((ev) => (
                  <div key={ev.id} className="rounded-lg border border-red-500/20 bg-red-950/20 px-3 py-2 flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-mono-num text-red-300">{ev.action}</span>
                    <span className="font-mono-num text-[#E8E6E1]/60" dir="ltr">
                      {ev.ipAddress || '—'} · {ev.createdAt.slice(0, 19).replace('T', ' ')}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
