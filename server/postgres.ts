import {Pool, type PoolClient} from 'pg';
import type {RequestHandler} from 'express';
import {emptyStore,requestStore,type DatabaseSchema} from './db.ts';
import {verifiedUserId} from './auth.ts';

const keys=Object.keys(emptyStore) as (keyof DatabaseSchema)[];
type Account={id:string; revision:string; body:DatabaseSchema};
export function partition(source:DatabaseSchema) {
  const accounts=new Map<string,DatabaseSchema>();
  for(const user of source.users){
    if(!user?.id || !user.email?.trim() || !user.passwordHash || accounts.has(user.id)) throw Error('Invalid or duplicate user');
    const data=structuredClone(emptyStore);
    data.users.push(user);
    accounts.set(user.id,data);
  }
  for(const key of keys){
    if(key==='users')continue;
    const seen=new Set<string>();
    for(const row of source[key]){
      const owner='userId' in row ? row.userId : row.adminId;
      const data=accounts.get(owner);
      if(!data || !row.id || seen.has(owner+'\0'+row.id))throw Error('Orphan or duplicate in '+key);
      seen.add(owner+'\0'+row.id);
      (data[key] as unknown[]).push(row);
    }
  }
  return accounts;
}
export async function connectStore(url=process.env.DATABASE_URL){
  if(!url)throw Error('DATABASE_URL required for PostgreSQL');
  const address=new URL(url);
  if(!['localhost','127.0.0.1','[::1]'].includes(address.hostname)) {
    address.searchParams.set('sslmode','verify-full');
  }
  const pool=new Pool({connectionString:address.href,max:4,connectionTimeoutMillis:15000,idleTimeoutMillis:15000});
  pool.on('error',()=>console.error('Idle PostgreSQL connection lost'));
  try{
    await pool.query(`CREATE TABLE IF NOT EXISTS careerforge_accounts (
      id text PRIMARY KEY, email text UNIQUE NOT NULL, revision bigint NOT NULL DEFAULT 1,
      body jsonb NOT NULL, updated_at timestamptz NOT NULL DEFAULT now(),
      CHECK (jsonb_array_length(body->'users')=1 AND body->'users'->0->>'id'=id)
    )`);
    return pool;
  }catch(err){await pool.end();throw err;}
}
export async function saveAccount(client:Pool|PoolClient,data:DatabaseSchema,previous?:Account){
  const user=data.users[0];
  const values=[user.id,user.email.trim().toLowerCase(),JSON.stringify(data)];
  if(!previous) return client.query('INSERT INTO careerforge_accounts(id,email,body) VALUES ($1,$2,$3)',values);
  const result=await client.query('UPDATE careerforge_accounts SET email=$2,body=$3,revision=revision+1,updated_at=now() WHERE id=$1 AND revision=$4',[...values,previous.revision]);
  if(!result.rowCount)throw Object.assign(Error('Stale account'),{code:'40001'});
}
export async function importStore(pool:Pool,source:DatabaseSchema){
  const records=partition(source);
  if(!records.size)throw Error('Empty source');
  const client=await pool.connect();
  try{
    await client.query('BEGIN');
    await client.query('LOCK TABLE careerforge_accounts IN EXCLUSIVE MODE');
    if((await client.query('SELECT 1 FROM careerforge_accounts LIMIT 1')).rowCount)throw Error('Target must be empty');
    for(const record of records.values()) await saveAccount(client,record);
    await client.query('COMMIT');
    return records.size;
  }catch(err){await client.query('ROLLBACK');throw err;}
  finally{client.release();}
}

// One request owns a private account copy. Never hold a SQL connection across model calls.
export function postgresRequests(pool:Pool):RequestHandler{
  return async(req,res,next)=>{
    try{
      const login=/^\/auth\/(login|register)\/?$/i.test(req.path);
      const id=login?undefined:verifiedUserId(req);
      const value=login ? String(req.body?.email??'').trim().toLowerCase() : id;
      const previous=value?(await pool.query<Account>(login?
        'SELECT id,revision,body FROM careerforge_accounts WHERE email=$1':
        'SELECT id,revision,body FROM careerforge_accounts WHERE id=$1',[value])).rows[0]:undefined;
      const data=previous?.body??structuredClone(emptyStore);
      const admin=previous && data.users[0]?.role==='admin' && req.method==='GET' && req.path.startsWith('/admin/');
      if(admin){
        const all=await pool.query<Account>('SELECT body FROM careerforge_accounts ORDER BY updated_at');
        for(const key of keys) (data[key] as unknown[])=all.rows.flatMap(row=>row.body[key] as unknown[]);
      }
      const state={data,dirty:false};
      const send=res.json.bind(res);
      res.json=(body)=>{
        if(!state.dirty || res.statusCode>=400)return send(body);
        state.dirty=false;
        void saveAccount(pool,data,previous).then(()=>send(body)).catch(err=>{
          if(res.headersSent)return;
          res.removeHeader('Set-Cookie');
          const conflict=['23505','40001'].includes(err.code);
          res.status(conflict?409:503);
          send({error:conflict?'Account changed. Refresh before retrying.':'Could not save changes. Retry later.'});
        });
        return res;
      };
      requestStore.run(state,next);
    }catch{res.status(503).json({error:'Database unavailable. Please retry.'});}
  };
}
