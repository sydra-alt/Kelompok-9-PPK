import type { User } from 'firebase/auth';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PropsWithChildren,
} from 'react';

import { signOut, subscribeAuthState, subscribeUserProfile } from '@/services/auth-service';
import { getErrorMessage } from '@/services/errors';
import { isFirebaseConfigured, missingFirebaseEnv } from '@/services/firebase/config';
import { registerPushToken, unregisterPushToken } from '@/services/notification-service';
import type { UserProfile } from '@/types';

/**
 * State autentikasi dan profil pengguna aplikasi.
 *
 * Siklus status:
 * - `config-missing`  : variabel env Firebase belum lengkap.
 * - `initializing`    : memulihkan sesi Firebase Auth / memuat profil `users/{uid}`.
 * - `unauthenticated` : belum login.
 * - `profile-missing` : akun Auth ada tetapi dokumen `users/{uid}` belum ditemukan.
 * - `authenticated`   : akun Auth + profil `users/{uid}` siap (`profile` non-null).
 * - `error`           : gagal memuat profil dari Firestore (mis. offline saat pertama kali).
 */
export type AuthStatus =
  | 'config-missing'
  | 'initializing'
  | 'unauthenticated'
  | 'profile-missing'
  | 'authenticated'
  | 'error';

interface ProfileSnapshot {
  key: string;
  profile: UserProfile | null;
  errorMessage: string | null;
}

interface AuthContextValue {
  status: AuthStatus;
  firebaseUser: User | null;
  profile: UserProfile | null;
  errorMessage: string | null;
  missingEnv: string[];
  retryProfile: () => void;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: PropsWithChildren) {
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(!isFirebaseConfigured);
  const [retryKey, setRetryKey] = useState(0);
  const [profileSnapshot, setProfileSnapshot] = useState<ProfileSnapshot | null>(null);
  const profileRetryRef = useRef<{ uid: string | null; retried: boolean }>({ uid: null, retried: false });
  const pushRegistrationUidRef = useRef<string | null>(null);
  const pushRegistrationPromiseRef = useRef<Promise<string | null> | null>(null);

  const expectedKey = authUser ? `${authUser.uid}:${retryKey}` : null;

  // 1. Pantau status login Firebase Auth (termasuk pemulihan sesi saat app dibuka ulang).
  useEffect(() => {
    if (!isFirebaseConfigured) return undefined;

    const unsubscribe = subscribeAuthState((user) => {
      if (!user) profileRetryRef.current = { uid: null, retried: false };
      setAuthUser(user);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  // 2. Pantau dokumen profil `users/{uid}` secara real-time saat user sudah login.
  useEffect(() => {
    if (!isFirebaseConfigured || !authUser || !expectedKey) return undefined;

    if (profileRetryRef.current.uid !== authUser.uid) {
      profileRetryRef.current = { uid: authUser.uid, retried: false };
    }
    let retryTimer: ReturnType<typeof setTimeout> | undefined;

    const unsubscribe = subscribeUserProfile(
      authUser.uid,
      (nextProfile) => {
        setProfileSnapshot({
          key: expectedKey,
          profile: nextProfile,
          errorMessage: null,
        });
      },
      (error) => {
        setProfileSnapshot({
          key: expectedKey,
          profile: null,
          errorMessage: getErrorMessage(error, 'Gagal memuat profil pengguna dari server.'),
        });
        // Retry once if the profile listener fails while the Auth account/profile
        // is settling immediately after registration or login.
        if (!profileRetryRef.current.retried) {
          profileRetryRef.current.retried = true;
          retryTimer = setTimeout(() => setRetryKey((current) => current + 1), 800);
        }
      },
    );

    return () => {
      if (retryTimer) clearTimeout(retryTimer);
      unsubscribe();
    };
  }, [authUser, expectedKey]);

  const retryProfile = useCallback(() => {
    setRetryKey((prev) => prev + 1);
  }, []);

  const logout = useCallback(async () => {
    if (!isFirebaseConfigured) return;
    if (authUser?.uid) {
      await pushRegistrationPromiseRef.current?.catch(() => undefined);
      await unregisterPushToken(authUser.uid);
    }
    pushRegistrationUidRef.current = null;
    pushRegistrationPromiseRef.current = null;
    await signOut();
  }, [authUser]);

  const isProfileLoaded = Boolean(expectedKey && profileSnapshot?.key === expectedKey);
  const profile = isProfileLoaded ? (profileSnapshot?.profile ?? null) : null;
  const errorMessage = isProfileLoaded ? (profileSnapshot?.errorMessage ?? null) : null;

  const status: AuthStatus = useMemo(() => {
    if (!isFirebaseConfigured) return 'config-missing';
    if (!authReady) return 'initializing';
    if (!authUser) return 'unauthenticated';
    if (!isProfileLoaded) return 'initializing';
    if (errorMessage) return 'error';
    if (!profile) return 'profile-missing';
    return 'authenticated';
  }, [authReady, authUser, isProfileLoaded, errorMessage, profile]);

  // Register silently after login/profile restore when OS permission is granted.
  useEffect(() => {
    if (!authUser || status !== 'authenticated' || !profile) {
      if (!authUser) pushRegistrationUidRef.current = null;
      return;
    }
    if (pushRegistrationUidRef.current === authUser.uid) return;

    pushRegistrationUidRef.current = authUser.uid;
    const registration = registerPushToken(authUser.uid, { requestPermission: false });
    pushRegistrationPromiseRef.current = registration;
    void registration.catch(() => undefined);
  }, [authUser, profile, status]);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      firebaseUser: authUser,
      profile,
      errorMessage,
      missingEnv: missingFirebaseEnv,
      retryProfile,
      logout,
    }),
    [status, authUser, profile, errorMessage, retryProfile, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth harus digunakan di dalam AuthProvider.');
  }
  return ctx;
}
