/** Firebase is used for one thing: web push. Accounts and records live in Supabase. */
import { initializeApp } from "firebase/app";
import firebaseConfig from "../../firebase-applet-config.json";

export const firebaseApp = initializeApp(firebaseConfig);
