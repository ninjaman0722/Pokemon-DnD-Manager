import { describe, it, expect, vi, beforeEach } from 'vitest';
import { useAuthStore, LoginPayloadSchema, SignUpPayloadSchema } from '../useAuthStore';
import { 
  signInWithEmailAndPassword, 
  createUserWithEmailAndPassword, 
  signOut,
  updateProfile,
  signInWithPopup,
  updateEmail as firebaseUpdateEmail,
  updatePassword as firebaseUpdatePassword
} from 'firebase/auth';
import { getDocs, setDoc, updateDoc, getDoc } from 'firebase/firestore';

// Mock Firebase Auth modular functions
vi.mock('firebase/auth', () => {
  return {
    getAuth: vi.fn(() => ({ currentUser: null })),
    signInWithEmailAndPassword: vi.fn(),
    signInWithPopup: vi.fn(),
    GoogleAuthProvider: vi.fn().mockImplementation(() => ({})),
    signOut: vi.fn(),
    onAuthStateChanged: vi.fn((_auth, cb) => {
      // Save listener globally to avoid hoisting issues and get around mock resetting
      (globalThis as any).__authStateListener = cb;
      cb(null);
      return vi.fn(); // Unsubscribe mock
    }),
    createUserWithEmailAndPassword: vi.fn(),
    updateProfile: vi.fn(),
    updateEmail: vi.fn(),
    updatePassword: vi.fn(),
  };
});

// Mock Firebase Firestore modular functions
vi.mock('firebase/firestore', () => {
  return {
    getFirestore: vi.fn(() => ({ type: 'firestore' })), // the modular SDK's Firestore has no .collection
    collection: vi.fn(() => ({})),
    doc: vi.fn((_db, _coll, id) => ({ id })),
    setDoc: vi.fn(),
    getDoc: vi.fn(),
    query: vi.fn(() => ({})),
    where: vi.fn(() => ({})),
    getDocs: vi.fn(),
    updateDoc: vi.fn(),
  };
});

// Mock config with auth and db
vi.mock('../../../firebase/config', () => {
  // Shaped like the modular SDK's Firestore instance, which has no .collection method.
  const mockDb = { type: 'firestore' };
  const mockAuth = {
    currentUser: null,
  };
  return {
    auth: mockAuth,
    db: mockDb,
  };
});

describe('useAuthStore', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    
    // Reset Zustand store state before each test
    useAuthStore.setState({
      user: null,
      isLoading: false,
      error: null,
      redirectPath: null,
    });
  });

  describe('Zod Schema Validations', () => {
    it('validates LoginPayload correctly', () => {
      const valid = LoginPayloadSchema.safeParse({ email: 'test@example.com', password: 'password123' });
      expect(valid.success).toBe(true);

      const invalidEmail = LoginPayloadSchema.safeParse({ email: 'notanemail', password: 'password123' });
      expect(invalidEmail.success).toBe(false);

      const tooShortPassword = LoginPayloadSchema.safeParse({ email: 'test@example.com', password: '123' });
      expect(tooShortPassword.success).toBe(false);
    });

    it('validates SignUpPayload correctly', () => {
      const valid = SignUpPayloadSchema.safeParse({
        username: 'trainer_ash',
        email: 'test@example.com',
        password: 'password123',
      });
      expect(valid.success).toBe(true);

      // Username too short
      const tooShortUsername = SignUpPayloadSchema.safeParse({
        username: 'ab',
        email: 'test@example.com',
        password: 'password123',
      });
      expect(tooShortUsername.success).toBe(false);

      // Username with invalid characters
      const invalidCharsUsername = SignUpPayloadSchema.safeParse({
        username: 'trainer ash!',
        email: 'test@example.com',
        password: 'password123',
      });
      expect(invalidCharsUsername.success).toBe(false);
    });
  });

  describe('Redirect Path Actions', () => {
    it('manages redirect path in state and sessionStorage', () => {
      useAuthStore.getState().setRedirectPath('/dashboard');
      expect(useAuthStore.getState().redirectPath).toBe('/dashboard');
      expect(sessionStorage.getItem('authRedirectPath')).toBe('/dashboard');

      useAuthStore.getState().clearRedirectPath();
      expect(useAuthStore.getState().redirectPath).toBeNull();
      expect(sessionStorage.getItem('authRedirectPath')).toBeNull();
    });
  });

  describe('loginWithEmail', () => {
    it('calls signInWithEmailAndPassword on valid payload', async () => {
      const loginPayload = { email: 'test@example.com', password: 'password123' };
      (signInWithEmailAndPassword as any).mockResolvedValueOnce({
        user: { uid: 'user_123', email: 'test@example.com' },
      });

      await useAuthStore.getState().loginWithEmail(loginPayload);

      expect(signInWithEmailAndPassword).toHaveBeenCalledWith(expect.any(Object), 'test@example.com', 'password123');
      expect(useAuthStore.getState().error).toBeNull();
    });

    it('sets error state when signInWithEmailAndPassword rejects', async () => {
      const loginPayload = { email: 'test@example.com', password: 'wrongpassword' };
      const authError = { code: 'auth/wrong-password', message: 'Wrong password' };
      (signInWithEmailAndPassword as any).mockRejectedValueOnce(authError);

      await expect(useAuthStore.getState().loginWithEmail(loginPayload)).rejects.toThrow();

      expect(useAuthStore.getState().error).toBe('Invalid email or password.');
      expect(useAuthStore.getState().isLoading).toBe(false);
    });
  });

  describe('signUpWithEmail', () => {
    it('checks username uniqueness, creates user, updates profile, and writes to firestore', async () => {
      const signUpPayload = {
        username: 'ash_ketchum',
        email: 'ash@pallettown.com',
        password: 'pikachu123',
      };

      // Mock username check returns empty (does not exist)
      (getDocs as any).mockResolvedValueOnce({
        empty: true,
        docs: [],
      });

      // Mock user creation
      const mockCred = {
        user: { uid: 'ash_uid', email: 'ash@pallettown.com' },
      };
      (createUserWithEmailAndPassword as any).mockResolvedValueOnce(mockCred);
      (updateProfile as any).mockResolvedValueOnce(undefined);
      (setDoc as any).mockResolvedValueOnce(undefined);

      await useAuthStore.getState().signUpWithEmail(signUpPayload);

      expect(getDocs).toHaveBeenCalled();
      expect(createUserWithEmailAndPassword).toHaveBeenCalledWith(expect.any(Object), 'ash@pallettown.com', 'pikachu123');
      expect(updateProfile).toHaveBeenCalledWith(mockCred.user, { displayName: 'ash_ketchum' });
      expect(setDoc).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'ash_uid' }),
        expect.objectContaining({
          uid: 'ash_uid',
          username: 'ash_ketchum',
          email: 'ash@pallettown.com',
          createdAt: expect.any(String),
        })
      );
      expect(useAuthStore.getState().error).toBeNull();
    });

    it('throws error and sets state if username is already taken', async () => {
      const signUpPayload = {
        username: 'taken_username',
        email: 'new@example.com',
        password: 'password123',
      };

      // Mock username check returns non-empty (exists)
      (getDocs as any).mockResolvedValueOnce({
        empty: false,
        docs: [{ id: 'other_uid', data: () => ({ username: 'taken_username' }) }],
      });

      await expect(useAuthStore.getState().signUpWithEmail(signUpPayload)).rejects.toThrow('Username is already taken.');

      expect(createUserWithEmailAndPassword).not.toHaveBeenCalled();
      expect(useAuthStore.getState().error).toBe('Username is already taken.');
      expect(useAuthStore.getState().isLoading).toBe(false);
    });
  });

  describe('loginWithGoogle', () => {
    it('creates new user profile with deduplicated username if user document does not exist', async () => {
      const mockCred = {
        user: {
          uid: 'google_uid',
          displayName: 'Ash Ketchum',
          email: 'ash@gmail.com',
        },
      };
      (signInWithPopup as any).mockResolvedValueOnce(mockCred);

      // Mock user doc does not exist
      (getDoc as any).mockResolvedValueOnce({
        exists: () => false,
      });

      // Mock first username check (ashketchum) returns true (taken)
      // Mock second username check (ashketchum_1) returns false (available)
      (getDocs as any)
        .mockResolvedValueOnce({ empty: false, docs: [{ id: 'other' }] }) // check for 'ashketchum'
        .mockResolvedValueOnce({ empty: true, docs: [] }); // check for 'ashketchum_1'

      (updateProfile as any).mockResolvedValueOnce(undefined);
      (setDoc as any).mockResolvedValueOnce(undefined);

      await useAuthStore.getState().loginWithGoogle();

      expect(signInWithPopup).toHaveBeenCalled();
      expect(updateProfile).toHaveBeenCalledWith(mockCred.user, { displayName: 'ashketchum_1' });
      expect(setDoc).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'google_uid' }),
        expect.objectContaining({
          uid: 'google_uid',
          username: 'ashketchum_1',
          email: 'ash@gmail.com',
        })
      );
    });
  });

  describe('logout', () => {
    it('calls signOut and resets state', async () => {
      useAuthStore.setState({ user: { uid: 'user_123' } as any });
      (signOut as any).mockResolvedValueOnce(undefined);

      await useAuthStore.getState().logout();

      expect(signOut).toHaveBeenCalled();
      expect(useAuthStore.getState().user).toBeNull();
      expect(useAuthStore.getState().isLoading).toBe(false);
    });
  });

  describe('updateUsername', () => {
    it('updates user display name and firestore user doc when valid and unique', async () => {
      const mockUser = { uid: 'my_uid', displayName: 'old_name' };
      useAuthStore.setState({ user: mockUser as any });

      // Mock checkUsernameExists returns empty (does not exist)
      (getDocs as any).mockResolvedValueOnce({
        empty: true,
        docs: [],
      });
      (updateProfile as any).mockResolvedValueOnce(undefined);
      (updateDoc as any).mockResolvedValueOnce(undefined);

      await useAuthStore.getState().updateUsername('new_unique_name');

      expect(updateProfile).toHaveBeenCalledWith(expect.any(Object), { displayName: 'new_unique_name' });
      expect(updateDoc).toHaveBeenCalledWith(expect.objectContaining({ id: 'my_uid' }), { username: 'new_unique_name' });
      expect(useAuthStore.getState().user?.displayName).toBe('new_unique_name');
    });
  });

  describe('updateEmail & updatePassword', () => {
    it('updates email and user state', async () => {
      const mockUser = { uid: 'my_uid', email: 'old@email.com' };
      useAuthStore.setState({ user: mockUser as any });

      (firebaseUpdateEmail as any).mockResolvedValueOnce(undefined);
      (updateDoc as any).mockResolvedValueOnce(undefined);

      await useAuthStore.getState().updateEmail('new@email.com');

      expect(firebaseUpdateEmail).toHaveBeenCalledWith(expect.any(Object), 'new@email.com');
      expect(useAuthStore.getState().user?.email).toBe('new@email.com');
    });

    it('updates password successfully', async () => {
      const mockUser = { uid: 'my_uid' };
      useAuthStore.setState({ user: mockUser as any });

      (firebaseUpdatePassword as any).mockResolvedValueOnce(undefined);

      await useAuthStore.getState().updatePassword('newsecurepassword123');

      expect(firebaseUpdatePassword).toHaveBeenCalledWith(expect.any(Object), 'newsecurepassword123');
    });
  });

  describe('AuthState listener triggers', () => {
    it('updates user and loading states when listener fires', () => {
      const callback = (globalThis as any).__authStateListener;
      expect(callback).toBeDefined();

      // Simulate a user logging in
      const dummyUser = { uid: 'trainer_red', displayName: 'Red' };
      callback(dummyUser);

      expect(useAuthStore.getState().user).toEqual(dummyUser);
      expect(useAuthStore.getState().isLoading).toBe(false);
    });
  });
});
