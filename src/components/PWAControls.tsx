import React, { useState } from 'react';
import { Download, Smartphone, WifiOff, X } from 'lucide-react';
import { usePWAInstall, useOnlineStatus } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC<{ variant?: 'dark' | 'light' }> = ({ variant = 'dark' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  const baseCls =
    variant === 'dark'
      ? 'border-[#B89A62]/40 text-[#F7F5F0] hover:bg-[#B89A62]/15'
      : 'border-[#111318]/20 text-[#111318] hover:bg-[#111318]/5';

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={`inline-flex items-center gap-2 rounded-lg border px-4 py-2.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 min-h-[44px] ${baseCls}`}
      >
        <Download className="h-4 w-4 text-[#B89A62]" />
        <span>تثبيت التطبيق</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`inline-flex items-center gap-2 rounded-lg border px-4 py-2.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 min-h-[44px] ${baseCls}`}
        >
          <Smartphone className="h-4 w-4 text-[#B89A62]" />
          <span>إضافة للشاشة الرئيسية</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
            <div className="w-full max-w-md rounded-2xl border border-[#B89A62]/30 bg-[#111318] p-6 text-[#F7F5F0] shadow-2xl">
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <h3 className="text-lg font-bold text-[#B89A62]">تثبيت منصة مطرقة القانون على iOS</h3>
                <button
                  type="button"
                  aria-label="إغلاق دليل التثبيت"
                  onClick={() => setShowIOSGuide(false)}
                  className="flex h-10 w-10 items-center justify-center rounded-lg hover:bg-white/10"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <ol className="mt-4 space-y-3 text-sm leading-relaxed text-[#E8E6E1]">
                <li>1. اضغط على زر المشاركة (Share) في شريط متصفح Safari بالأسفل.</li>
                <li>2. مرر للأسفل واختر <strong>إضافة إلى الصفحة الرئيسية (Add to Home Screen)</strong>.</li>
                <li>3. اضغط على <strong>إضافة (Add)</strong> لتشغيل المنصة كتطبيق مستقل.</li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-6 w-full rounded-lg bg-[#B89A62] py-3 text-sm font-bold text-[#111318]"
              >
                فهمت
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-20 md:bottom-6 left-4 z-50 flex items-center gap-2 rounded-lg border border-[#B89A62]/40 bg-[#111318] px-4 py-2.5 text-xs font-medium text-[#F7F5F0] shadow-xl"
    >
      <WifiOff className="h-4 w-4 text-[#B89A62]" />
      <span>وضع عدم الاتصال — البيانات الحساسة محمية ولا تُخزن محلياً</span>
    </div>
  );
};
