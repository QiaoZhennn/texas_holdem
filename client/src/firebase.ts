import { initializeApp } from 'firebase/app'
import { getFirestore } from 'firebase/firestore'

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
}

const missingKey = Object.entries(firebaseConfig).find(
  ([, value]) => !value && value !== '',
)

if (missingKey) {
  // eslint-disable-next-line no-console
  console.warn(
    `Firebase key "${missingKey[0]}" is missing. Follow README instructions to configure environment variables.`,
  )
}

const app = initializeApp(firebaseConfig)

export const db = getFirestore(app)
