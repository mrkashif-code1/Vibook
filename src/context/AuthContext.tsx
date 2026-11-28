import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile as updateFirebaseAuthProfile,
  type User as FirebaseUser,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  BOOTSTRAP_ADMIN_EMAIL,
  db,
  googleProvider,
  handleFirestoreError,
  isFirebaseConfigured,
  OperationType,
  testFirestoreConnection,
  toMillis,
  uploadMediaFile,
  validateMediaFile,
} from '../lib/firebase';
import { ASSET_IMAGES, DEMO_PRIVATE_USERS, DEMO_USERS } from '../data/demoSeed';
import type { UserPrivate, UserPublic } from '../types/vibook';
import { VALIDATION_LIMITS } from '../types/vibook';

interface SignupInput {
  name: string;
  username: string;
  email: string;
  password: string;
  avatarFile?: File | null;
}

interface AuthContextValue {
  firebaseUser: FirebaseUser | null;
  currentUser: UserPublic | null;
  privateProfile: UserPrivate | null;
  isDemoMode: boolean;
  isLoading: boolean;
  isAuthenticated: boolean;
  needsEmailVerification: boolean;
  isAdmin: boolean;
  firestoreConnected: boolean;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (input: SignupInput) => Promise<{ needsVerification: boolean }>;
  sendPasswordReset: (email: string) => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
  refreshVerificationStatus: () => Promise<boolean>;
  enterDemoMode: (uid?: string) => void;
  updateCurrentDemoUser: (partial: Partial<UserPublic>) => void;
  updateCurrentDemoPrivate: (partial: Partial<UserPrivate>) => void;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function sanitizeUsername(raw: string): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/[^a-z0-9_.]/g, '')
    .slice(0, VALIDATION_LIMITS.USERNAME_MAX);
  return cleaned.length >= 3 ? cleaned : `user_${Math.random().toString(36).slice(2, 7)}`;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [currentUser, setCurrentUser] = useState<UserPublic | null>(null);
  const [privateProfile, setPrivateProfile] = useState<UserPrivate | null>(null);
  const [isDemoMode, setIsDemoMode] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [firestoreConnected, setFirestoreConnected] = useState<boolean>(true);

  useEffect(() => {
    if (!isFirebaseConfigured) {
      setFirestoreConnected(false);
      setIsLoading(false);
      return;
    }
    testFirestoreConnection().then((ok) => setFirestoreConnected(ok));
  }, []);

  const ensureUserProfileDocs = useCallback(
    async (fbUser: FirebaseUser, preferredName?: string, preferredUsername?: string, avatarUrl?: string) => {
      if (!db || !fbUser.emailVerified) return;

      const userRef = doc(db, 'users', fbUser.uid);
      const privRef = doc(db, 'userPrivate', fbUser.uid);

      let existingSnap;
      try {
        existingSnap = await getDoc(userRef);
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, `users/${fbUser.uid}`);
      }

      if (existingSnap && existingSnap.exists()) {
        // Ensure private doc exists
        try {
          const privSnap = await getDoc(privRef);
          if (!privSnap.exists()) {
            await setDoc(privRef, {
              uid: fbUser.uid,
              email: fbUser.email || '',
              privacy: {
                profileVisibility: 'public',
                messagePrivacy: 'everyone',
                showOnlineStatus: true,
              },
              notifications: {
                friendRequests: true,
                likes: true,
                comments: true,
                messages: true,
                follows: true,
                followRequests: true,
              },
              updatedAt: serverTimestamp(),
            });
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `userPrivate/${fbUser.uid}`);
        }
        return;
      }

      const displayName = (preferredName || fbUser.displayName || fbUser.email?.split('@')[0] || 'VIBOOK Member').slice(
        0,
        VALIDATION_LIMITS.NAME_MAX
      );
      const baseHandle = preferredUsername || fbUser.email?.split('@')[0] || displayName;
      let candidateUsername = sanitizeUsername(baseHandle);

      // Check username availability
      try {
        const unameSnap = await getDoc(doc(db, 'usernames', candidateUsername));
        if (unameSnap.exists() && unameSnap.data().uid !== fbUser.uid) {
          candidateUsername = sanitizeUsername(`${candidateUsername.slice(0, 22)}_${fbUser.uid.slice(0, 5)}`);
        }
      } catch {
        candidateUsername = sanitizeUsername(`${candidateUsername.slice(0, 22)}_${fbUser.uid.slice(0, 5)}`);
      }

      const isBootstrapAdmin =
        fbUser.email?.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase() && fbUser.emailVerified;

      const batch = writeBatch(db);
      batch.set(userRef, {
        uid: fbUser.uid,
        name: displayName,
        nameLower: displayName.toLowerCase(),
        username: candidateUsername,
        usernameLower: candidateUsername.toLowerCase(),
        bio: 'New to VIBOOK — ready to connect, share, and discover.',
        avatarUrl: avatarUrl || fbUser.photoURL || '',
        coverUrl: ASSET_IMAGES.coverAurora,
        location: '',
        role: isBootstrapAdmin ? 'admin' : 'user',
        status: 'active',
        isPrivate: false,
        friendsCount: 0,
        followersCount: 0,
        followingCount: 0,
        postsCount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      batch.set(privRef, {
        uid: fbUser.uid,
        email: fbUser.email || '',
        privacy: {
          profileVisibility: 'public',
          messagePrivacy: 'everyone',
          showOnlineStatus: true,
        },
        notifications: {
          friendRequests: true,
          likes: true,
          comments: true,
          messages: true,
          follows: true,
          followRequests: true,
        },
        updatedAt: serverTimestamp(),
      });

      batch.set(doc(db, 'usernames', candidateUsername.toLowerCase()), {
        uid: fbUser.uid,
        username: candidateUsername,
        createdAt: serverTimestamp(),
      });

      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `users/${fbUser.uid}`);
      }
    },
    []
  );

  useEffect(() => {
    if (!auth || !db) {
      setIsLoading(false);
      return;
    }
    const firestoreDb = db;

    let unsubUserDoc: (() => void) | null = null;
    let unsubPrivateDoc: (() => void) | null = null;

    const unsubAuth = onAuthStateChanged(auth, async (fbUser) => {
      if (unsubUserDoc) {
        unsubUserDoc();
        unsubUserDoc = null;
      }
      if (unsubPrivateDoc) {
        unsubPrivateDoc();
        unsubPrivateDoc = null;
      }

      setFirebaseUser(fbUser);

      if (!fbUser) {
        if (!isDemoMode) {
          setCurrentUser(null);
          setPrivateProfile(null);
        }
        setIsLoading(false);
        return;
      }

      setIsDemoMode(false);

      if (!fbUser.emailVerified) {
        setCurrentUser(null);
        setPrivateProfile(null);
        setIsLoading(false);
        return;
      }

      try {
        await ensureUserProfileDocs(fbUser);
      } catch (err) {
        console.error('Failed ensuring profile docs:', err);
      }

      unsubUserDoc = onSnapshot(
        doc(firestoreDb, 'users', fbUser.uid),
        (snap) => {
          if (snap.exists()) {
            const d = snap.data();
            setCurrentUser({
              uid: d.uid,
              name: d.name,
              nameLower: d.nameLower,
              username: d.username,
              usernameLower: d.usernameLower,
              bio: d.bio || '',
              avatarUrl: d.avatarUrl || '',
              coverUrl: d.coverUrl || ASSET_IMAGES.coverAurora,
              location: d.location || '',
              role: d.role || 'user',
              status: d.status || 'active',
              isPrivate: Boolean(d.isPrivate),
              isVerified: Boolean(d.isVerified),
              verifiedAt: d.verifiedAt ? toMillis(d.verifiedAt) : undefined,
              monetizationApproved: Boolean(d.monetizationApproved),
              interests: Array.isArray(d.interests) ? d.interests : [],
              creatorPlan: d.creatorPlan || undefined,
              friendsCount: Number(d.friendsCount || 0),
              followersCount: Number(d.followersCount || 0),
              followingCount: Number(d.followingCount || 0),
              postsCount: Number(d.postsCount || 0),
              createdAt: toMillis(d.createdAt),
              updatedAt: toMillis(d.updatedAt),
            });
          }
          setIsLoading(false);
        },
        (error) => {
          handleFirestoreError(error, OperationType.GET, `users/${fbUser.uid}`);
        }
      );

      unsubPrivateDoc = onSnapshot(
        doc(firestoreDb, 'userPrivate', fbUser.uid),
        (snap) => {
          if (snap.exists()) {
            const d = snap.data();
            setPrivateProfile({
              uid: d.uid,
              email: d.email || fbUser.email || '',
              privacy: d.privacy,
              notifications: {
                follows: true,
                followRequests: true,
                ...d.notifications,
              },
              updatedAt: toMillis(d.updatedAt),
            });
          }
        },
        (error) => {
          handleFirestoreError(error, OperationType.GET, `userPrivate/${fbUser.uid}`);
        }
      );
    });

    return () => {
      unsubAuth();
      if (unsubUserDoc) unsubUserDoc();
      if (unsubPrivateDoc) unsubPrivateDoc();
    };
  }, [ensureUserProfileDocs, isDemoMode]);

  const signInWithGoogle = async () => {
    if (!auth) throw new Error('Firebase Authentication is not configured.');
    const cred = await signInWithPopup(auth, googleProvider);
    await ensureUserProfileDocs(cred.user);
  };

  const signInWithEmail = async (email: string, password: string) => {
    if (!auth) throw new Error('Firebase Authentication is not configured.');
    const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
    if (cred.user.emailVerified) {
      await ensureUserProfileDocs(cred.user);
    }
  };

  const signUpWithEmail = async (input: SignupInput): Promise<{ needsVerification: boolean }> => {
    if (!auth || !db) throw new Error('Firebase is not configured.');

    const cleanName = input.name.trim().slice(0, VALIDATION_LIMITS.NAME_MAX);
    const cleanUsername = input.username.trim();
    if (!cleanName) throw new Error('Full name is required.');
    if (
      cleanUsername.length < VALIDATION_LIMITS.USERNAME_MIN ||
      cleanUsername.length > VALIDATION_LIMITS.USERNAME_MAX ||
      !VALIDATION_LIMITS.USERNAME_REGEX.test(cleanUsername)
    ) {
      throw new Error('Username must be 3–30 characters using letters, numbers, underscores, or periods.');
    }

    if (input.avatarFile) {
      const check = validateMediaFile(input.avatarFile, 'image');
      if (!check.valid) throw new Error(check.error);
    }

    const cred = await createUserWithEmailAndPassword(auth, input.email.trim(), input.password);
    let uploadedAvatar = '';
    if (input.avatarFile) {
      try {
        uploadedAvatar = await uploadMediaFile(input.avatarFile, `users/${cred.user.uid}`);
      } catch {
        // Storage may not be enabled yet; continue registration gracefully
        uploadedAvatar = '';
      }
    }

    await updateFirebaseAuthProfile(cred.user, {
      displayName: cleanName,
      photoURL: uploadedAvatar || undefined,
    });

    try {
      await sendEmailVerification(cred.user);
    } catch {
      // ignore rate-limit on verification mail
    }

    if (cred.user.emailVerified) {
      await ensureUserProfileDocs(cred.user, cleanName, cleanUsername, uploadedAvatar);
      return { needsVerification: false };
    }

    // Store pending registration metadata locally so once verified, profile hydrates with chosen username
    try {
      localStorage.setItem(
        `vibook_pending_${cred.user.uid}`,
        JSON.stringify({ name: cleanName, username: cleanUsername, avatarUrl: uploadedAvatar })
      );
    } catch {
      // ignore
    }

    return { needsVerification: true };
  };

  const sendPasswordReset = async (email: string) => {
    if (!auth) throw new Error('Firebase Authentication is not configured.');
    await sendPasswordResetEmail(auth, email.trim());
  };

  const resendVerificationEmail = async () => {
    if (!auth?.currentUser) throw new Error('No signed-in account found.');
    await sendEmailVerification(auth.currentUser);
  };

  const refreshVerificationStatus = async (): Promise<boolean> => {
    if (!auth?.currentUser) return false;
    await auth.currentUser.reload();
    const refreshed = auth.currentUser;
    setFirebaseUser(refreshed);
    if (refreshed.emailVerified) {
      let pending: { name?: string; username?: string; avatarUrl?: string } = {};
      try {
        const raw = localStorage.getItem(`vibook_pending_${refreshed.uid}`);
        if (raw) {
          pending = JSON.parse(raw);
          localStorage.removeItem(`vibook_pending_${refreshed.uid}`);
        }
      } catch {
        // ignore
      }
      await ensureUserProfileDocs(refreshed, pending.name, pending.username, pending.avatarUrl);
      return true;
    }
    return false;
  };

  const enterDemoMode = useCallback((uid = 'demo_alex') => {
    const demoUser = DEMO_USERS.find((u) => u.uid === uid) || DEMO_USERS[0];
    setIsDemoMode(true);
    setFirebaseUser(null);
    setCurrentUser({ ...demoUser });
    setPrivateProfile(
      DEMO_PRIVATE_USERS[demoUser.uid] || {
        uid: demoUser.uid,
        email: `${demoUser.username}@vibook.app`,
        privacy: { profileVisibility: 'public', messagePrivacy: 'everyone', showOnlineStatus: true },
        notifications: { friendRequests: true, likes: true, comments: true, messages: true },
        updatedAt: Date.now(),
      }
    );
    setIsLoading(false);
  }, []);

  const updateCurrentDemoUser = useCallback((partial: Partial<UserPublic>) => {
    setCurrentUser((prev) => (prev ? { ...prev, ...partial, updatedAt: Date.now() } : prev));
  }, []);

  const updateCurrentDemoPrivate = useCallback((partial: Partial<UserPrivate>) => {
    setPrivateProfile((prev) => (prev ? { ...prev, ...partial, updatedAt: Date.now() } : prev));
  }, []);

  const logout = async () => {
    if (isDemoMode) {
      setIsDemoMode(false);
      setCurrentUser(null);
      setPrivateProfile(null);
      return;
    }
    if (auth) {
      await signOut(auth);
    }
    setCurrentUser(null);
    setPrivateProfile(null);
  };

  const needsEmailVerification = Boolean(
    !isDemoMode && firebaseUser && !firebaseUser.emailVerified
  );
  const isAuthenticated = Boolean(isDemoMode ? currentUser : firebaseUser?.emailVerified && currentUser);
  const isAdmin = Boolean(
    currentUser &&
      (currentUser.role === 'admin' ||
        (!isDemoMode &&
          firebaseUser?.email?.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase() &&
          firebaseUser?.emailVerified))
  );

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        currentUser,
        privateProfile,
        isDemoMode,
        isLoading,
        isAuthenticated,
        needsEmailVerification,
        isAdmin,
        firestoreConnected,
        signInWithGoogle,
        signInWithEmail,
        signUpWithEmail,
        sendPasswordReset,
        resendVerificationEmail,
        refreshVerificationStatus,
        enterDemoMode,
        updateCurrentDemoUser,
        updateCurrentDemoPrivate,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
