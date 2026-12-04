import { initializeApp } from 'firebase/app';
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'firebase/app-check';
import { getAuth, GoogleAuthProvider, connectAuthEmulator } from 'firebase/auth';
import {
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  connectFirestoreEmulator,
} from 'firebase/firestore';

// Web config for the existing `kringlescommand` Firebase project.
// (Web API keys are public identifiers; access is enforced by firestore.rules.)
const firebaseConfig = {
  apiKey: 'AIzaSyAitGf7hCyxjvCoRj_0kThsJjGHfv4fFm4',
  authDomain: 'kringlescommand.firebaseapp.com',
  projectId: 'kringlescommand',
  storageBucket: 'kringlescommand.firebasestorage.app',
  messagingSenderId: '671297530500',
  appId: '1:671297530500:web:2d6ab40cfda515fdbbb0d1',
};

export const app = initializeApp(firebaseConfig);
// App Check protects the AI inspiration feature (Firebase AI Logic enforces it).
// Paste the reCAPTCHA Enterprise site key from Firebase console > App Check here.
const RECAPTCHA_ENTERPRISE_SITE_KEY = import.meta.env.VITE_RECAPTCHA_KEY || '';
if (RECAPTCHA_ENTERPRISE_SITE_KEY && !import.meta.env.VITE_USE_EMULATORS) {
  initializeAppCheck(app, {
    provider: new ReCaptchaEnterpriseProvider(RECAPTCHA_ENTERPRISE_SITE_KEY),
    isTokenAutoRefreshEnabled: true,
  });
}

export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
});

// `VITE_USE_EMULATORS=1 npm run dev` (with `npm run emulators` running) to develop offline.
if (import.meta.env.VITE_USE_EMULATORS) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
}
