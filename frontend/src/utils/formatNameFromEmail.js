export function formatNameFromEmail(email) {
  const clean = (email || '').trim().toLowerCase();
  if (!clean.includes('@')) return '';
  const localRaw = clean.split('@')[0] || '';
  const firstSegment = localRaw.split(/[._+-]/)[0] || localRaw;
  const lettersOnly = firstSegment.replace(/\d+/g, '');
  if (lettersOnly.length < 2) return '';
  return lettersOnly.charAt(0).toUpperCase() + lettersOnly.slice(1);
}
