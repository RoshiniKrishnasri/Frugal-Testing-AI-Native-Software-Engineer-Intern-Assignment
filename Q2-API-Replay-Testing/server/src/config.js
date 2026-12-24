/**
 * Server configuration for Q2 Cryptographic Replay & Hash-Chain API.
 * Uses synthetic local-only defaults; override via environment variables if needed.
 */

function parsePort(raw, fallback) {
  if (raw === undefined || raw === '') return fallback;
  const parsed = Number(raw);
  return Number.isInteger(parsed) && parsed >= 0 && parsed <= 65535 ? parsed : fallback;
}

function parsePositiveMs(raw, fallback) {
  if (raw === undefined || raw === '') return fallback;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export const CONFIG = {
  host: process.env.HOST || '127.0.0.1',
  port: parsePort(process.env.PORT, 4200),
  hmacSecret: process.env.Q2_HMAC_SECRET || 'frugal-testing-q2-synthetic-local-hmac-secret-2026',
  timestampTtlMs: parsePositiveMs(process.env.Q2_TIMESTAMP_TTL_MS, 30_000),
  maxClockSkewMs: parsePositiveMs(process.env.Q2_MAX_CLOCK_SKEW_MS, 5_000),
  challengeTtlMs: parsePositiveMs(process.env.Q2_CHALLENGE_TTL_MS, 120_000)
};
