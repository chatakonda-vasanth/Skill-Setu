const maxImageBytes = 8 * 1024 * 1024;
const maxImageDimension = 8192;
const allowedImages = new Map([
  ['image/jpeg', 'jpg'],
  ['image/png', 'png'],
  ['image/webp', 'webp'],
]);

function dimensions(bytes, mimeType) {
  if (mimeType === 'image/png' && bytes.length >= 24) return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
  if (mimeType === 'image/webp' && bytes.length >= 30) {
    const subtype = bytes.toString('ascii', 12, 16);
    if (subtype === 'VP8X') return { width: 1 + bytes[24] + (bytes[25] << 8) + (bytes[26] << 16), height: 1 + bytes[27] + (bytes[28] << 8) + (bytes[29] << 16) };
  }
  if (mimeType === 'image/jpeg') {
    let offset = 2;
    while (offset + 9 < bytes.length) {
      if (bytes[offset] !== 0xff) { offset += 1; continue; }
      const marker = bytes[offset + 1];
      const length = bytes.readUInt16BE(offset + 2);
      if (marker >= 0xc0 && marker <= 0xc3 && offset + 8 < bytes.length) return { width: bytes.readUInt16BE(offset + 7), height: bytes.readUInt16BE(offset + 5) };
      if (length < 2) break;
      offset += 2 + length;
    }
  }
  return null;
}

function hasSignature(bytes, mimeType) {
  if (mimeType === 'image/png') return bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  if (mimeType === 'image/jpeg') return bytes.length >= 3 && bytes.subarray(0, 3).equals(Buffer.from([255, 216, 255]));
  if (mimeType === 'image/webp') return bytes.length >= 12 && bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP';
  return false;
}

export function validateImageInput(input) {
  if (!input || typeof input.imageBase64 !== 'string' || input.imageBase64.length === 0 || input.imageBase64.length > Math.ceil(maxImageBytes * 1.4)) return { ok: false, failure: { status: 413, message: 'Image is missing or exceeds the 8 MB limit.' } };
  const mimeType = typeof input.mimeType === 'string' ? input.mimeType.toLowerCase().split(';')[0] : '';
  if (!allowedImages.has(mimeType)) return { ok: false, failure: { status: 415, message: 'Use a JPG, PNG or WEBP image.' } };
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(input.imageBase64)) return { ok: false, failure: { status: 400, message: 'Image encoding is invalid.' } };
  const imageBytes = Buffer.from(input.imageBase64, 'base64');
  if (imageBytes.length === 0 || imageBytes.length > maxImageBytes) return { ok: false, failure: { status: 413, message: 'Image is empty or exceeds the 8 MB limit.' } };
  if (!hasSignature(imageBytes, mimeType)) return { ok: false, failure: { status: 415, message: 'Image content does not match its declared format.' } };
  const size = dimensions(imageBytes, mimeType);
  if (!size || size.width < 1 || size.height < 1 || size.width > maxImageDimension || size.height > maxImageDimension) return { ok: false, failure: { status: 422, message: 'Image dimensions could not be verified or are too large.' } };
  return { ok: true, data: { imageBytes, mimeType, extension: allowedImages.get(mimeType), width: size.width, height: size.height } };
}
