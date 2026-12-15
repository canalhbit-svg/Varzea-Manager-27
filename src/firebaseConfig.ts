import { initializeApp, type FirebaseOptions } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
} from 'firebase/firestore';
import provisionedAppletConfig from '../firebase-applet-config.json';

/**
 * ============================================================================
 * CONFIGURAÇÃO DO FIREBASE (VÁRZEA MANAGER 27 - MULTIPLAYER ONLINE)
 * ============================================================================
 *
 * COMO USAR SUAS PRÓPRIAS CHAVES GRATUITAS DO FIREBASE CONSOLE (OPCIONAL):
 * ----------------------------------------------------------------------------
 * Este projeto já vem conectado automaticamente ao banco Firestore provisionado
 * pelo ambiente (firebase-applet-config.json) para você testar agora mesmo.
 *
 * Caso você queira hospedar em sua própria conta gratuita do Firebase:
 * 1. Acesse https://console.firebase.google.com/ e clique em "Adicionar projeto".
 * 2. No menu esquerdo, vá em "Criação > Firestore Database" e clique em
 *    "Criar banco de dados" (escolha modo de produção e uma região próxima, ex: southamerica-east1).
 * 3. No menu esquerdo, vá em "Criação > Authentication" > "Vamos começar" e ative
 *    o provedor "Google" (ou adicione os domínios autorizados do seu site).
 * 4. Clique na engrenagem (Configurações do Projeto) > "Seus aplicativos" > ícone Web (</>).
 * 5. Copie os valores de `firebaseConfig` exibidos no console e COLE abaixo em
 *    `MANUAL_FIREBASE_CONFIG`:
 */
const MANUAL_FIREBASE_CONFIG: FirebaseOptions & { firestoreDatabaseId?: string } = {
  apiKey: '', // <-- COLE AQUI sua apiKey (ex: "AIzaSy...")
  authDomain: '', // <-- COLE AQUI seu authDomain (ex: "seu-projeto.firebaseapp.com")
  projectId: '', // <-- COLE AQUI seu projectId (ex: "seu-projeto")
  storageBucket: '', // <-- COLE AQUI seu storageBucket (ex: "seu-projeto.firebasestorage.app")
  messagingSenderId: '', // <-- COLE AQUI seu messagingSenderId
  appId: '', // <-- COLE AQUI seu appId
  // Se você criou o Firestore padrão no Console, deixe vazio '' ou '(default)'.
  firestoreDatabaseId: '',
};

const useManualConfig = Boolean(MANUAL_FIREBASE_CONFIG.apiKey?.trim());

export const activeFirebaseConfig = useManualConfig
  ? MANUAL_FIREBASE_CONFIG
  : provisionedAppletConfig;

const app = initializeApp({
  apiKey: activeFirebaseConfig.apiKey,
  authDomain: activeFirebaseConfig.authDomain,
  projectId: activeFirebaseConfig.projectId,
  storageBucket: activeFirebaseConfig.storageBucket,
  messagingSenderId: activeFirebaseConfig.messagingSenderId,
  appId: activeFirebaseConfig.appId,
});

export const db = activeFirebaseConfig.firestoreDatabaseId
  ? getFirestore(app, activeFirebaseConfig.firestoreDatabaseId)
  : getFirestore(app);

export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export async function signInWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutFirebase(): Promise<void> {
  await signOut(auth);
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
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
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Verifique sua configuração do Firebase (cliente offline).');
    }
  }
}

void testConnection();
