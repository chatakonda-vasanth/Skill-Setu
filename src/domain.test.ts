import { beforeEach, describe, expect, it } from 'vitest';
import { classifyIssue, parseQuote, validateJobDraft } from './lib/domain';
import { clearState, defaultState, loadState, saveState } from './lib/persistence';

describe('local issue rules', () => {
  it('classifies multilingual plumbing text', () => {
    expect(classifyIssue('కుళాయి లీక్ అవుతోంది').trade).toBe('Plumbing');
    expect(classifyIssue('Kitchen tap is leaking').urgency).toBe('High');
  });

  it('blocks safety-sensitive ordinary matching', () => {
    const result = classifyIssue('There is a gas smell near the stove');
    expect(result.safetyFlag).toBe(true);
    expect(result.safetyReasons).toContain('gas');
  });
  it('categorizes the supported services and flags vague or conflicting requests', () => {
    expect(classifyIssue('The air conditioner is not cooling').trade).toBe('AC repair');
    expect(classifyIssue('Please paint the bedroom wall').trade).toBe('Painting');
    expect(classifyIssue('The washing machine is not draining').trade).toBe('Appliance repair');
    expect(classifyIssue('Please fix this').needsClarification).toBe(true);
    expect(classifyIssue('Door hinge is loose and the switch is broken').needsClarification).toBe(true);
  });
});

describe('job validation', () => {
  it('rejects short issues and unsupported image extensions', () => {
    expect(validateJobDraft({ issue: 'bad', trade: 'Plumber' })).toHaveLength(1);
    expect(validateJobDraft({ issue: 'A leaking tap', trade: 'Plumber', photoName: 'payload.exe' })).toContain('Attach a JPG, PNG, WEBP or HEIC image.');
  });
  it('requires one of the supported service categories', () => {
    expect(validateJobDraft({ issue: 'A leaking tap', trade: 'Doctor' })).toContain('Choose one of the supported service categories.');
  });

  it('parses bounded numeric quotes', () => {
    expect(parseQuote('₹650')).toBe(650);
    expect(parseQuote('100001')).toBeNull();
    expect(parseQuote('')).toBeNull();
  });
});

describe('privacy-conscious local persistence', () => {
  beforeEach(() => { localStorage.clear(); });

  it('round-trips state and returns safe defaults for malformed storage', () => {
    saveState({ ...defaultState, typedIssue: 'Kitchen tap', activeJob: null });
    expect(loadState().typedIssue).toBe('Kitchen tap');
    localStorage.setItem('skillsetu-state-v1', '{bad json');
    expect(loadState()).toEqual(defaultState);
    clearState();
    expect(loadState()).toEqual(defaultState);
  });
});
