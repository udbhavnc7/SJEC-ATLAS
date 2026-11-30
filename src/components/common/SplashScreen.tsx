import { useEffect, useState } from 'react';
import { ArrowRight, Compass, MapPin } from 'lucide-react';
import { cn } from '@/lib/utils';
import { MessageText } from '@/ui-v2/i18n';

const SPLASH_SESSION_KEY = 'atlas-splash-seen';

function shouldShowSplashInitially(): boolean {
  if (typeof window === 'undefined') return false;
  if (import.meta.env.MODE === 'test') return false;
  try {
    return window.sessionStorage.getItem(SPLASH_SESSION_KEY) !== '1';
  } catch {
    return false;
  }
}

export interface SplashScreenProps {
  forceOpen?: boolean;
  onClose?: () => void;
}

export function SplashScreen({ forceOpen = false, onClose }: SplashScreenProps) {
  const [visible, setVisible] = useState<boolean>(() => forceOpen || shouldShowSplashInitially());
  const [phase, setPhase] = useState<'entering' | 'idle' | 'exiting'>('entering');

  useEffect(() => {
    if (forceOpen) {
      setPhase('entering');
      setVisible(true);
    }
  }, [forceOpen]);

  // Entrance delay
  useEffect(() => {
    if (!visible || phase !== 'entering') return;
    const t = window.setTimeout(() => setPhase('idle'), 80);
    return () => window.clearTimeout(t);
  }, [visible, phase]);

  const dismiss = () => {
    try {
      window.sessionStorage.setItem(SPLASH_SESSION_KEY, '1');
    } catch {
      /* noop */
    }
    setPhase('exiting');
    window.setTimeout(() => {
      setVisible(false);
      onClose?.();
    }, 350);
  };

  useEffect(() => {
    if (!visible || forceOpen || phase !== 'idle') return;
    const timer = window.setTimeout(dismiss, 3200);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, forceOpen, phase]);

  useEffect(() => {
    if (!visible) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter') dismiss();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  if (!visible) return null;

  const entered = phase === 'idle' || phase === 'exiting';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="SJEC ATLAS Welcome Screen"
      onClick={dismiss}
      className={cn(
        'fixed inset-0 z-50 flex flex-col items-center justify-center px-6 cursor-pointer select-none',
        'transition-all duration-300',
        phase === 'exiting' ? 'opacity-0 scale-105 pointer-events-none' : 'opacity-100 scale-100',
        'bg-canvas'
      )}
    >
      <div
        className={cn(
          'w-full max-w-md space-y-7 text-center transition-all duration-500',
          entered ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'
        )}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Stylized SJEC Vamanjoor Architectural Skyline */}
        <div className="mx-auto w-full max-w-[340px] rounded-2xl border border-subtle bg-surface p-5 shadow-md">
          <svg
            viewBox="0 0 320 130"
            className="w-full h-auto"
            role="img"
            aria-label="Illustration of Saint Pio Chapel spire, Academic Block I gables, Academic Block III, and campus palms at SJEC Vamanjoor"
          >
            <defs>
              <linearGradient id="sjecSky" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#E6F0EC" />
                <stop offset="100%" stopColor="#FAF5EB" />
              </linearGradient>
            </defs>
            <rect x="0" y="0" width="320" height="106" rx="10" fill="url(#sjecSky)" />
            <circle cx="264" cy="28" r="14" fill="#FCD34D" opacity="0.7" />

            <path d="M 0 106 Q 68 78 148 92 T 320 86 L 320 106 Z" fill="#C7DEC1" />

            <rect x="24" y="64" width="66" height="42" fill="#E8DFD1" stroke="#A89F91" strokeWidth="1" />
            <polygon points="19,64 57,46 95,64" fill="#9E331E" />
            <rect x="33" y="72" width="12" height="10" rx="1.5" fill="#475569" opacity="0.65" />
            <rect x="52" y="72" width="12" height="10" rx="1.5" fill="#475569" opacity="0.65" />
            <rect x="71" y="72" width="12" height="10" rx="1.5" fill="#475569" opacity="0.65" />

            <rect x="122" y="44" width="24" height="62" fill="#F5F0E6" stroke="#A89F91" strokeWidth="1" />
            <polygon points="122,44 134,20 146,44" fill="#9E331E" />
            <line x1="134" y1="8" x2="134" y2="22" stroke="#9E331E" strokeWidth="2.2" />
            <line x1="129" y1="13" x2="139" y2="13" stroke="#9E331E" strokeWidth="2" />
            <path d="M 129 66 A 5 5 0 0 1 139 66 L 139 78 L 129 78 Z" fill="#78716C" opacity="0.55" />

            <rect x="174" y="38" width="90" height="68" fill="#EFEAE0" stroke="#A89F91" strokeWidth="1" />
            <rect x="172" y="34" width="94" height="5" fill="#1E293B" rx="1" />
            {[46, 58, 70, 82, 94].map((ry) => (
              <rect key={ry} x="182" y={ry} width="74" height="5" rx="1" fill="#334155" opacity="0.55" />
            ))}

            <g fill="#166534">
              <circle cx="104" cy="90" r="14" opacity="0.88" />
              <circle cx="160" cy="92" r="13" opacity="0.92" />
              <circle cx="282" cy="86" r="17" opacity="0.88" />
              <circle cx="298" cy="94" r="13" opacity="0.92" />
            </g>
            <path d="M 288 94 Q 290 66 294 46" stroke="#785A3C" strokeWidth="2.5" fill="none" />
            <path d="M 294 46 Q 278 42 272 52 M 294 46 Q 308 40 314 50 M 294 46 Q 292 32 280 34" stroke="#15803D" strokeWidth="2.2" fill="none" strokeLinecap="round" />

            <rect x="0" y="106" width="320" height="24" rx="4" fill="#E5EFE3" />
            <path d="M 0 118 Q 160 109 320 116 L 320 130 L 0 130 Z" fill="#D6CEC0" opacity="0.7" />
          </svg>
        </div>

        <div className="space-y-2.5">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-subtle bg-elevated/80 px-3.5 py-1.5 text-[11px] font-medium tracking-wide text-ink-secondary uppercase backdrop-blur-sm">
            <MapPin className="h-3 w-3 text-atlas-accent" />
            <MessageText source={"St Joseph Engineering College · Vamanjoor"} /></div>
          <h1 className="text-4xl font-extrabold tracking-tight text-ink-primary">
            <MessageText source={"SJEC ATLAS"} /></h1>
          <p className="text-sm text-ink-secondary leading-relaxed">
            <MessageText source={"Every corner of SJEC. One clear direction."} /></p>
        </div>

        <div className="flex items-center justify-center gap-3 text-xs text-ink-muted">
          <span className="tabular-nums rounded-lg bg-elevated/60 px-2.5 py-1"><MessageText source={"20 Buildings"} /></span>
          <span className="tabular-nums rounded-lg bg-elevated/60 px-2.5 py-1"><MessageText source={"70 Floors"} /></span>
          <span className="rounded-lg bg-elevated/60 px-2.5 py-1"><MessageText source={"Indoor &amp; Outdoor"} /></span>
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            dismiss();
          }}
          className="inline-flex items-center justify-center gap-2.5 rounded-2xl bg-atlas-accent px-8 min-h-[50px] text-sm font-semibold text-white shadow-lg hover:bg-atlas-accent-hover hover:shadow-xl active:scale-[0.98] transition-all duration-150"
        >
          <Compass className="h-4 w-4" />
          <MessageText source={"Enter Campus Map"} /><ArrowRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
