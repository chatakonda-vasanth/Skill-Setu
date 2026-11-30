import type { Language, SafetyReason } from './domain';
import { parseServiceCategory } from './categories';

export type AiFailureCode = 'unavailable' | 'offline' | 'timeout' | 'rate_limited' | 'refused' | 'malformed' | 'provider_error';

export type AiFailure = {
  code: AiFailureCode;
  message: string;
  retryable: boolean;
  providerRequestId?: string;
};

export type AiResult<T> = { data: T; error: null } | { data: null; error: AiFailure };

export type SupportedAiLanguage = 'en' | 'te' | 'hi' | 'unknown';

export type TranscriptionResult = {
  text: string;
  language: SupportedAiLanguage;
  translatedText?: string;
  mode: 'transcribe' | 'translate' | 'verbatim' | 'translit' | 'codemix';
  confidence?: number;
  providerRequestId?: string;
};

export type JobUrgencyValue = 'routine' | 'soon' | 'urgent' | 'emergency';

export type JobExtraction = {
  serviceCategory: string;
  problemDescription: string;
  urgency: JobUrgencyValue;
  schedule?: { date?: string; time?: string; naturalLanguage?: string };
  missingFields: string[];
  confidence: number;
  needsConfirmation: true;
  providerRequestId?: string;
};

export type PhotoClassification = {
  candidateCategory: string;
  observations: string[];
  possibleHazards: SafetyReason[];
  confidence: number;
  needsHumanReview: boolean;
  disclaimer: 'AI observations are not a definitive safety diagnosis.';
  providerRequestId?: string;
};

export type WorkerRecommendation = {
  category: string;
  reason: string;
  confidence: number;
  requiredSkills: string[];
};

export type AssistantResponse = {
  message: string;
  language: SupportedAiLanguage;
  suggestedActions: string[];
  requiresHumanSupport: boolean;
  safetyNotice?: string;
  providerRequestId?: string;
};

export type SafetyAssessment = {
  riskLevel: 'low' | 'uncertain' | 'high';
  signals: string[];
  immediateGuidance: string[];
  escalationRequired: boolean;
  uncertainty: string;
  disclaimer: 'AI output is guidance, not a definitive safety diagnosis.';
  providerRequestId?: string;
};

const supportedLanguages = new Set<SupportedAiLanguage>(['en', 'te', 'hi', 'unknown']);
const urgencyValues = new Set<JobUrgencyValue>(['routine', 'soon', 'urgent', 'emergency']);
const safetyReasons = new Set<SafetyReason>(['gas', 'fire', 'electrical', 'structural']);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function boundedString(value: unknown, min: number, max: number): value is string {
  return typeof value === 'string' && value.trim().length >= min && value.trim().length <= max;
}

function confidence(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1;
}

function stringArray(value: unknown, maxItems: number, maxLength: number): value is string[] {
  return Array.isArray(value) && value.length <= maxItems && value.every((item) => boundedString(item, 1, maxLength));
}

export function validateTranscription(value: unknown): AiResult<TranscriptionResult> {
  if (!isRecord(value) || !boundedString(value.text, 1, 5000) || typeof value.language !== 'string' || !supportedLanguages.has(value.language as SupportedAiLanguage) || typeof value.mode !== 'string' || !['transcribe', 'translate', 'verbatim', 'translit', 'codemix'].includes(value.mode)) {
    return malformed('The speech provider returned an invalid transcript.');
  }
  if (value.confidence !== undefined && !confidence(value.confidence)) return malformed('The speech provider returned an invalid confidence value.');
  return { data: { text: value.text.trim(), language: value.language as SupportedAiLanguage, translatedText: typeof value.translatedText === 'string' ? value.translatedText.trim() : undefined, mode: value.mode as TranscriptionResult['mode'], confidence: value.confidence as number | undefined, providerRequestId: typeof value.providerRequestId === 'string' ? value.providerRequestId : undefined }, error: null };
}

export function validateJobExtraction(value: unknown): AiResult<JobExtraction> {
  if (!isRecord(value) || !boundedString(value.serviceCategory, 1, 80) || !boundedString(value.problemDescription, 8, 500) || typeof value.urgency !== 'string' || !urgencyValues.has(value.urgency as JobUrgencyValue) || !stringArray(value.missingFields, 10, 80) || !confidence(value.confidence) || value.needsConfirmation !== true) {
    return malformed('The AI extraction did not satisfy the required review schema.');
  }
  const category = parseServiceCategory(value.serviceCategory);
  if (!category) return malformed('The AI returned an unsupported service category.');
  if (value.schedule !== undefined && (!isRecord(value.schedule) || Object.values(value.schedule).some((item) => item !== undefined && typeof item !== 'string' || typeof item === 'string' && item.length > 120))) return malformed('The AI returned an invalid schedule.');
  return { data: { serviceCategory: category, problemDescription: value.problemDescription.trim(), urgency: value.urgency as JobUrgencyValue, schedule: value.schedule as JobExtraction['schedule'], missingFields: value.missingFields.map((item) => item.trim()), confidence: value.confidence, needsConfirmation: true, providerRequestId: typeof value.providerRequestId === 'string' ? value.providerRequestId : undefined }, error: null };
}

export function validatePhotoClassification(value: unknown): AiResult<PhotoClassification> {
  if (!isRecord(value) || !boundedString(value.candidateCategory, 1, 80) || !stringArray(value.observations, 10, 240) || !Array.isArray(value.possibleHazards) || value.possibleHazards.length > 10 || !value.possibleHazards.every((item) => typeof item === 'string' && safetyReasons.has(item as SafetyReason)) || !confidence(value.confidence) || typeof value.needsHumanReview !== 'boolean' || value.disclaimer !== 'AI observations are not a definitive safety diagnosis.') return malformed('The photo classifier returned an invalid or unsafe result.');
  const category = parseServiceCategory(value.candidateCategory);
  if (!category) return malformed('The photo classifier returned an unsupported service category.');
  return { data: { candidateCategory: category, observations: value.observations.map((item) => item.trim()), possibleHazards: value.possibleHazards as SafetyReason[], confidence: value.confidence, needsHumanReview: value.needsHumanReview, disclaimer: value.disclaimer, providerRequestId: typeof value.providerRequestId === 'string' ? value.providerRequestId : undefined }, error: null };
}

export function validateAssistantResponse(value: unknown): AiResult<AssistantResponse> {
  if (!isRecord(value) || !boundedString(value.message, 1, 2000) || typeof value.language !== 'string' || !supportedLanguages.has(value.language as SupportedAiLanguage) || !stringArray(value.suggestedActions, 6, 240) || typeof value.requiresHumanSupport !== 'boolean' || (value.safetyNotice !== undefined && !boundedString(value.safetyNotice, 1, 500))) return malformed('The assistant returned an invalid response.');
  return { data: { message: value.message.trim(), language: value.language as SupportedAiLanguage, suggestedActions: value.suggestedActions.map((item) => item.trim()), requiresHumanSupport: value.requiresHumanSupport, safetyNotice: typeof value.safetyNotice === 'string' ? value.safetyNotice.trim() : undefined, providerRequestId: typeof value.providerRequestId === 'string' ? value.providerRequestId : undefined }, error: null };
}

export function unavailableAi(message = 'AI provider is not configured. You can continue manually.'): AiResult<never> {
  return { data: null, error: { code: 'unavailable', message, retryable: false } };
}

function malformed(message: string): AiResult<never> {
  return { data: null, error: { code: 'malformed', message, retryable: false } };
}

export function languageCode(language: Language): 'en' | 'te' | 'hi' {
  return language === 'TE' ? 'te' : language === 'HI' ? 'hi' : 'en';
}
