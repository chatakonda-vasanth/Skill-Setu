import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import {
  Activity,
  ArrowRight,
  BriefcaseBusiness,
  CheckCircle2,
  CircleAlert,
  FileCheck2,
  Home,
  Languages,
  LayoutDashboard,
  Moon,
  MoreHorizontal,
  Radio,
  ShieldCheck,
  Siren,
  Sun,
  X,
  Zap,
} from 'lucide-react';
import { classifyIssue, createId, validateJobDraft } from './lib/domain';
import type { Language, PersistedState, ServiceJob } from './lib/domain';
import { loadState, saveState } from './lib/persistence';
import { browserSpeechRecognitionAvailable, audioRecordingAvailable, startAudioRecording, startBrowserSpeechRecognition } from './lib/speech';
import { aiServerConfigured, requestJobExtraction, requestPhotoClassificationFile, requestTranscriptionBlob } from './lib/ai-client';
import { languageCode } from './lib/ai';
import type { PhotoClassification } from './lib/ai';
import { backendStatus, supabaseConfigured } from './lib/supabase';
import { createJobWithPhotos, getCurrentProfile, getSession, onAuthStateChange, signInWithOtp, signOut, uploadCustomerPhoto, verifyOtp } from './lib/backend';
import { parseCoordinates, requestDeviceLocation } from './lib/location';
import type { PrivateLocation } from './lib/location';
import { getOrCreateClientRequestId, renewClientRequestId } from './lib/request-id';
import type { Profile } from './lib/backend';
import { Onboarding } from './components/Onboarding';
import { AuthGate } from './components/AuthGate';
import { CustomerJourney } from './components/CustomerJourney';
import type { CustomerScreen } from './components/CustomerJourney';

type Role = 'customer' | 'worker' | 'admin';
type View = 'overview' | 'requests' | 'safety' | 'verification' | 'jobs';
type OnboardingStep = 'welcome' | 'role' | 'complete';
const ONBOARDING_KEY = 'skillsetu-onboarding-complete-v1';

function hasCompletedOnboarding(): boolean {
  try { return window.localStorage.getItem(ONBOARDING_KEY) === 'yes'; } catch { return false; }
}

const copy = {
  EN: {
    home: 'Home',
    requests: 'My requests',
    safety: 'Safety center',
    overview: 'Overview',
    jobs: 'Job alerts',
    verification: 'Verification',
    liveJobs: 'Live jobs',
    profile: 'Profile & settings',
    publish: 'Publish request',
    speak: 'Speak your problem',
    review: 'Review details', viewAs: 'VIEW AS', customer: 'Customer', worker: 'Worker', customerAccount: 'customer account', signOut: 'Sign out', customerView: 'Customer view', workerView: 'Worker view', adminView: 'Admin view', tagline: 'local help, fairly done', cloudMode: 'Cloud backend configured', localMode: 'Local device mode', changeLanguage: 'Change language', lightTheme: 'Use light theme', darkTheme: 'Use dark theme', dismiss: 'Dismiss notification', profileUnavailable: 'Profile settings are not available in this preview', chooseView: 'Choose application view', authenticatedRole: 'Authenticated role',
  },
  TE: {
    home: 'హోమ్',
    requests: 'నా అభ్యర్థనలు',
    safety: 'భద్రత కేంద్రం',
    overview: 'అవలోకనం',
    jobs: 'పని అలర్ట్‌లు',
    verification: 'ధృవీకరణ',
    liveJobs: 'లైవ్ పనులు',
    profile: 'ప్రొఫైల్ & సెట్టింగ్స్',
    publish: 'అభ్యర్థన పంపండి',
    speak: 'మీ సమస్య చెప్పండి',
    review: 'వివరాలు చూడండి', viewAs: 'వీక్షణను ఎంచుకోండి', customer: 'కస్టమర్', worker: 'కార్మికుడు', customerAccount: 'కస్టమర్ ఖాతా', signOut: 'సైన్ అవుట్', customerView: 'కస్టమర్ వీక్షణ', workerView: 'కార్మికుడి వీక్షణ', adminView: 'అడ్మిన్ వీక్షణ', tagline: 'స్థానిక సహాయం, న్యాయంగా', cloudMode: 'క్లౌడ్ బ్యాకెండ్ సిద్ధంగా ఉంది', localMode: 'స్థానిక పరికర విధానం', changeLanguage: 'భాష మార్చండి', lightTheme: 'లైట్ థీమ్ వాడండి', darkTheme: 'డార్క్ థీమ్ వాడండి', dismiss: 'నోటిఫికేషన్ మూసివేయండి', profileUnavailable: 'ఈ ప్రివ్యూలో ప్రొఫైల్ సెట్టింగ్స్ అందుబాటులో లేవు', chooseView: 'యాప్ వీక్షణను ఎంచుకోండి', authenticatedRole: 'ధృవీకరించిన పాత్ర',
  },
  HI: {
    home: 'होम',
    requests: 'मेरी रिक्वेस्ट',
    safety: 'सुरक्षा केंद्र',
    overview: 'ओवरव्यू',
    jobs: 'जॉब अलर्ट',
    verification: 'सत्यापन',
    liveJobs: 'लाइव जॉब्स',
    profile: 'प्रोफ़ाइल और सेटिंग्स',
    publish: 'रिक्वेस्ट भेजें',
    speak: 'अपनी समस्या बताएं',
    review: 'विवरण देखें', viewAs: 'इस रूप में देखें', customer: 'ग्राहक', worker: 'वर्कर', customerAccount: 'ग्राहक खाता', signOut: 'साइन आउट', customerView: 'ग्राहक दृश्य', workerView: 'वर्कर दृश्य', adminView: 'एडमिन दृश्य', tagline: 'स्थानीय मदद, निष्पक्ष रूप से', cloudMode: 'क्लाउड बैकएंड कॉन्फ़िगर है', localMode: 'डिवाइस पर स्थानीय मोड', changeLanguage: 'भाषा बदलें', lightTheme: 'लाइट थीम उपयोग करें', darkTheme: 'डार्क थीम उपयोग करें', dismiss: 'सूचना हटाएँ', profileUnavailable: 'इस प्रीव्यू में प्रोफ़ाइल सेटिंग उपलब्ध नहीं हैं', chooseView: 'ऐप दृश्य चुनें', authenticatedRole: 'प्रमाणित भूमिका',
  },
} as const;

const initialJob: ServiceJob = {
  id: createId(),
  createdAt: new Date().toISOString(),
  trade: 'Plumbing',
  issue: '',
  urgency: 'High',
  language: 'Telugu detected',
  status: 'draft',
  safetyFlag: false,
  safetyReasons: [],
  locality: '',
  inputSource: 'manual',
  classificationSource: 'manual',
};

function localizedDraftError(language: Language, error: string): string {
  const errors: Record<Language, Record<string, string>> = {
    EN: { 'Describe the problem in at least 8 characters.': 'Describe the problem in at least 8 characters.', 'Choose a service category.': 'Choose a service category.' },
    TE: { 'Describe the problem in at least 8 characters.': 'సమస్యను కనీసం 8 అక్షరాల్లో వివరించండి.', 'Choose a service category.': 'సేవా వర్గాన్ని ఎంచుకోండి.' },
    HI: { 'Describe the problem in at least 8 characters.': 'समस्या का कम से कम 8 अक्षरों में वर्णन करें।', 'Choose a service category.': 'सेवा श्रेणी चुनें।' },
  };
  return errors[language][error] ?? ({ EN: 'Please check the request details.', TE: 'అభ్యర్థన వివరాలను తనిఖీ చేయండి.', HI: 'अनुरोध का विवरण जाँचें।' } as const)[language];
}

function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [authReady, setAuthReady] = useState(!supabaseConfigured);
  const [storedState] = useState<PersistedState>(() => loadState());
  const [role, setRole] = useState<Role>('customer');
  const [onboardingStep, setOnboardingStep] = useState<OnboardingStep>(() => hasCompletedOnboarding() ? 'complete' : 'welcome');
  const [language, setLanguage] = useState<Language>(() => storedState.language);
  const [isDark, setIsDark] = useState(() => storedState.isDark);
  const [activeView, setActiveView] = useState<View>('overview');
  const [isRecording, setIsRecording] = useState(false);
  const [voiceState, setVoiceState] = useState<'idle' | 'listening' | 'processing' | 'error' | 'offline'>('idle');
  const [isOnline, setIsOnline] = useState(() => typeof navigator === 'undefined' || navigator.onLine);
  const [hasTranscript, setHasTranscript] = useState(() => Boolean(storedState.transcript));
  const [selectedCategory, setSelectedCategory] = useState(() => storedState.selectedCategory);
  const [job, setJob] = useState<ServiceJob>(() => storedState.activeJob ?? initialJob);
  const [customerJobs, setCustomerJobs] = useState<ServiceJob[]>(() => storedState.customerJobs ?? (storedState.activeJob ? [storedState.activeJob] : []));
  const [isPublished, setIsPublished] = useState(() => Boolean(storedState.activeJob));
  const [customerScreen, setCustomerScreen] = useState<CustomerScreen>('home');
  const [preferredTime, setPreferredTime] = useState('');
  const [submissionBusy, setSubmissionBusy] = useState(false);
  const [submissionError, setSubmissionError] = useState('');
  const [typedIssue, setTypedIssue] = useState(() => storedState.typedIssue);
  const [photoName, setPhotoName] = useState(() => storedState.activeJob?.photoName ?? '');
  const [photoError, setPhotoError] = useState('');
  const [photoFiles, setPhotoFiles] = useState<File[]>([]);
  const [photoPreviews, setPhotoPreviews] = useState<string[]>([]);
  const [photoClassification, setPhotoClassification] = useState<PhotoClassification | null>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [needsClarification, setNeedsClarification] = useState(false);
  const [privateLocation, setPrivateLocation] = useState<PrivateLocation | null>(null);
  const [manualLatitude, setManualLatitude] = useState('');
  const [manualLongitude, setManualLongitude] = useState('');
  const [locationState, setLocationState] = useState<'idle' | 'requesting' | 'ready' | 'denied' | 'timeout' | 'unavailable' | 'invalid' | 'invalid-manual' | 'unsupported'>('idle');
  const [toast, setToast] = useState('');
  const speechRef = useRef<ReturnType<typeof startBrowserSpeechRecognition>>(null);
  const audioRecorderRef = useRef<Awaited<ReturnType<typeof startAudioRecording>>>(null);
  const clientRequestIdRef = useRef<string>(getOrCreateClientRequestId());
  const uploadedPhotoPathsRef = useRef(new Map<File, string>());
  const submissionLockRef = useRef(false);
  const extractionRequestRef = useRef(0);
  const t = copy[language];

  useEffect(() => {
    if (!supabaseConfigured) return undefined;
    let mounted = true;
    void getSession().then(async (result) => {
      if (!mounted) return;
      if (result.data) {
        setSession(result.data);
        const profileResult = await getCurrentProfile();
        if (mounted && profileResult.data) { setProfile(profileResult.data); setRole(profileResult.data.role); }
      }
      if (mounted) setAuthReady(true);
    });
    const listener = onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      if (!nextSession) { setProfile(null); setAuthReady(true); return; }
      void getCurrentProfile().then((result) => { if (mounted && result.data) { setProfile(result.data); setRole(result.data.role); } });
    });
    return () => { mounted = false; listener.unsubscribe(); };
  }, []);

  useEffect(() => {
    saveState({
      version: 1,
      language,
      isDark,
      selectedCategory,
      typedIssue,
      transcript: hasTranscript ? job.issue : '',
      activeJob: isPublished ? job : null,
      customerJobs,
      workerAvailable: false,
      workerAcceptedJobId: null,
      workerQuote: null,
      notificationCount: 0,
      reviewedWorkerIds: [],
    });
  }, [language, isDark, selectedCategory, typedIssue, hasTranscript, job, isPublished, customerJobs]);

  useEffect(() => {
    const handleOnline = () => { setIsOnline(true); setVoiceState('idle'); };
    const handleOffline = () => { setIsOnline(false); setVoiceState('offline'); setIsRecording(false); };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => { window.removeEventListener('online', handleOnline); window.removeEventListener('offline', handleOffline); };
  }, []);

  const showToast = (message: string) => {
    const localized: Record<string, Record<Language, string>> = {
      'Customer view ready': { EN: 'Customer view ready', TE: 'కస్టమర్ వీక్షణ సిద్ధంగా ఉంది', HI: 'ग्राहक दृश्य तैयार है' },
      'Worker view ready': { EN: 'Worker view ready', TE: 'కార్మికుడి వీక్షణ సిద్ధంగా ఉంది', HI: 'वर्कर दृश्य तैयार है' },
      'Safety words detected. Review the safety guidance before continuing.': { EN: 'Safety words detected. Review the safety guidance before continuing.', TE: 'ప్రమాద సూచించే పదాలు గుర్తించాం. కొనసాగించే ముందు భద్రతా సూచనలు చూడండి.', HI: 'सुरक्षा से जुड़े शब्द मिले। आगे बढ़ने से पहले सुरक्षा निर्देश देखें।' },
      'Category is unclear. Choose a category manually or add details.': { EN: 'Category is unclear. Choose a category manually or add details.', TE: 'వర్గం స్పష్టంగా లేదు. వర్గాన్ని ఎంచుకోండి లేదా మరిన్ని వివరాలు జోడించండి.', HI: 'श्रेणी स्पष्ट नहीं है। श्रेणी चुनें या अधिक जानकारी दें।' },
      'Description categorized with local rules. Review it before publishing.': { EN: 'Description categorized with local rules. Review it before publishing.', TE: 'వివరణను స్థానిక నియమాలతో వర్గీకరించాం. కొనసాగించే ముందు పరిశీలించండి.', HI: 'विवरण को स्थानीय नियमों से वर्गीकृत किया गया। आगे बढ़ने से पहले जाँचें।' },
      'You are offline. Type the issue instead, or try voice again when connected.': { EN: 'You are offline. Type the issue instead, or try voice again when connected.', TE: 'ఆఫ్‌లైన్‌లో ఉన్నారు. సమస్యను టైప్ చేయండి లేదా కనెక్షన్ వచ్చినప్పుడు వాయిస్ ప్రయత్నించండి.', HI: 'आप ऑफ़लाइन हैं। समस्या टाइप करें या कनेक्शन होने पर आवाज़ फिर आज़माएँ।' },
      'Voice recording is unavailable. Type the issue instead.': { EN: 'Voice recording is unavailable. Type the issue instead.', TE: 'వాయిస్ అందుబాటులో లేదు. సమస్యను టైప్ చేయండి.', HI: 'आवाज़ उपलब्ध नहीं है। समस्या टाइप करें।' },
      'Recording could not be transcribed. You can type the issue instead.': { EN: 'Recording could not be transcribed. You can type the issue instead.', TE: 'రికార్డింగ్‌ను లిప్యంతరీకరించలేకపోయాం. బదులుగా సమస్యను టైప్ చేయండి.', HI: 'रिकॉर्डिंग का लिखित रूपांतरण नहीं हो सका। इसके बजाय समस्या टाइप करें।' },
      'Listening with your browser microphone…': { EN: 'Listening with your browser microphone…', TE: 'బ్రౌజర్ మైక్రోఫోన్‌తో వింటోంది…', HI: 'ब्राउज़र माइक्रोफ़ोन से सुन रहा है…' },
      'Recording securely for server transcription…': { EN: 'Recording securely for server transcription…', TE: 'సర్వర్ లిప్యంతరీకరణ కోసం రికార్డ్ చేస్తోంది…', HI: 'सर्वर पर लिखित रूपांतरण के लिए रिकॉर्ड हो रहा है…' },
    };
    setToast(localized[message]?.[language] ?? (language === 'TE' ? 'ఈ చర్యను పూర్తి చేయలేకపోయాం. మళ్లీ ప్రయత్నించండి.' : language === 'HI' ? 'यह काम पूरा नहीं हो सका। फिर कोशिश करें।' : message));
    window.setTimeout(() => setToast(''), 2800);
  };

  const changeRole = (nextRole: 'customer' | 'worker') => {
    setRole(nextRole);
    setActiveView('overview');
    showToast(nextRole === 'customer' ? 'Customer view ready' : 'Worker view ready');
  };

  const finishRoleChoice = (nextRole: 'customer' | 'worker') => {
    setRole(nextRole);
    setOnboardingStep('complete');
    try { window.localStorage.setItem(ONBOARDING_KEY, 'yes'); } catch { /* Onboarding can continue when storage is unavailable. */ }
  };

  const applyDescription = (text: string, source: 'speech' | 'typed') => {
    const classification = classifyIssue(text, selectedCategory);
    const requestId = ++extractionRequestRef.current;
    setNeedsClarification(classification.needsClarification);
    if (!classification.needsClarification) setSelectedCategory(classification.trade);
    setTypedIssue(text);
    setHasTranscript(true);
    setJob((current: ServiceJob) => ({
      ...current,
      id: current.id || createId(),
      createdAt: current.createdAt || new Date().toISOString(),
      trade: classification.trade,
      issue: classification.issue,
      urgency: classification.urgency,
      language: language === 'TE' ? 'Telugu' : language === 'HI' ? 'Hindi' : 'English',
      status: classification.safetyFlag ? 'safety_escalated' : 'draft',
      safetyFlag: classification.safetyFlag,
      safetyReasons: classification.safetyReasons,
      inputSource: source,
      classificationSource: 'local-rules',
      photoName: photoName || undefined,
    }));
    setActiveView(classification.safetyFlag ? 'safety' : 'overview');
    showToast(classification.safetyFlag ? 'Safety words detected. Review the safety guidance before continuing.' : classification.needsClarification ? 'Category is unclear. Choose a category manually or add details.' : 'Description categorized with local rules. Review it before publishing.');
    if (!classification.safetyFlag && aiServerConfigured() && text.trim().length >= 8) {
      setVoiceState('processing');
      void requestJobExtraction({ text: text.trim(), language: languageCode(language) }).then((extraction) => {
        if (requestId !== extractionRequestRef.current) return;
        setVoiceState('idle');
        if (extraction.error || !extraction.data) {
          if (extraction.error?.code !== 'unavailable') showToast(({ EN: 'AI suggestions are unavailable. Your locally categorized draft remains editable.', TE: 'AI సూచనలు అందుబాటులో లేవు. స్థానికంగా వర్గీకరించిన అభ్యర్థనను సవరించవచ్చు.', HI: 'AI सुझाव उपलब्ध नहीं हैं। स्थानीय रूप से वर्गीकृत अनुरोध संपादित किया जा सकता है।' } as const)[language]);
          return;
        }
        const suggestion = extraction.data;
        const clarify = suggestion.confidence < 0.55;
        setNeedsClarification(clarify);
        if (!clarify) setSelectedCategory(suggestion.serviceCategory);
        setJob((current) => ({ ...current, trade: suggestion.serviceCategory, issue: suggestion.problemDescription, urgency: suggestion.urgency === 'urgent' || suggestion.urgency === 'emergency' ? 'High' : current.urgency, classificationSource: 'ai-suggestion' }));
        showToast(clarify ? 'AI category suggestion is uncertain. Please clarify manually.' : 'Server AI suggestion ready. Review and confirm the category and description.');
      });
    }
  };

  const startVoiceCapture = async () => {
    if (isRecording) {
      if (audioRecorderRef.current) {
        setVoiceState('processing');
        const recorder = audioRecorderRef.current;
        audioRecorderRef.current = null;
        setIsRecording(false);
        try {
          const blob = await recorder.stop();
          const transcription = await requestTranscriptionBlob(blob, languageCode(language));
          if (transcription.error || !transcription.data) {
            setVoiceState(transcription.error?.code === 'offline' ? 'offline' : 'error');
            showToast(({ EN: 'Transcription was unavailable. You can type the issue instead.', TE: 'లిప్యంతరీకరణ అందుబాటులో లేదు. బదులుగా సమస్యను టైప్ చేయండి.', HI: 'लिखित रूपांतरण उपलब्ध नहीं है। इसके बजाय समस्या टाइप करें।' } as const)[language]);
          } else {
            setVoiceState('idle');
            applyDescription(transcription.data.text, 'speech');
          }
        } catch {
          setVoiceState('error');
          showToast('Recording could not be transcribed. You can type the issue instead.');
        }
      } else {
        speechRef.current?.stop();
      }
      return;
    }
    if (!isOnline) {
      setVoiceState('offline');
      showToast('You are offline. Type the issue instead, or try voice again when connected.');
      return;
    }
    if (aiServerConfigured() && audioRecordingAvailable()) {
      setIsRecording(true);
      setVoiceState('listening');
      showToast('Recording securely for server transcription…');
      audioRecorderRef.current = await startAudioRecording({ onError: (_message) => { setIsRecording(false); setVoiceState('error'); showToast(({ EN: 'Voice capture is unavailable. You can type your request.', TE: 'వాయిస్ అందుబాటులో లేదు. మీ అభ్యర్థనను టైప్ చేయండి.', HI: 'आवाज़ उपलब्ध नहीं है। अपना अनुरोध टाइप करें।' } as const)[language]); } });
      if (!audioRecorderRef.current) setIsRecording(false);
      return;
    }
    if (!browserSpeechRecognitionAvailable()) {
      setVoiceState('error');
      showToast('Voice recording is unavailable. Type the issue instead.');
      return;
    }
    setIsRecording(true);
    setVoiceState('listening');
    showToast('Listening with your browser microphone…');
    speechRef.current = startBrowserSpeechRecognition({
      language,
      onResult: (text) => { setVoiceState('idle'); applyDescription(text, 'speech'); },
      onError: () => { setIsRecording(false); setVoiceState('error'); showToast(({ EN: 'Voice capture is unavailable. You can type your request.', TE: 'వాయిస్ అందుబాటులో లేదు. మీ అభ్యర్థనను టైప్ చేయండి.', HI: 'आवाज़ उपलब्ध नहीं है। अपना अनुरोध टाइप करें।' } as const)[language]); },
      onEnd: () => { setIsRecording(false); setVoiceState((current) => current === 'listening' ? 'idle' : current); },
    });
    if (!speechRef.current) { setIsRecording(false); setVoiceState('error'); }
  };

  const chooseCategory = (category: string) => {
    setSelectedCategory(category);
    setNeedsClarification(false);
    setJob((current: ServiceJob) => ({ ...current, trade: category, classificationSource: 'manual' }));
    setHasTranscript(typedIssue.trim().length >= 8);
  };
  const editDescription = (value: string) => {
    setTypedIssue(value);
    const classification = classifyIssue(value, selectedCategory);
    setNeedsClarification(value.trim().length >= 8 && classification.needsClarification);
    setJob((current) => ({ ...current, issue: value, inputSource: 'typed', classificationSource: 'manual', safetyFlag: classification.safetyFlag, safetyReasons: classification.safetyReasons, urgency: classification.urgency }));
  };
  const clearPhotoMemory = () => {
    photoPreviews.forEach((url) => URL.revokeObjectURL(url));
    setPhotoPreviews([]);
    setPhotoFiles([]);
    setPhotoError('');
    setPhotoClassification(null);
    setPhotoName('');
    uploadedPhotoPathsRef.current.clear();
  };
  const navigateCustomer = (screen: CustomerScreen, category?: string) => {
    if (!['create', 'review', 'location'].includes(screen)) clearPhotoMemory();
    if (screen === 'create' && ['home', 'jobs', 'posted', 'error'].includes(customerScreen)) {
      startNewRequest(category ?? selectedCategory);
      return;
    }
    setCustomerScreen(screen);
    if (screen === 'home') setActiveView('overview');
    else if (screen === 'jobs') setActiveView('requests');
    else setActiveView('overview');
  };
  const startNewRequest = (category = 'Plumbing') => {
    resetDraft();
    setSelectedCategory(category);
    setJob({ ...initialJob, id: createId(), createdAt: new Date().toISOString(), trade: category, issue: '', status: 'draft' });
    setCustomerScreen('create');
  };
  const continueToReview = () => {
    const description = job.classificationSource === 'ai-suggestion' ? job.issue.trim() : (typedIssue.trim() || job.issue.trim());
    const errors = validateJobDraft({ issue: description, trade: selectedCategory, photoName });
    if (errors.length) { setSubmissionError(localizedDraftError(language, errors[0])); return; }
    setSubmissionError('');
    if (job.classificationSource !== 'ai-suggestion') applyDescription(description, job.inputSource === 'speech' ? 'speech' : 'typed');
    setCustomerScreen('review');
  };
  const confirmReview = () => {
    const errors = validateJobDraft({ issue: job.issue, trade: job.trade, photoName });
    if (errors.length) { setSubmissionError(localizedDraftError(language, errors[0])); return; }
    const classification = classifyIssue(job.issue, job.trade);
    if (job.safetyFlag || classification.safetyFlag) {
      setJob((current) => ({ ...current, status: 'safety_escalated', safetyFlag: true, safetyReasons: classification.safetyReasons }));
      setActiveView('safety');
      setSubmissionError('');
      return;
    }
    if (needsClarification) { setSubmissionError(({ EN: 'Choose a category or clarify the description before continuing.', TE: 'వర్గాన్ని ఎంచుకోండి లేదా అభ్యర్థనను స్పష్టం చేయండి.', HI: 'श्रेणी चुनें या अनुरोध स्पष्ट करें।' } as const)[language]); return; }
    setSubmissionError('');
    setCustomerScreen('location');
  };
  const editManually = () => {
    setJob((current) => ({ ...current, classificationSource: 'manual' }));
    setNeedsClarification(false);
    setCustomerScreen('create');
  };
  const requestLocation = async () => {
    if (!navigator.geolocation) { setPrivateLocation(null); setLocationState('unsupported'); return; }
    setLocationState('requesting');
    const result = await requestDeviceLocation(navigator.geolocation);
    if (!result.ok) {
      setPrivateLocation(null);
      setLocationState(result.error);
      return;
    }
    setPrivateLocation(result.location);
    setManualLatitude(String(result.location.latitude));
    setManualLongitude(String(result.location.longitude));
    setLocationState('ready');
  };

  const useManualLocation = () => {
    const location = parseCoordinates(manualLatitude, manualLongitude);
    if (!location) { setPrivateLocation(null); setLocationState('invalid-manual'); return; }
    setPrivateLocation(location);
    setLocationState('ready');
  };

  const submitRequest = async () => {
    if (submissionLockRef.current) return;
    submissionLockRef.current = true;
    setSubmissionBusy(true);
    setSubmissionError('');
    try {
      const errors = validateJobDraft({ issue: job.issue, trade: job.trade, photoName });
      if (errors.length) throw new Error('validation');
      const classification = classifyIssue(job.issue, job.trade);
      if (job.safetyFlag || classification.safetyFlag) {
        setJob((current) => ({ ...current, status: 'safety_escalated', safetyFlag: true, safetyReasons: classification.safetyReasons }));
        setActiveView('safety');
        return;
      }
      let savedJob = { ...job };
      if (supabaseConfigured) {
        if (!privateLocation) throw new Error('location-required');
        const photoPaths: string[] = [];
        for (const file of photoFiles) {
          const cachedPath = uploadedPhotoPathsRef.current.get(file);
          if (cachedPath) { photoPaths.push(cachedPath); continue; }
          const uploaded = await uploadCustomerPhoto(file);
          if (uploaded.error) throw uploaded.error;
          uploadedPhotoPathsRef.current.set(file, uploaded.data.path);
          photoPaths.push(uploaded.data.path);
        }
        const remote = await createJobWithPhotos({ clientRequestId: clientRequestIdRef.current, trade: job.trade, issue: job.issue, urgency: job.urgency, language, safetyFlag: false, safetyReasons: [], locality: '', photoPaths, latitude: privateLocation.latitude, longitude: privateLocation.longitude });
        if (remote.error) throw remote.error;
        savedJob = remote.data;
      } else {
        savedJob = { ...job, locality: '', status: 'draft' };
        const persisted = loadState();
        const nextCustomerJobs = [...customerJobs.filter((saved) => saved.id !== savedJob.id), savedJob];
        const saved = saveState({ ...persisted, selectedCategory: savedJob.trade, typedIssue: savedJob.issue, transcript: '', activeJob: savedJob, customerJobs: nextCustomerJobs });
        if (!saved) throw new Error('local-storage-unavailable');
      }
      setCustomerJobs((current) => [savedJob, ...current.filter((saved) => saved.id !== savedJob.id)]);
      setJob(savedJob);
      clearPhotoMemory();
      setIsPublished(true);
      setCustomerScreen('posted');
    } catch {
      setSubmissionError(({ EN: 'Please try again. Your request has not been confirmed as saved.', TE: 'మళ్లీ ప్రయత్నించండి. మీ అభ్యర్థన సేవ్ అయిందని నిర్ధారణ కాలేదు.', HI: 'फिर कोशिश करें। अनुरोध सेव होने की पुष्टि नहीं हुई है।' } as const)[language]);
      setCustomerScreen('error');
    } finally {
      submissionLockRef.current = false;
      setSubmissionBusy(false);
    }
  };


  const resetDraft = () => {
    setActiveView('overview');
    setCustomerScreen('create');
    setHasTranscript(false);
    setTypedIssue('');
    setPhotoName('');
    setPhotoError('');
    setPhotoFiles([]);
    setPhotoPreviews((current) => { current.forEach((url) => URL.revokeObjectURL(url)); return []; });
    setPhotoClassification(null);
    setNeedsClarification(false);
    setPhotoBusy(false);
    setPrivateLocation(null);
    setManualLatitude('');
    setManualLongitude('');
    setLocationState('idle');
    setPreferredTime('');
    setSubmissionError('');
    setVoiceState('idle');
    uploadedPhotoPathsRef.current.clear();
    clientRequestIdRef.current = renewClientRequestId();
    setJob({ ...initialJob, id: createId(), createdAt: new Date().toISOString(), issue: '', status: 'draft' });
    setIsPublished(false);
  };

  const localizedPhotoCopy = {
    EN: { limit: 'You can add up to 3 photos. Remove a photo before adding another.', type: 'Choose JPG, PNG or WEBP photos, each 8 MB or smaller.', failure: 'Photo could not be checked. Choose a category and describe the issue manually.' },
    TE: { limit: 'గరిష్ఠంగా 3 ఫోటోలు జోడించవచ్చు. మరొకటి జోడించే ముందు ఒక ఫోటోను తొలగించండి.', type: 'ప్రతి ఫోటో 8 MB లేదా అంతకంటే తక్కువ పరిమాణంలో JPG, PNG లేదా WEBPగా ఎంచుకోండి.', failure: 'ఫోటోను తనిఖీ చేయలేకపోయాం. వర్గాన్ని ఎంచుకుని సమస్యను వివరించండి.' },
    HI: { limit: 'अधिकतम 3 फ़ोटो जोड़ें। दूसरी जोड़ने से पहले एक फ़ोटो हटाएँ।', type: 'हर फ़ोटो 8 MB या उससे कम की JPG, PNG या WEBP होनी चाहिए।', failure: 'फ़ोटो की जाँच नहीं हो सकी। श्रेणी चुनें और समस्या बताएँ।' },
  } as const;
  const handlePhotoFiles = async (files: FileList | null) => {
    const selected = Array.from(files ?? []);
    if (selected.length === 0) return;
    const tPhoto = localizedPhotoCopy[language];
    if (photoFiles.length + selected.length > 3) { setPhotoError(tPhoto.limit); return; }
    const invalid = selected.find((file) => !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 8 * 1024 * 1024);
    if (invalid) { setPhotoError(tPhoto.type); return; }
    setPhotoError('');
    const combined = [...photoFiles, ...selected];
    setPhotoFiles(combined);
    setPhotoPreviews((current) => [...current, ...selected.map((file) => URL.createObjectURL(file))]);
    setPhotoClassification(null);
    setPhotoBusy(true);
    const result = await requestPhotoClassificationFile(selected[0]);
    setPhotoBusy(false);
    if (result.error || !result.data) { setPhotoError(tPhoto.failure); return; }
    setPhotoClassification(result.data);
    setNeedsClarification(result.data.needsHumanReview || result.data.confidence < 0.6);
    setSelectedCategory(result.data.candidateCategory);
    setJob((current) => ({ ...current, trade: result.data.candidateCategory, issue: result.data.observations.join('. '), classificationSource: 'manual', photoName: combined.map((file) => file.name).join(', ') }));
    setPhotoName(combined.map((file) => file.name).join(', '));
  };
  const removePhoto = (index: number) => {
    const preview = photoPreviews[index];
    if (preview) URL.revokeObjectURL(preview);
    const nextFiles = photoFiles.filter((_, currentIndex) => currentIndex !== index);
    setPhotoPreviews((current) => current.filter((_, currentIndex) => currentIndex !== index));
    setPhotoFiles(nextFiles);
    setPhotoName(nextFiles.map((file) => file.name).join(', '));
    setJob((current) => ({ ...current, photoName: nextFiles.map((file) => file.name).join(', ') }));
    setPhotoError('');
    setPhotoClassification(null);
  };

  if (onboardingStep !== 'complete') return <Onboarding step={onboardingStep} language={language} isDark={isDark} onLanguageChange={setLanguage} onThemeToggle={() => setIsDark((value) => !value)} onContinue={() => setOnboardingStep(onboardingStep === 'welcome' ? 'role' : 'welcome')} onChooseRole={finishRoleChoice} />;
  if (supabaseConfigured && !authReady) return <AuthGate configured loading language={language} isDark={isDark} onLanguageChange={setLanguage} onThemeToggle={() => setIsDark((value) => !value)} onRequestOtp={signInWithOtp} onVerifyOtp={verifyOtp} />;
  if (supabaseConfigured && !session) return <AuthGate configured language={language} isDark={isDark} onLanguageChange={setLanguage} onThemeToggle={() => setIsDark((value) => !value)} onRequestOtp={signInWithOtp} onVerifyOtp={verifyOtp} />;

  return (
    <div className={`app ${isDark ? 'dark' : ''}`}>
      <aside className="sidebar">
        <div className="brand-lockup">
          <div className="brand-mark" aria-hidden="true"><span /><span /><span /></div>
          <div><strong>skill setu</strong><small>{t.tagline}</small></div>
        </div>

        <div className="mode-label">{t.viewAs}</div>
        {supabaseConfigured ? <div className="role-switcher authenticated-role" aria-label={t.authenticatedRole}><span><ShieldCheck size={16} /> {profile?.role ?? t.customer} {t.customerAccount}</span><button onClick={() => void signOut()} aria-label={t.signOut}>{t.signOut}</button></div> : <div className="role-switcher" aria-label={t.chooseView}>
          <button className={role === 'customer' ? 'active' : ''} onClick={() => changeRole('customer')}><Home size={16} /> {t.customer}</button>
          <button className={role === 'worker' ? 'active' : ''} onClick={() => changeRole('worker')}><BriefcaseBusiness size={16} /> {t.worker}</button>
        </div>}

        <nav className="sidebar-nav" aria-label="Main navigation">
          {role === 'customer' && <>
            <NavItem icon={<LayoutDashboard size={18} />} label={t.home} active={activeView === 'overview'} onClick={() => navigateCustomer('home')} />
            <NavItem icon={<Radio size={18} />} label={t.requests} active={activeView === 'requests'} onClick={() => navigateCustomer('jobs')} badge={customerJobs.length ? String(customerJobs.length) : undefined} />
            <NavItem icon={<Siren size={18} />} label={t.safety} active={activeView === 'safety'} onClick={() => setActiveView('safety')} />
          </>}
          {role === 'worker' && <>
            <NavItem icon={<LayoutDashboard size={18} />} label={t.overview} active={activeView === 'overview'} onClick={() => setActiveView('overview')} />
            <NavItem icon={<Radio size={18} />} label={t.jobs} active={activeView === 'jobs'} onClick={() => setActiveView('jobs')} />
          </>}
          {role === 'admin' && <>
            <NavItem icon={<LayoutDashboard size={18} />} label={t.overview} active={activeView === 'overview'} onClick={() => setActiveView('overview')} />
            <NavItem icon={<FileCheck2 size={18} />} label={t.verification} active={activeView === 'verification'} onClick={() => setActiveView('verification')} />
            <NavItem icon={<Activity size={18} />} label={t.liveJobs} active={activeView === 'jobs'} onClick={() => setActiveView('jobs')} />
          </>}
        </nav>

        <div className="sidebar-spacer" />
        <button className="profile-mini" onClick={() => showToast(t.profileUnavailable)}>
          <div className="avatar avatar-navy">SS</div><span><strong>Skill Setu</strong><small>{role === 'customer' ? t.customerView : role === 'worker' ? t.workerView : t.adminView}</small></span><MoreHorizontal size={18} />
        </button>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div className="mobile-brand"><div className="brand-mark small" aria-hidden="true"><span /><span /><span /></div><strong>skill setu</strong></div>
            <div className="breadcrumbs"><span className="persistence-note" title={backendStatus}>{supabaseConfigured ? t.cloudMode : t.localMode}</span></div>
          <div className="topbar-actions">
            <button className="language-toggle" onClick={() => setLanguage(language === 'EN' ? 'TE' : language === 'TE' ? 'HI' : 'EN')} aria-label={t.changeLanguage}><Languages size={17} /><span>{language}</span></button>
            <button className="icon-button" onClick={() => setIsDark(!isDark)} aria-label={isDark ? t.lightTheme : t.darkTheme}>{isDark ? <Sun size={18} /> : <Moon size={18} />}</button>
          </div>
        </header>

        <div className="content-wrap">
          {role === 'customer' && (activeView === 'safety' ? <CustomerSafety language={language} onBack={() => { setActiveView('overview'); navigateCustomer('home'); }} /> : <CustomerJourney
            screen={customerScreen} language={language} isDark={isDark} job={job} savedJobs={customerJobs} localMode={!supabaseConfigured}
            isRecording={isRecording} voiceState={voiceState} description={customerScreen === 'review' ? job.issue : typedIssue} category={customerScreen === 'review' ? job.trade : selectedCategory}
            photoError={photoError} photoPreviews={photoPreviews} photoBusy={photoBusy} photoClassification={photoClassification} needsClarification={needsClarification}
            locationState={locationState} privateLocationReady={Boolean(privateLocation)} latitude={manualLatitude} longitude={manualLongitude} preferredTime={preferredTime}
            busy={submissionBusy} errorMessage={submissionError} onNavigate={navigateCustomer} onDescriptionChange={editDescription}
            onCategoryChange={chooseCategory} onUrgencyChange={(urgency) => setJob((current) => ({ ...current, urgency }))} onPreferredTimeChange={setPreferredTime}
            onStartVoice={() => void startVoiceCapture()} onPhotosSelected={(files) => void handlePhotoFiles(files)} onRemovePhoto={removePhoto} onContinueToReview={continueToReview}
            onConfirmReview={confirmReview} onEditManually={editManually} onUseCurrentLocation={() => void requestLocation()}
            onLatitudeChange={(value) => { setManualLatitude(value); setPrivateLocation(null); setLocationState('idle'); }}
            onLongitudeChange={(value) => { setManualLongitude(value); setPrivateLocation(null); setLocationState('idle'); }}
            onUseManualLocation={useManualLocation} onSubmit={() => void submitRequest()} onRetry={() => void submitRequest()}
          />)}
          {role === 'worker' && <WorkerView activeView={activeView} />}
          {role === 'admin' && <AdminView />}
        </div>
      </main>

      <nav className="mobile-nav" aria-label="Mobile navigation">
        <button className={activeView === 'overview' ? 'active' : ''} onClick={() => role === 'customer' ? navigateCustomer('home') : setActiveView('overview')}><LayoutDashboard size={20} /><span>{role === 'customer' ? t.home : t.overview}</span></button>
        <button className={activeView === (role === 'admin' ? 'verification' : role === 'worker' ? 'jobs' : 'requests') ? 'active' : ''} onClick={() => role === 'admin' ? setActiveView('verification') : role === 'worker' ? setActiveView('jobs') : navigateCustomer('jobs')}><Radio size={20} /><span>{role === 'admin' ? t.verification : role === 'worker' ? t.jobs : t.requests}</span></button>
        {role !== 'worker' && <button className={activeView === (role === 'admin' ? 'jobs' : 'safety') ? 'active' : ''} onClick={() => setActiveView(role === 'admin' ? 'jobs' : 'safety')}><Siren size={20} /><span>{role === 'customer' ? t.safety : t.liveJobs}</span></button>}
      </nav>

      {toast && <div className="toast" role="status"><CheckCircle2 size={18} /><span>{toast}</span><button onClick={() => setToast('')} aria-label={t.dismiss}><X size={15} /></button></div>}
    </div>
  );
}

function NavItem({ icon, label, active, onClick, badge }: { icon: ReactNode; label: string; active?: boolean; onClick: () => void; badge?: string }) {
  return <button className={`nav-item ${active ? 'active' : ''}`} onClick={onClick}>{icon}<span>{label}</span>{badge && <em>{badge}</em>}</button>;
}

function CustomerSafety({ language, onBack }: { language: Language; onBack: () => void }) {
  const safetyCopy = {
    EN: { eyebrow: 'SAFETY CENTER', title: 'When something feels unsafe', intro: 'Skill Setu can help you find a worker, but it is not a replacement for emergency services.', back: 'Back to home', immediate: 'If there is immediate danger', immediateBody: 'Move away, warn others nearby, and contact your local emergency service. Do not wait for a worker match. Skill Setu does not place calls to emergency services.', dangers: [{ title: 'Live wires or shock', body: 'Switch off the main power only if it is safe. Do not touch exposed wires.' }, { title: 'Gas smell or leak', body: 'Do not light a match or operate switches. Move outside and call emergency services.' }, { title: 'Fire or structural danger', body: 'Leave the area immediately. Ordinary worker matching is not an emergency response.' }], principles: 'SAFETY PRINCIPLES', principleTitle: 'Human confirmation stays in the loop.', principleBody: 'AI can help translate or structure what you say. It does not make safety-critical decisions on its own.', confirm: 'Confirm before posting', escalate: 'Escalate dangerous jobs', report: 'Report or block abuse' },
    TE: { eyebrow: 'భద్రత కేంద్రం', title: 'ఏదైనా ప్రమాదకరంగా అనిపిస్తే', intro: 'కార్మికుడిని కనుగొనడంలో స్కిల్ సేతు సహాయపడుతుంది; ఇది అత్యవసర సేవలకు ప్రత్యామ్నాయం కాదు.', back: 'హోమ్‌కు వెళ్లండి', immediate: 'తక్షణ ప్రమాదం ఉంటే', immediateBody: 'దూరంగా వెళ్లి, సమీపంలోని వారికి హెచ్చరించి, స్థానిక అత్యవసర సేవలను సంప్రదించండి. కార్మికుడి కోసం వేచి ఉండకండి. స్కిల్ సేతు అత్యవసర సేవలకు కాల్ చేయదు.', dangers: [{ title: 'విద్యుత్ తీగలు లేదా షాక్', body: 'సురక్షితమైతేనే ప్రధాన విద్యుత్‌ను ఆపండి. బయటపడిన తీగలను తాకవద్దు.' }, { title: 'గ్యాస్ వాసన లేదా లీక్', body: 'అగ్గిపుల్ల వెలిగించవద్దు, స్విచ్‌లను వాడవద్దు. బయటకు వెళ్లి అత్యవసర సేవలకు కాల్ చేయండి.' }, { title: 'మంటలు లేదా నిర్మాణ ప్రమాదం', body: 'వెంటనే ఆ ప్రాంతాన్ని వదిలి వెళ్లండి. సాధారణ కార్మికుల సరిపోలిక అత్యవసర స్పందన కాదు.' }], principles: 'భద్రత సూత్రాలు', principleTitle: 'మానవ నిర్ధారణ తప్పనిసరి.', principleBody: 'మీ మాటలను అనువదించడంలో లేదా క్రమబద్ధీకరించడంలో AI సహాయపడుతుంది. భద్రతా నిర్ణయాలను అది స్వయంగా తీసుకోదు.', confirm: 'పోస్ట్ చేయడానికి ముందు నిర్ధారించండి', escalate: 'ప్రమాదకర పనులను ఎస్కలేట్ చేయండి', report: 'దుర్వినియోగాన్ని నివేదించండి లేదా నిరోధించండి' },
    HI: { eyebrow: 'सुरक्षा केंद्र', title: 'जब कुछ असुरक्षित लगे', intro: 'स्किल सेतु वर्कर ढूँढने में मदद कर सकता है, लेकिन यह आपातकालीन सेवाओं का विकल्प नहीं है।', back: 'होम जाएँ', immediate: 'तत्काल खतरा होने पर', immediateBody: 'दूर हटें, पास के लोगों को चेतावनी दें और स्थानीय आपातकालीन सेवा से संपर्क करें। वर्कर मिलने की प्रतीक्षा न करें। स्किल सेतु आपातकालीन सेवाओं को कॉल नहीं करता।', dangers: [{ title: 'खुले तार या करंट', body: 'मुख्य बिजली तभी बंद करें जब ऐसा करना सुरक्षित हो। खुले तार न छुएँ।' }, { title: 'गैस की गंध या रिसाव', body: 'माचिस न जलाएँ और स्विच न चलाएँ। बाहर जाएँ और आपातकालीन सेवाओं को कॉल करें।' }, { title: 'आग या इमारत का खतरा', body: 'तुरंत उस जगह से बाहर निकलें। सामान्य वर्कर मिलान आपातकालीन सहायता नहीं है।' }], principles: 'सुरक्षा सिद्धांत', principleTitle: 'मानवीय पुष्टि ज़रूरी है।', principleBody: 'AI आपकी बात का अनुवाद या व्यवस्थित करने में मदद कर सकता है। यह अपने-आप सुरक्षा के अहम निर्णय नहीं लेता।', confirm: 'पोस्ट करने से पहले पुष्टि करें', escalate: 'खतरनाक काम आगे भेजें', report: 'दुरुपयोग की रिपोर्ट करें या रोकें' },
  } as const;
  const t = safetyCopy[language];
  const icons = [Zap, CircleAlert, Siren];
  return <><section className="page-heading"><div><div className="eyebrow">{t.eyebrow}</div><h1>{t.title}</h1><p>{t.intro}</p></div><button className="secondary-button" onClick={onBack}><ArrowRight size={16} className="rotate-180" /> {t.back}</button></section><div className="emergency-banner"><div className="emergency-badge"><Siren size={21} /></div><div><strong>{t.immediate}</strong><p>{t.immediateBody}</p></div></div><div className="danger-grid">{t.dangers.map(({ title, body }, index) => { const Icon = icons[index]; return <div className="danger-card card" key={title}><div className="danger-icon"><Icon size={20} /></div><h3>{title}</h3><p>{body}</p></div>; })}</div><div className="safety-principles card"><div><span className="section-label">{t.principles}</span><h2>{t.principleTitle}</h2><p>{t.principleBody}</p></div><div className="principle-list"><span><CheckCircle2 size={17} /> {t.confirm}</span><span><CheckCircle2 size={17} /> {t.escalate}</span><span><CheckCircle2 size={17} /> {t.report}</span></div></div></>;
}

function WorkerView({ activeView }: { activeView: View }) {
  return <><section className="page-heading"><div><div className="eyebrow">WORKER VIEW · PREVIEW</div><h1>{activeView === 'jobs' ? 'Job alerts' : 'Worker overview'}</h1><p>Worker requests and availability are not connected in this preview.</p></div></section><section className="empty-request card"><h2>No worker requests available</h2><p>This preview does not contain sample jobs or worker activity.</p></section></>;
}

function AdminView() {
  return <section className="page-heading"><div><div className="eyebrow">ADMIN VIEW · PREVIEW</div><h1>Admin tools are not available here</h1><p>This preview does not include admin controls or sample operational records.</p></div></section>;
}

export default App;
