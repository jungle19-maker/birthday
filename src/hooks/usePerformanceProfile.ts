import { useEffect, useState } from 'react';

function detectLowPowerDevice(): boolean {
  if (typeof window === 'undefined') return false;
  const mobile = window.innerWidth < 768;
  const lowCores =
    typeof navigator.hardwareConcurrency === 'number' && navigator.hardwareConcurrency <= 4;
  const lowMemory =
    typeof (navigator as { deviceMemory?: number }).deviceMemory === 'number' &&
    ((navigator as { deviceMemory?: number }).deviceMemory as number) <= 4;
  const saveData = Boolean(
    (navigator as { connection?: { saveData?: boolean } }).connection?.saveData
  );
  return mobile || lowCores || lowMemory || saveData;
}

export function usePerformanceProfile() {
  const [isVisible, setIsVisible] = useState(() =>
    typeof document === 'undefined' ? true : document.visibilityState === 'visible'
  );
  const [isLowPower, setIsLowPower] = useState<boolean>(detectLowPowerDevice);

  useEffect(() => {
    const onVis = () => setIsVisible(document.visibilityState === 'visible');
    const onResize = () => setIsLowPower(detectLowPowerDevice());
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('resize', onResize, { passive: true });
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('resize', onResize);
    };
  }, []);

  return { isVisible, isLowPower };
}
