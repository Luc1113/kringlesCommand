import {
  arrayUnion, collection, doc, getDoc, getDocs, onSnapshot, query, where, writeBatch,
} from 'firebase/firestore';
import { db } from '../firebase';
import { drawNames } from './exchanges-core';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O/1/I confusion

export function generateCode(length = 6) {
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  return Array.from(bytes, (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join('');
}

/** Create an exchange, its join code, and the creator's participant entry in one atomic write. */
export async function createExchange(user, { name, date, budgetMax }) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = generateCode();
    const exRef = doc(collection(db, 'exchanges'));
    const batch = writeBatch(db);
    batch.set(exRef, {
      name: name.trim(),
      code,
      date,
      budgetMax: Number(budgetMax),
      creatorId: user.uid,
      memberIds: [user.uid],
      randomized: false,
      createdAt: new Date().toISOString(),
    });
    batch.set(doc(db, 'codes', code), { exchangeId: exRef.id });
    batch.set(doc(db, 'exchanges', exRef.id, 'participants', user.uid), {
      name: user.displayName || 'Organizer',
      userId: user.uid,
      photoURL: user.photoURL || null,
      commanders: [],
      isCreator: true,
      joinedAt: new Date().toISOString(),
    });
    try {
      await batch.commit();
      return exRef.id;
    } catch (err) {
      // A taken code is rejected by the rules (create on existing doc); try another.
      if (err.code !== 'permission-denied' || attempt === 4) throw err;
    }
  }
}

/** Join by code. Returns the exchange id; safe to call if already a member. */
export async function joinExchange(user, rawCode, displayName) {
  const code = rawCode.trim().toUpperCase();
  const codeSnap = await getDoc(doc(db, 'codes', code));
  if (!codeSnap.exists()) throw new Error('No exchange with that code. Double-check it?');
  const { exchangeId } = codeSnap.data();

  // If we can already read it, we're a member.
  try {
    const ex = await getDoc(doc(db, 'exchanges', exchangeId));
    if (ex.exists()) return exchangeId;
  } catch { /* not a member yet */ }

  const batch = writeBatch(db);
  batch.update(doc(db, 'exchanges', exchangeId), { memberIds: arrayUnion(user.uid) });
  batch.set(doc(db, 'exchanges', exchangeId, 'participants', user.uid), {
    name: (displayName || user.displayName || 'Anonymous').trim(),
    userId: user.uid,
    photoURL: user.photoURL || null,
    commanders: [],
    isCreator: false,
    joinedAt: new Date().toISOString(),
  });
  try {
    await batch.commit();
  } catch (err) {
    if (err.code === 'permission-denied') {
      throw new Error('That exchange has already drawn names, so it’s closed to new players.');
    }
    throw err;
  }
  return exchangeId;
}

export function watchMyExchanges(uid, cb, onError) {
  const q = query(collection(db, 'exchanges'), where('memberIds', 'array-contains', uid));
  return onSnapshot(
    q,
    (snap) => cb(
      snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')),
    ),
    onError,
  );
}

export function updateWishlist(exchangeId, participantId, { commanders, notes = '', surprise = false, surpriseColors = [] }) {
  const batch = writeBatch(db);
  batch.update(doc(db, 'exchanges', exchangeId, 'participants', participantId), {
    commanders: surprise ? [] : commanders.map((c) => String(c ?? '').trim()).filter(Boolean),
    notes: (typeof notes === 'string' ? notes : '').trim().slice(0, 500),
    surprise,
    surpriseColors: surprise ? surpriseColors : [],
  });
  return batch.commit();
}

export async function randomize(exchangeId, participants) {
  if (participants.length < 2) throw new Error('You need at least 2 players to draw names.');
  const batch = writeBatch(db);
  for (const [giverId, receiverId] of drawNames(participants.map((p) => p.id))) {
    const giver = participants.find((p) => p.id === giverId);
    batch.set(doc(db, 'exchanges', exchangeId, 'assignments', giver.userId), { receiverId });
  }
  batch.update(doc(db, 'exchanges', exchangeId), { randomized: true });
  await batch.commit();
}

export function removeParticipant(exchangeId, participant) {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'exchanges', exchangeId, 'participants', participant.id));
  return batch.commit();
}

/** Organizer only: remove the exchange, its players, assignments and join code in one batch. */
export async function deleteExchange(exchange, participants) {
  const batch = writeBatch(db);
  for (const p of participants) {
    batch.delete(doc(db, 'exchanges', exchange.id, 'participants', p.id));
    // Assignments are keyed by the giver's uid; the organizer can delete without reading them.
    if (p.userId) batch.delete(doc(db, 'exchanges', exchange.id, 'assignments', p.userId));
  }
  if (exchange.code) batch.delete(doc(db, 'codes', exchange.code));
  batch.delete(doc(db, 'exchanges', exchange.id));
  await batch.commit();
}

/** Organizer only: rename / reschedule / rebudget. */
export function updateExchange(exchangeId, { name, date, budgetMax }) {
  const batch = writeBatch(db);
  batch.update(doc(db, 'exchanges', exchangeId), {
    name: name.trim(),
    date,
    budgetMax: Number(budgetMax),
  });
  return batch.commit();
}

/** Keep a player's stored Google photo current (fills it in for players who joined before photos existed). */
export function syncPhoto(exchangeId, participantId, photoURL) {
  const batch = writeBatch(db);
  batch.update(doc(db, 'exchanges', exchangeId, 'participants', participantId), { photoURL: photoURL || null });
  return batch.commit();
}

/** Organizer only: every assignment as [{ giver, receiver }] participant pairs. */
export async function getAllAssignments(exchangeId, participants) {
  const snap = await getDocs(collection(db, 'exchanges', exchangeId, 'assignments'));
  const byUid = Object.fromEntries(participants.map((p) => [p.userId, p]));
  const byId = Object.fromEntries(participants.map((p) => [p.id, p]));
  return snap.docs
    .map((d) => ({ giver: byUid[d.id], receiver: byId[d.data().receiverId] }))
    .filter((a) => a.giver && a.receiver);
}

/** Site admin: every exchange, newest first. */
export function watchAllExchanges(cb, onError) {
  return onSnapshot(
    collection(db, 'exchanges'),
    (snap) => cb(snap.docs.map((d) => ({ id: d.id, ...d.data() }))
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))),
    onError,
  );
}

/** Live list of an exchange's players, in join order. */
export function watchParticipants(exchangeId, cb, onError) {
  return onSnapshot(
    collection(db, 'exchanges', exchangeId, 'participants'),
    (snap) => cb(snap.docs.map((d) => ({ id: d.id, ...d.data() }))
      .sort((a, b) => (a.joinedAt || '').localeCompare(b.joinedAt || ''))),
    onError,
  );
}
