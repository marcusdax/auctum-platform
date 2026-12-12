import { doc, serverTimestamp, setDoc } from "firebase/firestore";
import { getMessaging, getToken, isSupported, onMessage } from "firebase/messaging";
import { db, firebaseApp, handleFirestoreError, OperationType } from "@/lib/firebase";

export interface FcmRegistrationResult {
  enabled: boolean;
  permission: NotificationPermission | "unsupported";
  token: string;
  mode: "fcm-web-push" | "browser-notification-bridge";
  message: string;
}

export interface NdviAlertPayload {
  id: number | string;
  plotCode: string;
  farmName: string;
  corridor: string;
  baselineNdvi: number;
  currentNdvi: number;
  ndviDelta: number;
  currentNdwi: number;
  severity: string;
  diagnosis: string;
  fcmDelivered: boolean;
  acknowledged: boolean;
  createdAt?: string;
}

const FCM_TOKEN_STORAGE_KEY = "auctum_fcm_token_v1";

export function getSavedFcmToken(): string | null {
  try {
    return localStorage.getItem(FCM_TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export async function registerNdviPushAlerts(opts: {
  idToken: string | null;
  ndviDropThreshold: number;
}): Promise<FcmRegistrationResult> {
  if (typeof window === "undefined" || !("Notification" in window)) {
    return {
      enabled: false,
      permission: "unsupported",
      token: "",
      mode: "browser-notification-bridge",
      message: "Browser Notification API is not available in this context.",
    };
  }

  let permission: NotificationPermission = Notification.permission;
  if (permission === "default") {
    try {
      permission = await Notification.requestPermission();
    } catch {
      permission = Notification.permission;
    }
  }

  let token = getSavedFcmToken() || `web-local-${Math.random().toString(36).slice(2, 12)}`;
  let mode: "fcm-web-push" | "browser-notification-bridge" = "browser-notification-bridge";

  try {
    const supported = await isSupported();
    if (supported && "serviceWorker" in navigator && permission === "granted") {
      const reg = await navigator.serviceWorker.register("/firebase-messaging-sw.js");
      const messaging = getMessaging(firebaseApp);
      const vapidKey = import.meta.env.VITE_FIREBASE_VAPID_KEY as string | undefined;
      if (vapidKey) {
        const fcmToken = await getToken(messaging, {
          vapidKey,
          serviceWorkerRegistration: reg,
        });
        if (fcmToken) {
          token = fcmToken;
          mode = "fcm-web-push";
        }
      }
      onMessage(messaging, (payload) => {
        if (Notification.permission === "granted") {
          new Notification(payload.notification?.title || "AUCTUM NDVI Crop Health Alert", {
            body: payload.notification?.body || "Significant Sentinel-2 NDVI drop detected.",
          });
        }
      });
    }
  } catch {
    // Graceful fallback to browser-notification-bridge when preview iframe blocks PushManager
  }

  try {
    localStorage.setItem(FCM_TOKEN_STORAGE_KEY, token);
  } catch {
    // ignore
  }

  if (opts.idToken) {
    const res = await fetch("/api/alerts/fcm/register", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${opts.idToken}`,
      },
      body: JSON.stringify({
        fcmToken: token,
        platform: mode === "fcm-web-push" ? "web-fcm" : "web-pwa",
        ndviDropThreshold: opts.ndviDropThreshold,
        enabled: true,
      }),
    });
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(err.error || "Failed to persist FCM subscription to Cloud SQL.");
    }
  }

  return {
    enabled: true,
    permission,
    token,
    mode,
    message:
      mode === "fcm-web-push"
        ? "Firebase Cloud Messaging Web Push active & synced to Cloud SQL."
        : permission === "granted"
        ? "NDVI alert subscription saved to Cloud SQL with live browser notifications enabled."
        : "NDVI alert subscription saved to Cloud SQL (in-app alert center active; grant browser notification permission for desktop alerts).",
  };
}

export async function mirrorNdviAlertToFirestore(uid: string, alert: NdviAlertPayload) {
  const alertId = `ndvi_${alert.id}`;
  const path = `users/${uid}/ndviAlerts/${alertId}`;
  try {
    await setDoc(doc(db, "users", uid, "ndviAlerts", alertId), {
      id: alertId,
      uid,
      plotCode: alert.plotCode,
      farmName: alert.farmName,
      baselineNdvi: Number(alert.baselineNdvi),
      currentNdvi: Number(alert.currentNdvi),
      ndviDelta: Number(alert.ndviDelta),
      severity: alert.severity,
      diagnosis: alert.diagnosis.slice(0, 1200),
      acknowledged: Boolean(alert.acknowledged),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export function triggerLocalBrowserNdviNotification(alert: NdviAlertPayload) {
  if (typeof window === "undefined" || !("Notification" in window)) return;
  if (Notification.permission !== "granted") return;
  try {
    new Notification(`AUCTUM NDVI ${alert.severity}: ${alert.plotCode}`, {
      body: `${alert.farmName} dropped ${alert.ndviDelta.toFixed(2)} (NDVI ${alert.currentNdvi.toFixed(2)}). ${alert.diagnosis.slice(0, 120)}`,
    });
  } catch {
    // ignore iframe restrictions
  }
}
