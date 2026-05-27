import { create } from 'zustand';
import { z } from 'zod';
import type { User } from 'firebase/auth';
import { 
  signInWithEmailAndPassword, 
  signInWithPopup, 
  GoogleAuthProvider, 
  signOut, 
  onAuthStateChanged,
  createUserWithEmailAndPassword,
  updateProfile,
  updateEmail,
  updatePassword
} from 'firebase/auth';
import { 
  collection, 
  doc, 
  setDoc, 
  getDoc, 
  query, 
  where, 
  getDocs, 
  updateDoc 
} from 'firebase/firestore';
import { auth, db } from '../firebase/config';

// 1. Zod payload validator schemas
export const LoginPayloadSchema = z.object({
  email: z.string().trim().min(1, "Email is required").email("Invalid email address"),
  password: z.string().min(6, "Password must be at least 6 characters"),
});

export const SignUpPayloadSchema = z.object({
  username: z.string().trim()
    .min(3, "Username must be at least 3 characters")
    .max(20, "Username must be at most 20 characters")
    .regex(/^[a-zA-Z0-9_]+$/, "Username can only contain alphanumeric characters and underscores"),
  email: z.string().trim().min(1, "Email is required").email("Invalid email address"),
  password: z.string().min(6, "Password must be at least 6 characters"),
});

export type LoginPayload = z.infer<typeof LoginPayloadSchema>;
export type SignUpPayload = z.infer<typeof SignUpPayloadSchema>;

interface AuthState {
  user: User | null;
  isLoading: boolean;
  error: string | null;
  redirectPath: string | null;
  
  setRedirectPath: (path: string | null) => void;
  clearRedirectPath: () => void;
  setError: (error: string | null) => void;
  loginWithEmail: (payload: LoginPayload) => Promise<void>;
  signUpWithEmail: (payload: SignUpPayload) => Promise<void>;
  loginWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  updateUsername: (newUsername: string) => Promise<void>;
  updateEmail: (newEmail: string) => Promise<void>;
  updatePassword: (newPassword: string) => Promise<void>;
}

// Uniqueness check for universal usernames in Firestore /users collection
const checkUsernameExists = async (username: string, excludeUid?: string): Promise<boolean> => {
  if (!db || Object.keys(db).length === 0 || typeof db.collection !== 'function') return false;
  try {
    const q = query(collection(db, 'users'), where('username', '==', username.toLowerCase().trim()));
    const snap = await getDocs(q);
    if (excludeUid) {
      return snap.docs.some(doc => doc.id !== excludeUid);
    }
    return !snap.empty;
  } catch (e) {
    console.warn("Firestore query failed (running offline or dummy config):", e);
    return false;
  }
};

export const useAuthStore = create<AuthState>((set) => {
  // Read redirect path from sessionStorage if it exists on boot
  const initialRedirect = typeof window !== 'undefined' ? sessionStorage.getItem('authRedirectPath') : null;

  // Initialize listener immediately on app boot
  onAuthStateChanged(auth, (firebaseUser) => {
    set({ user: firebaseUser, isLoading: false });
  });

  return {
    user: null,
    isLoading: true, // starts true to prevent login flicker on refresh
    error: null,
    redirectPath: initialRedirect,

    setRedirectPath: (path) => {
      if (path) {
        sessionStorage.setItem('authRedirectPath', path);
      } else {
        sessionStorage.removeItem('authRedirectPath');
      }
      set({ redirectPath: path });
    },

    clearRedirectPath: () => {
      sessionStorage.removeItem('authRedirectPath');
      set({ redirectPath: null });
    },

    setError: (error) => set({ error }),

    loginWithEmail: async (payload) => {
      set({ isLoading: true, error: null });
      try {
        // Validate with Zod before network request
        LoginPayloadSchema.parse(payload);
        await signInWithEmailAndPassword(auth, payload.email, payload.password);
      } catch (err: any) {
        let msg = "Failed to sign in. Please check your credentials.";
        if (err instanceof z.ZodError) {
          msg = err.issues[0]?.message || msg;
        } else if (err.code === 'auth/invalid-credential' || err.code === 'auth/user-not-found' || err.code === 'auth/wrong-password') {
          msg = "Invalid email or password.";
        } else if (err.message) {
          msg = err.message;
        }
        set({ error: msg, isLoading: false });
        throw new Error(msg);
      }
    },

    signUpWithEmail: async (payload) => {
      set({ isLoading: true, error: null });
      try {
        SignUpPayloadSchema.parse(payload);
        const lowerUsername = payload.username.toLowerCase().trim();

        // 1. Validate username uniqueness in Firestore
        const taken = await checkUsernameExists(lowerUsername);
        if (taken) {
          throw new Error("Username is already taken.");
        }

        // 2. Create the user with Email and Password
        const cred = await createUserWithEmailAndPassword(auth, payload.email, payload.password);

        if (cred.user) {
          // 3. Update auth profile display name to the username
          await updateProfile(cred.user, { displayName: payload.username.trim() });

          // 4. Save universal profile details to Firestore
          if (db && Object.keys(db).length > 0 && typeof db.collection === 'function') {
            await setDoc(doc(db, 'users', cred.user.uid), {
              uid: cred.user.uid,
              username: payload.username.trim(),
              email: payload.email.trim(),
              createdAt: new Date().toISOString()
            });
          }
        }
      } catch (err: any) {
        let msg = "Failed to sign up. Please try again.";
        if (err instanceof z.ZodError) {
          msg = err.issues[0]?.message || msg;
        } else if (err.code === 'auth/email-already-in-use') {
          msg = "Email address is already registered.";
        } else if (err.message) {
          msg = err.message;
        }
        set({ error: msg, isLoading: false });
        throw new Error(msg);
      }
    },

    loginWithGoogle: async () => {
      set({ isLoading: true, error: null });
      try {
        const provider = new GoogleAuthProvider();
        const cred = await signInWithPopup(auth, provider);

        // Check if user document already exists in Firestore. If not, auto-generate username.
        if (cred.user && db && Object.keys(db).length > 0 && typeof db.collection === 'function') {
          const userDocRef = doc(db, 'users', cred.user.uid);
          const userDoc = await getDoc(userDocRef);

          if (!userDoc.exists()) {
            const nameBase = cred.user.displayName
              ? cred.user.displayName.replace(/[^a-zA-Z0-9_]/g, '').toLowerCase()
              : cred.user.email?.split('@')[0].replace(/[^a-zA-Z0-9_]/g, '').toLowerCase() || 'trainer';
            
            let finalUsername = nameBase;
            let counter = 1;
            let exists = await checkUsernameExists(finalUsername);
            while (exists) {
              finalUsername = `${nameBase}_${counter}`;
              exists = await checkUsernameExists(finalUsername);
              counter++;
            }

            // Sync generated username to firebase auth profile
            await updateProfile(cred.user, { displayName: finalUsername });

            // Create Firestore profile document
            await setDoc(userDocRef, {
              uid: cred.user.uid,
              username: finalUsername,
              email: cred.user.email || '',
              createdAt: new Date().toISOString()
            });
          }
        }
      } catch (err: any) {
        let msg = "Google Sign-In failed.";
        if (err.message) {
          msg = err.message;
        }
        set({ error: msg, isLoading: false });
        throw new Error(msg);
      }
    },

    logout: async () => {
      set({ isLoading: true, error: null });
      try {
        await signOut(auth);
        set({ user: null, isLoading: false });
      } catch (err: any) {
        set({ error: err.message || "Failed to log out.", isLoading: false });
        throw err;
      }
    },

    updateUsername: async (newUsername) => {
      const { user } = useAuthStore.getState();
      if (!user) throw new Error("No authenticated user session.");

      try {
        const validated = z.string().trim()
          .min(3, "Username must be at least 3 characters")
          .max(20, "Username must be at most 20 characters")
          .regex(/^[a-zA-Z0-9_]+$/, "Username can only contain alphanumeric characters and underscores")
          .parse(newUsername);

        const lowerUsername = validated.toLowerCase();
        
        // Verify username uniqueness (excluding current user)
        const exists = await checkUsernameExists(lowerUsername, user.uid);
        if (exists) {
          throw new Error("Username is already taken.");
        }

        // 1. Update Firebase Auth DisplayName
        await updateProfile(user, { displayName: validated });

        // 2. Update Firestore profile document
        if (db && Object.keys(db).length > 0 && typeof db.collection === 'function') {
          await updateDoc(doc(db, 'users', user.uid), { username: validated });
        }

        // Force reactively update Zustand user state
        set({ user: { ...user, displayName: validated } as any });
      } catch (err: any) {
        let msg = "Failed to update username.";
        if (err instanceof z.ZodError) {
          msg = err.issues[0]?.message || msg;
        } else if (err.message) {
          msg = err.message;
        }
        throw new Error(msg);
      }
    },

    updateEmail: async (newEmail) => {
      const { user } = useAuthStore.getState();
      if (!user) throw new Error("No authenticated user session.");

      try {
        const validated = z.string().trim().min(1, "Email is required").email("Invalid email address").parse(newEmail);

        // 1. Update Firebase Auth Email
        await updateEmail(user, validated);

        // 2. Update Firestore Profile Document
        if (db && Object.keys(db).length > 0 && typeof db.collection === 'function') {
          await updateDoc(doc(db, 'users', user.uid), { email: validated });
        }

        set({ user: { ...user, email: validated } as any });
      } catch (err: any) {
        let msg = "Failed to update email. You may need to sign out and log back in to verify credentials first.";
        if (err instanceof z.ZodError) {
          msg = err.issues[0]?.message || msg;
        } else if (err.message) {
          msg = err.message;
        }
        throw new Error(msg);
      }
    },

    updatePassword: async (newPassword) => {
      const { user } = useAuthStore.getState();
      if (!user) throw new Error("No authenticated user session.");

      try {
        const validated = z.string().min(6, "Password must be at least 6 characters").parse(newPassword);

        // Update Firebase Auth Password
        await updatePassword(user, validated);
      } catch (err: any) {
        let msg = "Failed to update password. You may need to sign out and log back in to verify credentials first.";
        if (err instanceof z.ZodError) {
          msg = err.issues[0]?.message || msg;
        } else if (err.message) {
          msg = err.message;
        }
        throw new Error(msg);
      }
    }
  };
});

