import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { LANGUAGES, TRANSLATIONS } from './translations';

const LANG_STORAGE_KEY = 'yaadon_ka_safar_lang_v1';

function getNestedValue(obj, path) {
  return path.split('.').reduce((acc, part) => (acc && acc[part] !== undefined ? acc[part] : undefined), obj);
}

export function profileLanguageToCode(profileValue) {
  const normalized = String(profileValue || '').trim().toLowerCase();
  if (!normalized || normalized === 'english' || normalized === 'english & hindi' || normalized === 'hindi & english') {
    return 'en';
  }
  const byCode = LANGUAGES.find((item) => item.code.toLowerCase() === normalized);
  if (byCode) return byCode.code;
  const byProfile = LANGUAGES.find((item) => item.profileValue.toLowerCase() === normalized);
  if (byProfile) return byProfile.code;
  const byLabel = LANGUAGES.find((item) => item.label.toLowerCase() === normalized);
  if (byLabel) return byLabel.code;
  return 'en';
}

export function codeToProfileLanguage(code) {
  const found = LANGUAGES.find((item) => item.code === code);
  return found ? found.profileValue : 'English';
}

function isSupportedCode(code) {
  return LANGUAGES.some((item) => item.code === code);
}

function readStoredLang() {
  try {
    const raw = window.localStorage.getItem(LANG_STORAGE_KEY);
    if (raw && isSupportedCode(raw)) return raw;
  } catch {
    // Ignore storage access errors.
  }
  return '';
}

const LanguageContext = createContext(null);

export function LanguageProvider({ children, userLanguage }) {
  const [lang, setLangState] = useState(() => {
    const stored = readStoredLang();
    if (stored) return stored;
    if (userLanguage) return profileLanguageToCode(userLanguage);
    return 'en';
  });

  const lastUserLanguageRef = useRef(userLanguage);

  const persistLang = useCallback((nextCode) => {
    const safeCode = isSupportedCode(nextCode) ? nextCode : 'en';
    setLangState(safeCode);
    try {
      window.localStorage.setItem(LANG_STORAGE_KEY, safeCode);
    } catch {
      // Ignore storage access errors.
    }
    return safeCode;
  }, []);

  // Sync automatically whenever the user profile language changes (login, account switch, or Settings save).
  useEffect(() => {
    if (userLanguage === lastUserLanguageRef.current) return;
    lastUserLanguageRef.current = userLanguage;
    if (userLanguage) {
      persistLang(profileLanguageToCode(userLanguage));
    }
  }, [userLanguage, persistLang]);

  const setLang = useCallback((nextCode) => persistLang(nextCode), [persistLang]);

  const setLangFromProfile = useCallback(
    (profileValue) => persistLang(profileLanguageToCode(profileValue)),
    [persistLang]
  );

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const currentLanguage = useMemo(
    () => LANGUAGES.find((item) => item.code === lang) || LANGUAGES[0],
    [lang]
  );

  const t = useCallback(
    (key, vars) => {
      const pack = TRANSLATIONS[lang] || TRANSLATIONS.en;
      const template = getNestedValue(pack, key) ?? getNestedValue(TRANSLATIONS.en, key) ?? key;
      if (!vars || typeof template !== 'string') return template;
      return template.replace(/\{(\w+)\}/g, (_, token) =>
        vars[token] !== undefined && vars[token] !== null ? String(vars[token]) : `{${token}}`
      );
    },
    [lang]
  );

  const value = useMemo(
    () => ({
      lang,
      setLang,
      setLangFromProfile,
      languages: LANGUAGES,
      currentLanguage,
      profileLanguageToCode,
      codeToProfileLanguage,
      t,
    }),
    [lang, setLang, setLangFromProfile, currentLanguage, t]
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return ctx;
}
