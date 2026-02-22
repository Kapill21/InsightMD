import 'server-only';

import { createCipheriv, createDecipheriv, randomBytes } from 'crypto';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12;
const AUTH_TAG_LENGTH = 16;
const KEY_ENV_NAME = 'EMR_TOKEN_ENCRYPTION_KEY';

export interface EncryptedPayload {
  iv: string;
  authTag: string;
  ciphertext: string;
}

function getEncryptionKey(): Buffer {
  const rawKey = process.env[KEY_ENV_NAME];

  if (!rawKey || rawKey.trim().length === 0) {
    throw new Error(
      `Missing ${KEY_ENV_NAME}. Set a 32-byte key (base64, hex, or 32-char UTF-8) in your environment.`,
    );
  }

  const trimmed = rawKey.trim();

  if (/^[\da-fA-F]{64}$/.test(trimmed)) {
    return Buffer.from(trimmed, 'hex');
  }

  if (/^[A-Za-z0-9+/=]+$/.test(trimmed)) {
    const decoded = Buffer.from(trimmed, 'base64');
    if (decoded.length === 32) {
      return decoded;
    }
  }

  const utf8Key = Buffer.from(trimmed, 'utf8');
  if (utf8Key.length === 32) {
    return utf8Key;
  }

  throw new Error(
    `Invalid ${KEY_ENV_NAME}. Expected exactly 32 bytes (64-char hex, base64-decoded 32 bytes, or 32-char UTF-8 string).`,
  );
}

function assertPayload(payload: unknown): asserts payload is EncryptedPayload {
  if (!payload || typeof payload !== 'object') {
    throw new Error('Invalid encrypted payload: expected an object with iv, authTag, and ciphertext.');
  }

  const maybePayload = payload as Record<string, unknown>;
  const requiredFields: Array<keyof EncryptedPayload> = ['iv', 'authTag', 'ciphertext'];

  for (const field of requiredFields) {
    if (typeof maybePayload[field] !== 'string' || maybePayload[field].trim().length === 0) {
      throw new Error(`Invalid encrypted payload: "${field}" must be a non-empty base64 string.`);
    }
  }
}

export function encrypt(text: string): EncryptedPayload {
  if (typeof text !== 'string') {
    throw new Error('encrypt(text): "text" must be a string.');
  }

  const key = getEncryptionKey();
  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv(ALGORITHM, key, iv);

  const ciphertext = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return {
    iv: iv.toString('base64'),
    authTag: authTag.toString('base64'),
    ciphertext: ciphertext.toString('base64'),
  };
}

export function decrypt(payload: EncryptedPayload): string {
  assertPayload(payload);

  const key = getEncryptionKey();
  const iv = Buffer.from(payload.iv, 'base64');
  const authTag = Buffer.from(payload.authTag, 'base64');
  const ciphertext = Buffer.from(payload.ciphertext, 'base64');

  if (iv.length !== IV_LENGTH) {
    throw new Error(`Invalid encrypted payload: iv must decode to ${IV_LENGTH} bytes.`);
  }

  if (authTag.length !== AUTH_TAG_LENGTH) {
    throw new Error(`Invalid encrypted payload: authTag must decode to ${AUTH_TAG_LENGTH} bytes.`);
  }

  if (ciphertext.length === 0) {
    throw new Error('Invalid encrypted payload: ciphertext must not be empty.');
  }

  try {
    const decipher = createDecipheriv(ALGORITHM, key, iv);
    decipher.setAuthTag(authTag);
    const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    return plaintext.toString('utf8');
  } catch {
    throw new Error('Failed to decrypt payload: invalid key, malformed payload, or authentication failed.');
  }
}
