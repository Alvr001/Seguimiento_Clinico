// src/firebaseConfig.js
import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";
import { getAuth } from "firebase/auth";

const firebaseConfig = {
  apiKey: "AIzaSyC9pdoE2OXb39Dvl6T_4o5GjUid7h7INCY",
  authDomain: "parvotracker.firebaseapp.com",
  projectId: "parvotracker",
  storageBucket: "parvotracker.appspot.com",
  messagingSenderId: "829331435795",
  appId: "1:829331435795:web:fe8c1460e5ad418261aae6",
  measurementId: "G-4YRGPSF7HB",
};

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getFirestore(app);
