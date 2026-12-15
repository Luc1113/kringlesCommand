// Site admins: can see every exchange and every who-got-who (read-only).
// Firebase Auth user IDs. Must match the isSiteAdmin() list in firestore.rules.
export const ADMIN_UIDS = ['tsfBt2RjXVabiFAXEs52xOYsiIz1']; // Luca

export const isSiteAdmin = (user) => !!user && ADMIN_UIDS.includes(user.uid);
