// One-off migration of exchanges created by the old (v1) app to the v2 data model.
//
//   npx firebase login         # reuses the Firebase CLI's login (no gcloud needed)
//   npm run migrate            # dry run: prints what would change
//   npm run migrate -- --apply # actually writes
//
// For each exchange it:
//   - adds memberIds[] (from participants' userId) so members can see it under the new rules
//   - creates codes/{CODE} so the join code keeps working
//   - moves participant.assignedTo -> assignments/{giverUid} { receiverId }, then removes assignedTo
//   - deletes the plaintext admin `password` field
//   - converts budgetMax to a number
// Participant doc IDs are left as-is (v1 used random IDs; v2 uses the uid) — the app handles both.
import { initializeApp, applicationDefault } from 'firebase-admin/app';
import { existsSync, readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';

const APPLY = process.argv.includes('--apply');
// Prefer an explicit key / gcloud ADC. Otherwise turn the Firebase CLI's login into a
// temporary ADC file (Firestore's admin client only accepts key files or ADC).
function useFirebaseCliLogin() {
  if (process.env.GOOGLE_APPLICATION_CREDENTIALS) return;
  const cfg = join(homedir(), '.config', 'configstore', 'firebase-tools.json');
  if (!existsSync(cfg)) return;
  const token = JSON.parse(readFileSync(cfg, 'utf8')).tokens?.refresh_token;
  if (!token) return;
  const tmp = join(mkdtempSync(join(tmpdir(), 'kc-')), 'adc.json');
  writeFileSync(tmp, JSON.stringify({
    type: 'authorized_user',
    // Public OAuth client used by firebase-tools itself.
    client_id: '563584335869-fgrhgmd47bqnekij5i8b5pr03ho849e6.apps.googleusercontent.com',
    client_secret: 'j9iVZfS8kkCEFUPaAeJV0sAi',
    refresh_token: token,
    quota_project_id: 'kringlescommand',
  }), { mode: 0o600 });
  process.env.GOOGLE_APPLICATION_CREDENTIALS = tmp;
  process.on('exit', () => rmSync(dirname(tmp), { recursive: true, force: true }));
  console.log('Using your `firebase login` credentials.');
}
useFirebaseCliLogin();
initializeApp({ credential: applicationDefault(), projectId: 'kringlescommand' });
const db = getFirestore();

const exchanges = await db.collection('exchanges').get();
console.log(`${exchanges.size} exchanges found. ${APPLY ? 'APPLYING' : 'DRY RUN'}\n`);

for (const ex of exchanges.docs) {
  const data = ex.data();
  const parts = await ex.ref.collection('participants').get();
  const memberIds = [...new Set(parts.docs.map((p) => p.data().userId).filter(Boolean))];
  const batch = db.batch();

  const exUpdate = { memberIds };
  if ('password' in data) exUpdate.password = FieldValue.delete();
  if (typeof data.budgetMax === 'string') exUpdate.budgetMax = Number(data.budgetMax) || 0;
  batch.update(ex.ref, exUpdate);

  if (data.code) batch.set(db.doc(`codes/${data.code}`), { exchangeId: ex.id });

  let moved = 0;
  for (const p of parts.docs) {
    const { assignedTo, userId } = p.data();
    if (assignedTo && userId) {
      batch.set(ex.ref.collection('assignments').doc(userId), { receiverId: assignedTo });
      moved++;
    }
    if ('assignedTo' in p.data()) batch.update(p.ref, { assignedTo: FieldValue.delete() });
  }

  console.log(`• ${data.name} [${data.code}] — ${memberIds.length} members, ${moved} assignments moved`
    + `${'password' in data ? ', password removed' : ''}`);
  if (APPLY) await batch.commit();
}

console.log(APPLY ? '\nDone.' : '\nDry run only. Re-run with --apply to write.');
