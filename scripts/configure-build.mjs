import { existsSync, writeFileSync } from 'node:fs';

const envFile = new URL('../.env', import.meta.url);
if (existsSync(envFile)) process.loadEnvFile(envFile);

const deploy = process.argv.includes('--deploy');
const configured = process.env.AIRLUX_API_URL?.trim();
if (deploy && !configured) throw new Error('Set AIRLUX_API_URL to the HTTPS backend base including /api.');
const apiUrl = configured || '/api';
if (configured) {
  const url = new URL(configured);
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash || !url.pathname.endsWith('/api')) {
    throw new Error('AIRLUX_API_URL must be an HTTPS URL ending in /api, without credentials, query, or fragment.');
  }
  if (['localhost', '127.0.0.1', '::1', '[::1]'].includes(url.hostname)) throw new Error('Deployments cannot use a localhost API.');
}

function readFirebaseWebConfig() {
  const value = process.env.AIRLUX_FIREBASE_WEB_CONFIG?.trim();
  if (!value) {
    if (deploy) throw new Error('Set AIRLUX_FIREBASE_WEB_CONFIG to the Firebase Web app configuration as JSON.');
    return null;
  }

  let config;
  try {
    config = JSON.parse(value);
  } catch {
    throw new Error('AIRLUX_FIREBASE_WEB_CONFIG must be valid JSON with double-quoted keys and values.');
  }

  const fields = ['apiKey', 'authDomain', 'projectId', 'appId'];
  const publicConfig = {};
  for (const field of fields) {
    const fieldValue = config?.[field];
    if (typeof fieldValue !== 'string' || !fieldValue.trim()) {
      throw new Error(`AIRLUX_FIREBASE_WEB_CONFIG requires a Firebase Web app ${field}.`);
    }
    publicConfig[field] = fieldValue.trim();
  }
  return publicConfig;
}

const firebaseWebConfig = readFirebaseWebConfig();
writeFileSync(new URL('../src/environments/environment.generated.ts', import.meta.url),
  `// Generated public configuration. Do not add secrets.
import type { FirebaseOptions } from 'firebase/app';

export const apiUrl = ${JSON.stringify(apiUrl)};
export const firebaseWebConfig: FirebaseOptions | null = ${JSON.stringify(firebaseWebConfig, null, 2)};
`);
