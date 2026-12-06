import { useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import type { Language } from '../lib/domain';

type Step = 'welcome' | 'role';
type RoleChoice = 'customer' | 'worker';

type OnboardingProps = {
  step: Step;
  language: Language;
  isDark: boolean;
  onLanguageChange: (language: Language) => void;
  onThemeToggle: () => void;
  onContinue: () => void;
  onChooseRole: (role: RoleChoice) => void;
};

const text = {
  EN: {
    language: 'Language', light: 'Switch to light theme', dark: 'Switch to dark theme',
    welcomeEyebrow: 'A helpful start', welcomeTitle: 'Welcome to Skill Setu',
    welcomeBody: 'Describe what you need, review the details, and choose how to continue.',
    getStarted: 'Get started', localNote: 'Sign-in is not available in local mode. This preview keeps data on this device.',
    roleEyebrow: 'Choose your role', roleTitle: 'How will you use Skill Setu?',
    roleBody: 'Choose the option that fits you.', customer: 'I need a service', customerDesc: 'I am looking for help with a repair or service.',
    worker: 'I provide a service', workerDesc: 'I offer repair or service work.', continue: 'Continue', back: 'Back',
  },
  TE: {
    language: 'భాష', light: 'లైట్ థీమ్‌కు మార్చండి', dark: 'డార్క్ థీమ్‌కు మార్చండి',
    welcomeEyebrow: 'స్వాగతం', welcomeTitle: 'స్కిల్ సేతుకు స్వాగతం',
    welcomeBody: 'మీ అవసరాన్ని వివరించండి, వివరాలను చూసి, ఎలా కొనసాగాలో ఎంచుకోండి.',
    getStarted: 'ప్రారంభించండి', localNote: 'లోకల్ మోడ్‌లో సైన్-ఇన్ అందుబాటులో లేదు. ఈ ప్రివ్యూ డేటాను ఈ పరికరంలోనే ఉంచుతుంది.',
    roleEyebrow: 'మీ పాత్రను ఎంచుకోండి', roleTitle: 'మీరు స్కిల్ సేతును ఎలా ఉపయోగిస్తారు?',
    roleBody: 'మీకు సరిపోయే ఎంపికను ఎంచుకోండి.', customer: 'నాకు సేవ కావాలి', customerDesc: 'మరమ్మత్తు లేదా సేవ కోసం సహాయం కావాలి.',
    worker: 'నేను సేవ అందిస్తాను', workerDesc: 'నేను మరమ్మత్తు లేదా సేవా పనులు చేస్తాను.', continue: 'కొనసాగించండి', back: 'వెనక్కి',
  },
  HI: {
    language: 'भाषा', light: 'लाइट थीम पर जाएँ', dark: 'डार्क थीम पर जाएँ',
    welcomeEyebrow: 'शुरुआत', welcomeTitle: 'स्किल सेतु में आपका स्वागत है',
    welcomeBody: 'अपनी ज़रूरत बताएँ, विवरण जाँचें और आगे बढ़ने का तरीका चुनें।',
    getStarted: 'शुरू करें', localNote: 'लोकल मोड में साइन-इन उपलब्ध नहीं है। इस प्रीव्यू में डेटा इसी डिवाइस पर रहता है।',
    roleEyebrow: 'अपनी भूमिका चुनें', roleTitle: 'आप स्किल सेतु का उपयोग कैसे करेंगे?',
    roleBody: 'अपने लिए सही विकल्प चुनें।', customer: 'मुझे सेवा चाहिए', customerDesc: 'मुझे मरम्मत या सेवा के लिए मदद चाहिए।',
    worker: 'मैं सेवा देता/देती हूँ', workerDesc: 'मैं मरम्मत या सेवा का काम करता/करती हूँ।', continue: 'जारी रखें', back: 'वापस',
  },
} as const;

function BrandMark() {
  return <span className="brand-mark-dome" aria-hidden="true"><svg viewBox="0 0 40 40"><path d="M6 26C10.5 17 15.5 13 20 13S29.5 17 34 26M4 26h32" /><circle cx="20" cy="10" r="3.5" /></svg></span>;
}

export function Onboarding({ step, language, isDark, onLanguageChange, onThemeToggle, onContinue, onChooseRole }: OnboardingProps) {
  const copy = text[language];
  const isWelcome = step === 'welcome';
  const [selectedRole, setSelectedRole] = useState<RoleChoice | null>(null);
  return (
    <div className={`foundation-page ${isDark ? 'dark' : ''}`} lang={language === 'TE' ? 'te-IN' : language === 'HI' ? 'hi-IN' : 'en'}>
      <header className="foundation-topbar">
        <div className="foundation-brand"><BrandMark /><span>Skill Setu</span></div>
        <div className="foundation-tools">
          <label className="visually-hidden" htmlFor="foundation-language">{copy.language}</label>
          <select id="foundation-language" aria-label={copy.language} value={language} onChange={(event) => onLanguageChange(event.target.value as Language)}>
            <option value="EN">English</option><option value="TE">తెలుగు</option><option value="HI">हिन्दी</option>
          </select>
          <button className="foundation-icon-button" type="button" onClick={onThemeToggle} aria-label={isDark ? copy.light : copy.dark}>{isDark ? <Sun size={18} aria-hidden="true" /> : <Moon size={18} aria-hidden="true" />}</button>
        </div>
      </header>
      <main className="foundation-main" aria-labelledby="foundation-title">
        <section className="foundation-card">
          <div className="foundation-emblem"><BrandMark /></div>
          <p className="foundation-eyebrow">{isWelcome ? copy.welcomeEyebrow : copy.roleEyebrow}</p>
          <h1 id="foundation-title">{isWelcome ? copy.welcomeTitle : copy.roleTitle}</h1>
          <p className="foundation-lede">{isWelcome ? copy.welcomeBody : copy.roleBody}</p>
          {isWelcome ? <>
            <div className="foundation-privacy"><span aria-hidden="true">ⓘ</span><p>{copy.localNote}</p></div>
            <button className="foundation-primary" type="button" onClick={onContinue}>{copy.getStarted}</button>
          </> : <>
            <div className="role-options" role="group" aria-label={copy.roleTitle}>
              <button type="button" className={`role-choice ${selectedRole === 'customer' ? 'selected' : ''}`} aria-pressed={selectedRole === 'customer'} onClick={() => setSelectedRole('customer')}>
                <span className="role-choice-icon" aria-hidden="true">⌂</span><span><strong>{copy.customer}</strong><small>{copy.customerDesc}</small></span><span className="role-choice-arrow" aria-hidden="true">›</span>
              </button>
              <button type="button" className={`role-choice ${selectedRole === 'worker' ? 'selected' : ''}`} aria-pressed={selectedRole === 'worker'} onClick={() => setSelectedRole('worker')}>
                <span className="role-choice-icon" aria-hidden="true">⚒</span><span><strong>{copy.worker}</strong><small>{copy.workerDesc}</small></span><span className="role-choice-arrow" aria-hidden="true">›</span>
              </button>
            </div>
            <p className="foundation-local-note">{copy.localNote}</p>
            <button className="foundation-primary" type="button" disabled={!selectedRole} onClick={() => selectedRole && onChooseRole(selectedRole)}>{copy.continue}</button>
            <button className="foundation-secondary" type="button" onClick={onContinue}>{copy.back}</button>
          </>}
        </section>
      </main>
    </div>
  );
}
