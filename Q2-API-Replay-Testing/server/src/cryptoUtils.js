/**
 * Cryptographic utilities: dynamic IDs, server challenges, salt sequences,
 * SHA-512 hash-chain computation, and constant-time HMAC-SHA512 verification.
 */

import crypto from 'node:crypto';

export function generateTransactionId() {
  return `TXN-${crypto.randomUUID()}`;
}

export function generateChallengeToken() {
  return crypto.randomBytes(24).toString('hex');
}

export function generateSalt(bytes = 16) {
  return crypto.randomBytes(bytes).toString('hex');
}

export function formatSaltSequence(sequence, salt = generateSalt()) {
  return `${sequence}:${salt}`;
}

export function parseSaltSequence(raw) {
  if (typeof raw !== 'string') return null;
  const parts = raw.split(':');
  if (parts.length !== 2) return null;
  // Require canonical base-10 positive integer string (no leading zeros, whitespace, decimals, or hex)
  if (!/^[1-9]\d*$/.test(parts[0])) return null;
  const seqNum = Number(parts[0]);
  const salt = parts[1];
  if (!Number.isSafeInteger(seqNum) || seqNum < 1) return null;
  if (!/^[a-fA-F0-9]{16,128}$/.test(salt)) return null;
  return { sequence: seqNum, salt: salt.toLowerCase() };
}

/**
 * Computes deterministic SHA-512 hash of a JSON payload.
 * Sorts object keys recursively at top-level/nested levels for canonical stability.
 */
export function canonicalJsonStringify(value) {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalJsonStringify(item)).join(',')}]`;
  }
  const keys = Object.keys(value).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJsonStringify(value[k])}`).join(',')}}`;
}

export function hashBodySha512(body) {
  const canonical = canonicalJsonStringify(body ?? {});
  return crypto.createHash('sha512').update(canonical, 'utf8').digest('hex');
}

/**
 * Computes the genesis SHA-512 link when a transaction is created via POST.
 */
export function computeGenesisChainHash({ txId, challengeToken, timestamp, bodyHash }) {
  const material = `GENESIS|${txId}|${challengeToken}|${timestamp}|${bodyHash}`;
  return crypto.createHash('sha512').update(material, 'utf8').digest('hex');
}

/**
 * Computes the next SHA-512 link in a transaction's audit chain on PUT.
 */
export function computeNextChainHash({
  prevHash,
  txId,
  challengeToken,
  timestamp,
  saltSequence,
  bodyHash
}) {
  const material = `${prevHash}|${txId}|${challengeToken}|${timestamp}|${saltSequence}|${bodyHash}`;
  return crypto.createHash('sha512').update(material, 'utf8').digest('hex');
}

/**
 * Builds the canonical signing string bound to method, path, transaction ID,
 * challenge token, timestamp, salt sequence, previous chain hash, and body digest.
 */
export function buildSigningPayload({
  method,
  path,
  txId,
  challengeToken,
  timestamp,
  saltSequence,
  prevChainHash,
  bodyHash
}) {
  return [
    String(method).toUpperCase(),
    String(path),
    String(txId),
    String(challengeToken),
    String(timestamp),
    String(saltSequence),
    String(prevChainHash),
    String(bodyHash)
  ].join('\n');
}

export function signHmacSha512(secret, signingInput) {
  return crypto.createHmac('sha512', secret).update(signingInput, 'utf8').digest('hex');
}

/**
 * Constant-time hex signature comparison to prevent timing side-channels.
 */
export function verifyHmacSha512(secret, signingInput, providedHex) {
  if (typeof providedHex !== 'string' || !/^[a-fA-F0-9]{128}$/.test(providedHex)) {
    return false;
  }
  const expectedHex = signHmacSha512(secret, signingInput);
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  const providedBuf = Buffer.from(providedHex, 'hex');
  if (expectedBuf.length !== providedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}
