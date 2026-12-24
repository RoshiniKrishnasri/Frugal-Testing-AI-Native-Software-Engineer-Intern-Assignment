/**
 * Client-side Axios cryptographic signing helper for Q2 API Replay Testing.
 * Reads server challenge headers from POST / PUT responses and constructs
 * dynamically salted HMAC-SHA512 signed requests bound to the SHA-512 hash chain.
 */

import crypto from 'node:crypto';
import {
  buildSigningPayload,
  formatSaltSequence,
  hashBodySha512,
  signHmacSha512
} from '../../server/src/cryptoUtils.js';

export function extractAuthHeaders(headers) {
  return {
    txId: headers['x-transaction-id'],
    challengeToken: headers['x-challenge-token'],
    challengeTimestamp: Number(headers['x-challenge-timestamp']),
    saltSequence: headers['x-salt-sequence'],
    chainHash: headers['x-chain-hash']
  };
}

/**
 * Produces signed headers for PUT /api/transactions/:id using fresh salt + timestamp
 * and the current server-issued challenge token and hash-chain head.
 */
export function buildSignedPutHeaders({
  secret,
  txId,
  challengeToken,
  prevChainHash,
  sequence,
  body,
  timestamp = Date.now(),
  salt = crypto.randomBytes(16).toString('hex')
}) {
  const path = `/api/transactions/${txId}`;
  const saltSequence = formatSaltSequence(sequence, salt);
  const bodyHash = hashBodySha512(body);
  const timestampStr = String(timestamp);

  const signingInput = buildSigningPayload({
    method: 'PUT',
    path,
    txId,
    challengeToken,
    timestamp: timestampStr,
    saltSequence,
    prevChainHash,
    bodyHash
  });

  const signature = signHmacSha512(secret, signingInput);

  return {
    'X-Transaction-Id': txId,
    'X-Challenge-Token': challengeToken,
    'X-Timestamp': timestampStr,
    'X-Salt-Sequence': saltSequence,
    'X-Chain-Prev-Hash': prevChainHash,
    'X-Signature': signature
  };
}

/**
 * Independently verifies the server's SHA-512 hash-chain audit log from genesis through every update.
 */
export function verifyAuditHashChain(transaction) {
  const log = transaction.chainLog;
  if (!Array.isArray(log) || log.length === 0) {
    return { valid: false, reason: 'Empty chainLog' };
  }

  const genesis = log[0];
  const expectedGenesis = crypto
    .createHash('sha512')
    .update(`GENESIS|${transaction.id}|${genesis.challengeToken}|${genesis.timestamp}|${genesis.bodyHash}`, 'utf8')
    .digest('hex');

  if (genesis.chainHash !== expectedGenesis) {
    return { valid: false, reason: 'Genesis hash mismatch' };
  }

  for (let i = 1; i < log.length; i += 1) {
    const prev = log[i - 1];
    const curr = log[i];
    if (curr.prevHash !== prev.chainHash) {
      return { valid: false, reason: `Broken prevHash link at step ${i}` };
    }
    const expected = crypto
      .createHash('sha512')
      .update(
        `${curr.prevHash}|${transaction.id}|${curr.challengeToken}|${curr.timestamp}|${curr.saltSequence}|${curr.bodyHash}`,
        'utf8'
      )
      .digest('hex');
    if (curr.chainHash !== expected) {
      return { valid: false, reason: `Chain hash digest mismatch at step ${i}` };
    }
  }

  if (log[log.length - 1].chainHash !== transaction.chainHead) {
    return { valid: false, reason: 'chainHead does not match final chainLog entry' };
  }

  return { valid: true, length: log.length };
}
