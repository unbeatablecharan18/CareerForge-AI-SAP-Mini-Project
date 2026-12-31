import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {spawn,execFileSync} from 'node:child_process';
import {setTimeout as delay} from 'node:timers/promises';
import {once} from 'node:events';
import {register} from 'tsx/esm/api';
import {fileURLToPath} from 'node:url';
import {createServer} from 'node:net';
import {DatabaseSync} from 'node:sqlite';
register();
const {connectStore,importStore,partition,saveAccount}=await import('../server/postgres.ts');
const {emptyStore}=await import('../server/db.ts');
const sample={...emptyStore,users:[{id:'old',email:'old@example.org',passwordHash:'unused'}],jobs:[{id:'job',userId:'old'}]};
test('migration rejects orphan records',()=>{
  assert.throws(()=>partition({...sample,users:[]}),/Orphan/);
});
test('PostgreSQL migration, rollback, isolation and production restart',{skip:!process.env.TEST_DATABASE_URL},async t=>{
  const url=new URL(process.env.TEST_DATABASE_URL);
  assert.ok(['localhost','127.0.0.1'].includes(url.hostname),'Use a disposable local PostgreSQL instance');
  const pool=await connectStore(url.href);
  const temp=await mkdtemp(join(tmpdir(),'cfpg-'));
  let child;
  async function stop(){
    if(child&&child.exitCode===null&&!child.signalCode){
      const exited=once(child,'exit'); child.kill();await exited;
    }
  }
  t.after(async()=>{await stop();await pool.end();await rm(temp,{recursive:true,force:true});});
  assert.equal((await pool.query('select 1 from careerforge_accounts limit 1')).rowCount,0);
  await assert.rejects(importStore(pool,{...sample,users:[...sample.users,{...sample.users[0],id:'copy'}]}),{code:'23505'});
  assert.equal((await pool.query('select 1 from careerforge_accounts')).rowCount,0);
  const env={...process.env,NODE_ENV:'production',AUTH_SECRET:randomBytes(32).toString('hex'),
    DATABASE_URL:url.href,CAREERFORGE_STORE:'postgres',CAREERFORGE_HOST:'127.0.0.1',FRONTEND_ORIGIN:'https://test.example'};
  delete env.GEMINI_API_KEY;
  const probe=createServer().listen(0,'127.0.0.1');
  await once(probe,'listening');env.PORT=String(probe.address().port);
  probe.close();await once(probe,'close');
  const root=fileURLToPath(new URL('../',import.meta.url));
  const args=['--import',import.meta.resolve('tsx')];
  const run=(...params)=>execFileSync(process.execPath,[...args,join(root,'scripts/migrate-postgres.ts'),...params],{env,cwd:temp}).toString();
  await writeFile(join(temp,'old.json'),JSON.stringify(sample));
  assert.match(run('old.json'),/Dry run/);
  const file=new DatabaseSync(join(temp,'old.sqlite'));
  file.exec('CREATE TABLE state (id INTEGER PRIMARY KEY,body TEXT)');
  file.prepare('insert into state values(1,?)').run(JSON.stringify(sample));file.close();
  assert.match(run('old.sqlite','--apply'),/Imported accounts: 1/);
  await assert.rejects(importStore(pool,sample),/empty/);
  const old=(await pool.query('select * from careerforge_accounts')).rows[0];
  assert.deepEqual(old.body.jobs,sample.jobs);
  await saveAccount(pool,old.body,old);
  await assert.rejects(saveAccount(pool,old.body,old),{code:'40001'});
  const base='http://127.0.0.1:'+env.PORT+'/api';
  async function start(){
    child=spawn(process.execPath,[...args,join(root,'production.ts')],{env,cwd:temp,stdio:'ignore'});
    for(let i=0;i<200;i++){
      if(child.exitCode!==null)throw Error('Startup failed');
      if((await fetch(base+'/health').catch(()=>null))?.ok)return;
      await delay(200);
    }
    throw Error('Startup timeout');
  }
  await start();
  const opt=await fetch(base+'/auth/me',{method:'OPTIONS',headers:{Origin:env.FRONTEND_ORIGIN}});
  assert.equal(opt.headers.get('access-control-allow-origin'),env.FRONTEND_ORIGIN);
  assert.equal((await fetch(base+'/auth/me',{method:'OPTIONS',headers:{Origin:'https://elsewhere.example'}})).status,403);
  async function api(path,token,body,expected=200){
    const r=await fetch(base+path,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify(body)});
    assert.equal(r.status,expected,path+' '+r.status);return r.json();
  }
  const account={name:'First',email:'first@example.org',password:randomBytes(16).toString('hex')};
  const [a,b]=await Promise.all([account,{...account,email:'second@example.org'}].map(user=>api('/auth/register','',user,201)));
  await api('/auth/register','',account,409);
  const {job}=await api('/jobs',a.token,{title:'Analyst',company:'Example',rawText:'Build reports with SQL and Python.'},201);
  assert.equal((await api('/jobs',b.token)).jobs.length,0);
  await stop();await start();
  const again=await api('/auth/login','',account);
  assert.equal((await api('/jobs',again.token)).jobs[0].id,job.id);
  await api('/admin/stats',again.token,undefined,403);
});
