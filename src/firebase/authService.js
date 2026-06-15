// src/firebase/authService.js
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
  GoogleAuthProvider,
  signInAnonymously,
  signOut,
  sendEmailVerification,
  sendPasswordResetEmail,
  updateProfile,
  RecaptchaVerifier,
  signInWithPhoneNumber,
  onAuthStateChanged,
  reauthenticateWithCredential,
  EmailAuthProvider
} from 'firebase/auth';
import { doc, setDoc, getDoc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { auth, db } from './config';

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

// ─── Email / Password ────────────────────────────────────────────────────────

export const registerWithEmail = async (email, password) => {
  const cred = await createUserWithEmailAndPassword(auth, email, password);
  await sendEmailVerification(cred.user);
  return cred;
};

export const loginWithEmail = async (email, password) => {
  return signInWithEmailAndPassword(auth, email, password);
};

// ─── Google ──────────────────────────────────────────────────────────────────

export const loginWithGoogle = async () => {
  const cred = await signInWithPopup(auth, googleProvider);
  await ensureUserDocument(cred.user);
  return cred;
};

// ─── Guest ───────────────────────────────────────────────────────────────────

export const loginAsGuest = async () => {
  return signInAnonymously(auth);
};

// ─── Phone OTP ───────────────────────────────────────────────────────────────

export const setupRecaptcha = (containerId) => {
  window.recaptchaVerifier = new RecaptchaVerifier(auth, containerId, {
    size: 'invisible',
    callback: () => {},
    'expired-callback': () => {}
  });
  return window.recaptchaVerifier;
};

export const sendPhoneOTP = async (phoneNumber, appVerifier) => {
  return signInWithPhoneNumber(auth, phoneNumber, appVerifier);
};

// ─── Session ─────────────────────────────────────────────────────────────────

export const logoutCurrentDevice = async () => {
  // Update lastSeen before logout
  if (auth.currentUser) {
    await updateDoc(doc(db, 'users', auth.currentUser.uid), {
      onlineStatus: false,
      lastSeen: serverTimestamp()
    }).catch(() => {});
  }
  return signOut(auth);
};

export const sendPasswordReset = async (email) => {
  return sendPasswordResetEmail(auth, email);
};

// ─── User Document Creation ───────────────────────────────────────────────────

export const ensureUserDocument = async (user) => {
  const ref = doc(db, 'users', user.uid);
  const snap = await getDoc(ref);
  if (!snap.exists()) {
    await setDoc(ref, {
      uid: user.uid,
      email: user.email || null,
      displayName: user.displayName || null,
      profilePhoto: user.photoURL || null,
      coverPhoto: null,
      username: null,          // Set during onboarding
      bio: '',
      website: '',
      phoneNumber: user.phoneNumber || null,
      verified: false,
      role: 'user',
      banned: false,
      blacklisted: false,
      onlineStatus: true,
      lastSeen: serverTimestamp(),
      followersCount: 0,
      followingCount: 0,
      postsCount: 0,
      reelsCount: 0,
      isPrivate: false,
      profileSetupComplete: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });
  }
  return snap;
};

// ─── Auth State Observer ─────────────────────────────────────────────────────

export const subscribeToAuthState = (callback) => {
  return onAuthStateChanged(auth, callback);
};

// ─── Online Presence ─────────────────────────────────────────────────────────

export const updateOnlineStatus = async (uid, isOnline) => {
  if (!uid) return;
  try {
    await updateDoc(doc(db, 'users', uid), {
      onlineStatus: isOnline,
      lastSeen: isOnline ? null : serverTimestamp()
    });
  } catch (e) {
    // Silently fail — presence is non-critical
  }
};
