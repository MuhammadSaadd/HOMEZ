import HomexLogo from '@/components/brand/HomexLogo';
import { BRAND_TAGLINE } from '@/lib/brand';

/**
 * One-time brand reveal per browser tab session. Server-rendered markup stays hidden unless the inline script
 * (which runs before first paint) adds `hx-intro` to <html>: first visit in this tab session, motion allowed,
 * not an automated browser or crawler. CSS fades it out after ~0.8 s; clicking or pressing a key skips it.
 * No network requests, no layout shift (fixed overlay), page content renders underneath as normal.
 */
const SCRIPT = `(function(){try{var d=document.documentElement,n=navigator;
if(sessionStorage.getItem('hx_intro'))return;sessionStorage.setItem('hx_intro','1');
if(n.webdriver||/bot|crawl|spider|lighthouse|headless|preview/i.test(n.userAgent))return;
if(window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches)return;
d.classList.add('hx-intro');var done=function(){d.classList.remove('hx-intro');removeEventListener('keydown',done);};
setTimeout(done,900);addEventListener('keydown',done);
document.addEventListener('click',function(e){if(e.target&&e.target.closest&&e.target.closest('#hx-intro'))done();},true);
}catch(e){}})();`;

export default function IntroSplash({ enabled }: { enabled: boolean }) {
  if (!enabled) return null;
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: SCRIPT }} />
      <div id="hx-intro" aria-hidden="true">
        <div className="hx-intro-mark">
          <HomexLogo tone="light" className="text-5xl md:text-6xl" />
          <p className="mt-3 text-center text-sm font-medium tracking-wide text-white/70">{BRAND_TAGLINE.en}</p>
        </div>
      </div>
    </>
  );
}
