export { initializeApp, deleteApp } from 'firebase/app';
export { getAuth, initializeAuth, browserLocalPersistence, indexedDBLocalPersistence, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut, onAuthStateChanged, updatePassword, reauthenticateWithCredential, EmailAuthProvider, connectAuthEmulator, inMemoryPersistence } from 'firebase/auth';
export { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, memoryLocalCache, doc, collection, query, where, onSnapshot, setDoc, getDoc, connectFirestoreEmulator } from 'firebase/firestore';
