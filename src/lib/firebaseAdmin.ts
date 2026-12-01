import { getApps, initializeApp, cert } from "firebase-admin/app";
import { getMessaging, type Messaging } from "firebase-admin/messaging";

let initialized = getApps().length > 0;

function ensureFirebaseAdmin(): boolean {
  if (initialized) return true;
  const projectId = process.env.FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n");

  if (!projectId || !clientEmail || !privateKey) {
    return false;
  }

  try {
    if (!getApps().length) {
      initializeApp({
        credential: cert({
          projectId,
          clientEmail,
          privateKey,
        }),
      });
    }
    initialized = true;
    return true;
  } catch (error) {
    console.error("Firebase admin initialization error:", error);
    return false;
  }
}

export const firebaseAdmin = {
  isConfigured: () => ensureFirebaseAdmin(),
  messaging: (): Messaging | null => {
    if (!ensureFirebaseAdmin()) return null;
    return getMessaging();
  },
};
