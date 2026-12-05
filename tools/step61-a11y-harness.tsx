import { useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/noto-sans/latin-400.css';
import '@fontsource/noto-sans/latin-600.css';
import '@fontsource/noto-sans/latin-700.css';
import '@fontsource/noto-sans-telugu/telugu-400.css';
import '@fontsource/noto-sans-telugu/telugu-600.css';
import '@fontsource/noto-sans-telugu/telugu-700.css';
import '@fontsource/noto-sans-devanagari/devanagari-400.css';
import '@fontsource/noto-sans-devanagari/devanagari-600.css';
import '@fontsource/noto-sans-devanagari/devanagari-700.css';
import { AuthGate } from '../src/components/AuthGate';
import { Onboarding } from '../src/components/Onboarding';
import type { Language } from '../src/lib/domain';
import type { BackendResult } from '../src/lib/backend';
import '../src/styles.css';

const params = new URLSearchParams(window.location.search);
const screen = params.get('screen') ?? 'welcome';
const language = (params.get('language') ?? 'EN') as Language;
const isDark = params.get('theme') === 'dark';

function Harness() {
  const noop = () => undefined;
  const onRequestOtp = async () => ({ data: { message: 'Provider accepted the code request.' }, error: null }) as BackendResult<{ message: string }>;
  const onVerifyOtp = async () => ({ data: {}, error: null }) as BackendResult<unknown>;
  useEffect(() => {
    document.documentElement.lang = language === 'TE' ? 'te-IN' : language === 'HI' ? 'hi-IN' : 'en';
  }, []);
  if (screen === 'welcome' || screen === 'role') {
    return <Onboarding step={screen} language={language} isDark={isDark} onLanguageChange={noop} onThemeToggle={noop} onContinue={noop} onChooseRole={noop} />;
  }
  return <AuthGate configured language={language} isDark={isDark} onLanguageChange={noop} onThemeToggle={noop} onRequestOtp={onRequestOtp} onVerifyOtp={onVerifyOtp} resendDelaySeconds={30} />;
}

createRoot(document.getElementById('root')!).render(<Harness />);
