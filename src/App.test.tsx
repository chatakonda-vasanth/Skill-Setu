import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';

async function startCustomerApp() {
  render(<App />);
  await userEvent.setup().click(screen.getByRole('button', { name: 'Get started' }));
  await userEvent.setup().click(screen.getByRole('button', { name: /I need a service/ }));
  await userEvent.setup().click(screen.getByRole('button', { name: 'Continue' }));
  await screen.findByRole('heading', { name: 'Customer Home' });
}

async function openReview(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'Request a service' }));
  await user.type(screen.getByRole('textbox', { name: 'Describe what you need' }), 'The kitchen tap is leaking');
  await user.click(screen.getByRole('button', { name: 'Continue to review' }));
  await screen.findByRole('heading', { level: 1, name: 'Check your request' });
}

async function openLocation(user: ReturnType<typeof userEvent.setup>) {
  await openReview(user);
  await user.click(screen.getByRole('button', { name: 'Confirm and post' }));
  await screen.findByRole('heading', { level: 2, name: 'Private service area' });
}

describe('customer request journey', () => {
  beforeEach(() => localStorage.clear());

  it('renders Customer Home with the requested categories, no invented greeting, and a real empty state', async () => {
    await startCustomerApp();
    expect(screen.getByRole('button', { name: 'Request a service' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'My jobs' })).toBeInTheDocument();
    expect(screen.getByText('No requests are saved on this device yet.')).toBeInTheDocument();
    for (const category of ['Plumbing', 'Electrical', 'Carpentry', 'Appliance', 'AC', 'Painting']) {
      expect(screen.getByRole('button', { name: category })).toBeInTheDocument();
    }
    expect(screen.queryByText(/welcome back,? [A-Z]/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/sample|rating|\$|₹/i)).not.toBeInTheDocument();
  });

  it('opens a selected category draft using a keyboard-accessible tile', async () => {
    const user = userEvent.setup();
    await startCustomerApp();
    const electrical = screen.getByRole('button', { name: 'Electrical' });
    electrical.focus();
    await user.keyboard('{Enter}');
    expect(await screen.findByRole('heading', { level: 1, name: 'Create a request' })).toBeInTheDocument();
    expect(screen.getByLabelText('Describe what you need')).toBeInTheDocument();
    expect(screen.getByLabelText('Add photos (optional)', { selector: 'input' })).toBeInTheDocument();
  });

  it('validates the description before review and preserves editable review controls', async () => {
    const user = userEvent.setup();
    await startCustomerApp();
    await user.click(screen.getByRole('button', { name: 'Request a service' }));
    await user.type(screen.getByRole('textbox', { name: 'Describe what you need' }), 'Fix it');
    await user.click(screen.getByRole('button', { name: 'Continue to review' }));
    expect(screen.getByRole('heading', { level: 1, name: 'Create a request' })).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Describe the problem in at least 8 characters.');

    await user.clear(screen.getByRole('textbox', { name: 'Describe what you need' }));
    await user.type(screen.getByRole('textbox', { name: 'Describe what you need' }), 'The kitchen tap is leaking');
    await user.click(screen.getByRole('button', { name: 'Continue to review' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Check your request' })).toBeInTheDocument();
    expect(screen.getByText('AI suggestions are unavailable. Review and edit the request manually.')).toBeInTheDocument();
    expect(screen.getByLabelText('Category')).toBeInTheDocument();
    expect(screen.getByLabelText('Description')).toBeInTheDocument();
    expect(screen.getByLabelText('Urgency')).toBeInTheDocument();
    expect(screen.getByLabelText('Preferred time (optional)')).toBeInTheDocument();
    expect(screen.getByText(/current request service does not save it/i)).toBeInTheDocument();
    expect(screen.queryByRole('tab')).not.toBeInTheDocument();
  });

  it('requires customer confirmation before Location and requests device coordinates only on a button tap', async () => {
    const user = userEvent.setup();
    const original = Object.getOwnPropertyDescriptor(navigator, 'geolocation');
    const getCurrentPosition = vi.fn((success: PositionCallback) => success({ coords: { latitude: 15.8281, longitude: 78.0373 } } as GeolocationPosition));
    Object.defineProperty(navigator, 'geolocation', { configurable: true, value: { getCurrentPosition } });
    try {
      await startCustomerApp();
      await openReview(user);
      expect(getCurrentPosition).not.toHaveBeenCalled();
      expect(screen.queryByRole('heading', { level: 2, name: 'Private service area' })).not.toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Confirm and post' }));
      expect(await screen.findByRole('heading', { level: 2, name: 'Private service area' })).toBeInTheDocument();
      expect(getCurrentPosition).not.toHaveBeenCalled();
      await user.click(screen.getByRole('button', { name: 'Use my current location' }));
      await waitFor(() => expect(getCurrentPosition).toHaveBeenCalledOnce());
      expect(await screen.findByText('Location is ready in memory for this request.')).toBeInTheDocument();
    } finally {
      if (original) Object.defineProperty(navigator, 'geolocation', original);
      else Reflect.deleteProperty(navigator, 'geolocation');
    }
  });

  it.each([
    { code: 1, message: 'Location permission was denied.' },
    { code: 3, message: 'The location request timed out.' },
    { code: 2, message: 'Location is unavailable right now.' },
  ])('shows a safe recovery message when device location fails with code $code', async ({ code, message }) => {
    const user = userEvent.setup();
    const original = Object.getOwnPropertyDescriptor(navigator, 'geolocation');
    const getCurrentPosition = vi.fn((_success: PositionCallback, failure: PositionErrorCallback) => failure({ code, PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3, message } as GeolocationPositionError));
    Object.defineProperty(navigator, 'geolocation', { configurable: true, value: { getCurrentPosition } });
    try {
      await startCustomerApp();
      await openLocation(user);
      await user.click(screen.getByRole('button', { name: 'Use my current location' }));
      expect(await screen.findByRole('alert')).toHaveTextContent(message);
    } finally {
      if (original) Object.defineProperty(navigator, 'geolocation', original);
      else Reflect.deleteProperty(navigator, 'geolocation');
    }
  });

  it('rejects out-of-range manual coordinates accessibly', async () => {
    const user = userEvent.setup();
    await startCustomerApp();
    await openLocation(user);
    await user.click(screen.getByText('Enter coordinates manually'));
    await user.type(screen.getByLabelText('Latitude'), '91');
    await user.type(screen.getByLabelText('Longitude'), '0');
    await user.click(screen.getByRole('button', { name: 'Use these coordinates' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Enter a valid latitude and longitude.');
  });

  it('keeps manual coordinates and photo bytes out of local storage', async () => {
    const user = userEvent.setup();
    await startCustomerApp();
    await user.click(screen.getByRole('button', { name: 'Request a service' }));
    await user.type(screen.getByRole('textbox', { name: 'Describe what you need' }), 'The kitchen tap is leaking');
    const photo = new File(['private-image-bytes'], 'private-address-photo.jpg', { type: 'image/jpeg' });
    fireEvent.change(screen.getByLabelText('Add photos (optional)', { selector: 'input' }), { target: { files: [photo] } });
    await waitFor(() => expect(screen.getByLabelText('Add photos (optional)', { selector: 'input' })).toBeInTheDocument());
    const storageBeforeLocation = localStorage.getItem('skillsetu-state-v1') ?? '';
    expect(storageBeforeLocation).not.toContain('private-image-bytes');
    expect(storageBeforeLocation).not.toContain('private-address-photo.jpg');

    await user.click(screen.getByRole('button', { name: 'Continue to review' }));
    await screen.findByRole('heading', { level: 1, name: 'Check your request' });
    await user.click(screen.getByRole('button', { name: 'Confirm and post' }));
    await screen.findByRole('heading', { level: 2, name: 'Private service area' });
    await user.click(screen.getByText('Enter coordinates manually'));
    await user.type(screen.getByLabelText('Latitude'), '15.8281');
    await user.type(screen.getByLabelText('Longitude'), '78.0373');
    await user.click(screen.getByRole('button', { name: 'Use these coordinates' }));
    const saved = localStorage.getItem('skillsetu-state-v1') ?? '';
    expect(saved).not.toContain('15.8281');
    expect(saved).not.toContain('78.0373');
    expect(saved).not.toContain('private-image-bytes');
    expect(saved).not.toContain('private-address-photo.jpg');
    expect(saved).not.toMatch(/data:image|data:audio/i);
  });

  it('shows Job Posted only after local storage succeeds and tells the truth about local mode', async () => {
    const user = userEvent.setup();
    await startCustomerApp();
    await openLocation(user);
    expect(screen.queryByRole('heading', { level: 1, name: 'Request saved' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save on this device' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Request saved' })).toBeInTheDocument();
    expect(screen.getByText('This request is saved on this device only. It has not been sent to any worker.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'My jobs' }));
    expect(await screen.findByText('The kitchen tap is leaking')).toBeInTheDocument();
  });

  it('starts a clean request from My jobs without erasing saved requests', async () => {
    const user = userEvent.setup();
    await startCustomerApp();
    await openLocation(user);
    await user.click(screen.getByRole('button', { name: 'Save on this device' }));
    await screen.findByRole('heading', { level: 1, name: 'Request saved' });
    await user.click(screen.getByRole('button', { name: 'My jobs' }));
    expect(await screen.findByText('The kitchen tap is leaking')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Request a service' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Create a request' })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Describe what you need' })).toHaveValue('');
    const stored = JSON.parse(localStorage.getItem('skillsetu-state-v1') ?? '{}') as { customerJobs?: Array<{ issue: string }> };
    expect(stored.customerJobs).toHaveLength(1);
    expect(stored.customerJobs?.[0]?.issue).toBe('The kitchen tap is leaking');
  });

  it('keeps safety-sensitive descriptions on the safety path instead of ordinary posting', async () => {
    const user = userEvent.setup();
    await startCustomerApp();
    await user.click(screen.getByRole('button', { name: 'Request a service' }));
    await user.type(screen.getByRole('textbox', { name: 'Describe what you need' }), 'There is a gas smell near the stove');
    await user.click(screen.getByRole('button', { name: 'Continue to review' }));
    expect(await screen.findByRole('heading', { name: 'When something feels unsafe' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 2, name: 'Private service area' })).not.toBeInTheDocument();
  });

  it('retries a failed local save without creating duplicate job records', async () => {
    const user = userEvent.setup();
    await startCustomerApp();
    await openLocation(user);
    const original = Storage.prototype.setItem;
    let failOnce = true;
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key: string, value: string) {
      if (key === 'skillsetu-state-v1' && failOnce) { failOnce = false; throw new Error('storage full'); }
      return original.call(this, key, value);
    });
    try {
      await user.click(screen.getByRole('button', { name: 'Save on this device' }));
      expect(await screen.findByRole('heading', { level: 1, name: 'We could not save this request.' })).toBeInTheDocument();
      expect(screen.getByRole('alert')).toHaveTextContent('Please try again. Your request has not been confirmed as saved.');
      expect(screen.queryByText(/storage full/i)).not.toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Retry' }));
      expect(await screen.findByRole('heading', { level: 1, name: 'Request saved' })).toBeInTheDocument();
      const state = JSON.parse(localStorage.getItem('skillsetu-state-v1') ?? '{}') as { customerJobs?: Array<{ id: string }> };
      expect(state.customerJobs).toHaveLength(1);
      expect(new Set(state.customerJobs?.map((saved) => saved.id)).size).toBe(1);
    } finally {
      spy.mockRestore();
    }
  });
});
