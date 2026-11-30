import { describe, expect, it } from 'vitest';
import { languageCode, unavailableAi, validateAssistantResponse, validateJobExtraction, validatePhotoClassification, validateTranscription } from './lib/ai';

describe('Phase 4 AI contracts', () => {
  it('maps application languages to provider language codes', () => {
    expect(languageCode('EN')).toBe('en');
    expect(languageCode('TE')).toBe('te');
    expect(languageCode('HI')).toBe('hi');
  });

  it('accepts bounded multilingual transcripts', () => {
    const result = validateTranscription({ text: 'కుళాయి లీక్ అవుతోంది', language: 'te', mode: 'transcribe', confidence: 0.91 });
    expect(result.error).toBeNull();
    expect(result.data?.language).toBe('te');
  });

  it('rejects extraction that could bypass customer confirmation', () => {
    const result = validateJobExtraction({ serviceCategory: 'Plumber', problemDescription: 'A leaking tap in the kitchen', urgency: 'soon', missingFields: [], confidence: 0.8, needsConfirmation: false });
    expect(result.data).toBeNull();
    expect(result.error?.code).toBe('malformed');
  });

  it('rejects categories outside the application enum', () => {
    const result = validateJobExtraction({ serviceCategory: 'Doctor', problemDescription: 'A leaking tap in the kitchen', urgency: 'soon', missingFields: [], confidence: 0.8, needsConfirmation: true });
    expect(result.data).toBeNull();
  });
  it('normalizes a legacy worker-trade label and accepts a canonical photo category', () => {
    const extraction = validateJobExtraction({ serviceCategory: 'Appliance technician', problemDescription: 'Washing machine will not drain', urgency: 'soon', missingFields: [], confidence: 0.7, needsConfirmation: true });
    expect(extraction.data?.serviceCategory).toBe('Appliance repair');
    const photo = validatePhotoClassification({ candidateCategory: 'Painting', observations: ['Paint is peeling'], possibleHazards: [], confidence: 0.7, needsHumanReview: false, disclaimer: 'AI observations are not a definitive safety diagnosis.' });
    expect(photo.data?.candidateCategory).toBe('Painting');
  });

  it('requires the non-diagnostic photo disclaimer', () => {
    const result = validatePhotoClassification({ candidateCategory: 'Electrician', observations: ['A damaged cable is visible'], possibleHazards: ['electrical'], confidence: 0.61, needsHumanReview: true, disclaimer: 'This is a diagnosis.' });
    expect(result.data).toBeNull();
  });

  it('bounds assistant actions and exposes unavailable state instead of fake AI', () => {
    const unavailable = unavailableAi();
    expect(unavailable.data).toBeNull();
    expect(unavailable.error?.code).toBe('unavailable');
    const response = validateAssistantResponse({ message: 'Please switch off the supply and contact support.', language: 'en', suggestedActions: ['Open safety guidance'], requiresHumanSupport: true });
    expect(response.error).toBeNull();
  });
});
