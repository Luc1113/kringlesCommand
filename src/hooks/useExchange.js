import { useEffect, useState } from 'react';
import { collection, doc, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase';

/** Live exchange + participants + (only) my own assignment. */
export function useExchange(exchangeId, uid) {
  const [exchange, setExchange] = useState(null);
  const [participants, setParticipants] = useState([]);
  const [assignment, setAssignment] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!exchangeId || !uid) return;
    setExchange(null); setParticipants([]); setAssignment(null); setError(null);
    const onErr = (e) => setError(e);
    const unsubs = [
      onSnapshot(doc(db, 'exchanges', exchangeId),
        (s) => (s.exists() ? setExchange({ id: s.id, ...s.data() }) : setError(new Error('Exchange not found'))),
        onErr),
      onSnapshot(collection(db, 'exchanges', exchangeId, 'participants'),
        (s) => setParticipants(
          s.docs.map((d) => ({ id: d.id, ...d.data() }))
            .sort((a, b) => (a.joinedAt || '').localeCompare(b.joinedAt || '')),
        ),
        onErr),
      onSnapshot(doc(db, 'exchanges', exchangeId, 'assignments', uid),
        (s) => setAssignment(s.exists() ? s.data() : null),
        () => setAssignment(null)),
    ];
    return () => unsubs.forEach((u) => u());
  }, [exchangeId, uid]);

  const me = participants.find((p) => p.userId === uid) ?? null;
  const recipient = assignment ? participants.find((p) => p.id === assignment.receiverId) ?? null : null;
  return { exchange, participants, me, recipient, error, loading: !exchange && !error };
}
