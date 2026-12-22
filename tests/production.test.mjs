import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import express from 'express';
import cookieParser from 'cookie-parser';
import { register } from 'tsx/esm/api';

test('production API uses a private store and never executes submissions', async t => {
  const original = process.cwd();
  const temp = mkdtempSync(join(tmpdir(), 'careerforge-'));
  process.chdir(temp);
  t.after(() => {
    process.chdir(original);
    rmSync(temp, {recursive:true,force:true});
  });
  process.env.NODE_ENV = 'production';
  process.env.AUTH_SECRET = randomBytes(32).toString('hex');
  delete process.env.GEMINI_API_KEY;
  register();
  const {initDatabase, Database} = await import('../server/db.ts');
  const {apiRouter} = await import('../server/routes.ts');
  initDatabase();
  assert.deepEqual(Database.getAllUsers(), []);
  const app = express();
  app.use(express.json(), cookieParser(), apiRouter);
  const server = app.listen(0,'127.0.0.1');
  t.after(() => server.close());
  await once(server,'listening');
  const url = 'http://127.0.0.1:' + server.address().port;
  const post = (path, body, cookie='') => fetch(url + path, {
    method:'POST', headers:{'Content-Type':'application/json',cookie},body:JSON.stringify(body)
  });
  const user = {name:'Test',email:'test@example.org',password:randomBytes(16).toString('hex')};
  const response = await post('/auth/register',user);
  assert.equal(response.status,201);
  const session = response.headers.get('set-cookie');
  assert.match(session,/HttpOnly/);
  assert.match(session,/Secure/);
  const cookie = session.split(';')[0];
  assert.equal((await post('/code/run',{})).status,401);
  assert.equal((await post('/code/run',{code:'1 + 1'},cookie)).status,503);
  assert.equal((await fetch(url+'/admin/stats',{headers:{cookie}})).status,403);
  const file = 'data/careerforge.db.json';
  const saved = JSON.parse(readFileSync(file,'utf8'));
  assert.equal(saved.users.length,1);
  saved.interviews = [{id:'trial',userId:saved.users[0].id,status:'in_progress',
    questions:[{id:'q1',questionText:'What is a transaction?'}],answers:{},evaluations:{}}];
  writeFileSync(file,JSON.stringify(saved));
  initDatabase();
  const result = await post('/interviews/trial/answers',{questionId:'q1',answerText:'Example'},cookie);
  assert.equal(result.status,503);
  assert.deepEqual(Database.getInterviewById('trial').evaluations,{});
  writeFileSync(file,'{');
  assert.throws(initDatabase,/Cannot load/);
  assert.equal(readFileSync(file,'utf8'),'{');
});
