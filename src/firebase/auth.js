import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
} from 'firebase/auth';
import { doc, setDoc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db, isFirebaseConfigured } from './config';

function assertConfigured() {
  if (!isFirebaseConfigured || !auth || !db) {
    throw new Error('Firebase is not configured. Check your environment variables.');
  }
}

export function mapAuthError(error) {
  const code = error?.code || '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Invalid email address or password.';
    case 'auth/email-already-in-use':
      return 'An account with this email address already exists.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters long.';
    case 'auth/too-many-requests':
      return 'Too many failed attempts. Please wait a moment and try again.';
    case 'auth/network-request-failed':
      return 'Network error. Please check your internet connection.';
    case 'auth/user-disabled':
      return 'This account has been disabled.';
    default:
      return error?.message || 'Authentication failed. Please try again.';
  }
}

export async function registerUser({ fullName, email, password, phone, role }) {
  assertConfigured();

  if (role !== 'woman' && role !== 'caretaker') {
    throw new Error('Account type must be either woman or caretaker.');
  }

  const trimmedName = fullName.trim();
  const trimmedEmail = email.trim().toLowerCase();
  const trimmedPhone = phone.trim();

  const credential = await createUserWithEmailAndPassword(auth, trimmedEmail, password);
  const { user } = credential;

  try {
    await updateProfile(user, { displayName: trimmedName });

    await setDoc(doc(db, 'users', user.uid), {
      uid: user.uid,
      fullName: trimmedName,
      email: trimmedEmail,
      phone: trimmedPhone,
      role,
      caretakerId: null,
      womanId: null,
      fcmToken: null,
      isOnline: true,
      lastSeenAt: serverTimestamp(),
      createdAt: serverTimestamp(),
    });
  } catch (profileError) {
    // Roll back Auth user if Firestore profile creation fails so the user isn't left orphaned
    try {
      await user.delete();
    } catch {
      // Ignore rollback errors if re-auth is required
    }
    throw profileError;
  }

  return user;
}

export async function loginUser({ email, password }) {
  assertConfigured();
  const credential = await signInWithEmailAndPassword(auth, email.trim().toLowerCase(), password);
  return credential.user;
}

export async function logoutUser(uid) {
  assertConfigured();
  if (uid) {
    try {
      await updateDoc(doc(db, 'users', uid), {
        isOnline: false,
        lastSeenAt: serverTimestamp(),
      });
    } catch {
      // Best-effort offline marker; never block logout
    }
  }
  await signOut(auth);
}
