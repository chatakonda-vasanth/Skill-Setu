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
import { CustomerJourney } from '../src/components/CustomerJourney';
import type { CustomerScreen } from '../src/components/CustomerJourney';
import { Onboarding } from '../src/components/Onboarding';
import type { Language, ServiceJob } from '../src/lib/domain';
import type { BackendResult } from '../src/lib/backend';
import '../src/styles.css';

const params = new URLSearchParams(window.location.search);
const rawScreen = params.get('screen') ?? 'home';
const language = (params.get('language') ?? 'EN') as Language;
const isDark = params.get('theme') === 'dark';
const screen = (rawScreen.startsWith('location-') ? 'location' : rawScreen) as CustomerScreen | 'welcome' | 'role' | 'phone' | 'otp';
const locationState = rawScreen === 'location-ready' ? 'ready' : rawScreen.startsWith('location-') ? rawScreen.slice('location-'.length) : 'idle';

function Harness() {
  const noop = () => undefined;
  const onRequestOtp = async () => ({ data: { message: 'Provider accepted the code request.' }, error: null }) as BackendResult<{ message: string }>;
  const onVerifyOtp = async () => ({ data: {}, error: null }) as BackendResult<unknown>;
  const requestedPhotos = Number(params.get('photos') ?? 0);
  const sampleBanner = language === 'TE' ? 'నమూనా ప్రివ్యూ — అభ్యర్థన సేవ్ కాలేదు; SMS పంపలేదు.' : language === 'HI' ? 'नमूना प्रीव्यू — अनुरोध सेव नहीं हुआ; SMS नहीं भेजा गया।' : 'Sample preview state — no request was saved and no SMS was sent.';
  const samplePhoto = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="120" height="90"><rect width="100%" height="100%" fill="#b7d8d2"/><circle cx="60" cy="45" r="20" fill="#0f766e"/></svg>');
  const job: ServiceJob = {
    id: 'sample-preview-only', createdAt: '2026-01-01T00:00:00.000Z', trade: 'Plumbing', issue: '', urgency: 'Normal', language: 'English', status: 'draft', safetyFlag: false, safetyReasons: [], locality: '', inputSource: 'manual', classificationSource: 'manual',
  };
  document.documentElement.lang = language === 'TE' ? 'te-IN' : language === 'HI' ? 'hi-IN' : 'en';
  if (screen === 'welcome' || screen === 'role') return <div><p className="harness-sample-notice">{sampleBanner}</p><Onboarding step={screen} language={language} isDark={isDark} onLanguageChange={noop} onThemeToggle={noop} onContinue={noop} onChooseRole={noop} /></div>;
  if (screen === 'phone' || screen === 'otp') return <div><p className="harness-sample-notice">{sampleBanner}</p><AuthGate configured language={language} isDark={isDark} onLanguageChange={noop} onThemeToggle={noop} onRequestOtp={onRequestOtp} onVerifyOtp={onVerifyOtp} resendDelaySeconds={30} /></div>;
  const journeyScreen = screen as CustomerScreen;
  return <div className={`app ${isDark ? 'dark' : ''}`}>
    <main className="main-content"><div className="content-wrap">
      <p className="harness-sample-notice">{language === 'TE' ? 'నమూనా ప్రివ్యూ — అభ్యర్థన సేవ్ కాలేదు.' : language === 'HI' ? 'नमूना प्रीव्यू — अनुरोध सेव नहीं हुआ।' : 'Sample preview state — no request was saved.'}</p>
      <CustomerJourney
        screen={journeyScreen} language={language} isDark={isDark} job={job} savedJobs={[]} localMode busy={false}
        isRecording={false} voiceState="idle" description="" category="Plumbing" photoError="" photoPreviews={Array.from({ length: journeyScreen === 'create' ? Math.min(3, requestedPhotos) : 0 }, () => samplePhoto)} photoBusy={false} photoClassification={null} needsClarification={false}
        locationState={locationState as 'idle' | 'requesting' | 'ready' | 'denied' | 'timeout' | 'unavailable' | 'invalid' | 'invalid-manual' | 'unsupported'} privateLocationReady={locationState === 'ready'}
        latitude="" longitude="" preferredTime="" errorMessage={journeyScreen === 'error' ? (language === 'TE' ? 'నమూనా — అభ్యర్థన సేవ్ కాలేదు.' : language === 'HI' ? 'नमूना — अनुरोध सेव नहीं हुआ।' : 'Sample preview state. No request was saved.') : ''}
        onNavigate={noop} onDescriptionChange={noop} onCategoryChange={noop} onUrgencyChange={noop} onPreferredTimeChange={noop} onStartVoice={noop} onPhotosSelected={noop} onRemovePhoto={noop} onContinueToReview={noop} onConfirmReview={noop} onEditManually={noop} onUseCurrentLocation={noop} onLatitudeChange={noop} onLongitudeChange={noop} onUseManualLocation={noop} onSubmit={noop} onRetry={noop}
      />
    </div></main>
  </div>;
}

createRoot(document.getElementById('root')!).render(<Harness />);
