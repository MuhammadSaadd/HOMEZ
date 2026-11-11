'use client';

import { useEffect, useState } from 'react';
import { Smartphone } from 'lucide-react';

type InstallPrompt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> };

/**
 * "Install Admin App": uses the browser's own install prompt where it exists (Chrome/Edge on Android and desktop).
 * iPhone/iPad have no install prompt, so Safari's Share → Add to Home Screen steps are shown instead.
 * Sign-in stays the normal secure session cookie; nothing is cached offline.
 */
export default function InstallAdminApp({ ar }: { ar: boolean }) {
  const tx = (en: string, a: string) => (ar ? a : en);
  const [prompt, setPrompt] = useState<InstallPrompt | null>(null);
  const [installed, setInstalled] = useState(false);
  const [ios, setIos] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const standalone = window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
    setInstalled(standalone);
    const ua = navigator.userAgent;
    setIos(/iPhone|iPad|iPod/.test(ua) || (ua.includes('Macintosh') && navigator.maxTouchPoints > 1));
    const onPrompt = (e: Event) => { e.preventDefault(); setPrompt(e as InstallPrompt); };
    const onInstalled = () => { setInstalled(true); setPrompt(null); };
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => { window.removeEventListener('beforeinstallprompt', onPrompt); window.removeEventListener('appinstalled', onInstalled); };
  }, []);

  if (installed) {
    return <p className="flex items-center gap-2 px-3 py-2 text-xs font-semibold text-gray-500"><Smartphone size={14} aria-hidden /> {tx('Admin app installed', 'تطبيق الإدارة متثبت')}</p>;
  }

  async function install() {
    if (prompt) {
      await prompt.prompt();
      const choice = await prompt.userChoice;
      if (choice.outcome === 'accepted') setInstalled(true);
      setPrompt(null);
      return;
    }
    setOpen((v) => !v);
  }

  return (
    <div>
      <button type="button" onClick={() => void install()} aria-expanded={prompt ? undefined : open}
        className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-start text-sm font-bold text-gray-400 hover:bg-white/10 hover:text-white">
        <Smartphone size={16} aria-hidden /> {tx('Install Admin App', 'تثبيت تطبيق الإدارة')}
      </button>
      {open && !prompt ? (
        <div className="mx-3 mt-1 rounded-lg bg-white/5 p-3 text-xs leading-relaxed text-gray-300">
          {ios ? (
            <ol className="list-decimal space-y-1 ps-4">
              <li>{tx('Open this page in Safari.', 'افتح الصفحة دي في Safari.')}</li>
              <li>{tx('Tap the Share button.', 'دوس على زر المشاركة (Share).')}</li>
              <li>{tx('Choose "Add to Home Screen", then "Add".', 'اختار "إضافة إلى الشاشة الرئيسية" وبعدين "إضافة".')}</li>
            </ol>
          ) : (
            <p>{tx('Open the browser menu (⋮) and choose "Install app" or "Add to Home screen". On Android use Chrome.', 'افتح قائمة المتصفح (⋮) واختار "تثبيت التطبيق" أو "إضافة إلى الشاشة الرئيسية". على أندرويد استخدم Chrome.')}</p>
          )}
          <p className="mt-2 text-gray-400">{tx('You sign in as usual; nothing private is stored offline.', 'هتسجّل دخول عادي؛ مفيش بيانات خاصة بتتخزن أوفلاين.')}</p>
        </div>
      ) : null}
    </div>
  );
}
