import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import App from './App';

describe('Skill Setu shell', () => {
  beforeEach(() => localStorage.clear());

  it('renders the customer request workflow', () => {
    render(<App />);
    expect(screen.getByText('What needs fixing?')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /speak your problem/i })).toBeInTheDocument();
    expect(screen.getByText('Or choose a category')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /plumbing|electrical|ac repair|carpentry|painting|appliance repair/i }).length).toBeGreaterThanOrEqual(6);
  });
});
