import test from 'node:test';
import assert from 'node:assert/strict';
import {evidenceMatch} from '../server/evidence.ts';
const job = (required,preferred=[]) => ({requiredSkills:required.map(name=>({name})),preferredSkills:preferred.map(name=>({name}))});
test('aliases count once and required skills carry double weight',()=>{
  const m=evidenceMatch(job(['PostgreSQL','Postgres'],['Python']),'Built a Postgres service\nSkills: Python','PostgreSQL Python');
  assert.equal(m.overallScore,83);
  assert.equal(m.skillGaps.length,2);
  assert.equal(m.skillGaps[0].evidence,'Built a Postgres service');
});
test('do not credit substrings, negations or absent requirements',()=>{
  const m=evidenceMatch(job(['Java','C','Redis','Go']),'Built JavaScript with C++\nNo experience in Redis','Java C Redis');
  assert.equal(m.overallScore,0);
  assert.equal(m.skillGaps.length,3);
});
test('literal punctuation and optional-only postings',()=>{
  assert.equal(evidenceMatch(job([],['C++','C#','Node.js']),'Built C++ and C# on NodeJS','C++ C# Node.js').overallScore,100);
});
test('empty evidence base has no score',()=>{
  assert.equal(evidenceMatch(job(['Python']),'Python','Sales role'),null);
});
