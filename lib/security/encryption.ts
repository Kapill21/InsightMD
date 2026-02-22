import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

const AES_ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12;

function loadEncryptionKey(): Buffer {
  const rawKey = process.env.EMR_TOKEN_ENCRYPTION_KEY;

  if (!rawKey) {
    throw new Error('Missing EMR_TOKEN_ENCRYPTION_KEY environment variable.');
  }

  const trimmedKey = rawKey.trim();

  if (/^[0-9a-fA-F]{64}$/.test(trimmedKey)) {
    return Buffer.from(trimmedKey, 'hex');
  }

  try {
    const base64Decoded = Buffer.from(trimmedKey, 'base64');
    if (base64Decoded.length === 32) {
      return base64Decoded;
    }
  } catch {
    // Fall through to UTF-8 key handling.
  }

  const utf8Key = Buffer.from(trimmedKey, 'utf8');
  if (utf8Key.length !== 32) {
    throw new Error(
      'EMR_TOKEN_ENCRYPTION_KEY must decode to exactly 32 bytes (hex, base64, or raw 32-char string).',
    );
  }

  return utf8Key;
}

export function encrypt(text: string): string {
  const key = loadEncryptionKey();
  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv(AES_ALGORITHM, key, iv);

  const ciphertext = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return [iv.toString('base64'), authTag.toString('base64'), ciphertext.toString('base64')].join(
    '.',
  );
}

export function decrypt(payload: string): string {
  const key = loadEncryptionKey();
  const parts = payload.split('.');

  if (parts.length !== 3) {
    throw new Error('Invalid encrypted payload format.');
  }

  const [ivPart, tagPart, ciphertextPart] = parts;
  const iv = Buffer.from(ivPart, 'base64');
  const authTag = Buffer.from(tagPart, 'base64');
  const ciphertext = Buffer.from(ciphertextPart, 'base64');

  const decipher = createDecipheriv(AES_ALGORITHM, key, iv);
  decipher.setAuthTag(authTag);

  const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return plaintext.toString('utf8');
}
