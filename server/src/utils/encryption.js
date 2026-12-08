const crypto = require('crypto');

const VERSION = 'v1';
const ALGORITHM = 'aes-256-gcm';

function getKey() {
  const encoded = process.env.LINK_ENCRYPTION_KEY;
  if (!encoded) throw new Error('LINK_ENCRYPTION_KEY is required');

  const key = Buffer.from(encoded.trim(), 'base64');
  if (key.length !== 32 || key.toString('base64') !== encoded.trim()) {
    throw new Error('LINK_ENCRYPTION_KEY must be a base64-encoded 32-byte key');
  }
  return key;
}

function encryptUrl(url) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGORITHM, getKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(url, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${VERSION}.${iv.toString('base64url')}.${tag.toString('base64url')}.${ciphertext.toString('base64url')}`;
}

function decryptUrl(encrypted) {
  if (typeof encrypted !== 'string') throw new Error('Encrypted destination URL is missing');
  const [version, ivValue, tagValue, ciphertextValue, extra] = encrypted.split('.');
  if (version !== VERSION || !ivValue || !tagValue || ciphertextValue === undefined || extra !== undefined) {
    throw new Error('Encrypted destination URL has an unsupported format');
  }

  try {
    const decipher = crypto.createDecipheriv(ALGORITHM, getKey(), Buffer.from(ivValue, 'base64url'));
    decipher.setAuthTag(Buffer.from(tagValue, 'base64url'));
    return Buffer.concat([
      decipher.update(Buffer.from(ciphertextValue, 'base64url')),
      decipher.final(),
    ]).toString('utf8');
  } catch {
    throw new Error('Could not decrypt destination URL; check LINK_ENCRYPTION_KEY and stored data');
  }
}

module.exports = { encryptUrl, decryptUrl, getKey };
