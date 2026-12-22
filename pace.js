// Compares the share of the weekly limit used with the share of the week gone by (both 0 to 1).
// Returns null while it is too early to say.
function pace(used, elapsed) {
  if (used >= 1) return 'reached';
  if (elapsed == null || elapsed < 0.02) return null; // first 3 hours or so
  const atReset = used / elapsed; // where use ends up if it carries on like this
  return atReset > 1 ? 'over' : atReset > 0.9 ? 'close' : 'ok';
}
if (typeof module === 'object') module.exports = pace;
