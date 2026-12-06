import { categoryKeywords, parseServiceCategory } from './categories';
import type { ServiceCategory } from './categories';

export type Language = 'EN' | 'TE' | 'HI';
export type JobUrgency = 'Normal' | 'High';
export type JobStatus = 'draft' | 'searching' | 'matched' | 'accepted' | 'in_progress' | 'completed' | 'cancelled' | 'safety_escalated';
export type InputSource = 'speech' | 'typed' | 'manual';

export type SafetyReason = 'gas' | 'fire' | 'electrical' | 'structural';

export type ServiceJob = {
  id: string;
  createdAt: string;
  trade: string;
  issue: string;
  urgency: JobUrgency;
  language: string;
  status: JobStatus;
  safetyFlag: boolean;
  safetyReasons: SafetyReason[];
  locality: string;
  inputSource: InputSource;
  classificationSource: 'local-rules' | 'ai-suggestion' | 'manual';
  photoName?: string;
};

export type PersistedState = {
  version: 1;
  language: Language;
  isDark: boolean;
  selectedCategory: string;
  typedIssue: string;
  transcript: string;
  activeJob: ServiceJob | null;
  customerJobs?: ServiceJob[];
  workerAvailable: boolean;
  workerAcceptedJobId: string | null;
  workerQuote: number | null;
  notificationCount: number;
  reviewedWorkerIds: string[];
};

export type Classification = {
  trade: ServiceCategory;
  issue: string;
  urgency: JobUrgency;
  safetyFlag: boolean;
  safetyReasons: SafetyReason[];
  confidence: number;
  classificationSource: 'local-rules';
  needsClarification: boolean;
  clarificationQuestion?: string;
};

const safetyKeywords: Array<{ reason: SafetyReason; words: string[] }> = [
  { reason: 'gas', words: ['gas', 'fumes', 'smell of gas', 'గ్యాస్', 'గ్యాస్ వాసన', 'गैस', 'गैस की गंध'] },
  { reason: 'fire', words: ['fire', 'flame', 'smoke', 'burning', 'మంట', 'పొగ', 'आग', 'धुआं', 'धुआँ'] },
  { reason: 'electrical', words: ['shock', 'sparking', 'live wire', 'exposed wire', 'చిన్న మంట', 'కరెంట్ షాక్', 'करंट लग', 'चिंगारी'] },
  { reason: 'structural', words: ['collapse', 'falling ceiling', 'structural', 'crack in wall', 'కూలిపో', 'గోడ పగులు', 'गिरने', 'दीवार में दरार'] },
];

export function createId(prefix = 'job'): string {
  const random = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  return `${prefix}_${random}`;
}

export function classifyIssue(input: string, selectedTrade = 'Plumbing'): Classification {
  const issue = input.trim().replace(/\s+/g, ' ');
  const normalized = issue.toLocaleLowerCase();
  const selected = parseServiceCategory(selectedTrade) ?? 'Plumbing';
  const categoryScores = new Map<ServiceCategory, number>();
  for (const category of ['Plumbing', 'Electrical', 'AC repair', 'Carpentry', 'Painting', 'Appliance repair'] as const) {
    const count = categoryKeywords(category).filter((word) => {
      const keyword = word.toLocaleLowerCase();
      return /[a-z]/i.test(keyword) ? new RegExp(`(^|[^a-z0-9])${keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^a-z0-9])`, 'i').test(normalized) : normalized.includes(keyword);
    }).length;
    if (count) categoryScores.set(category, count);
  }
  const highestScore = Math.max(0, ...categoryScores.values());
  const leaders = [...categoryScores].filter(([, score]) => score === highestScore).map(([category]) => category);
  const needsClarification = highestScore === 0 || categoryScores.size > 1 || leaders.length > 1;
  const matchedTrade = needsClarification ? selected : leaders[0];
  const safetyReasons = safetyKeywords.filter(({ words }) => words.some((word) => normalized.includes(word.toLocaleLowerCase()))).map(({ reason }) => reason);
  const safetyFlag = safetyReasons.length > 0;
  const urgency: JobUrgency = safetyFlag || /urgent|immediately|now|leak|sparking|fire|gas|తక్షణం|అత్యవసరం|तुरंत|जरूरी/i.test(issue) ? 'High' : 'Normal';
  const confidence = needsClarification ? 0.35 : Math.min(0.95, 0.65 + highestScore * 0.1);
  return { trade: matchedTrade, issue, urgency, safetyFlag, safetyReasons, confidence, classificationSource: 'local-rules', needsClarification, clarificationQuestion: needsClarification ? 'Which kind of repair do you need? Choose a category or add one more detail.' : undefined };
}

export function validateJobDraft(input: { issue: string; trade: string; photoName?: string }): string[] {
  const errors: string[] = [];
  const issue = input.issue.trim();
  if (issue.length < 8) errors.push('Describe the problem in at least 8 characters.');
  if (issue.length > 500) errors.push('Keep the problem description under 500 characters.');
  if (!parseServiceCategory(input.trade)) errors.push('Choose one of the supported service categories.');
  if (input.photoName && !/\.(jpe?g|png|webp|heic)$/i.test(input.photoName)) errors.push('Attach a JPG, PNG, WEBP or HEIC image.');
  return errors;
}

export function parseQuote(value: string): number | null {
  const normalized = value.replace(/[^0-9.]/g, '');
  if (!normalized) return null;
  const amount = Number(normalized);
  if (!Number.isFinite(amount) || amount < 0 || amount > 100000) return null;
  return Math.round(amount);
}

export function statusLabel(status: JobStatus): string {
  return {
    draft: 'Draft',
    searching: 'Finding a verified worker',
    matched: 'Worker match ready',
    accepted: 'Worker accepted',
    in_progress: 'Work in progress',
    completed: 'Completed',
    cancelled: 'Cancelled',
    safety_escalated: 'Safety escalation',
  }[status];
}
