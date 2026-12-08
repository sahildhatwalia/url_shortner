const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { decryptUrl, encryptUrl } = require('../src/utils/encryption');

test('encrypts destination URLs and decrypts them with the configured key', () => {
  process.env.LINK_ENCRYPTION_KEY = crypto.randomBytes(32).toString('base64');
  const url = 'https://example.com/a-private-path?token=secret';

  const encrypted = encryptUrl(url);

  assert.notEqual(encrypted, url);
  assert.equal(encrypted.includes('secret'), false);
  assert.equal(decryptUrl(encrypted), url);
});

test('rejects tampered encrypted destination URLs', () => {
  process.env.LINK_ENCRYPTION_KEY = crypto.randomBytes(32).toString('base64');
  const encrypted = encryptUrl('https://example.com');
  const [version, iv, tag, ciphertext] = encrypted.split('.');
  const changedTag = `${tag[0] === 'A' ? 'B' : 'A'}${tag.slice(1)}`;
  const tampered = `${version}.${iv}.${changedTag}.${ciphertext}`;

  assert.throws(() => decryptUrl(tampered), /Could not decrypt destination URL/);
});

test('requires a valid 32-byte encryption key', () => {
  delete process.env.LINK_ENCRYPTION_KEY;
  assert.throws(() => encryptUrl('https://example.com'), /LINK_ENCRYPTION_KEY is required/);

  process.env.LINK_ENCRYPTION_KEY = Buffer.from('too short').toString('base64');
  assert.throws(() => encryptUrl('https://example.com'), /32-byte key/);
});
