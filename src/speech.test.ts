import { afterEach, describe, expect, it, vi } from 'vitest';
import { audioRecordingAvailable, startAudioRecording } from './lib/speech';

describe('audio recording fallback', () => {
  afterEach(() => { vi.unstubAllGlobals(); });

  it('reports unavailable when browser recording APIs are missing', () => {
    expect(audioRecordingAvailable()).toBe(false);
  });

  it('collects a blob and stops microphone tracks after recording', async () => {
    const track = { stop: vi.fn() };
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: vi.fn().mockResolvedValue({ getTracks: () => [track] }) } });
    class FakeMediaRecorder {
      static isTypeSupported() { return true; }
      mimeType = 'audio/webm';
      ondataavailable: ((event: { data: Blob }) => void) | null = null;
      onerror: (() => void) | null = null;
      onstop: (() => void) | null = null;
      constructor(_stream: MediaStream, _options?: MediaRecorderOptions) {}
      start() {}
      stop() {
        this.ondataavailable?.({ data: new Blob(['audio']) });
        this.onstop?.();
      }
    }
    vi.stubGlobal('MediaRecorder', FakeMediaRecorder);
    const controller = await startAudioRecording({ onError: vi.fn() });
    expect(controller).not.toBeNull();
    const blob = await controller!.stop();
    expect(blob.size).toBeGreaterThan(0);
    expect(track.stop).toHaveBeenCalledOnce();
  });
});
