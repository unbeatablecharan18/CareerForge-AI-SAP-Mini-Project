import 'dotenv/config';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {readStore} from '../server/guards.ts';
import {emptyStore} from '../server/db.ts';
import {connectStore,importStore,partition} from '../server/postgres.ts';

const path=process.argv[2];
if(!path)throw Error('Provide an explicit JSON or SQLite backup path');
let raw:string;
if(path.endsWith('.sqlite')){
  const db=new DatabaseSync(path,{readOnly:true});
  try{raw=String(db.prepare('SELECT body FROM state WHERE id=1').get()?.body);}
  finally{db.close();}
}else raw=readFileSync(path,'utf8');
const source=readStore(raw,emptyStore);
console.log('Validated accounts:',partition(source).size);
if(process.argv[3]==='--apply'){
  const pool=await connectStore();
  try{console.log('Imported accounts:',await importStore(pool,source));}
  finally{await pool.end();}
}else console.log('Dry run only. No changes.');
