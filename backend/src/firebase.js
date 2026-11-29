const fs = require('node:fs');
const path = require('node:path');
const { applicationDefault, cert, getApps, initializeApp } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { FieldValue, Timestamp, getFirestore } = require('firebase-admin/firestore');

let initialized = false;

function parseServiceAccountFromEnv() {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  if (!raw) return null;
  if (raw.startsWith('{')) return JSON.parse(raw);
  const decoded = Buffer.from(raw, 'base64').toString('utf8');
  return JSON.parse(decoded);
}

function parseServiceAccountFromFile() {
  const filePath = process.env.GOOGLE_APPLICATION_CREDENTIALS?.trim();
  if (!filePath) return null;
  const resolved = path.isAbsolute(filePath)
    ? filePath
    : path.resolve(process.cwd(), filePath);
  if (!fs.existsSync(resolved)) {
    throw new Error(`File kredensial Firebase tidak ditemukan di: ${resolved}`);
  }
  return JSON.parse(fs.readFileSync(resolved, 'utf8'));
}

function ensureFirebaseAdmin() {
  if (initialized || getApps().length > 0) {
    initialized = true;
    return;
  }

  const projectId = process.env.FIREBASE_PROJECT_ID?.trim() || undefined;
  const serviceAccount = parseServiceAccountFromEnv() ?? parseServiceAccountFromFile();

  if (serviceAccount) {
    initializeApp({
      credential: cert(serviceAccount),
      ...(projectId || serviceAccount.project_id
        ? { projectId: projectId ?? serviceAccount.project_id }
        : {}),
    });
  } else {
    initializeApp({
      credential: applicationDefault(),
      ...(projectId ? { projectId } : {}),
    });
  }
  initialized = true;
}

function getAdminAuth() {
  ensureFirebaseAdmin();
  return getAuth();
}

function getAdminDb() {
  ensureFirebaseAdmin();
  return getFirestore();
}

module.exports = {
  FieldValue,
  Timestamp,
  getAdminAuth,
  getAdminDb,
};
