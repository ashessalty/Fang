// Smoke test for Fang's core modules (node builtins only).
import { getDb } from '../src/core/db.js';
import { ensureUser, getUserRole, hasRole, setUserRole } from '../src/core/roles.js';
import {
  saveMemory,
  searchMemory,
  recallForContext,
  forgetMemory,
  clearMemories,
} from '../src/core/memory.js';
import { addUsage, checkBudget, getUsage } from '../src/core/budget.js';
import { composeSystemPrompt } from '../src/core/persona.js';
import { createPairingCode, redeemPairingCode } from '../src/core/pairing.js';
import {
  addSchedule,
  cancelSchedule,
  dueSchedules,
  parseDuration,
} from '../src/core/scheduler.js';

const assert = (condition, label) => {
  if (!condition) {
    console.error(`FAIL ${label}`);
    process.exitCode = 1;
  } else {
    console.log(`ok   ${label}`);
  }
};

// roles
global.owner = [['15550000001', 'Owner']];
assert(getUserRole('15550000001@s.whatsapp.net') === 'owner', 'configured owner is owner');
ensureUser('15550000002@s.whatsapp.net', 'Alex');
assert(getUserRole('15550000002@s.whatsapp.net') === 'stranger', 'new user is stranger');
setUserRole('15550000002@s.whatsapp.net', 'member');
assert(hasRole('member', 'member'), 'member has member');
assert(!hasRole('member', 'admin'), 'member lacks admin');

// memory
const saved = saveMemory({
  scope: 'user',
  scopeId: '15550000002@s.whatsapp.net',
  type: 'preference',
  text: 'Prefers short answers in Spanish',
});
assert(saved && saved.id > 0, 'memory saved');
const dup = saveMemory({
  scope: 'user',
  scopeId: '15550000002@s.whatsapp.net',
  type: 'preference',
  text: 'Prefers short answers in Spanish.',
});
assert(dup?.updated === true, 'near-duplicate updates instead of inserting');
const secret = saveMemory({
  scope: 'user',
  scopeId: '15550000002@s.whatsapp.net',
  text: 'My key is sk-abcdefghijklmnop1234',
});
assert(secret, 'secret-bearing memory still saved');
const all = searchMemory('Spanish', { scope: 'user', scopeId: '15550000002@s.whatsapp.net' });
assert(all.length >= 1, 'fts search finds memory');
assert(!JSON.stringify(all).includes('sk-abcdefghijklmnop1234'), 'secret is scrubbed');

const dmFacts = recallForContext({
  userId: '15550000002@s.whatsapp.net',
  chatId: '15550000002@s.whatsapp.net',
  isGroup: false,
});
assert(dmFacts.length >= 1, 'dm recall returns user facts');
const groupFacts = recallForContext({
  userId: '15550000002@s.whatsapp.net',
  chatId: '120363000000000000@g.us',
  isGroup: true,
});
assert(groupFacts.length === 0, 'user facts never surface in groups');

assert(forgetMemory(saved.id, { scope: 'user', scopeId: '15550000002@s.whatsapp.net' }), 'forget memory');
assert(clearMemories({ scope: 'user', scopeId: '15550000002@s.whatsapp.net' }) >= 1, 'clear memories');

// budget
addUsage('u1', 'c1', { input: 1000, output: 500 });
assert(getUsage('u1', 'c1').user === 1500, 'usage recorded');
process.env.FANG_BUDGET_USER = '1000';
assert(!checkBudget('u1', 'c1').allowed, 'budget blocks over the limit');
delete process.env.FANG_BUDGET_USER;
assert(checkBudget('u1', 'c1').allowed, 'budget allows under the limit');

// persona
const prompt = composeSystemPrompt('base prompt');
assert(typeof prompt === 'string' && prompt.includes('base prompt'), 'persona composes');

// pairing
const { code } = createPairingCode('owner-1');
assert(redeemPairingCode(code, 'user-x').ok, 'pairing code redeems');
assert(!redeemPairingCode(code, 'user-y').ok, 'pairing code is single use');
assert(getUserRole('user-x') === 'member', 'paired user becomes member');
assert(!redeemPairingCode('NOPE1234', 'user-z').ok, 'invalid pairing code rejected');

// scheduler
assert(parseDuration('1h30m') === 90 * 60000, 'parse duration 1h30m');
assert(parseDuration('45s') === 45000, 'parse duration 45s');
assert(parseDuration('nope') === null, 'invalid duration rejected');
const scheduleId = addSchedule({
  chatId: 'chat-1',
  createdBy: 'user-x',
  prompt: 'stretch',
  runAt: Date.now() - 1000,
});
assert(dueSchedules().some((task) => task.id === scheduleId), 'due schedule found');
assert(cancelSchedule(scheduleId, 'chat-1'), 'schedule cancelled');
assert(!dueSchedules().some((task) => task.id === scheduleId), 'cancelled schedule is gone');

getDb().close();
console.log(process.exitCode ? 'FAILURES' : 'ALL CORE TESTS PASSED');
