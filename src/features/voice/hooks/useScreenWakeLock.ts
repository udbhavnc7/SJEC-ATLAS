import { useEffect, useState } from 'react';

interface WakeLockSentinelLike {
  release(): Promise<void>;
  addEventListener(type: 'release', listener: () => void): void;
}

type WakeLockNavigator = { wakeLock?: { request(type: 'screen'): Promise<WakeLockSentinelLike> } };

export function useScreenWakeLock(enabled: boolean) {
  const [supported, setSupported] = useState(false);
  const [active, setActive] = useState(false);

  useEffect(() => {
    const wakeLock = (navigator as unknown as WakeLockNavigator).wakeLock;
    setSupported(Boolean(wakeLock));
    if (!enabled || !wakeLock) {
      setActive(false);
      return;
    }

    let cancelled = false;
    let sentinel: WakeLockSentinelLike | null = null;
    const acquire = async () => {
      if (cancelled || sentinel || document.visibilityState !== 'visible') return;
      try {
        const lock = await wakeLock.request('screen');
        if (cancelled || document.visibilityState !== 'visible') {
          await lock.release();
          return;
        }
        sentinel = lock;
        setActive(true);
        lock.addEventListener('release', () => {
          sentinel = null;
          setActive(false);
          if (!cancelled && document.visibilityState === 'visible') void acquire();
        });
      } catch {
        setActive(false);
      }
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') void acquire();
      else setActive(false);
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    void acquire();

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (sentinel) void sentinel.release().catch(() => undefined);
      sentinel = null;
    };
  }, [enabled]);

  return { supported, active };
}
