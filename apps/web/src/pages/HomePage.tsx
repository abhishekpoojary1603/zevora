import { useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import { SplashScreen } from '../components/splash/SplashScreen';
import CollectionsPage from './CollectionsPage';

const SPLASH_KEY = 'zevora_splash_seen';

export default function HomePage() {
  const [showSplash, setShowSplash] = useState(() => {
    try {
      return window.sessionStorage.getItem(SPLASH_KEY) !== '1';
    } catch {
      return true;
    }
  });

  const handleSplashDone = () => {
    try {
      window.sessionStorage.setItem(SPLASH_KEY, '1');
    } catch {
      // ignore sessionStorage restrictions
    }
    setShowSplash(false);
  };

  return (
    <>
      <AnimatePresence>
        {showSplash && <SplashScreen key="zevora-splash" onComplete={handleSplashDone} />}
      </AnimatePresence>
      <CollectionsPage />
    </>
  );
}
