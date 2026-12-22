/**
 * AIGAMERIA — the coach page.
 *
 * The whole page is the coach flow: Navigation opens the request screen,
 * the visitor writes what they want to learn at the top of the page and
 * confirms, the page locks, the AI receives the request, and the generated
 * academy UI is built inside the same page in the language they wrote in.
 *
 * With `?vision=1` (or `#vision`) the app opens the Vision Lab, where the
 * visual game understanding reads frames and shows the evidence.
 */
import { useEffect, useState } from 'react';
import CoachAcademy from './modules/coach-academy/CoachAcademy';
import VisionLab from './modules/game-coach/VisionLab';

function wantsVisionLab(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const search = new URLSearchParams(window.location.search);
    return search.get('vision') === '1' || window.location.hash === '#vision';
  } catch {
    return false;
  }
}

export default function App() {
  const [vision, setVision] = useState<boolean>(wantsVisionLab);
  useEffect(() => {
    const update = () => setVision(wantsVisionLab());
    window.addEventListener('hashchange', update);
    window.addEventListener('popstate', update);
    return () => {
      window.removeEventListener('hashchange', update);
      window.removeEventListener('popstate', update);
    };
  }, []);
  return vision ? <VisionLab /> : <CoachAcademy />;
}
