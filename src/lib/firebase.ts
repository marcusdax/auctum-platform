import { initializeApp } from "firebase/app";
import { getAuth, GoogleAuthProvider } from "firebase/auth";
import {
  doc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  memoryLocalCache,
  persistentLocalCache,
  persistentMultipleTabManager,
  type FirestoreSettings,
} from "firebase/firestore";
import firebaseConfig from "../../firebase-applet-config.json";

export const firebaseApp = initializeApp(firebaseConfig);

const isBrowser = typeof window !== "undefined";
const isEmbeddedIframe = (() => {
  if (!isBrowser) return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
})();

function createDb() {
  try {
    const settings: FirestoreSettings = {
      ignoreUndefinedProperties: true,
    };

    if (isEmbeddedIframe) {
      // Partitioned iframe storage & proxies can stall IndexedDB multi-tab leases and streaming WebChannel
      settings.localCache = memoryLocalCache();
      settings.experimentalForceLongPolling = true;
    } else if (isBrowser) {
      settings.localCache = persistentLocalCache({
        tabManager: persistentMultipleTabManager(),
      });
      settings.experimentalAutoDetectLongPolling = true;
    }

    return initializeFirestore(firebaseApp, settings, firebaseConfig.firestoreDatabaseId);
  } catch {
    return getFirestore(firebaseApp, firebaseConfig.firestoreDatabaseId);
  }
}

export const db = createDb();
export const auth = getAuth(firebaseApp);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: "select_account" });

export const OperationType = {
  CREATE: "create",
  UPDATE: "update",
  DELETE: "delete",
  LIST: "list",
  GET: "get",
  WRITE: "write",
} as const;

export type OperationType = (typeof OperationType)[keyof typeof OperationType];

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    tenantId: string | null | undefined;
    providerInfo: {
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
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
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData.map((provider) => ({
          providerId: provider.providerId,
          displayName: provider.displayName,
          email: provider.email,
          photoUrl: provider.photoURL,
        })) || [],
    },
    operationType,
    path,
  };
  console.error("Firestore Error:", JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function probeFirestoreRestReachability(): Promise<boolean> {
  if (typeof fetch === "undefined") return false;
  try {
    const endpoint = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      firebaseConfig.projectId
    )}/databases/${encodeURIComponent(firebaseConfig.firestoreDatabaseId)}/documents/test/connection?key=${encodeURIComponent(
      firebaseConfig.apiKey
    )}`;
    const res = await fetch(endpoint, { method: "GET" });
    // 200 (doc exists) or 403 (rules evaluated -> permission denied) both prove DB exists & is online
    return res.status === 200 || res.status === 403;
  } catch {
    return false;
  }
}

export async function testFirestoreConnection(): Promise<boolean> {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return false;
  }

  const attemptProbe = async () => {
    try {
      await getDocFromServer(doc(db, "test", "connection"));
      return { ok: true as const, offline: false };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (message.includes("the client is offline") || message.includes("Could not reach Cloud Firestore")) {
        return { ok: false as const, offline: true };
      }
      // Permission-denied on non-existent probe doc confirms online server reachability
      return { ok: true as const, offline: false };
    }
  };

  const first = await attemptProbe();
  if (first.ok) return true;

  // Brief retry for WebChannel long-polling negotiation warmup
  await new Promise((resolve) => setTimeout(resolve, 900));
  const retry = await attemptProbe();
  if (retry.ok) return true;

  const restReachable = await probeFirestoreRestReachability();
  if (restReachable) {
    return true;
  }

  console.error("Firebase Firestore appears offline or misconfigured.");
  return false;
}

if (isBrowser) {
  void testFirestoreConnection();
}
