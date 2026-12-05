import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';

describe('Skill Setu shell', () => {
  beforeEach(() => localStorage.clear());

  async function startCustomerApp() {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Get started' }));
    fireEvent.click(screen.getByRole('button', { name: /I need a service/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    await screen.findByText('What needs fixing?');
  }

  it('renders the customer request workflow after first-run onboarding', async () => {
    await startCustomerApp();
    expect(screen.getByText('What needs fixing?')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /speak your problem/i })).toBeInTheDocument();
    expect(screen.getByText('Or choose a category')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /plumbing|electrical|ac repair|carpentry|painting|appliance repair/i }).length).toBeGreaterThanOrEqual(6);
    expect(screen.getByRole('button', { name: /use my device location/i })).toBeInTheDocument();
    expect(screen.getByText(/we use your coordinates only to check worker service areas/i)).toBeInTheDocument();
  });

  it('requests device location only after the customer presses the consent button', async () => {
    const originalDescriptor = Object.getOwnPropertyDescriptor(navigator, 'geolocation');
    const getCurrentPosition = vi.fn((success: PositionCallback) => success({ coords: { latitude: 15.8281, longitude: 78.0373 } } as GeolocationPosition));
    Object.defineProperty(navigator, 'geolocation', { configurable: true, value: { getCurrentPosition } });
    try {
      await startCustomerApp();
      expect(getCurrentPosition).not.toHaveBeenCalled();
      fireEvent.click(screen.getByRole('button', { name: /use my device location/i }));
      await waitFor(() => expect(getCurrentPosition).toHaveBeenCalledOnce());
      expect(await screen.findByText(/private location ready for this request/i)).toBeInTheDocument();
    } finally {
      if (originalDescriptor) Object.defineProperty(navigator, 'geolocation', originalDescriptor);
      else Reflect.deleteProperty(navigator, 'geolocation');
    }
  });

  it('does not persist manually entered coordinates in browser storage', async () => {
    await startCustomerApp();
    fireEvent.click(screen.getByText('Enter coordinates manually instead'));
    fireEvent.change(screen.getByLabelText('Latitude'), { target: { value: '15.8281' } });
    fireEvent.change(screen.getByLabelText('Longitude'), { target: { value: '78.0373' } });
    fireEvent.click(screen.getByRole('button', { name: 'Use these coordinates' }));
    expect(screen.getByText(/private location ready for this request/i)).toBeInTheDocument();
    const saved = localStorage.getItem('skillsetu-state-v1') ?? '';
    expect(saved).not.toContain('15.8281');
    expect(saved).not.toContain('78.0373');
  });
});
