import { initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, type Auth } from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDocFromServer,
  Timestamp,
  type Firestore,
} from 'firebase/firestore';
import {
  getStorage,
  ref as storageRef,
  uploadBytesResumable,
  getDownloadURL,
  type FirebaseStorage,
} from 'firebase/storage';
import appletConfig from '../../firebase-applet-config.json';
import { VALIDATION_LIMITS } from '../types/vibook';

export const BOOTSTRAP_ADMIN_EMAIL = 'kashifbhatti786786000@gmail.com';

export interface FirebaseClientConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
  firestoreDatabaseId?: string;
}

function resolveFirebaseConfig(): FirebaseClientConfig | null {
  const envApiKey = import.meta.env.VITE_FIREBASE_API_KEY;
  const envProjectId = import.meta.env.VITE_FIREBASE_PROJECT_ID;

  if (envApiKey && envProjectId) {
    return {
      apiKey: envApiKey,
      authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || `${envProjectId}.firebaseapp.com`,
      projectId: envProjectId,
      storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || `${envProjectId}.firebasestorage.app`,
      messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
      appId: import.meta.env.VITE_FIREBASE_APP_ID || '',
      firestoreDatabaseId: import.meta.env.VITE_FIREBASE_DATABASE_ID || undefined,
    };
  }

  if (
    appletConfig &&
    appletConfig.apiKey &&
    appletConfig.projectId &&
    appletConfig.projectId !== 'remixed-project-id'
  ) {
    return appletConfig as FirebaseClientConfig;
  }

  return null;
}

export const resolvedFirebaseConfig = resolveFirebaseConfig();
export const isFirebaseConfigured = Boolean(resolvedFirebaseConfig);

let app: FirebaseApp | null = null;
let authInstance: Auth | null = null;
let dbInstance: Firestore | null = null;
let storageInstance: FirebaseStorage | null = null;

if (resolvedFirebaseConfig) {
  app = initializeApp(resolvedFirebaseConfig);
  authInstance = getAuth(app);
  dbInstance = resolvedFirebaseConfig.firestoreDatabaseId
    ? getFirestore(app, resolvedFirebaseConfig.firestoreDatabaseId)
    : getFirestore(app);
  storageInstance = getStorage(app);
}

export const auth = authInstance;
export const db = dbInstance;
export const storage = storageInstance;
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth?.currentUser?.uid,
      email: auth?.currentUser?.email,
      emailVerified: auth?.currentUser?.emailVerified,
      isAnonymous: auth?.currentUser?.isAnonymous,
      tenantId: auth?.currentUser?.tenantId,
      providerInfo:
        auth?.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testFirestoreConnection(): Promise<boolean> {
  if (!db) return false;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration: client is offline.');
      return false;
    }
    // Permission denied proves the server responded cleanly
    return true;
  }
}

export function toMillis(val: unknown): number {
  if (typeof val === 'number') return val;
  if (val instanceof Timestamp) return val.toMillis();
  if (val && typeof val === 'object' && 'toMillis' in val && typeof (val as { toMillis: () => number }).toMillis === 'function') {
    return (val as { toMillis: () => number }).toMillis();
  }
  return Date.now();
}

export function validateMediaFile(
  file: File,
  kind: 'image' | 'video' | 'any'
): { valid: boolean; mediaType: 'image' | 'video'; error?: string } {
  const isImage = (VALIDATION_LIMITS.ALLOWED_IMAGE_TYPES as readonly string[]).includes(file.type);
  const isVideo = (VALIDATION_LIMITS.ALLOWED_VIDEO_TYPES as readonly string[]).includes(file.type);

  if (kind === 'image' && !isImage) {
    return {
      valid: false,
      mediaType: 'image',
      error: 'Unsupported image format. Please choose JPG, PNG, WebP, or GIF.',
    };
  }
  if (kind === 'video' && !isVideo) {
    return {
      valid: false,
      mediaType: 'video',
      error: 'Unsupported video format. Please choose MP4, WebM, or MOV.',
    };
  }
  if (!isImage && !isVideo) {
    return {
      valid: false,
      mediaType: 'image',
      error: 'Unsupported file type. Upload an image (JPG, PNG, WebP, GIF) or video (MP4, WebM).',
    };
  }

  if (isImage && file.size > VALIDATION_LIMITS.IMAGE_MAX_BYTES) {
    return {
      valid: false,
      mediaType: 'image',
      error: 'Image exceeds the 5 MB size limit.',
    };
  }

  if (isVideo && file.size > VALIDATION_LIMITS.VIDEO_MAX_BYTES) {
    return {
      valid: false,
      mediaType: 'video',
      error: 'Video exceeds the 25 MB size limit.',
    };
  }

  return { valid: true, mediaType: isVideo ? 'video' : 'image' };
}

export function validateAudioFile(file: File): { valid: boolean; error?: string } {
  const baseType = file.type.split(';')[0].trim().toLowerCase();
  const allowed = (VALIDATION_LIMITS.ALLOWED_AUDIO_TYPES as readonly string[]).includes(baseType);
  if (!allowed && !baseType.startsWith('audio/')) {
    return { valid: false, error: 'Unsupported audio format. Please record or upload WebM, OGG, MP4, MP3, or WAV.' };
  }
  if (file.size > VALIDATION_LIMITS.AUDIO_MAX_BYTES) {
    return { valid: false, error: 'Voice message exceeds the 10 MB limit.' };
  }
  return { valid: true };
}

export function validateVerificationDocFile(file: File): { valid: boolean; error?: string } {
  const allowed = (VALIDATION_LIMITS.ALLOWED_VERIFICATION_DOC_TYPES as readonly string[]).includes(file.type);
  if (!allowed) {
    return { valid: false, error: 'Please upload a JPG, PNG, WebP image or PDF document.' };
  }
  if (file.size > VALIDATION_LIMITS.VERIFICATION_DOC_MAX_BYTES) {
    return { valid: false, error: 'Verification document exceeds the 8 MB limit.' };
  }
  return { valid: true };
}

export async function uploadMediaFile(
  file: File,
  folderPath: string,
  onProgress?: (pct: number) => void
): Promise<string> {
  if (!storage) {
    throw new Error('Firebase Storage is not initialized.');
  }
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const fullPath = `${folderPath}/${Date.now()}_${safeName}`;
  const ref = storageRef(storage, fullPath);

  return new Promise((resolve, reject) => {
    const task = uploadBytesResumable(ref, file, { contentType: file.type });
    task.on(
      'state_changed',
      (snap) => {
        if (snap.totalBytes > 0 && onProgress) {
          onProgress(Math.round((snap.bytesTransferred / snap.totalBytes) * 100));
        }
      },
      (error) => {
        reject(
          new Error(
            error.code === 'storage/unauthorized' || error.code === 'storage/unknown'
              ? 'Firebase Storage upload blocked. Ensure Firebase Storage is enabled and storage.rules are deployed in Firebase Console.'
              : error.message
          )
        );
      },
      async () => {
        const url = await getDownloadURL(task.snapshot.ref);
        resolve(url);
      }
    );
  });
}

export function createId(prefix = ''): string {
  const rand = Math.random().toString(36).slice(2, 10);
  const ts = Date.now().toString(36);
  return prefix ? `${prefix}_${ts}_${rand}` : `${ts}_${rand}`;
}

export function deterministicPairId(uidA: string, uidB: string): string {
  return uidA < uidB ? `${uidA}_${uidB}` : `${uidB}_${uidA}`;
}
