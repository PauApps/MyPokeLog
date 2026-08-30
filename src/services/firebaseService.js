/**
 * Firebase Service for MyPokeLog.
 * Handles Firebase App initialization, Google Auth Provider, and Firestore instance.
 * Gracefully handles offline states, missing configuration, and test environments.
 */

const isBrowser = typeof window !== 'undefined';

// Default placeholder config. User will populate actual credentials from Firebase Console.
const firebaseConfig = {
  apiKey: "AIzaSyBnYhe5iWG_vedRubBQKFgmYZEPI9pZO7w",
  authDomain: "mypokelog.firebaseapp.com",
  projectId: "mypokelog",
  storageBucket: "mypokelog.firebasestorage.app",
  messagingSenderId: "491485348226",
  appId: "1:491485348226:web:4c882c35fe0a3307730f9b",
  measurementId: "G-093CJTCYQX"
};

let app = null;
let auth = null;
let db = null;
let googleProvider = null;
let isFirebaseAvailable = false;
let firebaseModules = null;

async function loadFirebaseSDK() {
  if (!isBrowser) return null;
  if (firebaseModules) return firebaseModules;

  try {
    const [appMod, authMod, firestoreMod] = await Promise.all([
      import('https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js'),
      import('https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js'),
      import('https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js')
    ]);

    firebaseModules = {
      initializeApp: appMod.initializeApp,
      getApps: appMod.getApps,
      getAuth: authMod.getAuth,
      GoogleAuthProvider: authMod.GoogleAuthProvider,
      signInWithPopup: authMod.signInWithPopup,
      signOut: authMod.signOut,
      onAuthStateChanged: authMod.onAuthStateChanged,
      setPersistence: authMod.setPersistence,
      browserLocalPersistence: authMod.browserLocalPersistence,
      getFirestore: firestoreMod.getFirestore,
      doc: firestoreMod.doc,
      getDoc: firestoreMod.getDoc,
      setDoc: firestoreMod.setDoc,
      onSnapshot: firestoreMod.onSnapshot,
      enableIndexedDbPersistence: firestoreMod.enableIndexedDbPersistence
    };

    return firebaseModules;
  } catch (err) {
    console.warn('[FirebaseService] Could not load Firebase SDKs:', err);
    return null;
  }
}

export async function initFirebase(customConfig = null) {
  const config = customConfig || firebaseConfig;

  if (!config || !config.apiKey || config.apiKey === 'YOUR_API_KEY') {
    console.warn('[FirebaseService] Firebase config is uninitialized or using placeholders.');
    return { isAvailable: false };
  }

  const sdk = await loadFirebaseSDK();
  if (!sdk) {
    isFirebaseAvailable = false;
    return { isAvailable: false };
  }

  try {
    if (!sdk.getApps().length) {
      app = sdk.initializeApp(config);
    } else {
      app = sdk.getApps()[0];
    }

    auth = sdk.getAuth(app);
    db = sdk.getFirestore(app);
    googleProvider = new sdk.GoogleAuthProvider();
    isFirebaseAvailable = true;

    if (sdk.setPersistence && sdk.browserLocalPersistence) {
      await sdk.setPersistence(auth, sdk.browserLocalPersistence).catch((err) => {
        console.warn('[FirebaseService] Auth persistence setting warning:', err);
      });
    }

    sdk.enableIndexedDbPersistence(db).catch(() => {});
    return { isAvailable: true, app, auth, db };
  } catch (err) {
    isFirebaseAvailable = false;
    return { isAvailable: false, error: err };
  }
}

export function getFirebaseStatus() {
  return {
    isAvailable: isFirebaseAvailable,
    auth,
    db
  };
}

export async function loginWithGoogle() {
  if (!isFirebaseAvailable || !auth || !googleProvider || !firebaseModules) {
    throw new Error('Firebase Auth is not configured or unavailable.');
  }
  return firebaseModules.signInWithPopup(auth, googleProvider).then(r => r.user);
}

export async function logoutUser() {
  if (!isFirebaseAvailable || !auth || !firebaseModules) return;
  return firebaseModules.signOut(auth);
}

export function onAuthChange(callback) {
  if (!isFirebaseAvailable || !auth || !firebaseModules) {
    return () => {};
  }
  return firebaseModules.onAuthStateChanged(auth, callback);
}

export function doc(dbInstance, ...pathSegments) {
  if (firebaseModules && firebaseModules.doc) {
    return firebaseModules.doc(dbInstance, ...pathSegments);
  }
  return { path: pathSegments.join('/') };
}

export async function getDoc(docRef) {
  if (firebaseModules && firebaseModules.getDoc) {
    return firebaseModules.getDoc(docRef);
  }
  return { exists: () => false, data: () => ({}) };
}

export async function setDoc(docRef, data, options) {
  if (firebaseModules && firebaseModules.setDoc) {
    return firebaseModules.setDoc(docRef, data, options);
  }
  return Promise.resolve();
}

export function onSnapshot(docRef, callback) {
  if (firebaseModules && firebaseModules.onSnapshot) {
    return firebaseModules.onSnapshot(docRef, callback);
  }
  return () => {};
}

export { db };
