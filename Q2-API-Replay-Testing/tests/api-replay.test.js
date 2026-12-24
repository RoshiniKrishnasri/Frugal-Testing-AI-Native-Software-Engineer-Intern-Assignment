/**
 * Automated Axios test suite for Q2:
 * - POST /api/transactions creation + dynamic header issuance
 * - Multi-step PUT hash-chain updates with HMAC-SHA512 + timestamp + salt sequence
 * - Invalid signature & tampered payload rejection (401)
 * - Expired & future-skewed timestamp rejection (401)
 * - Replay / duplicate request rejection (exact duplicate, reused challenge, reused nonce/salt, stale sequence, broken chain hash -> 409)
 * - Missing/mismatched headers & validation failures (400 / 404)
 */

import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import path from 'node:path';
import test, { after, before } from 'node:test';
import axios from 'axios';
import { createReplayServer } from '../server/src/server.js';
import { CONFIG } from '../server/src/config.js';
import {
  buildSignedPutHeaders,
  extractAuthHeaders,
  verifyAuditHashChain
} from './helpers/clientCrypto.js';

let serverInstance;
let api;
const SECRET = CONFIG.hmacSecret;

before(async () => {
  serverInstance = createReplayServer({
    port: 0,
    timestampTtlMs: 5_000,
    maxClockSkewMs: 2_000
  });
  const { baseUrl } = await serverInstance.start();
  api = axios.create({
    baseURL: baseUrl,
    validateStatus: () => true
  });
});

after(async () => {
  if (serverInstance) {
    await serverInstance.stop();
  }
});

test('POST /api/transactions creates transaction and returns dynamic ID, challenge, timestamp, salt sequence, and genesis chain hash in headers', async () => {
  const res = await api.post('/api/transactions', {
    amount: 1499.5,
    currency: 'INR',
    merchantId: 'synthetic-store-01',
    reference: 'ORDER-SYNTH-1001'
  });

  assert.equal(res.status, 201);
  const auth = extractAuthHeaders(res.headers);
  assert.match(auth.txId, /^TXN-[0-9a-f-]{36}$/i);
  assert.match(auth.challengeToken, /^[0-9a-f]{48}$/);
  assert.ok(Number.isFinite(auth.challengeTimestamp) && auth.challengeTimestamp > 0);
  assert.match(auth.saltSequence, /^1:[0-9a-f]{32}$/);
  assert.match(auth.chainHash, /^[0-9a-f]{128}$/);

  assert.equal(res.data.transaction.id, auth.txId);
  assert.equal(res.data.transaction.status, 'PENDING');
  assert.equal(res.data.transaction.version, 1);
  assert.equal(res.data.transaction.expectedSequence, 1);
});

test('valid chained PUT updates advance SHA-512 hash-chain, rotate challenges, and pass cryptographic audit', async () => {
  const createRes = await api.post('/api/transactions', {
    amount: 2500,
    currency: 'USD',
    reference: 'CHAIN-TEST-1'
  });
  assert.equal(createRes.status, 201);
  const bootstrap = extractAuthHeaders(createRes.headers);

  // Step 1: Authorize
  const body1 = { status: 'AUTHORIZED', amount: 2500, reference: 'CHAIN-STEP-1' };
  const headers1 = buildSignedPutHeaders({
    secret: SECRET,
    txId: bootstrap.txId,
    challengeToken: bootstrap.challengeToken,
    prevChainHash: bootstrap.chainHash,
    sequence: 1,
    body: body1
  });
  const put1 = await api.put(`/api/transactions/${bootstrap.txId}`, body1, { headers: headers1 });
  assert.equal(put1.status, 200);
  assert.equal(put1.data.transaction.status, 'AUTHORIZED');
  assert.equal(put1.data.transaction.version, 2);
  assert.equal(put1.data.transaction.expectedSequence, 2);

  const auth1 = extractAuthHeaders(put1.headers);
  assert.notEqual(auth1.challengeToken, bootstrap.challengeToken);
  assert.notEqual(auth1.chainHash, bootstrap.chainHash);
  assert.match(auth1.saltSequence, /^2:[0-9a-f]{32}$/);

  // Step 2: Capture (chained onto Step 1's rotated challenge + SHA-512 chainHead)
  const body2 = { status: 'CAPTURED', amount: 2500, reference: 'CHAIN-STEP-2' };
  const headers2 = buildSignedPutHeaders({
    secret: SECRET,
    txId: bootstrap.txId,
    challengeToken: auth1.challengeToken,
    prevChainHash: auth1.chainHash,
    sequence: 2,
    body: body2
  });
  const put2 = await api.put(`/api/transactions/${bootstrap.txId}`, body2, { headers: headers2 });
  assert.equal(put2.status, 200);
  assert.equal(put2.data.transaction.status, 'CAPTURED');
  assert.equal(put2.data.transaction.version, 3);
  assert.equal(put2.data.transaction.expectedSequence, 3);

  const audit = verifyAuditHashChain(put2.data.transaction);
  assert.equal(audit.valid, true);
  assert.equal(audit.length, 3);
});

test('rejects invalid HMAC-SHA512 signature and tampered payload with 401 Unauthorized without consuming challenge', async () => {
  const createRes = await api.post('/api/transactions', { amount: 800, currency: 'EUR' });
  const bootstrap = extractAuthHeaders(createRes.headers);

  const body = { status: 'AUTHORIZED', amount: 800 };
  const headers = buildSignedPutHeaders({
    secret: SECRET,
    txId: bootstrap.txId,
    challengeToken: bootstrap.challengeToken,
    prevChainHash: bootstrap.chainHash,
    sequence: 1,
    body
  });

  // 1) Wrong HMAC secret
  const badSecretHeaders = buildSignedPutHeaders({
    secret: 'wrong-attacker-secret',
    txId: bootstrap.txId,
    challengeToken: bootstrap.challengeToken,
    prevChainHash: bootstrap.chainHash,
    sequence: 1,
    body
  });
  const badSigRes = await api.put(`/api/transactions/${bootstrap.txId}`, body, { headers: badSecretHeaders });
  assert.equal(badSigRes.status, 401);
  assert.equal(badSigRes.data.error, 'INVALID_SIGNATURE');

  // 2) Valid signature for amount=800, but attacker tampers body to amount=1
  const tamperedRes = await api.put(
    `/api/transactions/${bootstrap.txId}`,
    { status: 'AUTHORIZED', amount: 1 },
    { headers }
  );
  assert.equal(tamperedRes.status, 401);
  assert.equal(tamperedRes.data.error, 'INVALID_SIGNATURE');

  // 3) Legitimate client request still succeeds because failed auth did not consume the challenge
  const validRes = await api.put(`/api/transactions/${bootstrap.txId}`, body, { headers });
  assert.equal(validRes.status, 200);
});

test('rejects expired and future-skewed timestamps with 401 Unauthorized', async () => {
  const createRes = await api.post('/api/transactions', { amount: 420, currency: 'INR' });
  const bootstrap = extractAuthHeaders(createRes.headers);

  const body = { status: 'AUTHORIZED' };

  // Expired timestamp (12 seconds ago > 5s TTL)
  const expiredHeaders = buildSignedPutHeaders({
    secret: SECRET,
    txId: bootstrap.txId,
    challengeToken: bootstrap.challengeToken,
    prevChainHash: bootstrap.chainHash,
    sequence: 1,
    body,
    timestamp: Date.now() - 12_000
  });
  const expiredRes = await api.put(`/api/transactions/${bootstrap.txId}`, body, { headers: expiredHeaders });
  assert.equal(expiredRes.status, 401);
  assert.equal(expiredRes.data.error, 'TIMESTAMP_EXPIRED');

  // Future timestamp (+10 seconds > 2s max skew)
  const futureHeaders = buildSignedPutHeaders({
    secret: SECRET,
    txId: bootstrap.txId,
    challengeToken: bootstrap.challengeToken,
    prevChainHash: bootstrap.chainHash,
    sequence: 1,
    body,
    timestamp: Date.now() + 10_000
  });
  const futureRes = await api.put(`/api/transactions/${bootstrap.txId}`, body, { headers: futureHeaders });
  assert.equal(futureRes.status, 401);
  assert.equal(futureRes.data.error, 'TIMESTAMP_FUTURE');
});

test('rejects duplicate authenticated replay requests and reused salts/challenges/sequences with 409 Conflict', async () => {
  const createRes = await api.post('/api/transactions', { amount: 999, currency: 'INR' });
  const bootstrap = extractAuthHeaders(createRes.headers);

  const usedSalt = 'aabbccddeeff00112233445566778899';
  const body = { status: 'AUTHORIZED', amount: 999 };
  const headers1 = buildSignedPutHeaders({
    secret: SECRET,
    txId: bootstrap.txId,
    challengeToken: bootstrap.challengeToken,
    prevChainHash: bootstrap.chainHash,
    sequence: 1,
    body,
    salt: usedSalt
  });

  // Original request succeeds
  const firstRes = await api.put(`/api/transactions/${bootstrap.txId}`, body, { headers: headers1 });
  assert.equal(firstRes.status, 200);
  const rotated = extractAuthHeaders(firstRes.headers);

  // Attack A: Exact byte-for-byte replay of the first authenticated request
  const exactReplay = await api.put(`/api/transactions/${bootstrap.txId}`, body, { headers: headers1 });
  assert.equal(exactReplay.status, 409);
  assert.equal(exactReplay.data.error, 'DUPLICATE_SIGNATURE_REPLAY');

  // Attack A2: Case-variant signature replay (uppercased X-Signature hex)
  const upperSigReplay = await api.put(`/api/transactions/${bootstrap.txId}`, body, {
    headers: { ...headers1, 'X-Signature': headers1['X-Signature'].toUpperCase() }
  });
  assert.equal(upperSigReplay.status, 409);
  assert.equal(upperSigReplay.data.error, 'DUPLICATE_SIGNATURE_REPLAY');

  // Attack B: Re-sign with fresh timestamp & new salt, but replay consumed challenge token
  const reusedChallengeHeaders = buildSignedPutHeaders({
    secret: SECRET,
    txId: bootstrap.txId,
    challengeToken: bootstrap.challengeToken,
    prevChainHash: rotated.chainHash,
    sequence: 2,
    body: { status: 'CAPTURED' }
  });
  const challengeReplay = await api.put(
    `/api/transactions/${bootstrap.txId}`,
    { status: 'CAPTURED' },
    { headers: reusedChallengeHeaders }
  );
  assert.equal(challengeReplay.status, 409);
  assert.equal(challengeReplay.data.error, 'CHALLENGE_TOKEN_REPLAY');

  // Attack C: Use current challenge token + sequence 2, but reuse prior salt/nonce
  const reusedSaltHeaders = buildSignedPutHeaders({
    secret: SECRET,
    txId: bootstrap.txId,
    challengeToken: rotated.challengeToken,
    prevChainHash: rotated.chainHash,
    sequence: 2,
    body: { status: 'CAPTURED' },
    salt: usedSalt
  });
  const saltReplay = await api.put(
    `/api/transactions/${bootstrap.txId}`,
    { status: 'CAPTURED' },
    { headers: reusedSaltHeaders }
  );
  assert.equal(saltReplay.status, 409);
  assert.equal(saltReplay.data.error, 'NONCE_SALT_REPLAY');

  // Attack D: Stale sequence number (seq=1 when expectedSequence=2) with fresh challenge + salt
  const staleSeqHeaders = buildSignedPutHeaders({
    secret: SECRET,
    txId: bootstrap.txId,
    challengeToken: rotated.challengeToken,
    prevChainHash: rotated.chainHash,
    sequence: 1,
    body: { status: 'CAPTURED' }
  });
  const seqReplay = await api.put(
    `/api/transactions/${bootstrap.txId}`,
    { status: 'CAPTURED' },
    { headers: staleSeqHeaders }
  );
  assert.equal(seqReplay.status, 409);
  assert.equal(seqReplay.data.error, 'STALE_SEQUENCE_REPLAY');

  // Attack E: Wrong previous hash-chain digest even with valid sequence, challenge, and salt
  const badChainHeaders = buildSignedPutHeaders({
    secret: SECRET,
    txId: bootstrap.txId,
    challengeToken: rotated.challengeToken,
    prevChainHash: bootstrap.chainHash, // stale genesis hash instead of rotated chainHash
    sequence: 2,
    body: { status: 'CAPTURED' }
  });
  const chainMismatch = await api.put(
    `/api/transactions/${bootstrap.txId}`,
    { status: 'CAPTURED' },
    { headers: badChainHeaders }
  );
  assert.equal(chainMismatch.status, 409);
  assert.equal(chainMismatch.data.error, 'HASH_CHAIN_MISMATCH');
});

test('returns meaningful 400 and 404 HTTP status codes for invalid inputs, missing headers, and unknown IDs', async () => {
  // Invalid POST body -> 400
  const badCreate = await api.post('/api/transactions', { amount: -10, currency: 'invalid' });
  assert.equal(badCreate.status, 400);
  assert.equal(badCreate.data.error, 'VALIDATION_ERROR');

  // Unknown transaction -> 404
  const notFound = await api.get('/api/transactions/TXN-00000000-0000-0000-0000-000000000000');
  assert.equal(notFound.status, 404);
  assert.equal(notFound.data.error, 'TRANSACTION_NOT_FOUND');

  const createRes = await api.post('/api/transactions', { amount: 150, currency: 'USD' });
  const bootstrap = extractAuthHeaders(createRes.headers);

  // Missing authentication headers -> 400
  const missingHeaders = await api.put(`/api/transactions/${bootstrap.txId}`, { status: 'AUTHORIZED' });
  assert.equal(missingHeaders.status, 400);
  assert.equal(missingHeaders.data.error, 'MISSING_AUTH_HEADERS');

  // Header X-Transaction-Id mismatch -> 400
  const mismatchedHeaders = buildSignedPutHeaders({
    secret: SECRET,
    txId: bootstrap.txId,
    challengeToken: bootstrap.challengeToken,
    prevChainHash: bootstrap.chainHash,
    sequence: 1,
    body: { status: 'AUTHORIZED' }
  });
  mismatchedHeaders['X-Transaction-Id'] = 'TXN-OTHER-ID';
  const mismatchRes = await api.put(
    `/api/transactions/${bootstrap.txId}`,
    { status: 'AUTHORIZED' },
    { headers: mismatchedHeaders }
  );
  assert.equal(mismatchRes.status, 400);
  assert.equal(mismatchRes.data.error, 'TRANSACTION_ID_MISMATCH');

  // Non-canonical salt sequence (leading zero) -> 400 INVALID_SALT_SEQUENCE
  const badSaltHeaders = {
    ...mismatchedHeaders,
    'X-Transaction-Id': bootstrap.txId,
    'X-Salt-Sequence': '01:aabbccddeeff00112233445566778899'
  };
  const badSaltRes = await api.put(
    `/api/transactions/${bootstrap.txId}`,
    { status: 'AUTHORIZED' },
    { headers: badSaltHeaders }
  );
  assert.equal(badSaltRes.status, 400);
  assert.equal(badSaltRes.data.error, 'INVALID_SALT_SEQUENCE');

  // Unauthenticated bad signature with wrong sequence returns 401 INVALID_SIGNATURE (no state oracle leak)
  const oracleProbeHeaders = buildSignedPutHeaders({
    secret: 'attacker-wrong-secret',
    txId: bootstrap.txId,
    challengeToken: 'wrong-challenge-token',
    prevChainHash: bootstrap.chainHash,
    sequence: 99,
    body: { status: 'AUTHORIZED' }
  });
  const oracleProbeRes = await api.put(
    `/api/transactions/${bootstrap.txId}`,
    { status: 'AUTHORIZED' },
    { headers: oracleProbeHeaders }
  );
  assert.equal(oracleProbeRes.status, 401);
  assert.equal(oracleProbeRes.data.error, 'INVALID_SIGNATURE');
});

test('enforces stateful replay protection inside standalone server process across independent Axios clients', async () => {
  const port = 4299;
  const serverPath = path.resolve('../server/src/server.js');
  const child = spawn(process.execPath, [serverPath], {
    env: { ...process.env, PORT: String(port), HOST: '127.0.0.1' },
    stdio: ['ignore', 'pipe', 'pipe']
  });

  try {
    const baseUrl = `http://127.0.0.1:${port}`;
    await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Standalone server startup timed out')), 5000);
      child.stdout.on('data', (chunk) => {
        if (chunk.toString().includes('Listening at')) {
          clearTimeout(timeout);
          resolve();
        }
      });
      child.on('exit', (code) => {
        clearTimeout(timeout);
        reject(new Error(`Standalone server exited early with code ${code}`));
      });
    });

    const clientA = axios.create({ baseURL: baseUrl, validateStatus: () => true });
    const clientB = axios.create({ baseURL: baseUrl, validateStatus: () => true });

    const created = await clientA.post('/api/transactions', { amount: 550, currency: 'INR' });
    assert.equal(created.status, 201);
    const bootstrap = extractAuthHeaders(created.headers);

    const body = { status: 'AUTHORIZED', amount: 550 };
    const signedHeaders = buildSignedPutHeaders({
      secret: SECRET,
      txId: bootstrap.txId,
      challengeToken: bootstrap.challengeToken,
      prevChainHash: bootstrap.chainHash,
      sequence: 1,
      body
    });

    // Client A executes valid update
    const okRes = await clientA.put(`/api/transactions/${bootstrap.txId}`, body, { headers: signedHeaders });
    assert.equal(okRes.status, 200);

    // Separate Axios client B attempts exact replay -> server rejects with 409
    const replayRes = await clientB.put(`/api/transactions/${bootstrap.txId}`, body, { headers: signedHeaders });
    assert.equal(replayRes.status, 409);
    assert.equal(replayRes.data.error, 'DUPLICATE_SIGNATURE_REPLAY');

    // Confirm server-side /health audit stats reflect real state mutations & blocks
    const healthRes = await clientB.get('/health');
    assert.equal(healthRes.status, 200);
    assert.equal(healthRes.data.stats.createdCount, 1);
    assert.equal(healthRes.data.stats.updateSuccessCount, 1);
    assert.equal(healthRes.data.stats.replayBlockedCount, 1);
  } finally {
    child.kill('SIGTERM');
  }
});
