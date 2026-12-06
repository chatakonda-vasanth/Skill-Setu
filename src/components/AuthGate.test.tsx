import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendResult } from '../lib/backend';
import { AuthGate } from './AuthGate';

function renderAuth(overrides: Partial<React.ComponentProps<typeof AuthGate>> = {}) {
  const onRequestOtp = vi.fn(async () => ({ data: { message: 'Provider accepted the code request.' }, error: null }) as BackendResult<{ message: string }>);
  const onVerifyOtp = vi.fn(async () => ({ data: {}, error: null }) as BackendResult<unknown>);
  const props = {
    configured: true,
    language: 'EN' as const,
    isDark: false,
    onLanguageChange: vi.fn(),
    onThemeToggle: vi.fn(),
    onRequestOtp,
    onVerifyOtp,
    resendDelaySeconds: 30,
    ...overrides,
  };
  return { ...render(<AuthGate {...props} />), props };
}

async function requestCode(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByRole('textbox', { name: 'Mobile number' }), '9876543210');
  const send = screen.getByRole('button', { name: 'Send code' });
  send.focus();
  await user.keyboard('{Enter}');
  expect(await screen.findByRole('heading', { name: 'Enter the 6-digit code' })).toBeInTheDocument();
}

describe('phone and OTP entry', () => {
  beforeEach(() => localStorage.clear());

  it('renders phone entry with accessible controls and rejects an invalid phone before provider invocation', async () => {
    const user = userEvent.setup();
    const { props } = renderAuth();
    expect(screen.getByRole('heading', { name: 'Enter your phone number' })).toBeInTheDocument();
    expect(screen.getByLabelText('Mobile number')).toBeInTheDocument();
    await user.type(screen.getByLabelText('Mobile number'), '123');
    await user.click(screen.getByRole('button', { name: 'Send code' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Enter a valid 10-digit Indian mobile number.');
    expect(props.onRequestOtp).not.toHaveBeenCalled();
  });

  it('only shows the OTP screen after provider success and keeps phone and code out of localStorage', async () => {
    const user = userEvent.setup();
    const { props } = renderAuth();
    await requestCode(user);
    expect(props.onRequestOtp).toHaveBeenCalledWith('+919876543210');
    expect(screen.getByRole('status')).toHaveTextContent('Provider accepted the code request.');
    expect(screen.getAllByText(/Resend available in \d+s/)).toHaveLength(1);
    const themeToggle = screen.getByRole('button', { name: 'Switch to dark theme' });
    expect(themeToggle.querySelector('svg')).toHaveAttribute('width', '18');
    expect(localStorage.length).toBe(0);

    const first = screen.getByRole('textbox', { name: 'Digit 1 of 6' });
    first.focus();
    await user.keyboard('123456');
    for (const [index, digit] of [...'123456'].entries()) {
      const input = screen.getByRole('textbox', { name: `Digit ${index + 1} of 6` });
      if ((input as HTMLInputElement).value !== digit) fireEvent.change(input, { target: { value: digit } });
    }
    await user.click(screen.getByRole('button', { name: 'Verify code' }));
    await waitFor(() => expect(props.onVerifyOtp).toHaveBeenCalledWith('+919876543210', '123456'));
    expect(localStorage.length).toBe(0);
    expect([...Array(localStorage.length)].map((_, i) => localStorage.key(i)).join(' ')).not.toMatch(/phone|otp|token/i);
  });

  it('does not claim a code request succeeded when the provider rejects it', async () => {
    const user = userEvent.setup();
    const onRequestOtp = vi.fn(async () => ({ data: null, error: new Error('Provider unavailable') }) as BackendResult<{ message: string }>);
    renderAuth({ onRequestOtp });
    await user.type(screen.getByLabelText('Mobile number'), '9876543210');
    await user.click(screen.getByRole('button', { name: 'Send code' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Provider unavailable');
    expect(screen.queryByRole('heading', { name: 'Enter the 6-digit code' })).not.toBeInTheDocument();
    expect(screen.queryByText(/accepted the code request/i)).not.toBeInTheDocument();
  });

  it('requires six digits before verification and shows an expired-code state', async () => {
    const user = userEvent.setup();
    const onVerifyOtp = vi.fn(async () => ({ data: null, error: new Error('OTP expired') }) as BackendResult<unknown>);
    renderAuth({ onVerifyOtp });
    await requestCode(user);
    for (const [index, digit] of [...'12345'].entries()) fireEvent.change(screen.getByRole('textbox', { name: `Digit ${index + 1} of 6` }), { target: { value: digit } });
    expect(screen.getByRole('button', { name: 'Verify code' })).toBeDisabled();
    fireEvent.change(screen.getByRole('textbox', { name: 'Digit 6 of 6' }), { target: { value: '6' } });
    await user.click(screen.getByRole('button', { name: 'Verify code' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('This code has expired. Request a new code to continue.');
    expect(onVerifyOtp).toHaveBeenCalledWith('+919876543210', '123456');
    expect(screen.getAllByText(/Resend available in \d+s/)).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Resend code' })).toBeDisabled();
  });

  it('plainly states local sign-in is unavailable and does not collect or persist a phone number', async () => {
    const { props } = renderAuth({ configured: false });
    expect(screen.getByRole('status')).toHaveTextContent('Sign-in is not available in local mode.');
    expect(screen.queryByLabelText('Mobile number')).not.toBeInTheDocument();
    expect(props.onRequestOtp).not.toHaveBeenCalled();
    expect(localStorage.length).toBe(0);
  });
});
