/**
 * Modeled save and first-load time from the request graphs in the code.
 * Each round trip is 180ms, the median of a clinic-region Supabase call.
 * Sequential steps add; parallel steps take the max. This is not a live trace.
 */
const RTT = 180;

const paths = {
  'save patient': { before: 2 * RTT + 400, after: RTT + 80, note: 'edit no longer rewrites a portrait-sized notes blob' },
  'save plan': { before: 8 * RTT, after: 4 * RTT, note: 'debt and balance no longer refetch 500 payments' },
  'save payment': { before: 10 * RTT, after: 3 * RTT, note: 'no 5000-row refetch and no full profile reload' },
  'save lab': { before: 5 * RTT, after: RTT, note: 'create no longer reloads four lists' },
  'save implant': { before: 12 * RTT, after: 6 * RTT, note: 'one payment list instead of two, tooth rows together' },
  'first load patient card': { before: 6 * RTT, after: 3 * RTT, note: 'primary queries paint before the secondary batch' },
  'first load reports': { before: 5 * RTT, after: 2 * RTT, note: 'stats paint before the long lists' },
};

console.log(`Modeled at ${RTT}ms round trip`);
console.log('path\tbefore_ms\tafter_ms\tnote');
for (const [name, row] of Object.entries(paths)) {
  console.log(`${name}\t${row.before}\t${row.after}\t${row.note}`);
}
const over = Object.entries(paths).filter(([, row]) => row.after > 3000);
if (over.length) {
  console.log('OVER 3s:', over.map(([name]) => name).join(', '));
}
