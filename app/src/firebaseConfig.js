// Import the functions you need from the SDKs you need
import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";
import { getStorage } from "firebase/storage";
import { getAuth } from "firebase/auth";

const firebaseConfig = {
  apiKey: "AIzaSyCEn3vtE5S1JMrMeWJIlXS9AC6eSPxkNmM",
  authDomain: "renewmobile-thesis.firebaseapp.com",
  projectId: "renewmobile-thesis",
  storageBucket: "renewmobile-thesis.firebasestorage.app",
  messagingSenderId: "602288432804",
  appId: "1:602288432804:web:e6c7f3d210408ae4dc6831",
  measurementId: "G-PQBVETB2JX"
};
// Initialize Firebase
const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const storage = getStorage(app);
const auth = getAuth(app);

export { db, storage, auth };