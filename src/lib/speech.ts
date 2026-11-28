export type SpeechLocale = 'en-IN' | 'te-IN' | 'hi-IN';

type SpeechRecognitionEventLike = Event & { results: { [index: number]: { [index: number]: { transcript: string } } } };
type SpeechRecognitionLike = {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: Event) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};
type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

type SpeechWindow = Window & { SpeechRecognition?: SpeechRecognitionConstructor; webkitSpeechRecognition?: SpeechRecognitionConstructor };

export function localeForLanguage(language: 'EN' | 'TE' | 'HI'): SpeechLocale {
  return language === 'TE' ? 'te-IN' : language === 'HI' ? 'hi-IN' : 'en-IN';
}

export function browserSpeechRecognitionAvailable(): boolean {
  if (typeof window === 'undefined') return false;
  const speechWindow = window as SpeechWindow;
  return Boolean(speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition);
}

export function startBrowserSpeechRecognition(options: {
  language: 'EN' | 'TE' | 'HI';
  onResult: (text: string) => void;
  onError: (message: string) => void;
  onEnd: () => void;
}): SpeechRecognitionLike | null {
  if (typeof window === 'undefined') return null;
  const speechWindow = window as SpeechWindow;
  const Constructor = speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition;
  if (!Constructor) return null;
  const recognition = new Constructor();
  recognition.lang = localeForLanguage(options.language);
  recognition.interimResults = false;
  recognition.maxAlternatives = 1;
  recognition.onresult = (event) => {
    const transcript = event.results?.[0]?.[0]?.transcript?.trim();
    if (transcript) options.onResult(transcript);
  };
  recognition.onerror = () => options.onError('Speech recognition failed. You can type the issue instead.');
  recognition.onend = options.onEnd;
  try {
    recognition.start();
    return recognition;
  } catch {
    options.onError('Microphone permission was not granted. You can type the issue instead.');
    return null;
  }
}

export function speakText(text: string, language: 'EN' | 'TE' | 'HI'): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return false;
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = localeForLanguage(language);
  utterance.rate = 0.92;
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(utterance);
  return true;
}
