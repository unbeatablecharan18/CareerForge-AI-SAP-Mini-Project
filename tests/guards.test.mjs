import test from 'node:test';
import assert from 'node:assert/strict';
import { disabledDemo, readStore, scoreAnswer, sessionSecret } from '../server/guards.ts';

const sample = { technicalAccuracy: 10, problemSolving: 8, completeness: 7,
  roleRelevance: 6, communication: 5, strengths: [], missingConcepts: [] };

test('production requires a configured signing key', () => {
  for (const AUTH_SECRET of [undefined, 'short', ' '.repeat(40)]) {
    assert.throws(() => sessionSecret({NODE_ENV:'production', AUTH_SECRET}));
  }
  const key = 'x'.repeat(40);
  assert.equal(sessionSecret({NODE_ENV:'production', AUTH_SECRET:key}), key);
});
test('demo identities are local only', () => {
  for (const id of ['usr_admin_master','usr_candidate_demo']) {
    assert.equal(disabledDemo(id,'production'), true);
    assert.equal(disabledDemo(id,'development'), false);
  }
  assert.equal(disabledDemo('usr_normal','production'), false);
});
test('reject broken stores before initialization', () => {
  for (const data of ['{','{}','null','{"users":[],"jobs":{}}']) {
    assert.throws(() => readStore(data, {users:[], jobs:[]}));
  }
});
test('preserve users and initialize missing collections', () => {
  assert.deepEqual(readStore('{"users":[{"id":"u"}]}', {users:[],jobs:[]}), {users:[{id:'u'}],jobs:[]});
});
test('use rubric weights and ignore provider totals', () => {
  assert.equal(scoreAnswer({...sample, weightedScore:99}),78);
});
test('invalid grades produce no score', () => {
  for (const value of [null, {}, 'bad', {...sample,strengths:[{}]}, {...sample,communication:undefined},
    ...[11,-1,'7',NaN,Infinity].map(technicalAccuracy=>({...sample,technicalAccuracy}))]) {
    assert.equal(scoreAnswer(value),null);
  }
});
