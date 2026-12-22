import React, {useEffect,useRef,useState} from 'react';

const exercises = [
  ['Filter and sort','Return IDs scoring at least 80. Sort by score descending, then ID ascending.'],
  ['Group results','Return each team and its highest score, ordered by team name ascending.'],
  ['Compare averages','Return IDs scoring above their own team average, ordered by ID ascending.']
];

export function SqlPractice() {
  const [index,setIndex]=useState(0);
  const [drafts,setDrafts]=useState(exercises.map(()=> 'SELECT * FROM attempts'));
  const [status,setStatus]=useState('');
  const [busy,setBusy]=useState(false);
  const cleanup=useRef(()=>{});
  useEffect(()=>()=>cleanup.current(),[]);
  function run(){
    const worker=new Worker(new URL('../sql.worker.js',import.meta.url),{type:'module'});
    setBusy(true);
    setStatus('Checking three datasets…');
    const finish=(message:string)=>{
      cleanup.current();
      setBusy(false);
      setStatus(message);
    };
    const timeout=setTimeout(()=>finish('Time limit reached. Simplify your query and retry.'),6000);
    cleanup.current=()=>{clearTimeout(timeout);worker.terminate();};
    worker.onerror=()=>finish('Could not start local SQLite. Reload and retry.');
    worker.onmessage=({data})=>finish(data.error || data.passed+' / '+data.total+' checks passed · Sample output '+data.preview);
    worker.postMessage({query:drafts[index],index});
  }
  return <details className="rounded-2xl bg-slate-900 border border-slate-700 p-5 text-sm text-slate-200">
    <summary className="cursor-pointer font-semibold text-cyan-300">SQL practice · 3 coding challenges</summary>
    <p className="mt-4 text-slate-400">Queries run in this browser with practice data. Results do not affect your interview score.</p>
    <div className="mt-4 flex flex-wrap gap-2">{exercises.map(([label],i)=>
      <button key={label} disabled={busy} aria-pressed={index===i} onClick={()=>{setIndex(i);setStatus('')}}
        className={'rounded-lg px-3 py-2 '+(index===i?'bg-indigo-600 text-white':'bg-slate-800')}>{i+1}. {label}</button>)}</div>
    <p className="my-4">{exercises[index][1]}</p>
    <pre className="overflow-auto text-xs leading-5 text-slate-300">{'attempts (id, team, score)\n1  Data  82\n2  Web   64\n3  Data  90\n4  Web   80'}</pre>
    <textarea aria-label="SQL query" disabled={busy} spellCheck={false} rows={4} maxLength={2000}
      className="my-3 w-full rounded-lg border border-slate-700 bg-slate-950 p-3 font-mono text-cyan-200"
      value={drafts[index]} onChange={event=>setDrafts(drafts.map((d,i)=>i===index?event.target.value:d))}/>
    <button disabled={busy} onClick={run} className="rounded-lg bg-indigo-600 px-4 py-2 font-semibold text-white">Check query</button>
    <p role="status" className="mt-3 break-words">{status}</p>
  </details>;
}
