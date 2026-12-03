/** Browser helpers. Password hashing and checks stay on the server (/api/auth). */

const SECRET_KEYS = ['password', 'password_hash', 'parol', 'pwd'];

/** Remove password material from a [TECH_DATA] notes blob. Other fields stay. */
export function scrubTechNotes(notes) {
  if (typeof notes !== 'string' || !notes.startsWith('[TECH_DATA]')) return notes;
  const end = notes.indexOf('[END_TECH]');
  if (end < 12) return notes;
  try {
    const data = JSON.parse(notes.substring(11, end));
    if (!data || typeof data !== 'object' || Array.isArray(data)) return notes;
    let changed = false;
    SECRET_KEYS.forEach((key) => {
      if (Object.prototype.hasOwnProperty.call(data, key)) {
        delete data[key];
        changed = true;
      }
    });
    if (!changed) return notes;
    return `[TECH_DATA]${JSON.stringify(data)}[END_TECH]${notes.substring(end + 10)}`;
  } catch {
    return notes;
  }
}

export function sanitizeUser(user) {
  if (!user || typeof user !== 'object') return user;
  const next = { ...user };
  SECRET_KEYS.forEach((key) => { delete next[key]; });
  if (typeof next.notes === 'string') next.notes = scrubTechNotes(next.notes);
  return next;
}

export function sanitizeUsers(users) {
  if (!Array.isArray(users)) return users;
  return users.map(sanitizeUser);
}
