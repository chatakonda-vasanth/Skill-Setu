import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import {
  Activity,
  ArrowRight,
  BadgeCheck,
  BriefcaseBusiness,
  CheckCircle2,
  CircleAlert,
  Clock3,
  Droplets,
  FileCheck2,
  Hammer,
  Headphones,
  Home,
  Languages,
  LayoutDashboard,
  LockKeyhole,
  MessageSquare,
  Mic,
  Moon,
  MoreHorizontal,
  Plus,
  Radio,
  Settings2,
  Shield,
  ShieldCheck,
  Siren,
  Sparkles,
  Sun,
  Volume2,
  MapPin,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { classifyIssue, createId, validateJobDraft } from './lib/domain';
import type { Language, PersistedState, ServiceJob } from './lib/domain';
import type { WorkerRecommendation } from './lib/recommendations';
import { loadState, saveState } from './lib/persistence';
import { browserSpeechRecognitionAvailable, audioRecordingAvailable, startAudioRecording, startBrowserSpeechRecognition } from './lib/speech';
import { aiServerConfigured, requestJobExtraction, requestPhotoClassificationFile, requestTranscriptionBlob } from './lib/ai-client';
import { languageCode } from './lib/ai';
import type { PhotoClassification } from './lib/ai';
import { backendStatus, supabaseConfigured } from './lib/supabase';
import { cancelJob, createJobWithPhotos, findMatchingWorkers, getCurrentProfile, getSession, onAuthStateChange, selectRecommendedWorker, signInWithOtp, signOut, subscribeToJob, uploadCustomerPhoto, verifyOtp } from './lib/backend';
import { parseCoordinates, requestDeviceLocation } from './lib/location';
import type { PrivateLocation } from './lib/location';
import { getOrCreateClientRequestId, renewClientRequestId } from './lib/request-id';
import type { Profile } from './lib/backend';
import { Onboarding } from './components/Onboarding';
import { AuthGate } from './components/AuthGate';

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
    review: 'Review details',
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
    review: 'వివరాలు చూడండి',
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
    review: 'विवरण देखें',
  },
} as const;

const categoryData = [
  { label: 'Plumbing', local: 'నీటి పని', icon: Droplets, color: 'teal' },
  { label: 'Electrical', local: 'విద్యుత్', icon: Zap, color: 'orange' },
  { label: 'AC repair', local: 'ఏసీ మరమ్మతు', icon: Wrench, color: 'blue' },
  { label: 'Carpentry', local: 'వడ్రంగి', icon: Hammer, color: 'violet' },
  { label: 'Painting', local: 'పెయింటింగ్', icon: Hammer, color: 'orange' },
  { label: 'Appliance repair', local: 'పరికరాల మరమ్మతు', icon: Wrench, color: 'blue' },
];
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
  const [isPublished, setIsPublished] = useState(() => Boolean(storedState.activeJob));
  const [typedIssue, setTypedIssue] = useState(() => storedState.typedIssue);
  const [photoName, setPhotoName] = useState(() => storedState.activeJob?.photoName ?? '');
  const [photoError, setPhotoError] = useState('');
  const [photoFiles, setPhotoFiles] = useState<File[]>([]);
  const [photoPreviews, setPhotoPreviews] = useState<string[]>([]);
  const [photoClassification, setPhotoClassification] = useState<PhotoClassification | null>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [needsClarification, setNeedsClarification] = useState(false);
  const [recommendations, setRecommendations] = useState<WorkerRecommendation[]>([]);
  const [recommendationsBusy, setRecommendationsBusy] = useState(false);
  const [recommendationsError, setRecommendationsError] = useState('');
  const [selectedWorkerId, setSelectedWorkerId] = useState('');
  const [privateLocation, setPrivateLocation] = useState<PrivateLocation | null>(null);
  const [manualLatitude, setManualLatitude] = useState('');
  const [manualLongitude, setManualLongitude] = useState('');
  const [locationState, setLocationState] = useState<'idle' | 'requesting' | 'ready' | 'denied' | 'error'>('idle');
  const [showTypedFallback, setShowTypedFallback] = useState(false);
  const [toast, setToast] = useState('');
  const speechRef = useRef<ReturnType<typeof startBrowserSpeechRecognition>>(null);
  const audioRecorderRef = useRef<Awaited<ReturnType<typeof startAudioRecording>>>(null);
  const clientRequestIdRef = useRef<string>(getOrCreateClientRequestId());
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
      workerAvailable: false,
      workerAcceptedJobId: null,
      workerQuote: null,
      notificationCount: 0,
      reviewedWorkerIds: [],
    });
  }, [language, isDark, selectedCategory, typedIssue, hasTranscript, job, isPublished]);

  useEffect(() => {
    const handleOnline = () => { setIsOnline(true); setVoiceState('idle'); };
    const handleOffline = () => { setIsOnline(false); setVoiceState('offline'); setIsRecording(false); };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => { window.removeEventListener('online', handleOnline); window.removeEventListener('offline', handleOffline); };
  }, []);

  useEffect(() => {
    if (!supabaseConfigured || !isPublished || job.id.startsWith('job_')) return undefined;
    const subscription = subscribeToJob(job.id, (remoteJob) => setJob(remoteJob));
    return () => subscription.unsubscribe();
  }, [isPublished, job.id]);
  useEffect(() => {
    if (!supabaseConfigured || !isPublished || job.id.startsWith('job_') || job.safetyFlag) {
      setRecommendations([]);
      setRecommendationsError('');
      setSelectedWorkerId('');
      return undefined;
    }
    let active = true;
    setRecommendationsBusy(true);
    setRecommendationsError('');
    void findMatchingWorkers(job.id, job.trade).then((result) => {
      if (!active) return;
      setRecommendationsBusy(false);
      if (result.error) { setRecommendationsError('Recommendations are unavailable from the configured backend.'); return; }
      setRecommendations(result.data);
    });
    return () => { active = false; };
  }, [isPublished, job.id, job.trade, job.safetyFlag]);

  const showToast = (message: string) => {
    setToast(message);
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
          if (extraction.error?.code !== 'unavailable') showToast(`${extraction.error?.message ?? 'Structured suggestions are unavailable'} The locally categorized draft remains editable.`);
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
            setShowTypedFallback(true);
            showToast(transcription.error?.message ?? 'Transcription was unavailable. You can type the issue instead.');
          } else {
            setVoiceState('idle');
            applyDescription(transcription.data.text, 'speech');
          }
        } catch {
          setVoiceState('error');
          setShowTypedFallback(true);
          showToast('Recording could not be transcribed. You can type the issue instead.');
        }
      } else {
        speechRef.current?.stop();
      }
      return;
    }
    if (!isOnline) {
      setShowTypedFallback(true);
      setVoiceState('offline');
      showToast('You are offline. Type the issue instead, or try voice again when connected.');
      return;
    }
    if (aiServerConfigured() && audioRecordingAvailable()) {
      setIsRecording(true);
      setVoiceState('listening');
      showToast('Recording securely for server transcription…');
      audioRecorderRef.current = await startAudioRecording({ onError: (message) => { setIsRecording(false); setVoiceState('error'); setShowTypedFallback(true); showToast(message); } });
      if (!audioRecorderRef.current) setIsRecording(false);
      return;
    }
    if (!browserSpeechRecognitionAvailable()) {
      setShowTypedFallback(true);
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
      onError: (message) => { setIsRecording(false); setVoiceState('error'); setShowTypedFallback(true); showToast(message); },
      onEnd: () => { setIsRecording(false); setVoiceState((current) => current === 'listening' ? 'idle' : current); },
    });
    if (!speechRef.current) { setIsRecording(false); setVoiceState('error'); }
  };

  const chooseCategory = (category: string) => {
    setSelectedCategory(category);
    setNeedsClarification(false);
    setJob((current: ServiceJob) => ({ ...current, trade: category }));
    setHasTranscript(typedIssue.trim().length >= 8);
  };
  const chooseRecommendedWorker = async (workerId: string) => {
    const result = await selectRecommendedWorker(job.id, workerId);
    if (result.error) { showToast(`Worker preference could not be saved: ${result.error.message}`); return; }
    setSelectedWorkerId(workerId);
    showToast('Preference saved. This does not assign a worker.');
  };

  const requestLocation = async () => {
    if (!navigator.geolocation) { setLocationState('error'); showToast('Device location is unavailable. Enter coordinates manually if you want matching.'); return; }
    setLocationState('requesting');
    const result = await requestDeviceLocation(navigator.geolocation);
    if (!result.ok) {
      setPrivateLocation(null);
      setLocationState(result.error === 'denied' ? 'denied' : 'error');
      showToast(result.error === 'denied' ? 'Location permission was denied. You can enter coordinates manually instead.' : 'Could not read device location. Try again or enter coordinates manually.');
      return;
    }
    setPrivateLocation(result.location);
    setManualLatitude(String(result.location.latitude));
    setManualLongitude(String(result.location.longitude));
    setLocationState('ready');
    showToast('Location is ready in memory. It will be sent only with your confirmed request.');
  };

  const useManualLocation = () => {
    const location = parseCoordinates(manualLatitude, manualLongitude);
    if (!location) { setPrivateLocation(null); setLocationState('error'); showToast('Enter a valid latitude (-90 to 90) and longitude (-180 to 180).'); return; }
    setPrivateLocation(location);
    setLocationState('ready');
    showToast('Manual location is ready in memory for this request.');
  };

  const publishRequest = async () => {
    if (needsClarification) { showToast('Choose the correct category or add details before continuing.'); return; }
    const errors = validateJobDraft({ issue: job.issue, trade: job.trade, photoName });
    if (errors.length > 0) { showToast(errors[0]); return; }
    if (job.safetyFlag) {
      setJob((current: ServiceJob) => ({ ...current, status: 'safety_escalated' }));
      setActiveView('safety');
      showToast('This request is safety-escalated and cannot be sent as an ordinary booking.');
      return;
    }
    if (supabaseConfigured) {
      if (!privateLocation) { showToast('Choose device location or enter valid coordinates before publishing to the configured matching service.'); return; }
      const photoPaths: string[] = [];
      for (const file of photoFiles) {
        const uploaded = await uploadCustomerPhoto(file);
        if (uploaded.error) { showToast(`Photo upload unavailable: ${uploaded.error.message}`); return; }
        photoPaths.push(uploaded.data.path);
      }
      const remote = await createJobWithPhotos({ clientRequestId: clientRequestIdRef.current, trade: job.trade, issue: job.issue, urgency: job.urgency, language, safetyFlag: false, safetyReasons: [], locality: job.locality, photoPaths, latitude: privateLocation.latitude, longitude: privateLocation.longitude });
      if (remote.error) { showToast(`Cloud save failed: ${remote.error.message}`); return; }
      setJob(remote.data);
    } else {
      setJob((current: ServiceJob) => ({ ...current, status: 'searching' }));
    }
    setIsPublished(true);
    setActiveView('requests');
    showToast(supabaseConfigured ? 'Request and private matching location saved. No worker has been assigned.' : 'Request saved on this device only. No location was stored and no workers were contacted.');
  };

  const cancelRequest = async () => {
    if (supabaseConfigured && !job.id.startsWith('job_')) {
      const remote = await cancelJob(job.id);
      if (remote.error) { showToast(`Cloud cancellation failed: ${remote.error.message}`); return; }
    }
    setJob((current: ServiceJob) => ({ ...current, status: 'cancelled' }));
    setIsPublished(false);
    showToast('Request cancelled on this device.');
  };


  const resetDraft = () => {
    setActiveView('overview');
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
    clientRequestIdRef.current = renewClientRequestId();
    setJob({ ...initialJob, id: createId(), createdAt: new Date().toISOString(), issue: '', status: 'draft' });
    setIsPublished(false);
  };

  const handlePhotoFiles = async (files: FileList | null) => {
    const selected = Array.from(files ?? []);
    if (selected.length === 0) return;
    if (selected.length > 3) { setPhotoError('Choose up to three photos.'); return; }
    const invalid = selected.find((file) => !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 8 * 1024 * 1024);
    if (invalid) { setPhotoError('Use up to three JPG, PNG or WEBP photos, each 8 MB or smaller.'); return; }
    setPhotoError('');
    setPhotoFiles(selected);
    setPhotoPreviews((current) => { current.forEach((url) => URL.revokeObjectURL(url)); return selected.map((file) => URL.createObjectURL(file)); });
    setPhotoClassification(null);
    setPhotoBusy(true);
    const result = await requestPhotoClassificationFile(selected[0]);
    setPhotoBusy(false);
    if (result.error || !result.data) { setPhotoError(result.error?.message ?? 'Photo classification is unavailable. Choose a category and describe the issue manually.'); return; }
    setPhotoClassification(result.data);
    setNeedsClarification(result.data.needsHumanReview || result.data.confidence < 0.6);
    setSelectedCategory(result.data.candidateCategory);
    setJob((current) => ({ ...current, trade: result.data.candidateCategory, issue: result.data.observations.join('. '), classificationSource: 'manual', photoName: selected.map((file) => file.name).join(', ') }));
    setPhotoName(selected.map((file) => file.name).join(', '));
  };

  if (onboardingStep !== 'complete') return <Onboarding step={onboardingStep} language={language} isDark={isDark} onLanguageChange={setLanguage} onThemeToggle={() => setIsDark((value) => !value)} onContinue={() => setOnboardingStep(onboardingStep === 'welcome' ? 'role' : 'welcome')} onChooseRole={finishRoleChoice} />;
  if (supabaseConfigured && !authReady) return <AuthGate configured loading language={language} isDark={isDark} onLanguageChange={setLanguage} onThemeToggle={() => setIsDark((value) => !value)} onRequestOtp={signInWithOtp} onVerifyOtp={verifyOtp} />;
  if (supabaseConfigured && !session) return <AuthGate configured language={language} isDark={isDark} onLanguageChange={setLanguage} onThemeToggle={() => setIsDark((value) => !value)} onRequestOtp={signInWithOtp} onVerifyOtp={verifyOtp} />;

  return (
    <div className={`app ${isDark ? 'dark' : ''}`}>
      <aside className="sidebar">
        <div className="brand-lockup">
          <div className="brand-mark" aria-hidden="true"><span /><span /><span /></div>
          <div><strong>skill setu</strong><small>local help, fairly done</small></div>
        </div>

        <div className="mode-label">VIEW AS</div>
        {supabaseConfigured ? <div className="role-switcher authenticated-role" aria-label="Authenticated role"><span><ShieldCheck size={16} /> {profile?.role ?? 'customer'} account</span><button onClick={() => void signOut()} aria-label="Sign out">Sign out</button></div> : <div className="role-switcher" aria-label="Choose application view">
          <button className={role === 'customer' ? 'active' : ''} onClick={() => changeRole('customer')}><Home size={16} /> Customer</button>
          <button className={role === 'worker' ? 'active' : ''} onClick={() => changeRole('worker')}><BriefcaseBusiness size={16} /> Worker</button>
        </div>}

        <nav className="sidebar-nav" aria-label="Main navigation">
          {role === 'customer' && <>
            <NavItem icon={<LayoutDashboard size={18} />} label={t.home} active={activeView === 'overview'} onClick={() => setActiveView('overview')} />
            <NavItem icon={<Radio size={18} />} label={t.requests} active={activeView === 'requests'} onClick={() => setActiveView('requests')} badge={isPublished ? '1' : undefined} />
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
        <button className="profile-mini" onClick={() => showToast('Profile settings are not available in this preview')}>
          <div className="avatar avatar-navy">SS</div><span><strong>Skill Setu</strong><small>{role === 'customer' ? 'Customer view' : role === 'worker' ? 'Worker view' : 'Admin view'}</small></span><MoreHorizontal size={18} />
        </button>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div className="mobile-brand"><div className="brand-mark small" aria-hidden="true"><span /><span /><span /></div><strong>skill setu</strong></div>
            <div className="breadcrumbs"><span className="persistence-note" title={backendStatus}>{supabaseConfigured ? 'Cloud backend configured' : 'Local device mode'}</span></div>
          <div className="topbar-actions">
            <button className="language-toggle" onClick={() => setLanguage(language === 'EN' ? 'TE' : language === 'TE' ? 'HI' : 'EN')} aria-label="Change language"><Languages size={17} /><span>{language}</span></button>
            <button className="icon-button" onClick={() => setIsDark(!isDark)} aria-label={isDark ? 'Use light theme' : 'Use dark theme'}>{isDark ? <Sun size={18} /> : <Moon size={18} />}</button>
          </div>
        </header>

        <div className="content-wrap">
          {role === 'customer' && <CustomerView {...{ activeView, t, hasTranscript, isRecording, voiceState, selectedCategory, chooseCategory, startVoiceCapture, job, setJob, isPublished, publishRequest, showToast, typedIssue, setTypedIssue, showTypedFallback, setShowTypedFallback, applyDescription, photoName, setPhotoName, photoError, setPhotoError, photoPreviews, photoClassification, photoBusy, needsClarification, handlePhotoFiles, cancelRequest, resetDraft, recommendations, recommendationsBusy, recommendationsError, selectedWorkerId, chooseRecommendedWorker, privateLocation, setPrivateLocation, manualLatitude, setManualLatitude, manualLongitude, setManualLongitude, locationState, setLocationState, requestLocation, useManualLocation }} />}
          {role === 'worker' && <WorkerView activeView={activeView} />}
          {role === 'admin' && <AdminView />}
        </div>
      </main>

      <nav className="mobile-nav" aria-label="Mobile navigation">
        <button className={activeView === 'overview' ? 'active' : ''} onClick={() => setActiveView('overview')}><LayoutDashboard size={20} /><span>{role === 'customer' ? t.home : t.overview}</span></button>
        <button className={activeView === (role === 'admin' ? 'verification' : role === 'worker' ? 'jobs' : 'requests') ? 'active' : ''} onClick={() => setActiveView(role === 'admin' ? 'verification' : role === 'worker' ? 'jobs' : 'requests')}><Radio size={20} /><span>{role === 'admin' ? t.verification : role === 'worker' ? t.jobs : t.requests}</span></button>
        {role !== 'worker' && <button className={activeView === (role === 'admin' ? 'jobs' : 'safety') ? 'active' : ''} onClick={() => setActiveView(role === 'admin' ? 'jobs' : 'safety')}><Siren size={20} /><span>{role === 'customer' ? t.safety : t.liveJobs}</span></button>}
      </nav>

      {toast && <div className="toast" role="status"><CheckCircle2 size={18} /><span>{toast}</span><button onClick={() => setToast('')} aria-label="Dismiss notification"><X size={15} /></button></div>}
    </div>
  );
}

function NavItem({ icon, label, active, onClick, badge }: { icon: ReactNode; label: string; active?: boolean; onClick: () => void; badge?: string }) {
  return <button className={`nav-item ${active ? 'active' : ''}`} onClick={onClick}>{icon}<span>{label}</span>{badge && <em>{badge}</em>}</button>;
}

function CustomerView({ activeView, t, hasTranscript, isRecording, voiceState, selectedCategory, chooseCategory, startVoiceCapture, job, isPublished, publishRequest, showToast, typedIssue, setTypedIssue, showTypedFallback, setShowTypedFallback, applyDescription, photoName, photoError, photoPreviews, photoClassification, photoBusy, needsClarification, handlePhotoFiles, cancelRequest, resetDraft, recommendations, recommendationsBusy, recommendationsError, selectedWorkerId, chooseRecommendedWorker, privateLocation, setPrivateLocation, manualLatitude, setManualLatitude, manualLongitude, setManualLongitude, locationState, setLocationState, requestLocation, useManualLocation }: any) {
  if (activeView === 'safety') return <CustomerSafety onBack={() => resetDraft()} />;
  if (activeView === 'requests') return <><CustomerRequests isPublished={isPublished} job={job} onNew={resetDraft} onCancel={cancelRequest} /><RecommendationsPanel isPublished={isPublished} safety={job.safetyFlag} workers={recommendations} loading={recommendationsBusy} error={recommendationsError} selectedWorkerId={selectedWorkerId} onSelect={chooseRecommendedWorker} /></>;
  return <>
    <section className="page-heading">
      <div><div className="eyebrow">CUSTOMER HOME</div><h1>What do you need help with?</h1><p>Describe a service need, review the details, and choose whether to continue.</p></div>
    </section>

    <section className="hero-grid">
      <div className="voice-card card">
        <div className="card-topline"><div className="section-label"><Sparkles size={15} /> NEW REQUEST</div><span className="privacy-note"><LockKeyhole size={13} /> Your address stays private</span></div>
        <div className="voice-content">
          <div className="voice-copy"><h2>What needs fixing?</h2><p>Speak in Telugu, Hindi or English. You can review everything before a worker is contacted.</p></div>
          <button className={`record-button ${isRecording ? 'recording' : ''}`} onClick={startVoiceCapture} aria-label={isRecording ? 'Listening' : t.speak}>
            <span className="record-ring" />{isRecording ? <Radio size={31} /> : <Mic size={31} />}<small>{isRecording ? 'Listening…' : 'Tap to speak'}</small>
          </button>
        </div>
        <div className="voice-hint"><Volume2 size={16} /><span>Describe the issue in Telugu, Hindi or English.</span></div>
        {voiceState !== 'idle' && <div className={`voice-state ${voiceState}`} role="status"><span>{voiceState === 'listening' ? (aiServerConfigured() && audioRecordingAvailable() ? 'Recording… tap again to transcribe securely.' : 'Listening… keep speaking naturally.') : voiceState === 'processing' ? 'Transcribing securely…' : voiceState === 'offline' ? 'Offline: voice provider unavailable. Your typed draft still works.' : 'Voice unavailable right now. Your typed draft still works.'}</span>{voiceState !== 'listening' && voiceState !== 'processing' && <button className="ghost-button" onClick={() => void startVoiceCapture()}>Try again</button>}</div>}
        {(showTypedFallback || hasTranscript) && <div className="transcript-block"><div className="transcript-head"><div><span className="status-dot green" /> {hasTranscript ? 'DESCRIPTION READY' : 'TYPE YOUR ISSUE'} <span className="confidence">Local rules only</span></div><button onClick={() => setShowTypedFallback(!showTypedFallback)}><MessageSquare size={14} /> {showTypedFallback ? 'Hide' : 'Edit words'}</button></div><textarea aria-label="Issue description" value={typedIssue} onChange={(e) => setTypedIssue(e.target.value)} onBlur={() => typedIssue.trim() && applyDescription(typedIssue, 'typed')} placeholder="Describe the issue in your own words" rows={3} /><button className="ghost-button" onClick={() => typedIssue.trim() && applyDescription(typedIssue, 'typed')}>Structure description</button></div>}
        <div className="photo-input"><label htmlFor="issue-photo">Optional issue photos</label><input id="issue-photo" type="file" accept="image/jpeg,image/png,image/webp" capture="environment" multiple onChange={(e) => void handlePhotoFiles(e.target.files)} /><small>{photoName ? `${photoPreviews.length} photo${photoPreviews.length === 1 ? '' : 's'} selected. Images are not stored in local storage.` : 'Capture with camera or choose from your gallery. Up to three JPG, PNG or WEBP images.'}</small>{photoPreviews.length > 0 && <div className="photo-preview-grid" aria-label="Selected photo previews">{photoPreviews.map((src: string, index: number) => <img key={src} src={src} alt={`Selected issue photo ${index + 1}`} />)}</div>}{photoBusy && <span className="form-status" role="status">Checking the visible image securely…</span>}{photoClassification && <div className="photo-review" role="status"><strong>Assistive observation: {photoClassification.candidateCategory}</strong><span>{photoClassification.observations.join('. ')}</span><small>{photoClassification.confidence < 0.6 || photoClassification.needsHumanReview ? 'Uncertain — review and edit the category and description manually.' : 'Review this suggestion before confirming.'}</small><em>{photoClassification.disclaimer}</em></div>}{photoError && <span className="form-error">{photoError}</span>}</div>
        <section className="location-consent" aria-labelledby="location-heading">
          <div><span className="section-label"><LockKeyhole size={14} /> PRIVATE MATCHING LOCATION</span><h3 id="location-heading">Where should workers travel?</h3><p>We use your coordinates only to check worker service areas and calculate an approximate distance. Your exact coordinates stay in a private database record and are not shown to workers. Nothing is collected until you choose one of the options below.</p></div>
          <button type="button" className="secondary-button" onClick={() => void requestLocation()} disabled={locationState === 'requesting'}><MapPin size={16} /> {locationState === 'requesting' ? 'Requesting permission…' : 'Use my device location'}</button>
          <details><summary>Enter coordinates manually instead</summary><div className="manual-location-fields"><label htmlFor="manual-latitude">Latitude <input id="manual-latitude" inputMode="decimal" value={manualLatitude} onChange={(event) => { setManualLatitude(event.target.value); setPrivateLocation(null); setLocationState('idle'); }} placeholder="-90 to 90" /></label><label htmlFor="manual-longitude">Longitude <input id="manual-longitude" inputMode="decimal" value={manualLongitude} onChange={(event) => { setManualLongitude(event.target.value); setPrivateLocation(null); setLocationState('idle'); }} placeholder="-180 to 180" /></label><button type="button" className="ghost-button" onClick={useManualLocation}>Use these coordinates</button></div></details>
          {locationState === 'denied' && <p role="status">Permission denied. You can try again in browser settings or enter coordinates manually.</p>}
          {locationState === 'error' && <p role="status">Location unavailable or invalid. Try again or enter valid coordinates manually.</p>}
          {locationState === 'ready' && privateLocation && <p role="status">Private location ready for this request. Coordinates are held in memory only until request creation.</p>}
        </section>
        <div className="category-row"><span>Or choose a category</span><div className="category-chips">{categoryData.map(({ label, local, icon: Icon, color }) => <button key={label} className={`category-chip ${selectedCategory === label ? 'selected' : ''}`} onClick={() => chooseCategory(label)}><span className={`category-icon ${color}`}><Icon size={16} /></span><span>{label}</span><small>{local}</small></button>)}</div></div>
        {needsClarification && <div className="clarification-note" role="alert"><strong>Which kind of repair do you need?</strong><p>This description is unclear or points to more than one category. Choose a category below or add a detail before continuing.</p></div>}
        {hasTranscript && <div className="confirmation-panel"><div className="confirm-header"><div><span className="section-label"><Sparkles size={14} /> REQUEST SUMMARY</span><h3>Review and confirm</h3></div><span className="ai-badge">Suggestions only</span></div><div className="confirm-grid"><ConfirmField label="Category" value={job.trade} icon={<Wrench size={15} />} /><ConfirmField label="Issue" value={job.issue} icon={<MessageSquare size={15} />} /><ConfirmField label="Urgency" value={job.urgency} icon={<Clock3 size={15} />} accent="orange" /><ConfirmField label="Language" value={job.language} icon={<Languages size={15} />} /></div><div className="confirm-actions"><button className="ghost-button" onClick={() => showToast('Choose any category below to correct the suggestion')}><Settings2 size={16} /> Change category</button><button className="primary-button" onClick={publishRequest}>{t.publish} <ArrowRight size={17} /></button></div></div>}
      </div>
      <div className="side-stack">
        <div className="safety-card card"><div className="safety-icon"><Shield size={22} /></div><div><span className="section-label">SAFETY FIRST</span><h3>Something dangerous?</h3><p>Gas smell, fire or live wires need emergency guidance—not a normal booking.</p><button className="text-button" onClick={() => showToast('Safety center opened from the sidebar')}>Open safety center <ArrowRight size={15} /></button></div></div>
        <div className="trust-card card"><div className="trust-header"><div><span className="section-label">PRIVACY</span><h3>Your exact address stays private</h3></div><LockKeyhole size={22} /></div><p>Exact customer addresses are not shown to workers.</p></div>
      </div>
    </section>

  </>;
}

function ConfirmField({ label, value, icon, accent }: { label: string; value: string; icon: ReactNode; accent?: string }) {
  return <div className={`confirm-field ${accent || ''}`}><span>{icon} {label}</span><strong>{value}</strong></div>;
}

function RecommendationsPanel({ isPublished, safety, workers: candidates, loading, error, selectedWorkerId, onSelect }: { isPublished: boolean; safety: boolean; workers: WorkerRecommendation[]; loading: boolean; error: string; selectedWorkerId: string; onSelect: (workerId: string) => void }) {
  if (!isPublished || safety) return null;
  return <section className="recommendation-section" aria-labelledby="recommendation-heading">
    <div className="recommendation-heading"><div><span className="eyebrow">SUITABLE WORKERS</span><h2 id="recommendation-heading">Recommendations for your request</h2><p>Sorted by nearby distance after verified skill, current availability and service-radius checks.</p></div></div>
    {loading && <p role="status">Checking eligible workers through the configured matching service…</p>}
    {error && <p className="recommendation-empty" role="status">{error} Exact addresses are not shown in recommendations.</p>}
    {!loading && !error && candidates.length === 0 && <p className="recommendation-empty" role="status">No matching verified and currently available workers were returned for this service area. No worker has been assigned.</p>}
    <div className="recommendation-grid">{candidates.map((worker) => <article className="recommendation-card card" key={worker.workerId}>
      <div className="recommendation-card-head"><div className="avatar avatar-teal" aria-hidden="true">{worker.displayName.split(/\s+/).slice(0, 2).map((name) => name[0]).join('').toUpperCase()}</div><div><h3>{worker.displayName}</h3><p>{worker.category} · {worker.distanceKm.toFixed(1)} km away</p></div><BadgeCheck size={17} aria-label="Verified worker" /></div>
      <p className="worker-experience">{worker.experienceYears} years’ experience listed on profile</p>
      <ul>{worker.reasons.map((reason) => <li key={reason}>{reason}</li>)}</ul>
      <p className="no-rating-note">No rating shown: genuine rating data is not available from this integration.</p>
      <button className={selectedWorkerId === worker.workerId ? 'secondary-button selected-worker' : 'primary-button'} onClick={() => onSelect(worker.workerId)} aria-pressed={selectedWorkerId === worker.workerId}>{selectedWorkerId === worker.workerId ? 'Preference saved' : 'Prefer this worker'}</button>
    </article>)}</div>
    {selectedWorkerId && <p className="preference-note" role="status">Your preference is non-binding. It does not assign a worker.</p>}
  </section>;
}

function CustomerRequests({ isPublished, job, onNew, onCancel }: { isPublished: boolean; job: ServiceJob; onNew: () => void; onCancel: () => void }) {
  const safety = job.status === 'safety_escalated';
  return <><section className="page-heading"><div><div className="eyebrow">CUSTOMER HOME</div><h1>My requests</h1><p>Requests saved on this device appear here.</p></div><button className="primary-button" onClick={onNew}><Plus size={17} /> New request</button></section><div className="request-layout"><div className="request-main">{isPublished ? <div className="active-request card"><div className="request-status-line"><span className={`status-pill ${safety ? 'review' : 'searching'}`}><span /> {safety ? 'Safety review required' : 'Saved on this device'}</span></div><div className="request-title"><div className="category-icon teal"><Wrench size={21} /></div><div><h2>{job.issue}</h2><p>{job.trade} · {job.urgency} urgency · {job.language}</p></div></div>{safety ? <div className="matching-note"><div className="pulse-icon"><Siren size={17} /></div><div><strong>Ordinary matching is blocked</strong><p>Review the safety center guidance and contact emergency services if there is immediate danger.</p></div></div> : <div className="matching-note"><div className="pulse-icon"><Radio size={17} /></div><div><strong>Local device preview</strong><p>No workers were contacted. A configured backend is required for matching.</p></div></div>}<div className="request-actions">{!safety && <button className="ghost-button" onClick={onCancel}><X size={16} /> Cancel request</button>}</div></div> : <div className="empty-request card"><div className="empty-illustration"><Radio size={28} /></div><h2>No active requests</h2><p>Requests you create on this device will appear here.</p><button className="primary-button" onClick={onNew}><Plus size={17} /> Create a request</button></div>}<div className="section-heading compact"><div><span className="eyebrow">REQUEST HISTORY</span><h2>Past requests</h2></div></div><div className="empty-request card"><p>No past requests are available in this preview.</p></div></div><aside className="request-aside"><div className="small-trust-card card"><ShieldCheck size={22} /><h3>Your privacy, built in</h3><p>Your exact address is never shown to workers.</p><div className="mini-rule" /><span><LockKeyhole size={14} /> Private by default</span></div><div className="help-card card"><Headphones size={20} /><div><strong>Need help speaking?</strong><p>A family member may assist you with describing a request.</p></div></div></aside></div></>;
}
function CustomerSafety({ onBack }: { onBack: () => void }) {
  const dangers = [{ icon: Zap, title: 'Live wires or shock', body: 'Switch off the main power only if it is safe. Do not touch exposed wires.' }, { icon: CircleAlert, title: 'Gas smell or leak', body: 'Do not light a match or operate switches. Move outside and call emergency services.' }, { icon: Siren, title: 'Fire or structural danger', body: 'Leave the area immediately. Ordinary worker matching is not an emergency response.' }];
  return <><section className="page-heading"><div><div className="eyebrow">SAFETY CENTER</div><h1>When something feels unsafe</h1><p>Skill Setu can help you find a worker, but it is not a replacement for emergency services.</p></div><button className="secondary-button" onClick={onBack}><ArrowRight size={16} className="rotate-180" /> Back to home</button></section><div className="emergency-banner"><div className="emergency-badge"><Siren size={21} /></div><div><strong>If there is immediate danger</strong><p>Move away, warn others nearby, and contact your local emergency service. Do not wait for a worker match. This preview cannot place calls.</p></div></div><div className="danger-grid">{dangers.map(({ icon: Icon, title, body }) => <div className="danger-card card" key={title}><div className="danger-icon"><Icon size={20} /></div><h3>{title}</h3><p>{body}</p></div>)}</div><div className="safety-principles card"><div><span className="section-label">SETU PROMISE</span><h2>Human confirmation stays in the loop.</h2><p>AI can help translate or structure what you say. It does not make safety-critical decisions on its own.</p></div><div className="principle-list"><span><CheckCircle2 size={17} /> Confirm before publish</span><span><CheckCircle2 size={17} /> Escalate dangerous jobs</span><span><CheckCircle2 size={17} /> Report or block abuse</span></div></div></>;
}

function WorkerView({ activeView }: { activeView: View }) {
  return <><section className="page-heading"><div><div className="eyebrow">WORKER VIEW · PREVIEW</div><h1>{activeView === 'jobs' ? 'Job alerts' : 'Worker overview'}</h1><p>Worker requests and availability are not connected in this preview.</p></div></section><section className="empty-request card"><h2>No worker requests available</h2><p>This preview does not contain sample jobs or worker activity.</p></section></>;
}

function AdminView() {
  return <section className="page-heading"><div><div className="eyebrow">ADMIN VIEW · PREVIEW</div><h1>Admin tools are not available here</h1><p>This preview does not include admin controls or sample operational records.</p></div></section>;
}

export default App;
