import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { resolveDataDir, writeAtomic } from './transcript-reader.mjs';

export const REPO_SLUG = 'kockers-development/context-monitor';
const RELEASE_URL_PREFIX = `https://github.com/${REPO_SLUG}/releases/`;
const API_URL = `https://api.github.com/repos/${REPO_SLUG}/releases/latest`;
const CACHE_TTL_MS = 6 * 60 * 60 * 1000;

export function parseSemver(version) {
  if (typeof version !== 'string') return null;
  const match = /^v?(\d+)\.(\d+)\.(\d+)/.exec(version.trim());
  if (!match) return null;
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

export function isNewerVersion(candidate, current) {
  const a = parseSemver(candidate);
  const b = parseSemver(current);
  if (!a || !b) return false;
  for (let i = 0; i < 3; i++) {
    if (a[i] > b[i]) return true;
    if (a[i] < b[i]) return false;
  }
  return false;
}

function cachePath(dataDir) {
  return join(dataDir, 'update-cache.json');
}

function readCache(dataDir) {
  try {
    const raw = JSON.parse(readFileSync(cachePath(dataDir), 'utf8'));
    if (!raw || typeof raw !== 'object') return null;
    return raw;
  } catch {
    return null;
  }
}

export async function checkForUpdates(options = {}) {
  const {
    currentVersion = '1.0.0',
    dataDir = resolveDataDir(),
    fetchImpl = globalThis.fetch,
    nowMs = Date.now(),
    disabled = process.env.CONTEXT_MONITOR_NO_UPDATE_CHECK === '1',
  } = options;

  const base = {
    currentVersion,
    latestVersion: currentVersion,
    hasUpdate: false,
    releaseUrl: '',
    checked: false,
  };

  if (disabled || typeof fetchImpl !== 'function') return base;

  const cached = readCache(dataDir);
  if (cached && Number.isFinite(cached.checkedAtMs) && nowMs - cached.checkedAtMs < CACHE_TTL_MS) {
    const latestVersion = typeof cached.latestVersion === 'string' ? cached.latestVersion : currentVersion;
    const releaseUrl =
      typeof cached.releaseUrl === 'string' && cached.releaseUrl.startsWith(RELEASE_URL_PREFIX)
        ? cached.releaseUrl
        : '';
    return {
      currentVersion,
      latestVersion,
      hasUpdate: Boolean(releaseUrl && isNewerVersion(latestVersion, currentVersion)),
      releaseUrl,
      checked: true,
    };
  }

  try {
    const res = await fetchImpl(API_URL, {
      method: 'GET',
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': `kockers-context-monitor/${currentVersion}`,
      },
      signal: AbortSignal.timeout(2500),
    });

    if (!res.ok) {
      writeAtomic(cachePath(dataDir), JSON.stringify({ checkedAtMs: nowMs, latestVersion: currentVersion, releaseUrl: '' }));
      return base;
    }

    const data = await res.json();
    const rawTag = typeof data?.tag_name === 'string' ? data.tag_name.trim() : '';
    const latestVersion = rawTag.replace(/^v/, '');
    const htmlUrl = typeof data?.html_url === 'string' ? data.html_url.trim() : '';
    const safeUrl = htmlUrl.startsWith(RELEASE_URL_PREFIX) ? htmlUrl : '';

    writeAtomic(
      cachePath(dataDir),
      JSON.stringify({ checkedAtMs: nowMs, latestVersion: latestVersion || currentVersion, releaseUrl: safeUrl }),
    );

    return {
      currentVersion,
      latestVersion: latestVersion || currentVersion,
      hasUpdate: Boolean(safeUrl && isNewerVersion(latestVersion, currentVersion)),
      releaseUrl: safeUrl,
      checked: true,
    };
  } catch {
    return base;
  }
}
