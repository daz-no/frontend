import { Injectable } from '@angular/core';
import { getFirebaseAuth } from '../config/firebase.config';
import { GoogleAuthProvider, signInWithPopup } from 'firebase/auth';

export interface GoogleSignInSession {
  idToken: string;
  email: string;
  fullName: string;
  photoURL: string;
}

@Injectable({ providedIn: 'root' })
export class FirebaseGoogleAuthService {
  async signInWithGoogle(): Promise<GoogleSignInSession> {
    const auth = getFirebaseAuth();

    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });

    const result = await signInWithPopup(auth, provider);
    const idToken = await result.user.getIdToken();

    return {
      idToken,
      email: result.user.email || '',
      fullName: result.user.displayName || '',
      photoURL: result.user.photoURL || '',
    };
  }
}
