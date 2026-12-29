import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { usePerformanceProfile } from './hooks/usePerformanceProfile';
import { soundEngine } from './utils/soundEngine';

const CharacterAssetHarness = lazy(() => import('./scene/CharacterAssetHarness'));
const StorySceneTestHarness = lazy(() => import('./scene/story/StorySceneTestHarness'));
const HomeIntroPage = lazy(() => import('./pages/HomeIntroPage'));
const CelebrationStoryPage = lazy(() => import('./pages/CelebrationStoryPage'));

type AppRoute = 'intro' | 'celebration' | 'assets' | 'story-test';

function resolveRouteFromLocation(): AppRoute {
  if (typeof window === 'undefined') return 'intro';
  const params = new URLSearchParams(window.location.search);
  if (params.get('mode') === 'assets') return 'assets';
  if (params.get('mode') === 'story-test') return 'story-test';
  const path = window.location.pathname.replace(/\/+$/, '') || '/';
  if (path === '/celebration') return 'celebration';
  return 'intro';
}

export function App() {
  const [route, setRoute] = useState<AppRoute>(resolveRouteFromLocation);
  const [reducedMotion, setReducedMotion] = useState(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });
  const { isVisible: isPageVisible, isLowPower } = usePerformanceProfile();

  useEffect(() => {
    document.body.classList.toggle('reduce-motion', reducedMotion);
  }, [reducedMotion]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (evt: MediaQueryListEvent) => setReducedMotion(evt.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setRoute(resolveRouteFromLocation());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigateTo = useCallback((next: AppRoute) => {
    const targetPath = next === 'celebration' ? '/celebration' : '/';
    if (window.location.pathname !== targetPath) {
      window.history.pushState({}, '', targetPath);
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
    setRoute(next);
  }, []);

  if (route === 'assets') {
    return (
      <Suspense
        fallback={
          <div className="flex h-screen items-center justify-center bg-[#0d071b] text-amber-200">
            Loading 3D Asset &amp; Animation Harness...
          </div>
        }
      >
        <CharacterAssetHarness />
      </Suspense>
    );
  }

  if (route === 'story-test') {
    return (
      <Suspense
        fallback={
          <div className="flex h-screen items-center justify-center bg-[#090d26] text-amber-200">
            Loading Individual Scene Test Harness...
          </div>
        }
      >
        <StorySceneTestHarness />
      </Suspense>
    );
  }

  if (route === 'intro') {
    return (
      <Suspense
        fallback={
          <div className="flex h-[100dvh] items-center justify-center bg-[#120826] text-amber-200 font-baloo tracking-widest">
            3 JANUARY • LOADING MAGIC...
          </div>
        }
      >
        <HomeIntroPage
          onEnterCelebration={() => navigateTo('celebration')}
          reducedMotion={reducedMotion}
          isPageVisible={isPageVisible}
          isLowPower={isLowPower}
        />
      </Suspense>
    );
  }

  return (
    <Suspense
      fallback={
        <div className="flex h-[100dvh] items-center justify-center bg-[#090d26] text-amber-200 font-baloo tracking-widest">
          LOADING 3D BIRTHDAY STORY...
        </div>
      }
    >
      <CelebrationStoryPage
        reducedMotion={reducedMotion}
        isPageVisible={isPageVisible}
        isLowPower={isLowPower}
        onBackToIntro={() => {
          soundEngine.playSparkle(2);
          navigateTo('intro');
        }}
      />
    </Suspense>
  );
}

export default App;
