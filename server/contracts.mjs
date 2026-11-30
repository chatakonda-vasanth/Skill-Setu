const categoryAliases = new Map([
  ['plumbing', 'Plumbing'], ['plumber', 'Plumbing'], ['electrical', 'Electrical'], ['electrician', 'Electrical'],
  ['ac repair', 'AC repair'], ['air conditioning', 'AC repair'], ['hvac', 'AC repair'], ['carpentry', 'Carpentry'], ['carpenter', 'Carpentry'],
  ['painting', 'Painting'], ['painter', 'Painting'], ['appliance repair', 'Appliance repair'], ['appliance', 'Appliance repair'], ['appliance technician', 'Appliance repair']
]);
function canonicalCategory(value) { return typeof value === 'string' ? categoryAliases.get(value.trim().toLowerCase()) : undefined; }
const urgencies = new Set(['routine', 'soon', 'urgent', 'emergency']);
const languages = new Set(['en', 'te', 'hi']);
const safetyReasons = new Set(['gas', 'fire', 'electrical', 'structural']);

export function supportedLanguage(language) {
  return typeof language === 'string' && languages.has(language);
}

export function validateTranscriptionResponse(value) {
  const text = typeof value?.text === 'string' ? value.text.trim() : '';
  const language = value?.language;
  if (!text || text.length > 5000 || !supportedLanguage(language) || !['transcribe', 'translate', 'verbatim', 'translit', 'codemix'].includes(value?.mode)) return { ok: false, message: 'Provider transcription did not satisfy the response contract.' };
  return { ok: true, data: { text, language, mode: value.mode, confidence: typeof value.confidence === 'number' ? Math.max(0, Math.min(1, value.confidence)) : undefined, providerRequestId: typeof value.providerRequestId === 'string' ? value.providerRequestId : undefined } };
}

export function validateJobExtraction(value) {
  const schedule = value?.schedule;
  const validSchedule = schedule === undefined || (schedule && typeof schedule === 'object' && !Array.isArray(schedule) && Object.values(schedule).every((item) => item === undefined || item === null || typeof item === 'string' && item.length <= 120));
  const serviceCategory = canonicalCategory(value?.serviceCategory);
  const valid = Boolean(serviceCategory) && typeof value?.problemDescription === 'string' && value.problemDescription.trim().length >= 8 && value.problemDescription.trim().length <= 500 && urgencies.has(value?.urgency) && Array.isArray(value?.missingFields) && value.missingFields.length <= 10 && value.missingFields.every((item) => typeof item === 'string' && item.length <= 80) && typeof value?.confidence === 'number' && value.confidence >= 0 && value.confidence <= 1 && value?.needsConfirmation === true && validSchedule;
  if (!valid) return { ok: false, message: 'AI extraction did not satisfy the required review contract.' };
  return { ok: true, data: { serviceCategory, problemDescription: value.problemDescription.trim(), urgency: value.urgency, schedule, missingFields: value.missingFields.map((item) => item.trim()), confidence: value.confidence, needsConfirmation: true, providerRequestId: typeof value.providerRequestId === 'string' ? value.providerRequestId : undefined } };
}

export function aiFailure(code, message, retryable = false, status = 503) {
  return { status, body: { data: null, error: { code, message, retryable } } };
}

export function validatePhotoClassification(value) {
  const candidateCategory = canonicalCategory(value?.candidateCategory);
  const valid = Boolean(candidateCategory) && Array.isArray(value?.observations) && value.observations.length <= 10 && value.observations.every((item) => typeof item === 'string' && item.trim().length >= 1 && item.length <= 240) && Array.isArray(value?.possibleHazards) && value.possibleHazards.length <= 10 && value.possibleHazards.every((item) => safetyReasons.has(item)) && typeof value?.confidence === 'number' && value.confidence >= 0 && value.confidence <= 1 && typeof value?.needsHumanReview === 'boolean' && value?.disclaimer === 'AI observations are not a definitive safety diagnosis.';
  if (!valid) return { ok: false, message: 'Photo classification did not satisfy the safe observation contract.' };
  return { ok: true, data: { candidateCategory, observations: value.observations.map((item) => item.trim()), possibleHazards: value.possibleHazards, confidence: value.confidence, needsHumanReview: value.needsHumanReview, disclaimer: value.disclaimer, providerRequestId: typeof value.providerRequestId === 'string' ? value.providerRequestId : undefined } };
}
