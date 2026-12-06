import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Onboarding } from './Onboarding';

function renderOnboarding(step: 'welcome' | 'role' = 'welcome') {
  const props = {
    step,
    language: 'EN' as const,
    isDark: false,
    onLanguageChange: vi.fn(),
    onThemeToggle: vi.fn(),
    onContinue: vi.fn(),
    onChooseRole: vi.fn(),
  };
  return { ...render(<Onboarding {...props} />), props };
}

describe('onboarding screens', () => {
  it('renders Welcome with named language and theme controls and a keyboard-usable primary action', async () => {
    const user = userEvent.setup();
    const { props } = renderOnboarding();
    expect(screen.getByRole('heading', { name: 'Welcome to Skill Setu' })).toBeInTheDocument();
    expect(screen.getByLabelText('Language')).toBeInTheDocument();
    const themeToggle = screen.getByRole('button', { name: 'Switch to dark theme' });
    expect(themeToggle.querySelector('svg')).toHaveAttribute('width', '18');
    const start = screen.getByRole('button', { name: 'Get started' });
    start.focus();
    await user.keyboard('{Enter}');
    expect(props.onContinue).toHaveBeenCalledOnce();
  });

  it('offers only customer and worker; keyboard selection enables Continue and never selects admin', async () => {
    const user = userEvent.setup();
    const { props } = renderOnboarding('role');
    expect(screen.getByRole('heading', { name: 'How will you use Skill Setu?' })).toBeInTheDocument();
    expect(screen.getByText('Choose the option that fits you.')).toBeInTheDocument();
    expect(screen.queryByText(/You can change this later/i)).not.toBeInTheDocument();
    const customer = screen.getByRole('button', { name: /I need a service/ });
    const worker = screen.getByRole('button', { name: /I provide a service/ });
    expect(screen.getAllByRole('button', { name: /I need a service|I provide a service/ })).toHaveLength(2);
    expect(screen.queryByRole('button', { name: /admin/i })).not.toBeInTheDocument();
    const proceed = screen.getByRole('button', { name: 'Continue' });
    expect(proceed).toBeDisabled();
    customer.focus();
    await user.keyboard('{Enter}');
    expect(customer).toHaveAttribute('aria-pressed', 'true');
    expect(proceed).toBeEnabled();
    proceed.focus();
    await user.keyboard('{Enter}');
    expect(props.onChooseRole).toHaveBeenCalledWith('customer');
    await user.click(worker);
    expect(worker).toHaveAttribute('aria-pressed', 'true');
  });
});
