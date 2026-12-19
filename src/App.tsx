/**
 * AIGAMERIA — the coach page.
 *
 * The whole page is the coach flow: Navigation opens the request screen,
 * the visitor writes what they want to learn at the top of the page and
 * confirms, the page locks, the AI receives the request, and the generated
 * academy UI is built inside the same page in the language they wrote in.
 */
import CoachAcademy from './modules/coach-academy/CoachAcademy';

export default function App() {
  return <CoachAcademy />;
}

