/**
 * PinLoft: image type detection.
 *
 * Reads the first bytes of an image instead of trusting a provider's label, so the browser always
 * receives a correct Content-Type and never anything that is not a picture.
 */

const signatures: Array<{ type: string; bytes: number[]; offset?: number }> = [
  { type: "image/jpeg", bytes: [0xff, 0xd8, 0xff] },
  { type: "image/png", bytes: [0x89, 0x50, 0x4e, 0x47] },
  { type: "image/gif", bytes: [0x47, 0x49, 0x46, 0x38] },
  // "WEBP" after the 4-byte RIFF size.
  { type: "image/webp", bytes: [0x57, 0x45, 0x42, 0x50], offset: 8 },
];

/**
 * Returns the image's MIME type, or null when the bytes are not a supported image.
 */
export function sniffImageType(bytes: Uint8Array): string | null {
  const match = signatures.find(({ bytes: signature, offset = 0 }) =>
    signature.every((byte, index) => bytes[offset + index] === byte),
  );
  return match?.type ?? null;
}
