import { isPlatformBrowser } from '@angular/common';
import { PLATFORM_ID, inject } from '@angular/core';
import { FirebaseApp, getApp, getApps, initializeApp } from 'firebase/app';
import { Auth, getAuth } from 'firebase/auth';
import { Firestore, getFirestore } from 'firebase/firestore';

export const firebaseConfig = {
  apiKey: 'AIzaSyBpxImlGNl8w2VE2GDEbLubqVAFSI6LXds',
  authDomain: 'laluna-admin.firebaseapp.com',
  projectId: 'laluna-admin',
  storageBucket: 'laluna-admin.firebasestorage.app',
  messagingSenderId: '276512220768',
  appId: '1:276512220768:web:df82a4ec2e0686dbd08505',
  measurementId: 'G-8PJ5NREYV5'
};

export interface FirebaseServices {
  app: FirebaseApp;
  auth: Auth;
  db: Firestore;
}

let services: FirebaseServices | null = null;

export function getFirebaseServices(): FirebaseServices | null {
  if (!isPlatformBrowser(inject(PLATFORM_ID))) return null;
  if (!services) {
    const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
    services = { app, auth: getAuth(app), db: getFirestore(app) };
  }
  return services;
}
