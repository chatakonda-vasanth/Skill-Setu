export type PrivateLocation = { latitude: number; longitude: number };

export type LocationResult =
  | { ok: true; location: PrivateLocation }
  | { ok: false; error: 'unavailable' | 'denied' | 'timeout' | 'invalid' | 'unsupported' };

export function parseCoordinates(latitude: string, longitude: string): PrivateLocation | null {
  if (!latitude.trim() || !longitude.trim()) return null;
  const lat = Number(latitude);
  const lng = Number(longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  return { latitude: lat, longitude: lng };
}

export function requestDeviceLocation(geolocation: Pick<Geolocation, 'getCurrentPosition'> | undefined): Promise<LocationResult> {
  if (!geolocation) return Promise.resolve({ ok: false, error: 'unsupported' });
  return new Promise((resolve) => {
    geolocation.getCurrentPosition(
      ({ coords }) => {
        const location = parseCoordinates(String(coords.latitude), String(coords.longitude));
        resolve(location ? { ok: true, location } : { ok: false, error: 'invalid' });
      },
      (error) => {
        const kind = error.code === error.PERMISSION_DENIED ? 'denied' : error.code === error.TIMEOUT ? 'timeout' : 'unavailable';
        resolve({ ok: false, error: kind });
      },
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 60_000 },
    );
  });
}
