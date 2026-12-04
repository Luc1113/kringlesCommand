import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { readFileSync } from 'node:fs';
import { doc, getDoc, setDoc, updateDoc, writeBatch, arrayUnion, collection, getDocs } from 'firebase/firestore';

const env = await initializeTestEnvironment({
  projectId: 'demo-kc', firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 },
});
const db = (uid) => env.authenticatedContext(uid).firestore();
let pass = 0; const t = async (name, p) => { await p; pass++; console.log('✓', name); };

// Alice creates
const a = db('alice');
let b = writeBatch(a);
b.set(doc(a, 'exchanges/ex1'), { name: 'X', code: 'ABC234', date: '2026-12-20', budgetMax: 50, creatorId: 'alice', memberIds: ['alice'], randomized: false, createdAt: 'now' });
b.set(doc(a, 'codes/ABC234'), { exchangeId: 'ex1' });
b.set(doc(a, 'exchanges/ex1/participants/alice'), { name: 'A', userId: 'alice', commanders: [], isCreator: true, joinedAt: 'now' });
await t('creator batch create', assertSucceeds(b.commit()));

const bob = db('bob');
await t('non-member cannot read exchange', assertFails(getDoc(doc(bob, 'exchanges/ex1'))));
await t('anyone signed in can get code', assertSucceeds(getDoc(doc(bob, 'codes/ABC234'))));
await t('cannot list codes', assertFails(getDocs(collection(bob, 'codes'))));
await t('cannot hijack existing code', assertFails(setDoc(doc(bob, 'codes/ABC234'), { exchangeId: 'evil' })));
b = writeBatch(bob);
b.update(doc(bob, 'exchanges/ex1'), { memberIds: arrayUnion('bob') });
b.set(doc(bob, 'exchanges/ex1/participants/bob'), { name: 'B', userId: 'bob', commanders: [], isCreator: false, joinedAt: 'now' });
await t('bob joins', assertSucceeds(b.commit()));
await t('bob reads exchange', assertSucceeds(getDoc(doc(bob, 'exchanges/ex1'))));
await t('bob cannot set randomized', assertFails(updateDoc(doc(bob, 'exchanges/ex1'), { randomized: true })));
await t('bob cannot edit alice wishlist', assertFails(updateDoc(doc(bob, 'exchanges/ex1/participants/alice'), { commanders: ['x'] })));
await t('bob edits own wishlist', assertSucceeds(updateDoc(doc(bob, 'exchanges/ex1/participants/bob'), { commanders: ['Atraxa'] })));
await t('bob cannot write assignments', assertFails(setDoc(doc(bob, 'exchanges/ex1/assignments/bob'), { receiverId: 'alice' })));
b = writeBatch(a);
b.set(doc(a, 'exchanges/ex1/assignments/alice'), { receiverId: 'bob' });
b.set(doc(a, 'exchanges/ex1/assignments/bob'), { receiverId: 'alice' });
b.update(doc(a, 'exchanges/ex1'), { randomized: true });
await t('creator draws', assertSucceeds(b.commit()));
await t('bob reads own assignment', assertSucceeds(getDoc(doc(bob, 'exchanges/ex1/assignments/bob'))));
await t('bob cannot read alice assignment', assertFails(getDoc(doc(bob, 'exchanges/ex1/assignments/alice'))));
await t('creator cannot read bob assignment', assertFails(getDoc(doc(a, 'exchanges/ex1/assignments/bob'))));
const c = db('carol');
b = writeBatch(c);
b.update(doc(c, 'exchanges/ex1'), { memberIds: arrayUnion('carol') });
b.set(doc(c, 'exchanges/ex1/participants/carol'), { name: 'C', userId: 'carol', commanders: [], isCreator: false, joinedAt: 'now' });
await t('cannot join after draw', assertFails(b.commit()));
await t('signed-out cannot read code', assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), 'codes/ABC234'))));
console.log(`\n${pass} rule checks passed`);
await env.cleanup();
