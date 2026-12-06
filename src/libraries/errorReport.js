// Local error collector. The original project sent these to a web panel;
// Fang keeps them in memory (and global.lastErrors) until a panel exists.
const errors = [];
const MAX_ERRORS = 100;

export function reportError(entry = {}) {
  const record = { ...entry, time: Date.now() };
  errors.push(record);
  if (errors.length > MAX_ERRORS) errors.shift();
  global.lastErrors = errors;
  console.error('[ ERROR ]', record.plugin || 'unknown plugin', '-', record.message || 'unknown error');
  return record;
}

export function getErrors() {
  return errors;
}
