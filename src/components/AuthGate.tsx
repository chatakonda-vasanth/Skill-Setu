import { useEffect, useRef, useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import type { BackendResult } from '../lib/backend';
import type { Language } from '../lib/domain';

type AuthGateProps = {
  configured: boolean;
  loading?: boolean;
  language: Language;
  isDark: boolean;
  onLanguageChange: (language: Language) => void;
  onThemeToggle: () => void;
  onRequestOtp: (phone: string) => Promise<BackendResult<{ message: string }>>;
  onVerifyOtp: (phone: string, otp: string) => Promise<BackendResult<unknown>>;
  resendDelaySeconds?: number;
};

const words = {
  EN: { lang: 'Language', light: 'Switch to light theme', dark: 'Switch to dark theme', brand: 'Skill Setu', eyebrow: 'Sign in', phoneTitle: 'Enter your phone number', phoneHelp: 'Use your 10-digit Indian mobile number.', phoneLabel: 'Mobile number', send: 'Send code', local: 'Sign-in is not available in local mode.', otpTitle: 'Enter the 6-digit code', otpHelp: 'Enter the code from your sign-in provider.', otpLabel: (n: number) => `Digit ${n} of 6`, verify: 'Verify code', resend: 'Resend code', resendIn: (n: number) => `Resend available in ${n}s`, changePhone: 'Change phone number', invalidPhone: 'Enter a valid 10-digit Indian mobile number.', invalidOtp: 'Enter all six digits to continue.', expired: 'This code has expired. Request a new code to continue.', genericError: 'We could not complete sign-in. Check your details and try again.', loading: 'Please wait…', providerSent: 'The configured sign-in provider accepted the code request.',
  },
  TE: { lang: 'భాష', light: 'లైట్ థీమ్‌కు మార్చండి', dark: 'డార్క్ థీమ్‌కు మార్చండి', brand: 'స్కిల్ సేతు', eyebrow: 'సైన్-ఇన్', phoneTitle: 'మీ ఫోన్ నంబర్ ఇవ్వండి', phoneHelp: 'మీ 10 అంకెల భారతీయ మొబైల్ నంబర్ వాడండి.', phoneLabel: 'మొబైల్ నంబర్', send: 'కోడ్ పంపండి', local: 'లోకల్ మోడ్‌లో సైన్-ఇన్ అందుబాటులో లేదు.', otpTitle: '6 అంకెల కోడ్ ఇవ్వండి', otpHelp: 'మీ సైన్-ఇన్ ప్రొవైడర్ ఇచ్చిన కోడ్‌ను నమోదు చేయండి.', otpLabel: (n: number) => `6లో ${n}వ అంకె`, verify: 'కోడ్‌ను ధృవీకరించండి', resend: 'మళ్లీ కోడ్ పంపండి', resendIn: (n: number) => `${n} సెకన్ల తర్వాత మళ్లీ పంపవచ్చు`, changePhone: 'ఫోన్ నంబర్ మార్చండి', invalidPhone: 'చెల్లుబాటు అయ్యే 10 అంకెల భారతీయ మొబైల్ నంబర్ ఇవ్వండి.', invalidOtp: 'కొనసాగించడానికి ఆరు అంకెలు నమోదు చేయండి.', expired: 'ఈ కోడ్ గడువు ముగిసింది. కొనసాగడానికి కొత్త కోడ్ కోరండి.', genericError: 'సైన్-ఇన్ పూర్తి కాలేదు. వివరాలు చూసి మళ్లీ ప్రయత్నించండి.', loading: 'దయచేసి వేచి ఉండండి…', providerSent: 'కాన్ఫిగర్ చేసిన సైన్-ఇన్ ప్రొవైడర్ కోడ్ అభ్యర్థనను స్వీకరించింది.',
  },
  HI: { lang: 'भाषा', light: 'लाइट थीम पर जाएँ', dark: 'डार्क थीम पर जाएँ', brand: 'स्किल सेतु', eyebrow: 'साइन-इन', phoneTitle: 'अपना फ़ोन नंबर दर्ज करें', phoneHelp: 'अपना 10 अंकों का भारतीय मोबाइल नंबर लिखें।', phoneLabel: 'मोबाइल नंबर', send: 'कोड भेजें', local: 'लोकल मोड में साइन-इन उपलब्ध नहीं है।', otpTitle: '6 अंकों का कोड दर्ज करें', otpHelp: 'अपने साइन-इन प्रदाता से मिला कोड दर्ज करें।', otpLabel: (n: number) => `6 में से अंक ${n}`, verify: 'कोड सत्यापित करें', resend: 'कोड फिर भेजें', resendIn: (n: number) => `${n} सेकंड में फिर भेज सकते हैं`, changePhone: 'फ़ोन नंबर बदलें', invalidPhone: 'मान्य 10 अंकों का भारतीय मोबाइल नंबर दर्ज करें।', invalidOtp: 'आगे बढ़ने के लिए सभी छह अंक दर्ज करें।', expired: 'इस कोड की अवधि समाप्त हो गई है। आगे बढ़ने के लिए नया कोड माँगें।', genericError: 'साइन-इन पूरा नहीं हुआ। जानकारी जाँचकर फिर कोशिश करें।', loading: 'कृपया प्रतीक्षा करें…', providerSent: 'कॉन्फ़िगर किए गए साइन-इन प्रदाता ने कोड अनुरोध स्वीकार किया।',
  },
} as const;

export function AuthGate({ configured, loading = false, language, isDark, onLanguageChange, onThemeToggle, onRequestOtp, onVerifyOtp, resendDelaySeconds = 30 }: AuthGateProps) {
  const t = words[language];
  const [phoneInput, setPhoneInput] = useState('');
  const [phone, setPhone] = useState('');
  const [digits, setDigits] = useState<string[]>(Array(6).fill(''));
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [expired, setExpired] = useState(false);
  const [requestNotice, setRequestNotice] = useState('');
  const [resendSeconds, setResendSeconds] = useState(0);
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);

  useEffect(() => {
    if (resendSeconds <= 0) return undefined;
    const timer = window.setTimeout(() => setResendSeconds((value) => Math.max(0, value - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [resendSeconds]);

  const requestCode = async () => {
    setError('');
    setExpired(false);
    if (!configured) { setError(t.local); return; }
    const normalized = phoneInput.replace(/[\s()-]/g, '');
    if (!/^[6-9]\d{9}$/.test(normalized)) { setError(t.invalidPhone); return; }
    const e164 = `+91${normalized}`;
    setBusy(true);
    try {
      const result = await onRequestOtp(e164);
      if (result.error) { setError(result.error.message || t.genericError); return; }
      setPhone(e164);
      setSent(true);
      setDigits(Array(6).fill(''));
      setResendSeconds(resendDelaySeconds);
      setError('');
      setRequestNotice(result.data?.message || t.providerSent);
    } catch {
      setError(t.genericError);
    } finally {
      setBusy(false);
    }
  };

  const verifyCode = async () => {
    setError('');
    const token = digits.join('');
    if (!/^\d{6}$/.test(token)) { setError(t.invalidOtp); return; }
    setBusy(true);
    try {
      const result = await onVerifyOtp(phone, token);
      if (result.error) {
        const message = result.error.message || t.genericError;
        const isExpired = /expired|expiry|timeout/i.test(message);
        setExpired(isExpired);
        setError(isExpired ? t.expired : message);
        return;
      }
      setError('');
    } catch {
      setExpired(false);
      setError(t.genericError);
    } finally {
      setBusy(false);
    }
  };

  const updateDigit = (index: number, value: string) => {
    const clean = value.replace(/\D/g, '').slice(-1);
    setDigits((current) => current.map((digit, i) => i === index ? clean : digit));
    setError('');
    if (clean && index < 5) inputRefs.current[index + 1]?.focus();
  };

  const pasteDigits = (event: React.ClipboardEvent<HTMLInputElement>, index: number) => {
    const pasted = event.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6 - index);
    if (!pasted) return;
    event.preventDefault();
    setDigits((current) => current.map((digit, i) => i >= index && i < index + pasted.length ? pasted[i - index] : digit));
    inputRefs.current[Math.min(5, index + pasted.length)]?.focus();
  };

  const title = loading ? 'Checking your session' : sent ? t.otpTitle : t.phoneTitle;
  return (
    <div className={`foundation-page ${isDark ? 'dark' : ''}`} lang={language === 'TE' ? 'te-IN' : language === 'HI' ? 'hi-IN' : 'en'}>
      <header className="foundation-topbar">
        <div className="foundation-brand" aria-label={t.brand}><span className="brand-mark-dome" aria-hidden="true"><svg viewBox="0 0 40 40"><path d="M6 26C10.5 17 15.5 13 20 13S29.5 17 34 26M4 26h32"/><circle cx="20" cy="10" r="3.5"/></svg></span><span>{t.brand}</span></div>
        <div className="foundation-tools">
          <label className="visually-hidden" htmlFor="auth-language">{t.lang}</label>
          <select id="auth-language" aria-label={t.lang} value={language} onChange={(event) => onLanguageChange(event.target.value as Language)}><option value="EN">English</option><option value="TE">తెలుగు</option><option value="HI">हिन्दी</option></select>
          <button className="foundation-icon-button" type="button" onClick={onThemeToggle} aria-label={isDark ? t.light : t.dark}>{isDark ? <Sun size={18} aria-hidden="true" /> : <Moon size={18} aria-hidden="true" />}</button>
        </div>
      </header>
      <main className="foundation-main" aria-labelledby="auth-title">
        <section className="foundation-card auth-foundation-card">
          <div className="foundation-emblem"><span className="brand-mark-dome" aria-hidden="true"><svg viewBox="0 0 40 40"><path d="M6 26C10.5 17 15.5 13 20 13S29.5 17 34 26M4 26h32"/><circle cx="20" cy="10" r="3.5"/></svg></span></div>
          <p className="foundation-eyebrow">{t.eyebrow}</p>
          <h1 id="auth-title">{title}</h1>
          {loading ? <p className="foundation-lede" role="status">Please wait while we check your sign-in.</p> : !configured ? <div className="foundation-privacy" role="status"><span aria-hidden="true">ⓘ</span><p>{t.local}</p></div> : sent ? <>
            <p className="foundation-lede">{t.otpHelp}</p>
            <p className="auth-request-notice" role="status">{requestNotice || t.providerSent}</p>
            <div className="otp-group" role="group" aria-label={t.otpTitle}>
              {digits.map((digit, index) => <input key={index} ref={(node) => { inputRefs.current[index] = node; }} aria-label={t.otpLabel(index + 1)} autoComplete={index === 0 ? 'one-time-code' : 'off'} inputMode="numeric" pattern="[0-9]*" maxLength={1} value={digit} onChange={(event) => updateDigit(index, event.target.value)} onPaste={(event) => pasteDigits(event, index)} onKeyDown={(event) => { if (event.key === 'Backspace' && !digits[index] && index > 0) inputRefs.current[index - 1]?.focus(); if (event.key === 'ArrowLeft' && index > 0) inputRefs.current[index - 1]?.focus(); if (event.key === 'ArrowRight' && index < 5) inputRefs.current[index + 1]?.focus(); }} />)}
            </div>
            <p className="resend-hint">{resendSeconds > 0 ? t.resendIn(resendSeconds) : expired ? t.expired : t.otpHelp}</p>
            <button className="foundation-primary" type="button" onClick={() => void verifyCode()} disabled={busy || digits.join('').length !== 6}>{busy ? t.loading : t.verify}</button>
            <button className="foundation-text-button" type="button" disabled={busy || resendSeconds > 0} onClick={() => void requestCode()}>{t.resend}</button>
            <button className="foundation-secondary" type="button" onClick={() => { setSent(false); setPhone(''); setDigits(Array(6).fill('')); setError(''); setExpired(false); setRequestNotice(''); }}>{t.changePhone}</button>
          </> : <>
            <p className="foundation-lede">{t.phoneHelp}</p>
            <label className="foundation-label" htmlFor="auth-phone">{t.phoneLabel}</label>
            <div className="phone-input-wrap"><span aria-hidden="true">+91</span><input id="auth-phone" type="tel" inputMode="numeric" autoComplete="tel-national" maxLength={10} value={phoneInput} onChange={(event) => setPhoneInput(event.target.value.replace(/\D/g, '').slice(0, 10))} aria-describedby={error ? 'auth-error' : undefined} /></div>
            <button className="foundation-primary" type="button" disabled={busy || !configured} onClick={() => void requestCode()}>{busy ? t.loading : t.send}</button>
          </>}
          {error && <p id="auth-error" className={`foundation-error ${expired ? 'expired' : ''}`} role="alert">{error}</p>}
        </section>
      </main>
    </div>
  );
}
