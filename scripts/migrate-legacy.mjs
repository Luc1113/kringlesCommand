// One-off migration of exchanges created by the old (v1) app to the v2 data model.
//
//   gcloud auth application-default login     # or GOOGLE_APPLICATION_CREDENTIALS=service-account.json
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
import { getFirestore, FieldValue } from 'firebase-admin/firestore';

const APPLY = process.argv.includes('--apply');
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
