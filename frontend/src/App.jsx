import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, useLocation } from 'react-router-dom';
import { Check } from 'lucide-react';
import { useMemories } from './hooks/useMemories';
import './App.css';

const AppRoutes = lazy(() =>
  import('./routes/AppRoutes').then(({ AppRoutes: Routes }) => ({ default: Routes }))
);
const LanguageProvider = lazy(() =>
  import('./i18n/LanguageContext').then(({ LanguageProvider: Provider }) => ({
    default: Provider,
  }))
);

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [pathname]);
  return null;
}

export function App() {
  const store = useMemories();

  return (
    <Suspense
      fallback={
        <div
          className="flex min-h-screen items-center justify-center text-espresso"
          role="status"
        >
          Loading...
        </div>
      }
    >
      <LanguageProvider userLanguage={store.user?.language}>
        <BrowserRouter>
          <ScrollToTop />
          <AppRoutes store={store} />

          {store.toast && (
            <div
              role="status"
              aria-live="polite"
              className="fixed bottom-5 right-5 z-50 flex items-center gap-2.5 px-4 py-2.5 rounded-xl bg-espresso text-warm-white text-sm shadow-lg"
            >
              <Check className="w-4 h-4 text-[#F2B58F] shrink-0" />
              <span>{store.toast}</span>
            </div>
          )}
        </BrowserRouter>
      </LanguageProvider>
    </Suspense>
  );
}

export default App;
