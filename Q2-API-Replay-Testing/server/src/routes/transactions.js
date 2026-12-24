/**
 * Express route handlers for Q2 transactions, HMAC-SHA512 authentication,
 * stateful replay protection, timestamp freshness checks, and SHA-512 hash-chaining.
 */

import express from 'express';
import { CONFIG } from '../config.js';
import {
  buildSigningPayload,
  hashBodySha512,
  parseSaltSequence,
  verifyHmacSha512
} from '../cryptoUtils.js';

function validateCreatePayload(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return 'Request body must be a JSON object';
  }
  if (typeof body.amount !== 'number' || !Number.isFinite(body.amount) || body.amount <= 0) {
    return 'Field "amount" must be a finite positive number';
  }
  if (typeof body.currency !== 'string' || !/^[A-Z]{3}$/.test(body.currency)) {
    return 'Field "currency" must be a 3-letter uppercase ISO code (e.g., INR, USD)';
  }
  return null;
}

function validateUpdatePayload(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return 'Request body must be a JSON object';
  }
  if (
    body.amount !== undefined &&
    (typeof body.amount !== 'number' || !Number.isFinite(body.amount) || body.amount <= 0)
  ) {
    return 'Field "amount" must be a finite positive number when provided';
  }
  if (
    body.status !== undefined &&
    !['PENDING', 'AUTHORIZED', 'CAPTURED', 'SETTLED', 'CANCELLED'].includes(body.status)
  ) {
    return 'Field "status" must be one of PENDING, AUTHORIZED, CAPTURED, SETTLED, CANCELLED';
  }
  if (body.amount === undefined && body.status === undefined && body.reference === undefined) {
    return 'Update payload must include at least one of amount, status, or reference';
  }
  return null;
}

export function createTransactionRouter({ store, config = CONFIG }) {
  const router = express.Router();

  /**
   * POST /api/transactions
   * Creates a transaction and issues dynamic X-Transaction-Id, challenge token,
   * challenge timestamp, salt sequence, and genesis SHA-512 hash-chain headers.
   */
  router.post('/', (req, res) => {
    const validationErr = validateCreatePayload(req.body);
    if (validationErr) {
      return res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: validationErr
      });
    }

    const { record, headers } = store.createTransaction(req.body);

    res.set({
      'X-Transaction-Id': headers.txId,
      'X-Challenge-Token': headers.challengeToken,
      'X-Challenge-Timestamp': String(headers.challengeTimestamp),
      'X-Salt-Sequence': headers.saltSequence,
      'X-Chain-Hash': headers.chainHash
    });

    return res.status(201).json({
      transaction: store.getPublicTransaction(record),
      authBootstrap: {
        transactionId: headers.txId,
        challengeToken: headers.challengeToken,
        challengeTimestamp: headers.challengeTimestamp,
        saltSequence: headers.saltSequence,
        expectedSequence: record.expectedSequence,
        chainHash: headers.chainHash,
        algorithm: 'HMAC-SHA512',
        timestampTtlMs: config.timestampTtlMs
      }
    });
  });

  /**
   * GET /api/transactions/:id
   * Retrieves transaction state and full SHA-512 hash-chain log.
   */
  router.get('/:id', (req, res) => {
    const tx = store.getTransaction(req.params.id);
    if (!tx) {
      return res.status(404).json({
        error: 'TRANSACTION_NOT_FOUND',
        message: `Transaction "${req.params.id}" does not exist`
      });
    }
    return res.status(200).json({
      transaction: store.getPublicTransaction(tx)
    });
  });

  /**
   * PUT /api/transactions/:id
   * Updates transaction after verifying:
   * 1. Transaction existence (404) & structural headers/body (400)
   * 2. Server-side replay protection (409 Conflict)
   * 3. Challenge token & hash-chain parent continuity (409 Conflict)
   * 4. Timestamp freshness window (401 Unauthorized)
   * 5. Constant-time HMAC-SHA512 signature (401 Unauthorized)
   */
  router.put('/:id', (req, res) => {
    const txId = req.params.id;
    const tx = store.getTransaction(txId);
    if (!tx) {
      return res.status(404).json({
        error: 'TRANSACTION_NOT_FOUND',
        message: `Transaction "${txId}" does not exist`
      });
    }

    const headerTxId = req.get('X-Transaction-Id');
    const challengeToken = req.get('X-Challenge-Token');
    const rawTimestamp = req.get('X-Timestamp');
    const saltSequence = req.get('X-Salt-Sequence');
    const prevChainHash = req.get('X-Chain-Prev-Hash');
    const signature = req.get('X-Signature');

    if (
      !headerTxId ||
      !challengeToken ||
      !rawTimestamp ||
      !saltSequence ||
      !prevChainHash ||
      !signature
    ) {
      return res.status(400).json({
        error: 'MISSING_AUTH_HEADERS',
        message:
          'Required headers: X-Transaction-Id, X-Challenge-Token, X-Timestamp, X-Salt-Sequence, X-Chain-Prev-Hash, X-Signature'
      });
    }

    if (headerTxId !== txId) {
      return res.status(400).json({
        error: 'TRANSACTION_ID_MISMATCH',
        message: `Header X-Transaction-Id (${headerTxId}) does not match path ID (${txId})`
      });
    }

    const timestamp = Number(rawTimestamp);
    if (!Number.isFinite(timestamp) || timestamp <= 0) {
      return res.status(400).json({
        error: 'INVALID_TIMESTAMP_FORMAT',
        message: 'X-Timestamp must be a positive epoch millisecond number'
      });
    }

    const parsedSalt = parseSaltSequence(saltSequence);
    if (!parsedSalt) {
      return res.status(400).json({
        error: 'INVALID_SALT_SEQUENCE',
        message: 'X-Salt-Sequence must have format "<positiveInt>:<hexSalt(16..128)>"'
      });
    }

    const bodyErr = validateUpdatePayload(req.body);
    if (bodyErr) {
      return res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: bodyErr
      });
    }

    const normalizedSignature = signature.toLowerCase();

    // 1) Exact previously-accepted signature replay check runs first so replayed packets
    // are always caught as 409 Conflict even after their original TTL window expires.
    if (tx.consumedSignatures.has(normalizedSignature)) {
      store.recordReplayBlocked();
      return res.status(409).json({
        error: 'DUPLICATE_SIGNATURE_REPLAY',
        message: 'Exact authenticated request signature already consumed'
      });
    }

    // 2) Check timestamp freshness window (reject expired or future-skewed timestamps)
    const now = Date.now();
    const ageMs = now - timestamp;
    if (ageMs > config.timestampTtlMs) {
      store.recordExpiredTimestamp();
      return res.status(401).json({
        error: 'TIMESTAMP_EXPIRED',
        message: `Request timestamp expired (${ageMs}ms old > ${config.timestampTtlMs}ms TTL)`
      });
    }
    if (timestamp - now > config.maxClockSkewMs) {
      store.recordExpiredTimestamp();
      return res.status(401).json({
        error: 'TIMESTAMP_FUTURE',
        message: `Request timestamp is too far in the future (${timestamp - now}ms > ${config.maxClockSkewMs}ms)`
      });
    }

    if (now - tx.challengeIssuedAt > config.challengeTtlMs) {
      store.recordExpiredTimestamp();
      return res.status(401).json({
        error: 'CHALLENGE_EXPIRED',
        message: 'Server-issued challenge token has expired'
      });
    }

    // 3) Verify constant-time HMAC-SHA512 signature BEFORE exposing stateful sequence/challenge hints
    const bodyHash = hashBodySha512(req.body);
    const signingInput = buildSigningPayload({
      method: req.method,
      path: req.originalUrl.split('?')[0],
      txId,
      challengeToken,
      timestamp: rawTimestamp,
      saltSequence,
      prevChainHash,
      bodyHash
    });

    if (!verifyHmacSha512(config.hmacSecret, signingInput, normalizedSignature)) {
      store.recordInvalidSignature();
      return res.status(401).json({
        error: 'INVALID_SIGNATURE',
        message: 'HMAC-SHA512 authentication signature verification failed'
      });
    }

    // 4) Stateful replay protection for authenticated requests (challenge, salt/nonce, sequence)
    const replayCheck = store.detectReplay(tx, {
      signature: normalizedSignature,
      challengeToken,
      sequence: parsedSalt.sequence,
      salt: parsedSalt.salt
    });
    if (replayCheck.isReplay) {
      store.recordReplayBlocked();
      return res.status(409).json({
        error: replayCheck.code,
        message: replayCheck.reason
      });
    }

    // 5) Verify active server challenge & hash-chain parent link
    if (challengeToken !== tx.currentChallengeToken) {
      store.recordReplayBlocked();
      return res.status(409).json({
        error: 'CHALLENGE_TOKEN_MISMATCH',
        message: 'Provided challenge token does not match active server challenge'
      });
    }

    if (prevChainHash !== tx.chainHead) {
      store.recordReplayBlocked();
      return res.status(409).json({
        error: 'HASH_CHAIN_MISMATCH',
        message: 'X-Chain-Prev-Hash does not match current server SHA-512 chainHead'
      });
    }

    // 6) Commit update and rotate cryptographic challenge + chain head
    const { record, headers } = store.commitUpdate(tx, {
      payload: req.body,
      bodyHash,
      challengeToken,
      timestamp,
      saltSequence,
      salt: parsedSalt.salt,
      signature: normalizedSignature,
      now
    });

    res.set({
      'X-Transaction-Id': headers.txId,
      'X-Challenge-Token': headers.challengeToken,
      'X-Challenge-Timestamp': String(headers.challengeTimestamp),
      'X-Salt-Sequence': headers.saltSequence,
      'X-Chain-Hash': headers.chainHash
    });

    return res.status(200).json({
      transaction: store.getPublicTransaction(record),
      nextAuth: {
        transactionId: headers.txId,
        challengeToken: headers.challengeToken,
        challengeTimestamp: headers.challengeTimestamp,
        saltSequence: headers.saltSequence,
        expectedSequence: record.expectedSequence,
        chainHash: headers.chainHash
      }
    });
  });

  return router;
}
