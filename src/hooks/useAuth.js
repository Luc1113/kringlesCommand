import { useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut as fbSignOut } from 'firebase/auth';
import { auth, googleProvider } from '../firebase';

export function useAuth() {
  const [user, setUser] = useState(undefined); // undefined = still loading
  useEffect(() => onAuthStateChanged(auth, (u) => setUser(u ?? null)), []);
  return {
    user,
    loading: user === undefined,
    signIn: () => signInWithPopup(auth, googleProvider),
    signOut: () => fbSignOut(auth),
  };
}
