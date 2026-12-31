import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {setTimeout as delay} from 'node:timers/promises';
import {createServer} from 'node:net';
import {once} from 'node:events';
import 'dotenv/config';

const live=process.argv.includes('--providers');
const root=fileURLToPath(new URL('../',import.meta.url));
const cwd=await mkdtemp(join(tmpdir(),'cf-check-'));
const probe=createServer().listen(0,'127.0.0.1');
await once(probe,'listening');
const port=probe.address().port;
probe.close();
await once(probe,'close');
const url='http://127.0.0.1:'+port;
const env={...process.env,NODE_ENV:'production',CAREERFORGE_HOST:'127.0.0.1',PORT:String(port),
  AUTH_SECRET:randomBytes(32).toString('hex'),CAREERFORGE_STORE:'sqlite'};
delete env.RENDER;
delete env.DATABASE_URL;
if(!live) for(const k of ['GEMINI_API_KEY','JUDGE0_URL','JUDGE0_TOKEN']) delete env[k];
let child;
async function start(){
  child=spawn(process.execPath,['--import',import.meta.resolve('tsx'),join(root,'production.ts')],{cwd,env,stdio:'ignore'});
  for(let i=0;i<300;i++){
    if(child.exitCode!==null)throw Error('Production startup failed');
    const health=await fetch(url+'/api/health').catch(()=>null);
    if(health?.ok && (await health.json()).environment==='production')return;
    await delay(200);
  }
  throw Error('Startup timed out');
}
async function stop(){
  if(child && child.exitCode===null && !child.signalCode){
    const end=once(child,'exit');child.kill();await end;
  }
}
let cookie='';
async function api(path,body,status=200){
  const response=await fetch(url+'/api/'+path,{headers:{cookie,'Content-Type':'application/json'},
    method:body?'POST':'GET',body:JSON.stringify(body),signal:AbortSignal.timeout(45000)});
  assert.equal(response.status,status,path+' returned '+response.status);
  if(response.headers.has('set-cookie'))cookie=response.headers.get('set-cookie').split(';')[0];
  return response.json();
}
try{
  await start();
  const html=await (await fetch(url)).text();
  const asset=html.match(/src="(\/assets\/[^"]+\.js)"/)?.[1];
  assert.ok(asset && (await fetch(url+asset)).ok,'Build the frontend before verifying');
  await api('practice/status',undefined,401);
  const account={name:'Release check',email:'sample@example.org',password:randomBytes(18).toString('hex')};
  await api('auth/register',account,201);
  await api('admin/stats',undefined,403);
  await stop();
  await start();
  cookie='';
  await api('auth/login',account);
  const config=await api('practice/status');
  console.log('PASS production startup, frontend asset, authentication, role checks, SQLite restart');
  const sample={question:'How did you improve response times?',answer:'I added a cache and measured the change in median latency.'};
  const program={language:'Python',problem:0,code:'input()\nprint(sum(map(int,input().split())))'};
  if(!live){
    assert.deepEqual(config,{runner:false,ai:false});
    await api('practice/followup',sample,503);
    await api('practice/code',program,503);
    console.log('PASS offline behaviour. External services were not contacted.');
  }else{
    for(const [name,check] of Object.entries({
      Gemini:async()=>{assert.ok(config.ai,'GEMINI_API_KEY missing');assert.ok((await api('practice/followup',sample)).question.endsWith('?'));},
      Judge0:async()=>{assert.ok(config.runner,'JUDGE0_URL missing');const {results}=await api('practice/code',program);assert.ok(results.length===3&&results.every(r=>r.passed));}
    })){
      try{await check();console.log('PASS',name);}
      catch(e){process.exitCode=1;console.error('FAIL',name,e.message);}
    }
  }
}finally{await stop();await rm(cwd,{recursive:true,force:true});}
