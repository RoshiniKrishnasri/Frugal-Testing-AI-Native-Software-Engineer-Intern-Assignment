/**
 * Stateful server-side transaction store and replay protection registry.
 * Tracks consumed challenge tokens, used salts/nonces, seen signatures,
 * monotonic sequence numbers, and SHA-512 hash-chain audit history.
 */

import {
  computeGenesisChainHash,
  computeNextChainHash,
  formatSaltSequence,
  generateChallengeToken,
  generateTransactionId,
  hashBodySha512
} from './cryptoUtils.js';

export class ReplayProtectionStore {
  constructor() {
    this.transactions = new Map();
    this.auditStats = {
      createdCount: 0,
      updateSuccessCount: 0,
      replayBlockedCount: 0,
      invalidSignatureCount: 0,
      expiredTimestampCount: 0
    };
  }

  createTransaction(payload, now = Date.now()) {
    const txId = generateTransactionId();
    const challengeToken = generateChallengeToken();
    const bodyHash = hashBodySha512(payload);
    const genesisHash = computeGenesisChainHash({
      txId,
      challengeToken,
      timestamp: now,
      bodyHash
    });

    const initialSequence = 1;
    const suggestedSaltSeq = formatSaltSequence(initialSequence);

    const record = {
      id: txId,
      status: payload.status || 'PENDING',
      amount: payload.amount,
      currency: payload.currency,
      merchantId: payload.merchantId || 'synthetic-merchant-01',
      reference: payload.reference || null,
      createdAt: now,
      updatedAt: now,
      version: 1,
      expectedSequence: initialSequence,
      currentChallengeToken: challengeToken,
      challengeIssuedAt: now,
      chainHead: genesisHash,
      consumedChallenges: new Set(),
      usedSalts: new Set(),
      consumedSignatures: new Set(),
      chainLog: [
        {
          step: 0,
          action: 'CREATE',
          timestamp: now,
          challengeToken,
          saltSequence: null,
          prevHash: null,
          chainHash: genesisHash,
          bodyHash
        }
      ]
    };

    this.transactions.set(txId, record);
    this.auditStats.createdCount += 1;

    return {
      record,
      headers: {
        txId,
        challengeToken,
        challengeTimestamp: now,
        saltSequence: suggestedSaltSeq,
        chainHash: genesisHash
      }
    };
  }

  getTransaction(txId) {
    return this.transactions.get(txId) || null;
  }

  /**
   * Checks whether a challenge, salt/nonce, signature, or sequence number
   * has already been consumed (replay detection).
   */
  detectReplay(tx, { signature, challengeToken, sequence, salt }) {
    const normalizedSignature = typeof signature === 'string' ? signature.toLowerCase() : signature;
    const normalizedSalt = typeof salt === 'string' ? salt.toLowerCase() : salt;

    if (tx.consumedSignatures.has(normalizedSignature)) {
      return { isReplay: true, code: 'DUPLICATE_SIGNATURE_REPLAY', reason: 'Exact authenticated request signature already consumed' };
    }
    if (tx.consumedChallenges.has(challengeToken)) {
      return { isReplay: true, code: 'CHALLENGE_TOKEN_REPLAY', reason: 'Challenge token was already consumed' };
    }
    if (tx.usedSalts.has(normalizedSalt)) {
      return { isReplay: true, code: 'NONCE_SALT_REPLAY', reason: 'Salt/nonce value has already been used for this transaction' };
    }
    if (sequence < tx.expectedSequence) {
      return {
        isReplay: true,
        code: 'STALE_SEQUENCE_REPLAY',
        reason: `Sequence ${sequence} is behind expected sequence ${tx.expectedSequence}`
      };
    }
    if (sequence > tx.expectedSequence) {
      return {
        isReplay: true,
        code: 'OUT_OF_ORDER_SEQUENCE',
        reason: `Sequence ${sequence} does not match expected sequence ${tx.expectedSequence}`
      };
    }
    return { isReplay: false };
  }

  /**
   * Commits an authenticated PUT update atomically: records consumed replay artifacts,
   * advances the SHA-512 hash chain, increments sequence, and rotates the challenge token.
   */
  commitUpdate(tx, { payload, bodyHash, challengeToken, timestamp, saltSequence, salt, signature, now = Date.now() }) {
    const prevHash = tx.chainHead;
    const nextChainHash = computeNextChainHash({
      prevHash,
      txId: tx.id,
      challengeToken,
      timestamp,
      saltSequence,
      bodyHash
    });

    // Consume current replay tokens (case-normalized hex to prevent case-variant replays)
    tx.consumedChallenges.add(challengeToken);
    tx.usedSalts.add(salt.toLowerCase());
    tx.consumedSignatures.add(signature.toLowerCase());

    // Update business fields
    if (payload.status !== undefined) tx.status = payload.status;
    if (payload.amount !== undefined) tx.amount = payload.amount;
    if (payload.currency !== undefined) tx.currency = payload.currency;
    if (payload.reference !== undefined) tx.reference = payload.reference;

    tx.version += 1;
    tx.updatedAt = now;
    tx.expectedSequence += 1;
    tx.chainHead = nextChainHash;

    // Rotate next challenge token & suggested salt sequence for chained requests
    const nextChallengeToken = generateChallengeToken();
    tx.currentChallengeToken = nextChallengeToken;
    tx.challengeIssuedAt = now;
    const nextSaltSequence = formatSaltSequence(tx.expectedSequence);

    tx.chainLog.push({
      step: tx.version - 1,
      action: 'UPDATE',
      timestamp,
      recordedAt: now,
      challengeToken,
      saltSequence,
      prevHash,
      chainHash: nextChainHash,
      bodyHash
    });

    this.auditStats.updateSuccessCount += 1;

    return {
      record: tx,
      headers: {
        txId: tx.id,
        challengeToken: nextChallengeToken,
        challengeTimestamp: now,
        saltSequence: nextSaltSequence,
        chainHash: nextChainHash
      }
    };
  }

  recordReplayBlocked() {
    this.auditStats.replayBlockedCount += 1;
  }

  recordInvalidSignature() {
    this.auditStats.invalidSignatureCount += 1;
  }

  recordExpiredTimestamp() {
    this.auditStats.expiredTimestampCount += 1;
  }

  getPublicTransaction(tx) {
    return {
      id: tx.id,
      status: tx.status,
      amount: tx.amount,
      currency: tx.currency,
      merchantId: tx.merchantId,
      reference: tx.reference,
      version: tx.version,
      expectedSequence: tx.expectedSequence,
      chainHead: tx.chainHead,
      createdAt: tx.createdAt,
      updatedAt: tx.updatedAt,
      chainLength: tx.chainLog.length,
      chainLog: tx.chainLog
    };
  }
}
