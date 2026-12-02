import { getApps, initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { firebaseWebConfig } from '../../../environments/environment.generated';

export function getFirebaseAuth() {
  if (!firebaseWebConfig) {
    throw new Error('Google and SMS sign-in are unavailable until Firebase is configured.');
  }

  const name = 'airlux-auth';
  const app = getApps().find((registeredApp) => registeredApp.name === name)
    ?? initializeApp(firebaseWebConfig, name);
  return getAuth(app);
}
