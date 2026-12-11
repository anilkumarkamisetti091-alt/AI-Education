const crypto = require('crypto');
const { httpError } = require('./utils');

const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
let cachedSecret;
let cachedKey;

function getKey() {
  const secret = process.env.ID_DOCUMENT_SECRET || '';
  if (!/^[\da-f]{64}$/i.test(secret)) {
    throw httpError(503, 'Set ID_DOCUMENT_SECRET to a private 64-character hexadecimal key before accepting administrator ID images.');
  }
  if (secret !== cachedSecret) {
    cachedSecret = secret;
    cachedKey = crypto.scryptSync(secret, 'educonnect-admin-id-v1', 32);
  }
  return cachedKey;
}

function hasExpectedSignature(mime, image) {
  if (mime === 'image/png') return image.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  if (mime === 'image/jpeg') return image[0] === 0xff && image[1] === 0xd8 && image[2] === 0xff;
  return mime === 'image/webp' && image.toString('ascii', 0, 4) === 'RIFF' && image.toString('ascii', 8, 12) === 'WEBP';
}

function encryptImage(dataUrl) {
  if (typeof dataUrl !== 'string') throw httpError(400, 'Upload a JPEG, PNG or WebP image');
  const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(dataUrl);
  if (!match) throw httpError(400, 'Upload a JPEG, PNG or WebP image');
  const image = Buffer.from(match[2], 'base64');
  try {
    if (!image.length || image.length > MAX_IMAGE_BYTES || image.toString('base64') !== match[2]) {
      throw httpError(400, 'Each ID image must be no larger than 2 MB');
    }
    if (!hasExpectedSignature(match[1], image)) throw httpError(400, 'The image content does not match its file type');

    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', getKey(), iv);
    const ciphertext = Buffer.concat([cipher.update(image), cipher.final()]);
    return { ciphertext, iv, tag: cipher.getAuthTag(), mime: match[1] };
  } finally {
    image.fill(0);
  }
}

function decryptImage(application, prefix) {
  const ciphertext = application[`${prefix}_ciphertext`];
  if (!ciphertext || !application[`${prefix}_iv`] || !application[`${prefix}_tag`] || !application[`${prefix}_mime`]) {
    throw httpError(410, 'The ID image has already been deleted');
  }
  try {
    const decipher = crypto.createDecipheriv('aes-256-gcm', getKey(), application[`${prefix}_iv`]);
    decipher.setAuthTag(application[`${prefix}_tag`]);
    const image = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    return `data:${application[`${prefix}_mime`]};base64,${image.toString('base64')}`;
  } catch (error) {
    if (error.status) throw error;
    throw httpError(500, 'Could not decrypt the ID image. Check that ID_DOCUMENT_SECRET has not changed.');
  }
}

module.exports = { encryptImage, decryptImage };
