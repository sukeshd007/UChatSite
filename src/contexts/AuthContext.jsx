// src/contexts/AuthContext.jsx
import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { subscribeToAuthState, ensureUserDocument, updateOnlineStatus } from '../firebase/authService';
import { subscribeToUser } from '../firebase/firestoreService';

const AuthContext = createContext(null);

export const OWNER_EMAIL = 'support.uchat@gmail.com';

export const AuthProvider = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState(null);
  const [userProfile, setUserProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [unsubscribeProfile, setUnsubscribeProfile] = useState(null);

  useEffect(() => {
    const unsubAuth = subscribeToAuthState(async (user) => {
      setFirebaseUser(user);
      
      // Cleanup previous profile subscription
      if (unsubscribeProfile) unsubscribeProfile();
      
      if (user && !user.isAnonymous) {
        // Ensure user document exists
        await ensureUserDocument(user);
        
        // Subscribe to real-time profile updates
        const unsub = subscribeToUser(user.uid, (profile) => {
          setUserProfile(profile);
          setLoading(false);
        });
        setUnsubscribeProfile(() => unsub);
        
        // Mark online
        await updateOnlineStatus(user.uid, true);
      } else {
        setUserProfile(null);
        setLoading(false);
      }
    });

    // Handle visibility changes for presence
    const handleVisibility = () => {
      if (firebaseUser?.uid) {
        updateOnlineStatus(firebaseUser.uid, !document.hidden);
      }
    };
    
    // Handle page unload
    const handleUnload = () => {
      if (firebaseUser?.uid) {
        updateOnlineStatus(firebaseUser.uid, false);
      }
    };
    
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('beforeunload', handleUnload);
    
    return () => {
      unsubAuth();
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('beforeunload', handleUnload);
    };
  }, []);

  const isOwner = userProfile?.email === OWNER_EMAIL;
  const isAdmin = userProfile?.role === 'admin' || isOwner;
  const isProfileComplete = userProfile?.profileSetupComplete === true;
  const isBanned = userProfile?.banned === true;

  const value = {
    firebaseUser,
    userProfile,
    loading,
    isOwner,
    isAdmin,
    isProfileComplete,
    isBanned,
    uid: firebaseUser?.uid || null,
    isGuest: firebaseUser?.isAnonymous || false,
    isAuthenticated: !!firebaseUser
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
};
