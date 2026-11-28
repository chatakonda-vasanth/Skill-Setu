import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import App from './App';

describe('accessibility smoke checks', () => {
  it('gives interactive controls accessible names and a main landmark', () => {
    render(<App />);
    expect(screen.getByRole('main')).toBeInTheDocument();
    for (const button of screen.getAllByRole('button')) {
      expect(button).toHaveAccessibleName();
    }
  });
});
