import { useEffect } from 'react';
import { BrowserRouter, useLocation } from 'react-router-dom';
import { Check } from 'lucide-react';
import { AppRoutes } from './routes/AppRoutes';
import { useMemories } from './hooks/useMemories';
import { LanguageProvider } from './i18n/LanguageContext';
import './App.css';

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
  );
}

export default App;
