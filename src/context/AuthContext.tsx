import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import { auth, googleProvider, testConnection } from '../services/firebase';
import { getFriendlyFirebaseError } from '../services/errorHandler';
import {
  createInitialUserProfile,
  getUserProfile,
} from '../repositories/userProfileRepository';
import {
  getSchool,
  initializeDefaultSchool,
} from '../repositories/schoolRepository';
import { findAndClaimParentFamilyAccount } from '../repositories/parentPortalRepository';
import { BOOTSTRAP_ADMIN_EMAIL, DEFAULT_SCHOOL_ID } from '../utils/constants';
import type { FamilyAccount, School, UserProfile } from '../types';

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  school: School | null;
  familyAccount: FamilyAccount | null;
  authReady: boolean;
  loading: boolean;
  error: string | null;
  signInWithGoogle: (intent?: 'school' | 'family') => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  registerWithEmail: (displayName: string, email: string, password: string) => Promise<void>;
  requestPasswordReset: (email: string) => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
  refreshSession: () => Promise<void>;
  logout: () => Promise<void>;
  clearError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [school, setSchool] = useState<School | null>(null);
  const [familyAccount, setFamilyAccount] = useState<FamilyAccount | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadUserContext = useCallback(
    async (firebaseUser: User | null, intent?: 'school' | 'family') => {
      if (!firebaseUser) {
        setProfile(null);
        setSchool(null);
        setFamilyAccount(null);
        return;
      }

      try {
        let existingProfile = await getUserProfile(firebaseUser.uid);
        const isBootstrapAdmin =
          firebaseUser.emailVerified &&
          firebaseUser.email?.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL;

        // Active staff (Admin/Guru) enter the school workspace normally
        if (existingProfile?.isActive || isBootstrapAdmin) {
          setFamilyAccount(null);
          if (!existingProfile && firebaseUser.emailVerified && firebaseUser.email) {
            existingProfile = await createInitialUserProfile({
              uid: firebaseUser.uid,
              email: firebaseUser.email,
              displayName: firebaseUser.displayName || firebaseUser.email.split('@')[0],
              photoURL: firebaseUser.photoURL || undefined,
            });
          }
          setProfile(existingProfile);
          const schoolId = existingProfile?.schoolId || DEFAULT_SCHOOL_ID;
          let schoolData = await getSchool(schoolId);
          if (!schoolData && isBootstrapAdmin) {
            schoolData = await initializeDefaultSchool(firebaseUser.uid);
          }
          setSchool(schoolData);
          return;
        }

        // Check whether this verified Google user is linked to an active FamilyAccount
        if (firebaseUser.emailVerified && firebaseUser.email) {
          const matchedFamily = await findAndClaimParentFamilyAccount(
            DEFAULT_SCHOOL_ID,
            firebaseUser.uid,
            firebaseUser.email
          );
          if (matchedFamily) {
            setFamilyAccount(matchedFamily);
            setProfile(existingProfile);
            setSchool(null);
            return;
          }
        }

        setFamilyAccount(null);
        setSchool(null);

        // Only auto-register pending staff profiles when signing in from the school portal
        if (
          !existingProfile &&
          intent !== 'family' &&
          firebaseUser.emailVerified &&
          firebaseUser.email
        ) {
          existingProfile = await createInitialUserProfile({
            uid: firebaseUser.uid,
            email: firebaseUser.email,
            displayName: firebaseUser.displayName || firebaseUser.email.split('@')[0],
            photoURL: firebaseUser.photoURL || undefined,
          });
        }
        setProfile(existingProfile);
      } catch (err) {
        console.error('Gagal memuat profil pengguna:', err);
        setError(getFriendlyFirebaseError(err));
      }
    },
    []
  );

  useEffect(() => {
    void testConnection();
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      await loadUserContext(firebaseUser);
      setAuthReady(true);
    });
    return unsubscribe;
  }, [loadUserContext]);

  const signInWithGoogle = useCallback(
    async (intent?: 'school' | 'family') => {
      setLoading(true);
      setError(null);
      try {
        const cred = await signInWithPopup(auth, googleProvider);
        await loadUserContext(cred.user, intent);
      } catch (err) {
        const msg = getFriendlyFirebaseError(err);
        setError(msg);
        throw new Error(msg);
      } finally {
        setLoading(false);
      }
    },
    [loadUserContext]
  );

  const signInWithEmail = useCallback(
    async (email: string, password: string) => {
      setLoading(true);
      setError(null);
      try {
        const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
        await loadUserContext(cred.user);
      } catch (err) {
        const msg = getFriendlyFirebaseError(err);
        setError(msg);
        throw new Error(msg);
      } finally {
        setLoading(false);
      }
    },
    [loadUserContext]
  );

  const registerWithEmail = useCallback(
    async (displayName: string, email: string, password: string) => {
      setLoading(true);
      setError(null);
      try {
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        await updateProfile(cred.user, { displayName: displayName.trim() });
        await sendEmailVerification(cred.user);
        setUser(cred.user);
      } catch (err) {
        const msg = getFriendlyFirebaseError(err);
        setError(msg);
        throw new Error(msg);
      } finally {
        setLoading(false);
      }
    },
    []
  );

  const requestPasswordReset = useCallback(async (email: string) => {
    setLoading(true);
    setError(null);
    try {
      await sendPasswordResetEmail(auth, email.trim());
    } catch (err) {
      const msg = getFriendlyFirebaseError(err);
      setError(msg);
      throw new Error(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  const resendVerificationEmail = useCallback(async () => {
    if (!auth.currentUser) return;
    setLoading(true);
    setError(null);
    try {
      await sendEmailVerification(auth.currentUser);
    } catch (err) {
      const msg = getFriendlyFirebaseError(err);
      setError(msg);
      throw new Error(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  const refreshSession = useCallback(async () => {
    if (!auth.currentUser) return;
    setLoading(true);
    try {
      await auth.currentUser.reload();
      setUser(auth.currentUser);
      await loadUserContext(auth.currentUser);
    } catch (err) {
      setError(getFriendlyFirebaseError(err));
    } finally {
      setLoading(false);
    }
  }, [loadUserContext]);

  const logout = useCallback(async () => {
    setLoading(true);
    try {
      await signOut(auth);
      setUser(null);
      setProfile(null);
      setSchool(null);
      setFamilyAccount(null);
      setError(null);
    } finally {
      setLoading(false);
    }
  }, []);

  const clearError = useCallback(() => setError(null), []);

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        school,
        familyAccount,
        authReady,
        loading,
        error,
        signInWithGoogle,
        signInWithEmail,
        registerWithEmail,
        requestPasswordReset,
        resendVerificationEmail,
        refreshSession,
        logout,
        clearError,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
