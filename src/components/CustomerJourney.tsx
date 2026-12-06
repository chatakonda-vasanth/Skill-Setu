import type { ChangeEvent } from 'react';
import { useRef } from 'react';
import { AirVent, ArrowLeft, ArrowRight, Camera, CheckCircle2, Droplets, Hammer, Images, MapPin, Mic, Paintbrush, Refrigerator, RotateCcw, ShieldCheck, Wrench, Zap, X } from 'lucide-react';
import type { Language, ServiceJob } from '../lib/domain';
import type { PhotoClassification } from '../lib/ai';

export type CustomerScreen = 'home' | 'jobs' | 'create' | 'review' | 'location' | 'posted' | 'error';
type VoiceState = 'idle' | 'listening' | 'processing' | 'error' | 'offline';
type LocationState = 'idle' | 'requesting' | 'ready' | 'denied' | 'timeout' | 'unavailable' | 'invalid' | 'invalid-manual' | 'unsupported';

type Props = {
  screen: CustomerScreen;
  language: Language;
  isDark: boolean;
  job: ServiceJob;
  savedJobs: ServiceJob[];
  localMode: boolean;
  isRecording: boolean;
  voiceState: VoiceState;
  description: string;
  category: string;
  photoError: string;
  photoPreviews: string[];
  photoBusy: boolean;
  photoClassification: PhotoClassification | null;
  needsClarification: boolean;
  locationState: LocationState;
  privateLocationReady: boolean;
  latitude: string;
  longitude: string;
  preferredTime: string;
  busy: boolean;
  errorMessage: string;
  onNavigate: (screen: CustomerScreen, category?: string) => void;
  onDescriptionChange: (value: string) => void;
  onCategoryChange: (value: string) => void;
  onUrgencyChange: (value: ServiceJob['urgency']) => void;
  onPreferredTimeChange: (value: string) => void;
  onStartVoice: () => void;
  onPhotosSelected: (files: FileList | null) => void;
  onRemovePhoto: (index: number) => void;
  onContinueToReview: () => void;
  onConfirmReview: () => void;
  onEditManually: () => void;
  onUseCurrentLocation: () => void;
  onLatitudeChange: (value: string) => void;
  onLongitudeChange: (value: string) => void;
  onUseManualLocation: () => void;
  onSubmit: () => void;
  onRetry: () => void;
};

const categories = [
  { value: 'Plumbing', label: { EN: 'Plumbing', TE: 'నీటి పని', HI: 'प्लंबिंग' }, icon: Droplets },
  { value: 'Electrical', label: { EN: 'Electrical', TE: 'విద్యుత్', HI: 'इलेक्ट्रिकल' }, icon: Zap },
  { value: 'Carpentry', label: { EN: 'Carpentry', TE: 'వడ్రంగి', HI: 'बढ़ईगीरी' }, icon: Hammer },
  { value: 'Appliance repair', label: { EN: 'Appliance', TE: 'పరికరాలు', HI: 'उपकरण' }, icon: Refrigerator },
  { value: 'AC repair', label: { EN: 'AC', TE: 'ఏసీ', HI: 'एसी' }, icon: AirVent },
  { value: 'Painting', label: { EN: 'Painting', TE: 'పెయింటింగ్', HI: 'पेंटिंग' }, icon: Paintbrush },
] as const;

export const customerJourneyCopy = {
  EN: {
    home: 'Customer Home', greeting: 'Welcome', homeBody: 'Tell us what service you need. You can check every detail before saving.', request: 'Request a service', categories: 'Choose a service', myJobs: 'My jobs', noJobs: 'No requests are saved on this device yet.', create: 'Create a request', speak: 'Speak your request', listening: 'Listening…', processing: 'Transcribing…', voiceOffline: 'Offline. You can type your request.', voiceError: 'Voice is unavailable. You can type your request.', typeLabel: 'Describe what you need', typePlaceholder: 'Describe the issue in your own words', photos: 'Add photos (optional)', photoHint: 'Choose up to 3 JPG, PNG or WEBP photos. Photos remain in memory until you leave this request.', photoBusy: 'Checking photo…', continue: 'Continue to review', review: 'Check your request', aiBanner: 'Suggested by AI. Please check before submitting.', manualBanner: 'AI suggestions are unavailable. Review and edit the request manually.', advice: 'Suggestions are advisory. Nothing is posted until you confirm.', category: 'Category', description: 'Description', urgency: 'Urgency', normal: 'Normal', high: 'High', preferred: 'Preferred time (optional)', noPreference: 'No preference', morning: 'Morning', afternoon: 'Afternoon', evening: 'Evening', prefNote: 'This preference is kept only for this session; the current request service does not save it.', clarify: 'Please clarify your request', clarifyBody: 'Choose the correct category and edit the description so the request is clear.', photoObservation: 'Photo observation (advisory)', nonDiagnostic: 'Photo observations are suggestions only and are not a diagnosis. Please check them yourself.', edit: 'Edit manually', confirm: 'Confirm and post', location: 'Location', privateArea: 'Private service area', locationBody: 'Your device location is requested only when you tap the button. Coordinates stay in memory only.', current: 'Use my current location', requesting: 'Requesting location…', latitude: 'Latitude', longitude: 'Longitude', manual: 'Use these coordinates', manualCoords: 'Enter coordinates manually', ready: 'Location is ready in memory for this request.', denied: 'Location permission was denied. You can try again in browser settings or enter coordinates manually.', timeout: 'The location request timed out. Try again or enter coordinates manually.', unavailable: 'Location is unavailable right now. Try again or enter coordinates manually.', invalid: 'The device returned invalid coordinates. Try again or enter valid coordinates manually.', unsupported: 'This device does not provide location. Enter coordinates manually if needed.', invalidManual: 'Enter a valid latitude and longitude.', localSkip: 'In local device mode, requests are saved on this device and are not sent to workers. You can save without adding a location.', saveLocal: 'Save on this device', saveRemote: 'Save request', posted: 'Request saved', localSuccess: 'This request is saved on this device only. It has not been sent to any worker.', remoteSuccess: 'Your request was saved. No worker has been assigned.', jobs: 'My jobs', homeButton: 'Go to Home', retry: 'Retry', errorTitle: 'We could not save this request.', genericError: 'Please try again. Your request has not been confirmed as saved.', saving: 'Saving…', back: 'Back', statusLocal: 'Saved on this device', noLocation: 'Location has not been added.', camera: 'Camera', gallery: 'Gallery', removePhoto: 'Remove photo', photoCount: (count: number) => `${count} of 3 photos`, photoLimitError: 'You can add up to 3 photos. Remove a photo before adding another.', photoTypeError: 'Choose JPG, PNG or WEBP photos, each 8 MB or smaller.', photoError: 'Photo could not be checked. Choose a category and describe the issue manually.', photoSourceNote: 'AI observation is shown in the language returned by the service.', categoryUntranslated: 'Uncategorized service', eyebrow: 'SKILL SETU',
  },
  TE: {
    home: 'కస్టమర్ హోమ్', greeting: 'స్వాగతం', homeBody: 'మీకు కావలసిన సేవను వివరించండి. సేవ్ చేసే ముందు ప్రతి వివరాన్ని పరిశీలించండి.', request: 'సేవను అభ్యర్థించండి', categories: 'సేవను ఎంచుకోండి', myJobs: 'నా అభ్యర్థనలు', noJobs: 'ఈ పరికరంలో ఇంకా అభ్యర్థనలు సేవ్ కాలేదు.', create: 'అభ్యర్థన సృష్టించండి', speak: 'మీ అభ్యర్థనను చెప్పండి', listening: 'వింటోంది…', processing: 'లిప్యంతరీకరణ జరుగుతోంది…', voiceOffline: 'ఆఫ్‌లైన్. మీ అభ్యర్థనను టైప్ చేయండి.', voiceError: 'వాయిస్ అందుబాటులో లేదు. మీ అభ్యర్థనను టైప్ చేయండి.', typeLabel: 'మీకు ఏమి కావాలో వివరించండి', typePlaceholder: 'సమస్యను మీ మాటల్లో వివరించండి', photos: 'ఫోటోలు జోడించండి (ఐచ్ఛికం)', photoHint: 'గరిష్ఠంగా 3 JPG, PNG లేదా WEBP ఫోటోలు ఎంచుకోండి. ఈ అభ్యర్థన నుంచి బయటకు వెళ్లే వరకు ఫోటోలు మెమరీలోనే ఉంటాయి.', photoBusy: 'ఫోటోను తనిఖీ చేస్తోంది…', continue: 'సమీక్షకు కొనసాగండి', review: 'మీ అభ్యర్థనను తనిఖీ చేయండి', aiBanner: 'AI సూచించింది. సమర్పించే ముందు దయచేసి తనిఖీ చేయండి.', manualBanner: 'AI సూచనలు అందుబాటులో లేవు. అభ్యర్థనను మాన్యువల్‌గా తనిఖీ చేసి సవరించండి.', advice: 'సూచనలు సలహా మాత్రమే. మీరు నిర్ధారించే వరకు ఏదీ పోస్ట్ కాదు.', category: 'వర్గం', description: 'వివరణ', urgency: 'అత్యవసరం', normal: 'సాధారణం', high: 'అధికం', preferred: 'కావలసిన సమయం (ఐచ్ఛికం)', noPreference: 'ప్రాధాన్యత లేదు', morning: 'ఉదయం', afternoon: 'మధ్యాహ్నం', evening: 'సాయంత్రం', prefNote: 'ఈ ప్రాధాన్యత ఈ సెషన్‌లో మాత్రమే ఉంటుంది; ప్రస్తుత అభ్యర్థన సేవ దీన్ని సేవ్ చేయదు.', clarify: 'మీ అభ్యర్థనను స్పష్టం చేయండి', clarifyBody: 'సరైన వర్గాన్ని ఎంచుకుని అభ్యర్థన స్పష్టంగా ఉండేలా వివరాన్ని సవరించండి.', photoObservation: 'ఫోటో పరిశీలన (సలహా మాత్రమే)', nonDiagnostic: 'ఫోటో పరిశీలనలు సూచనలు మాత్రమే, నిర్ధారణ కాదు. దయచేసి మీరే తనిఖీ చేయండి.', edit: 'మాన్యువల్‌గా సవరించండి', confirm: 'నిర్ధారించి పోస్ట్ చేయండి', location: 'స్థానం', privateArea: 'ప్రైవేట్ సేవా ప్రాంతం', locationBody: 'మీరు బటన్ నొక్కినప్పుడే పరికర స్థానం కోరబడుతుంది. కోఆర్డినేట్లు మెమరీలోనే ఉంటాయి.', current: 'నా ప్రస్తుత స్థానాన్ని వాడండి', requesting: 'స్థానం కోరుతోంది…', latitude: 'అక్షాంశం', longitude: 'రేఖాంశం', manual: 'ఈ కోఆర్డినేట్లను వాడండి', manualCoords: 'కోఆర్డినేట్లను మాన్యువల్‌గా నమోదు చేయండి', ready: 'ఈ అభ్యర్థన కోసం స్థానం మెమరీలో సిద్ధంగా ఉంది.', denied: 'స్థాన అనుమతి నిరాకరించబడింది. బ్రౌజర్ సెట్టింగ్స్‌లో మళ్లీ ప్రయత్నించండి లేదా కోఆర్డినేట్లను నమోదు చేయండి.', timeout: 'స్థాన అభ్యర్థన సమయం ముగిసింది. మళ్లీ ప్రయత్నించండి లేదా కోఆర్డినేట్లను నమోదు చేయండి.', unavailable: 'ప్రస్తుతం స్థానం అందుబాటులో లేదు. మళ్లీ ప్రయత్నించండి లేదా కోఆర్డినేట్లను నమోదు చేయండి.', invalid: 'పరికరం చెల్లని కోఆర్డినేట్లను ఇచ్చింది. మళ్లీ ప్రయత్నించండి లేదా సరైన కోఆర్డినేట్లను నమోదు చేయండి.', unsupported: 'ఈ పరికరం స్థానం అందించదు. అవసరమైతే కోఆర్డినేట్లను నమోదు చేయండి.', invalidManual: 'చెల్లుబాటు అయ్యే అక్షాంశం, రేఖాంశం ఇవ్వండి.', localSkip: 'స్థానిక పరికర విధానంలో అభ్యర్థనలు ఈ పరికరంలోనే సేవ్ అవుతాయి; కార్మికులకు పంపబడవు. స్థానం జోడించకుండానే సేవ్ చేయవచ్చు.', saveLocal: 'ఈ పరికరంలో సేవ్ చేయండి', saveRemote: 'అభ్యర్థనను సేవ్ చేయండి', posted: 'అభ్యర్థన సేవ్ అయింది', localSuccess: 'ఈ అభ్యర్థన ఈ పరికరంలో మాత్రమే సేవ్ అయింది. ఏ కార్మికుడికీ పంపలేదు.', remoteSuccess: 'మీ అభ్యర్థన సేవ్ అయింది. ఏ కార్మికుడికీ కేటాయించలేదు.', jobs: 'నా అభ్యర్థనలు', homeButton: 'హోమ్‌కు వెళ్లండి', retry: 'మళ్లీ ప్రయత్నించండి', errorTitle: 'అభ్యర్థనను సేవ్ చేయలేకపోయాం.', genericError: 'మళ్లీ ప్రయత్నించండి. మీ అభ్యర్థన సేవ్ అయిందని ఇంకా నిర్ధారించలేదు.', saving: 'సేవ్ చేస్తోంది…', back: 'వెనక్కి', statusLocal: 'ఈ పరికరంలో సేవ్ అయింది', noLocation: 'స్థానం జోడించలేదు.', camera: 'కెమెరా', gallery: 'గ్యాలరీ', removePhoto: 'ఫోటోను తొలగించండి', photoCount: (count: number) => `3లో ${count} ఫోటోలు`, photoLimitError: 'గరిష్ఠంగా 3 ఫోటోలు జోడించవచ్చు. మరొకటి జోడించే ముందు ఒక ఫోటోను తొలగించండి.', photoTypeError: 'ప్రతి ఫోటో 8 MB లేదా అంతకంటే తక్కువ పరిమాణంలో JPG, PNG లేదా WEBPగా ఎంచుకోండి.', photoError: 'ఫోటోను తనిఖీ చేయలేకపోయాం. వర్గాన్ని ఎంచుకుని సమస్యను వివరించండి.', photoSourceNote: 'AI పరిశీలన సేవ అందించిన భాషలో చూపబడుతుంది.', categoryUntranslated: 'వర్గీకరించని సేవ', eyebrow: 'స్కిల్ సేతు',
  },
  HI: {
    home: 'ग्राहक होम', greeting: 'स्वागत है', homeBody: 'बताएँ कि आपको किस सेवा की ज़रूरत है। सेव करने से पहले हर विवरण जाँचें।', request: 'सेवा का अनुरोध करें', categories: 'सेवा चुनें', myJobs: 'मेरे अनुरोध', noJobs: 'इस डिवाइस पर अभी कोई अनुरोध सेव नहीं है।', create: 'अनुरोध बनाएँ', speak: 'अपना अनुरोध बोलें', listening: 'सुन रहा है…', processing: 'लिखित रूपांतरण जारी है…', voiceOffline: 'ऑफ़लाइन। अपना अनुरोध टाइप करें।', voiceError: 'आवाज़ उपलब्ध नहीं है। अपना अनुरोध टाइप करें।', typeLabel: 'अपनी ज़रूरत बताएँ', typePlaceholder: 'समस्या अपने शब्दों में बताएँ', photos: 'फ़ोटो जोड़ें (वैकल्पिक)', photoHint: 'अधिकतम 3 JPG, PNG या WEBP फ़ोटो चुनें। अनुरोध छोड़ने तक फ़ोटो मेमोरी में रहेंगी।', photoBusy: 'फ़ोटो जाँची जा रही है…', continue: 'जाँचने के लिए आगे बढ़ें', review: 'अपने अनुरोध की जाँच करें', aiBanner: 'AI का सुझाव। भेजने से पहले जाँचें।', manualBanner: 'AI सुझाव उपलब्ध नहीं हैं। अनुरोध को खुद जाँचें और संपादित करें।', advice: 'सुझाव केवल सलाह हैं। आपकी पुष्टि से पहले कुछ पोस्ट नहीं होगा।', category: 'श्रेणी', description: 'विवरण', urgency: 'तात्कालिकता', normal: 'सामान्य', high: 'अधिक', preferred: 'पसंदीदा समय (वैकल्पिक)', noPreference: 'कोई प्राथमिकता नहीं', morning: 'सुबह', afternoon: 'दोपहर', evening: 'शाम', prefNote: 'यह प्राथमिकता केवल इस सत्र में रहती है; मौजूदा अनुरोध सेवा इसे सेव नहीं करती।', clarify: 'कृपया अनुरोध स्पष्ट करें', clarifyBody: 'सही श्रेणी चुनें और विवरण संपादित करें ताकि अनुरोध स्पष्ट हो।', photoObservation: 'फ़ोटो अवलोकन (सलाह मात्र)', nonDiagnostic: 'फ़ोटो अवलोकन केवल सुझाव हैं, निदान नहीं। कृपया स्वयं जाँचें।', edit: 'खुद संपादित करें', confirm: 'पुष्टि करके पोस्ट करें', location: 'स्थान', privateArea: 'निजी सेवा क्षेत्र', locationBody: 'डिवाइस का स्थान केवल बटन दबाने पर माँगा जाएगा। निर्देशांक केवल मेमोरी में रहेंगे।', current: 'मेरी मौजूदा लोकेशन उपयोग करें', requesting: 'लोकेशन माँगी जा रही है…', latitude: 'अक्षांश', longitude: 'देशांतर', manual: 'इन निर्देशांकों का उपयोग करें', manualCoords: 'निर्देशांक स्वयं दर्ज करें', ready: 'इस अनुरोध के लिए लोकेशन मेमोरी में तैयार है।', denied: 'लोकेशन अनुमति अस्वीकृत हुई। ब्राउज़र सेटिंग्स में फिर कोशिश करें या निर्देशांक लिखें।', timeout: 'लोकेशन अनुरोध का समय समाप्त हुआ। फिर कोशिश करें या निर्देशांक लिखें।', unavailable: 'अभी लोकेशन उपलब्ध नहीं है। फिर कोशिश करें या निर्देशांक लिखें।', invalid: 'डिवाइस ने अमान्य निर्देशांक दिए। फिर कोशिश करें या सही निर्देशांक लिखें।', unsupported: 'यह डिवाइस लोकेशन नहीं देता। ज़रूरत हो तो निर्देशांक लिखें।', invalidManual: 'मान्य अक्षांश और देशांतर दर्ज करें।', localSkip: 'डिवाइस के स्थानीय मोड में अनुरोध इसी डिवाइस पर सेव होते हैं और वर्कर को नहीं भेजे जाते। लोकेशन के बिना भी सेव कर सकते हैं।', saveLocal: 'इस डिवाइस पर सेव करें', saveRemote: 'अनुरोध सेव करें', posted: 'अनुरोध सेव हुआ', localSuccess: 'यह अनुरोध केवल इस डिवाइस पर सेव हुआ है। किसी वर्कर को नहीं भेजा गया।', remoteSuccess: 'आपका अनुरोध सेव हुआ। किसी वर्कर को असाइन नहीं किया गया।', jobs: 'मेरे अनुरोध', homeButton: 'होम जाएँ', retry: 'फिर कोशिश करें', errorTitle: 'अनुरोध सेव नहीं हो सका।', genericError: 'फिर कोशिश करें। अनुरोध सेव होने की पुष्टि नहीं हुई है।', saving: 'सेव हो रहा है…', back: 'वापस', statusLocal: 'इस डिवाइस पर सेव', noLocation: 'लोकेशन नहीं जोड़ी गई।', camera: 'कैमरा', gallery: 'गैलरी', removePhoto: 'फ़ोटो हटाएँ', photoCount: (count: number) => `3 में से ${count} फ़ोटो`, photoLimitError: 'अधिकतम 3 फ़ोटो जोड़ें। दूसरी जोड़ने से पहले एक फ़ोटो हटाएँ।', photoTypeError: 'हर फ़ोटो 8 MB या उससे कम की JPG, PNG या WEBP होनी चाहिए।', photoError: 'फ़ोटो की जाँच नहीं हो सकी। श्रेणी चुनें और समस्या बताएँ।', photoSourceNote: 'AI अवलोकन सेवा द्वारा लौटाई गई भाषा में दिखाया जाता है।', categoryUntranslated: 'अवर्गीकृत सेवा', eyebrow: 'स्किल सेतु',
  },
} as const;

function CameraIcon() { return <Camera size={18} aria-hidden="true" />; }
function ImageIcon() { return <Images size={18} aria-hidden="true" />; }

export function CustomerJourney(props: Props) {
  const t = customerJourneyCopy[props.language];
  const photoInput = useRef<HTMLInputElement>(null);
  const categoryLabel = (value: string) => categories.find((item) => item.value === value)?.label[props.language] ?? t.categoryUntranslated;
  const title = props.screen === 'home' ? t.home : props.screen === 'jobs' ? t.jobs : props.screen === 'create' ? t.create : props.screen === 'review' ? t.review : props.screen === 'location' ? t.location : props.screen === 'posted' ? t.posted : props.screen === 'error' ? t.errorTitle : t.home;
  const locationErrorCopy = { denied: t.denied, timeout: t.timeout, unavailable: t.unavailable, invalid: t.invalid, 'invalid-manual': t.invalidManual, unsupported: t.unsupported };

  const go = (screen: CustomerScreen, category?: string) => props.onNavigate(screen, category);
  return <div className={`customer-journey ${props.isDark ? 'dark' : ''}`} data-screen={props.screen} lang={props.language === 'TE' ? 'te-IN' : props.language === 'HI' ? 'hi-IN' : 'en'}>
    <section className="journey-heading" aria-labelledby="journey-title">
      <div><p className="journey-eyebrow">{t.eyebrow}</p><h1 id="journey-title">{title}</h1></div>
      {props.screen !== 'home' && props.screen !== 'posted' && props.screen !== 'error' && <button type="button" className="journey-back" onClick={() => go(props.screen === 'location' ? 'review' : props.screen === 'review' ? 'create' : 'home')} aria-label={t.back}><ArrowLeft size={18} />{t.back}</button>}
    </section>

    {props.screen === 'home' && <>
      <section className="journey-home-card card">
        <p className="section-label">{t.greeting}</p><h2>{t.homeBody}</h2>
        <button className="primary-button" type="button" onClick={() => go('create')}><Wrench size={18} />{t.request}</button>
      </section>
      <section className="journey-section" aria-labelledby="journey-categories"><h2 id="journey-categories">{t.categories}</h2><div className="journey-category-grid">
        {categories.map(({ value, label, icon: Icon }) => <button key={value} type="button" className="journey-category card" aria-label={label[props.language]} onClick={() => go('create', value)}><span><Icon size={22} /></span><strong>{label[props.language]}</strong></button>)}
      </div></section>
      <section className="journey-section" aria-labelledby="journey-my-jobs"><div className="journey-section-heading"><h2 id="journey-my-jobs">{t.myJobs}</h2><button type="button" className="journey-link" onClick={() => go('jobs')}>{t.jobs}<ArrowRight size={16} /></button></div>
        {props.savedJobs.length ? <div className="journey-saved-list">{props.savedJobs.slice(0, 3).map((savedJob) => <article className="journey-job-card card" key={savedJob.id}><strong>{categoryLabel(savedJob.trade)}</strong><p>{savedJob.issue}</p><small>{props.localMode ? t.statusLocal : t.remoteSuccess}</small></article>)}</div> : <p className="journey-empty card">{t.noJobs}</p>}
      </section>
    </>}

    {props.screen === 'jobs' && <section className="journey-section" aria-label={t.myJobs}>{props.savedJobs.length ? <div className="journey-saved-list">{props.savedJobs.map((savedJob) => <article className="journey-job-card card" key={savedJob.id}><strong>{categoryLabel(savedJob.trade)}</strong><p>{savedJob.issue}</p><small>{props.localMode ? t.statusLocal : t.remoteSuccess}</small></article>)}</div> : <p className="journey-empty journey-jobs-empty card">{t.noJobs}</p>}<button type="button" className="primary-button" onClick={() => go('create')}>{t.request}</button></section>}

    {props.screen === 'create' && <section className="journey-panel card" aria-label={t.create}>
      <button type="button" className={`record-button ${props.isRecording ? 'recording' : ''}`} onClick={props.onStartVoice} aria-label={props.isRecording ? t.listening : t.speak}><Mic size={24} /><span>{props.isRecording ? t.listening : t.speak}</span></button>
      {props.voiceState !== 'idle' && <p className="journey-status" role="status">{props.voiceState === 'listening' ? t.listening : props.voiceState === 'processing' ? t.processing : props.voiceState === 'offline' ? t.voiceOffline : t.voiceError}</p>}
      <label className="journey-label" htmlFor="journey-description">{t.typeLabel}</label>
      <textarea id="journey-description" value={props.description} onChange={(event) => props.onDescriptionChange(event.target.value)} maxLength={500} placeholder={t.typePlaceholder} rows={5} aria-describedby={props.errorMessage ? 'journey-error' : undefined} />
      {props.errorMessage && <p id="journey-error" className="journey-error" role="alert">{props.errorMessage}</p>}
      <span className="journey-label">{t.photos}</span>
      <input ref={photoInput} id="journey-photos" className="journey-file-input" type="file" aria-label={t.photos} accept="image/jpeg,image/png,image/webp" multiple onChange={(event: ChangeEvent<HTMLInputElement>) => { props.onPhotosSelected(event.target.files); event.currentTarget.value = ''; }} />
      <div className="journey-photo-actions"><button type="button" className="secondary-button" onClick={() => { if (photoInput.current) photoInput.current.setAttribute('capture', 'environment'); photoInput.current?.click(); }}><CameraIcon />{t.camera}</button><button type="button" className="secondary-button" onClick={() => { photoInput.current?.removeAttribute('capture'); photoInput.current?.click(); }}><ImageIcon />{t.gallery}</button><span aria-live="polite">{t.photoCount(props.photoPreviews.length)}</span></div>
      <p className="journey-muted">{t.photoHint}</p>
      {props.photoPreviews.length > 0 && <div className="journey-photo-grid" aria-label={t.photos}>{props.photoPreviews.map((src, index) => <div className="journey-photo-item" key={`${src}-${index}`}><img src={src} alt={`${t.photos} ${index + 1}`} /><button type="button" className="journey-photo-remove" aria-label={`${t.removePhoto} ${index + 1}`} onClick={() => props.onRemovePhoto(index)}><X size={18} /></button></div>)}</div>}
      {props.photoBusy && <p role="status" className="journey-status">{t.photoBusy}</p>}
      {props.photoError && <p role="alert" className="journey-error">{props.photoError}</p>}
      <button type="button" className="primary-button" onClick={props.onContinueToReview} disabled={props.photoBusy}>{t.continue}<ArrowRight size={18} /></button>
    </section>}

    {props.screen === 'review' && <section className="journey-panel card" aria-label={t.review}>
      <div className={`journey-advisory ${props.job.classificationSource === 'ai-suggestion' ? 'ai' : ''}`} role="note"><ShieldCheck size={19} /><span>{props.job.classificationSource === 'ai-suggestion' ? t.aiBanner : t.manualBanner}<small>{t.advice}</small></span></div>
      {props.needsClarification && <div className="journey-clarify" role="alert"><strong>{t.clarify}</strong><p>{t.clarifyBody}</p></div>}
      <label className="journey-label" htmlFor="review-category">{t.category}</label>
      <select id="review-category" value={props.category} onChange={(event) => props.onCategoryChange(event.target.value)}>{categories.map(({ value, label }) => <option key={value} value={value}>{label[props.language]}</option>)}</select>
      <label className="journey-label" htmlFor="review-description">{t.description}</label>
      <textarea id="review-description" value={props.description} onChange={(event) => props.onDescriptionChange(event.target.value)} maxLength={500} rows={4} />
      <label className="journey-label" htmlFor="review-urgency">{t.urgency}</label>
      <select id="review-urgency" value={props.job.urgency} onChange={(event) => props.onUrgencyChange(event.target.value as ServiceJob['urgency'])}><option value="Normal">{t.normal}</option><option value="High">{t.high}</option></select>
      <label className="journey-label" htmlFor="review-preferred-time">{t.preferred}</label>
      <select id="review-preferred-time" value={props.preferredTime} onChange={(event) => props.onPreferredTimeChange(event.target.value)}><option value="">{t.noPreference}</option><option value="morning">{t.morning}</option><option value="afternoon">{t.afternoon}</option><option value="evening">{t.evening}</option></select>
      <p className="journey-muted">{t.prefNote}</p>
      {props.photoClassification && <aside className="journey-photo-note"><strong>{t.photoObservation}</strong><p>{props.photoClassification.observations.join('. ')}</p><small>{t.nonDiagnostic} {t.photoSourceNote}</small></aside>}
      {props.errorMessage && <p id="review-error" className="journey-error" role="alert">{props.errorMessage}</p>}
      <div className="journey-actions"><button type="button" className="secondary-button" onClick={props.onEditManually}>{t.edit}</button><button type="button" className="primary-button" onClick={props.onConfirmReview}>{t.confirm}<ArrowRight size={18} /></button></div>
    </section>}

    {props.screen === 'location' && <section className="journey-panel card" aria-labelledby="location-heading">
      <h2 id="location-heading">{t.privateArea}</h2><p>{t.locationBody}</p>
      <button type="button" className="secondary-button" onClick={props.onUseCurrentLocation} disabled={props.locationState === 'requesting'}><MapPin size={18} />{props.locationState === 'requesting' ? t.requesting : t.current}</button>
      <div className="journey-manual-coordinates"><h3>{t.manualCoords}</h3><div className="journey-coordinates"><label className="journey-label" htmlFor="journey-latitude">{t.latitude}<input id="journey-latitude" inputMode="decimal" value={props.latitude} onChange={(event) => props.onLatitudeChange(event.target.value)} /></label><label className="journey-label" htmlFor="journey-longitude">{t.longitude}<input id="journey-longitude" inputMode="decimal" value={props.longitude} onChange={(event) => props.onLongitudeChange(event.target.value)} /></label><button type="button" className="secondary-button" onClick={props.onUseManualLocation}>{t.manual}</button></div></div>
      {props.locationState === 'ready' && props.privateLocationReady && <p role="status" className="journey-status">{t.ready}</p>}
      {props.locationState in locationErrorCopy && <p role="alert" className="journey-error">{locationErrorCopy[props.locationState as keyof typeof locationErrorCopy]}</p>}
      {props.localMode && <p className="journey-muted">{t.localSkip}</p>}
      {!props.localMode && <p className="journey-muted">{t.privateArea}</p>}
      <button type="button" className="primary-button" onClick={props.onSubmit} disabled={props.busy || (!props.localMode && !props.privateLocationReady)}>{props.busy ? t.saving : props.localMode ? t.saveLocal : t.saveRemote}<ArrowRight size={18} /></button>
    </section>}

    {props.screen === 'posted' && <section className="journey-result card" aria-label={t.posted}><span className="journey-result-icon"><CheckCircle2 size={32} /></span><p>{props.localMode ? t.localSuccess : t.remoteSuccess}</p><button type="button" className="primary-button" onClick={() => go('home')}>{t.homeButton}</button><button type="button" className="secondary-button" onClick={() => go('jobs')}>{t.jobs}</button></section>}

    {props.screen === 'error' && <section className="journey-result card" aria-label={t.errorTitle}><p role="alert">{props.errorMessage || t.genericError}</p><button type="button" className="primary-button" onClick={props.onRetry} disabled={props.busy}><RotateCcw size={18} />{props.busy ? t.saving : t.retry}</button><button type="button" className="secondary-button" onClick={() => go('home')}>{t.homeButton}</button></section>}
  </div>;
}
