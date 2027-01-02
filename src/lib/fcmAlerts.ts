import { deskFetch } from "@/lib/deskServer";
import { getMessaging, getToken, isSupported, onMessage } from "firebase/messaging";
import { firebaseApp } from "@/lib/firebase";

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
    const t = localStorage.getItem(FCM_TOKEN_STORAGE_KEY);
    return t?.startsWith("web-local-") ? null : t; // older versions stored an invented token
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

  let token = "";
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

  // Without a real push token there is nothing to register, so say so instead of inventing one.
  if (!token) {
    return {
      enabled: false,
      permission,
      token: "",
      mode,
      message:
        permission === "granted"
          ? "Push alerts aren't set up on this site yet. Alerts show on this page while it is open."
          : "Notifications are off for this site. Turn them on in your browser to get alerts while this page is open.",
    };
  }

  if (!opts.idToken) throw new Error("Sign in first, so the alerts belong to your account.");
  {
    const res = await deskFetch("/api/alerts/fcm/register", {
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
      throw new Error(err.error || "The alert subscription couldn't be saved.");
    }
  }
  try {
    localStorage.setItem(FCM_TOKEN_STORAGE_KEY, token);
  } catch {
    // ignore
  }

  return {
    enabled: true,
    permission,
    token,
    mode,
    message: "Push alerts are on for this device.",
  };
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
