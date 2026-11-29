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

export type AudioRecordingController = {
  stop: () => Promise<Blob>;
  cancel: () => void;
};

export function localeForLanguage(language: 'EN' | 'TE' | 'HI'): SpeechLocale {
  return language === 'TE' ? 'te-IN' : language === 'HI' ? 'hi-IN' : 'en-IN';
}

export function browserSpeechRecognitionAvailable(): boolean {
  if (typeof window === 'undefined') return false;
  const speechWindow = window as SpeechWindow;
  return Boolean(speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition);
}

export function audioRecordingAvailable(): boolean {
  return typeof window !== 'undefined' && typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia) && typeof MediaRecorder !== 'undefined';
}

export async function startAudioRecording(options: { onError: (message: string) => void }): Promise<AudioRecordingController | null> {
  if (!audioRecordingAvailable()) return null;
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } });
  } catch {
    options.onError('Microphone permission was not granted. You can type the issue instead.');
    return null;
  }

  const mimeType = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg'].find((candidate) => MediaRecorder.isTypeSupported(candidate)) ?? '';
  let recorder: MediaRecorder;
  try {
    recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
  } catch {
    stream.getTracks().forEach((track) => track.stop());
    options.onError('This browser cannot record microphone audio. You can type the issue instead.');
    return null;
  }
  const chunks: BlobPart[] = [];
  let settled = false;
  const cleanup = () => stream.getTracks().forEach((track) => track.stop());
  recorder.ondataavailable = (event) => { if (event.data.size > 0) chunks.push(event.data); };
  const stop = () => new Promise<Blob>((resolve, reject) => {
    if (settled) { reject(new Error('Audio recording has already ended.')); return; }
    settled = true;
    recorder.onerror = () => { cleanup(); reject(new Error('Audio recording failed.')); };
    recorder.onstop = () => { cleanup(); resolve(new Blob(chunks, { type: recorder.mimeType || mimeType || 'audio/webm' })); };
    recorder.stop();
  });
  const cancel = () => {
    if (settled) return;
    settled = true;
    recorder.onstop = null;
    recorder.stop();
    cleanup();
  };
  recorder.start();
  return { stop, cancel };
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
