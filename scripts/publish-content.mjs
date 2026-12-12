// Upload build/content.json to Firestore (collection "content").
// Runs in GitHub Actions with the Firebase service account; the account
// needs the "Cloud Datastore User" role. Old topics are removed.
import { readFileSync } from 'node:fs';
import { initializeApp, applicationDefault } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

const projectId = process.env.FIREBASE_PROJECT_ID;
if (!projectId) throw new Error('FIREBASE_PROJECT_ID is not set');
initializeApp({ credential: applicationDefault(), projectId });
const db = getFirestore();
const docs = JSON.parse(readFileSync('build/content.json', 'utf8'));
const col = db.collection('content');
const keep = new Set(docs.map(d => d.id));
const batch = db.batch();
for (const d of docs) batch.set(col.doc(d.id), { order: d.order, fw: d.fw, html: d.html });
for (const old of (await col.get()).docs) if (!keep.has(old.id)) batch.delete(old.ref);
const allowed = JSON.parse(readFileSync('allowed-users.json', 'utf8')).emails.map(e => e.trim().toLowerCase());
batch.set(db.collection('access').doc('allowed'), { emails: allowed });
await batch.commit();
console.log(`published ${docs.length} topics and ${allowed.length} allowed address(es) to ${projectId}`);
