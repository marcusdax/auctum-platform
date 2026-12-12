import { getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getMessaging } from "firebase-admin/messaging";
import firebaseConfig from "../../firebase-applet-config.json" with { type: "json" };

if (getApps().length === 0) {
  initializeApp({ projectId: firebaseConfig.projectId });
}

export const adminAuth = getAuth();
export const adminMessaging = getMessaging();
