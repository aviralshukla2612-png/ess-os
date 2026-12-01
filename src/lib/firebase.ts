import { initializeApp, getApps, getApp, type FirebaseApp } from "firebase/app";
import { getMessaging, getToken, onMessage, isSupported } from "firebase/messaging";
import { BASE_PATH } from "@/lib/config";

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY || "",
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || "",
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "",
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || "",
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || "",
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID || "",
};

export function isFirebaseClientConfigured(): boolean {
  return Boolean(
    firebaseConfig.apiKey &&
      firebaseConfig.projectId &&
      firebaseConfig.messagingSenderId &&
      firebaseConfig.appId
  );
}

function getClientApp(): FirebaseApp | null {
  if (!isFirebaseClientConfigured()) return null;
  return !getApps().length ? initializeApp(firebaseConfig) : getApp();
}

/**
 * Must ONLY be called after an explicit user interaction (e.g., clicking "Enable Notifications")
 * or when Notification.permission is already "granted".
 */
export const requestForToken = async (allowPrompt = false): Promise<string | null> => {
  try {
    if (typeof window === "undefined") return null;
    const app = getClientApp();
    if (!app) return null;

    const supported = await isSupported();
    if (!supported) return null;

    if ("Notification" in window) {
      if (Notification.permission === "denied") return null;
      if (Notification.permission !== "granted") {
        if (!allowPrompt) return null;
        const permission = await Notification.requestPermission();
        if (permission !== "granted") return null;
      }
    }

    let registration: ServiceWorkerRegistration | undefined;
    if ("serviceWorker" in navigator) {
      registration = await navigator.serviceWorker.register(
        `${BASE_PATH}/firebase-messaging-sw.js`,
        { scope: `${BASE_PATH}/` }
      );
    }

    const vapidKey = process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY;
    if (!vapidKey) return null;

    const messaging = getMessaging(app);
    const currentToken = await getToken(messaging, {
      vapidKey,
      serviceWorkerRegistration: registration,
    });

    return currentToken || null;
  } catch (err) {
    console.warn("FCM token retrieval notice:", err);
    return null;
  }
};

/**
 * Registers foreground push listener and returns an unsubscribe cleanup function.
 */
export const onMessageListener = (callback: (payload: any) => void): (() => void) => {
  if (typeof window === "undefined") return () => {};
  const app = getClientApp();
  if (!app) return () => {};

  let unsubscribe: (() => void) | null = null;
  let cancelled = false;

  isSupported()
    .then((supported) => {
      if (!supported || cancelled) return;
      const messaging = getMessaging(app);
      unsubscribe = onMessage(messaging, (payload) => {
        if (!cancelled) callback(payload);
      });
    })
    .catch(() => {});

  return () => {
    cancelled = true;
    if (unsubscribe) unsubscribe();
  };
};
