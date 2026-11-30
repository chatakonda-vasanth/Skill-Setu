import { describe, expect, it, vi } from 'vitest';
import { parseCoordinates, requestDeviceLocation } from './lib/location';

function mockGeolocation(result: { latitude: number; longitude: number } | null, code = 0) {
  return {
    getCurrentPosition: vi.fn((success: PositionCallback, failure?: PositionErrorCallback) => {
      if (result) success({ coords: { latitude: result.latitude, longitude: result.longitude } } as GeolocationPosition);
      else failure?.({ code, PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3, message: 'mocked' } as GeolocationPositionError);
    }),
  } as Pick<Geolocation, 'getCurrentPosition'>;
}

describe('private job location input', () => {
  it('accepts valid manually entered latitude and longitude', () => {
    expect(parseCoordinates('15.8281', '78.0373')).toEqual({ latitude: 15.8281, longitude: 78.0373 });
  });

  it.each([['', '78'], ['NaN', '78'], ['91', '0'], ['0', '-181'], ['0', 'Infinity']])('rejects invalid coordinate pair %s, %s', (latitude, longitude) => {
    expect(parseCoordinates(latitude, longitude)).toBeNull();
  });

  it('requests device location only through the supplied explicit geolocation operation', async () => {
    const geolocation = mockGeolocation({ latitude: 15.8281, longitude: 78.0373 });
    const result = await requestDeviceLocation(geolocation);
    expect(result).toEqual({ ok: true, location: { latitude: 15.8281, longitude: 78.0373 } });
    expect(geolocation.getCurrentPosition).toHaveBeenCalledOnce();
  });

  it('reports denied, unavailable and unsupported location without fabricating a coordinate', async () => {
    expect(await requestDeviceLocation(mockGeolocation(null, 1))).toEqual({ ok: false, error: 'denied' });
    expect(await requestDeviceLocation(mockGeolocation(null, 2))).toEqual({ ok: false, error: 'unavailable' });
    expect(await requestDeviceLocation(undefined)).toEqual({ ok: false, error: 'unsupported' });
  });

  it('rejects invalid coordinates from a device location provider', async () => {
    expect(await requestDeviceLocation(mockGeolocation({ latitude: 100, longitude: 0 }))).toEqual({ ok: false, error: 'invalid' });
  });
});
