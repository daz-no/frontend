import { Injectable } from '@angular/core';
import { getFirebaseAuth } from '../config/firebase.config';
import {
  ConfirmationResult,
  RecaptchaVerifier,
  UserCredential,
  signInWithPhoneNumber,
} from 'firebase/auth';

export interface PhoneVerificationSession {
  phoneNumber: string;
  confirmationResult: ConfirmationResult;
}

@Injectable({ providedIn: 'root' })
export class FirebasePhoneAuthService {
  private recaptchaVerifier: RecaptchaVerifier | null = null;

  normalizePhoneNumber(phoneNumber: string): string {
    const cleaned = phoneNumber.trim().replace(/[\s\-]/g, '');

    if (cleaned.startsWith('+')) {
      return cleaned;
    }

    if (/^0\d{9}$/.test(cleaned)) {
      return `+94${cleaned.slice(1)}`;
    }

    return cleaned;
  }

  async sendVerificationCode(phoneNumber: string, containerId = 'firebase-recaptcha-container'): Promise<PhoneVerificationSession> {
    const auth = getFirebaseAuth();
    const normalizedPhone = this.normalizePhoneNumber(phoneNumber);

    this.resetVerifier();
    const verifier = new RecaptchaVerifier(auth, containerId, { size: 'invisible' });
    this.recaptchaVerifier = verifier;
    await verifier.render();

    const confirmationResult = await signInWithPhoneNumber(auth, normalizedPhone, verifier);

    return {
      phoneNumber: normalizedPhone,
      confirmationResult,
    };
  }

  async confirmVerificationCode(session: PhoneVerificationSession, code: string): Promise<UserCredential> {
    return session.confirmationResult.confirm(code);
  }

  resetVerifier(): void {
    this.recaptchaVerifier?.clear();
    this.recaptchaVerifier = null;
  }
}
