import React,{useState,useEffect,useRef} from 'react';
import {request} from '../api.ts';
import {rounds,planFor,download} from '../practice.ts';
import type {CompatibilityMatch,InterviewReport} from '../types.ts';

const button='rounded-lg bg-indigo-600 hover:bg-indigo-500 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50';
const field='w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-sm text-slate-100';
const problems=['Sum all numbers','Count even numbers, including zero','Find the maximum number'];
const languages=['Python','Java','C','C++'];
type Round=keyof typeof rounds;
type Result={passed:boolean;status:string;detail:string};

function Rehearsal({role,skill,ai}:{role:string;skill:string;ai:boolean}){
  const [mode,setMode]=useState<Round>('Technical');
  const [index,setIndex]=useState(0);
  const [drafts,setDrafts]=useState<Record<string,string>>({});
  const [follow,setFollow]=useState('');
  const [busy,setBusy]=useState(false);
  const [listening,setListening]=useState(false);
  const [message,setMessage]=useState('');
  const [lang,setLang]=useState('en-IN');
  const mic=useRef<any>(null);
  const camera=useRef<HTMLVideoElement>(null);
  const [video,setVideo]=useState(false);
  const stream=useRef<MediaStream|null>(null);
  const question=rounds[mode][index].replace('ROLE',()=>role).replace('SKILL',()=>skill);
  const active=follow||question;
  const key=mode+index+active;
  const answer=drafts[key]||'';
  function stop(){
    if(mic.current){mic.current.onresult=null;mic.current.abort();mic.current=null;}
    window.speechSynthesis?.cancel();
    setListening(false);
  }
  function closeCamera(){
    stream.current?.getTracks().forEach(t=>t.stop());
    stream.current=null;
    setVideo(false);
  }
  useEffect(()=>()=>{stop();closeCamera();},[]);
  async function preview(){
    if(video){closeCamera();return;}
    try{
      const media=await navigator.mediaDevices.getUserMedia({video:true,audio:false});
      if(!camera.current||stream.current){media.getTracks().forEach(t=>t.stop());return;}
      stream.current=media;
      camera.current.srcObject=media;
      setVideo(true);
    }catch{setMessage('Camera unavailable. You can continue without video.');}
  }
  function dictate(){
    if(listening){stop();return;}
    const Speech=(window as any).SpeechRecognition||(window as any).webkitSpeechRecognition;
    if(!Speech){setMessage('Speech recognition unavailable. Type your response below.');return;}
    stop();
    try{
      const rec=new Speech();
      mic.current=rec;
      rec.lang=lang;
      rec.continuous=true;
      rec.interimResults=false;
      rec.onresult=(ev:any)=>{
        for(let i=ev.resultIndex;i<ev.results.length;i++){
          if(!ev.results[i].isFinal) continue;
          const text=ev.results[i][0].transcript;
          setDrafts(old=>({...old,[key]:((old[key]||'')+' '+text).trim().slice(0,4000)}));
        }
      };
      rec.onerror=()=>setMessage('Speech input stopped. Check microphone permission or type your response.');
      rec.onend=()=>{if(mic.current===rec)setListening(false);};
      rec.start();setListening(true);
    }catch{setMessage('Could not start speech input.');}
  }
  async function probe(){
    stop();setBusy(true);
    if(ai)try{
      const data=await request<{question:string}>('/practice/followup',{method:'POST',body:JSON.stringify({question:active,answer})});
      setFollow(data.question);setMessage('Gemini follow-up');setBusy(false);return;
    }catch{}
    setFollow(/\d/.test(answer)?'How did you verify that result and rule out other causes?':
      mode==='Technical'?'Which edge case would break your approach and how would you test it?':
      'What did you personally do, and how did you measure the outcome?');
    setMessage('Local follow-up · no AI grade');setBusy(false);
  }
  function change(m:Round,i:number){stop();setMessage('');setFollow('');setMode(m);setIndex(i);}
  return <div className="space-y-4">
    <div className="flex flex-wrap gap-2">{(Object.keys(rounds) as Round[]).map(m=>
      <button disabled={busy} key={m} aria-pressed={mode===m} className={mode===m?button:'rounded-lg bg-slate-800 px-3 py-2'} onClick={()=>change(m,0)}>{m}</button>)}</div>
    <p className="text-xs text-cyan-300">{mode} · {index+1} of 3 · Ungraded practice</p>
    <h3 className="text-lg font-semibold text-white">{active}</h3>
    <div className="flex flex-wrap items-center gap-3">
      <select aria-label="Voice language" className="rounded-lg bg-slate-800 p-2" value={lang} onChange={e=>{stop();setLang(e.target.value);}}>
        <option value="en-IN">English (India)</option><option value="en-US">English (US)</option><option value="en-GB">English (UK)</option>
      </select>
      <button onClick={()=>{stop();if(!window.speechSynthesis)return setMessage('Playback unavailable.');
        const u=new SpeechSynthesisUtterance(active);u.lang=lang;window.speechSynthesis.speak(u);}}>Read aloud</button>
      <button onClick={dictate}>{listening?'Stop dictation':'Dictate'}</button>
      <button onClick={preview}>{video?'Stop camera':'Preview camera'}</button>
    </div>
    <video ref={camera} autoPlay muted playsInline hidden={!video} className="w-full max-w-sm rounded-xl"/>
    <p className="text-xs text-slate-400">Camera preview stays on this device. Dictation may use your browser’s speech service. {ai?'Requesting a follow-up sends your answer to Gemini.':'Follow-ups use local prompts.'}</p>
    <textarea className={field} rows={5} maxLength={4000} aria-label="Practice answer" placeholder="Explain the situation, your decision and the result." value={answer} onChange={e=>setDrafts({...drafts,[key]:e.target.value})}/>
    <p role="status" className="text-cyan-300">{message}</p>
    <div className="flex flex-wrap items-center gap-4">
      {!follow?<button className={button} disabled={!answer.trim()||busy} onClick={probe}>{busy?'Preparing…':'Ask follow-up'}</button>:
      <button onClick={()=>change(mode,index)}>Original question</button>}
      <button disabled={busy} onClick={()=>change(mode,(index+1)%3)}>{index===2?'Restart round':'Next question'}</button>
      <button disabled={!Object.keys(drafts).length} onClick={()=>download('Practice-notes.txt',Object.entries(drafts).flatMap(([k,v])=>[k.replace(/^(Technical|Managerial|HR)\d/,''),v,'']))}>Download notes</button>
    </div>
  </div>;
}

function Coding({runner}:{runner:boolean}){
  const [language,setLanguage]=useState('Python');
  const [problem,setProblem]=useState(0);
  const [drafts,setDrafts]=useState<Record<string,string>>({});
  const [results,setResults]=useState<Result[]>([]);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const key=language+problem,code=drafts[key]||'';
  function reset(){setResults([]);setError('');}
  async function run(){
    reset();setBusy(true);
    try{
      const data=await request<{results:Result[]}>('/practice/code',{method:'POST',body:JSON.stringify({problem,language,code})});
      setResults(data.results);
    }catch(e){setError((e as Error).message);}finally{setBusy(false);}
  }
  return <div className="space-y-3">
    <select className={field} disabled={busy} aria-label="Challenge" value={problem} onChange={e=>{reset();setProblem(Number(e.target.value));}}>{problems.map((p,i)=><option key={p} value={i}>{p}</option>)}</select>
    <p>Read N on the first line and N space-separated integers on the second. Print one integer. For 1 2 3 4 the answer is {[10,2,4][problem]}.</p>
    <select className={field} disabled={busy} aria-label="Language" value={language} onChange={e=>{reset();setLanguage(e.target.value);}}>{languages.map(l=><option key={l}>{l}</option>)}</select>
    <textarea rows={9} className={field+' font-mono'} maxLength={12000} disabled={busy} spellCheck={false} aria-label="Solution" value={code} placeholder={language==='Java'?'Use class Main and read from System.in':'Read from standard input and print the answer.'} onChange={e=>{reset();setDrafts({...drafts,[key]:e.target.value});}}/>
    <p className="text-xs text-slate-400">{runner?'Running sends this code to the configured Judge0 service.':'Editor only. The isolated runner is offline. SQL practice is available below.'}</p>
    <button className={button} disabled={!runner||!code.trim()||busy} onClick={run}>{busy?'Checking…':'Run 3 tests'}</button>
    <button className="ml-4" disabled={!code.trim()} onClick={()=>download(['solution.py','Main.java','solution.c','solution.cpp'][languages.indexOf(language)],[code])}>Save code</button>
    <div role="status">{error}{results.map((r,i)=><p key={i} className={r.passed?'text-emerald-300':'text-amber-300'}>Test {i+1} · {r.status} {r.detail}</p>)}</div>
  </div>;
}

export function Practice({role,match,report,userId}:{role:string;match:CompatibilityMatch|null;report?:InterviewReport;userId:string}){
  const [tab,setTab]=useState('');
  const [config,setConfig]=useState({runner:false,ai:false});
  useEffect(()=>{request<typeof config>('/practice/status').then(setConfig).catch(()=>{});},[]);
  const tasks=planFor(role,match,report);
  const storage='careerforge.plan.'+userId+'.'+(match?.id||role)+'.'+(report?.id||'');
  const [done,setDone]=useState<number[]>(()=>{try{const a=JSON.parse(localStorage.getItem(storage)||'[]');return Array.isArray(a)?a:[];}catch{return [];}});
  const skill=match?.skillGaps.find(g=>g.status!=='STRONG')?.skillName||'your preferred technology';
  return <section className="rounded-2xl border border-slate-700 bg-slate-900 p-5 text-sm text-slate-200 space-y-4">
    <h2 className="text-lg font-semibold text-white">Practice studio</h2>
    <div className="flex flex-wrap gap-2">{['Mock rounds','Coding','30-day plan'].map(t=><button key={t} aria-expanded={tab===t} className={tab===t?button:'rounded-lg bg-slate-800 px-4 py-2'} onClick={()=>setTab(t===tab?'':t)}>{t}</button>)}</div>
    {tab==='Mock rounds'&&<Rehearsal role={role} skill={skill} ai={config.ai}/>}
    {tab==='Coding'&&<Coding runner={config.runner}/>}
    {(tab==='Coding'||tab==='Mock rounds')&&<p className="text-xs text-slate-400">Save your work before switching panels. Drafts clear when you leave.</p>}
    {tab==='30-day plan'&&<>
      <p>{done.length} / 30 completed · Saved on this device for this assessment</p>
      <progress className="w-full accent-cyan-400" max={30} value={done.length}/>
      <div className="max-h-80 overflow-auto">{tasks.map((task,i)=><label key={i} className="flex items-start gap-3 py-3 border-b border-slate-800">
        <input type="checkbox" className="mt-1" checked={done.includes(i)} onChange={()=>{
          const next=done.includes(i)?done.filter(n=>n!==i):[...done,i];setDone(next);
          try{localStorage.setItem(storage,JSON.stringify(next));}catch{alert('Device storage unavailable. Download your plan before leaving.');}
        }}/>{task}</label>)}</div>
      <button className={button} onClick={()=>download('CareerForge-plan.txt',[role,...tasks.map((task,i)=>(done.includes(i)?'[x] ':'[ ] ')+task)])}>Download plan</button>
    </>}
  </section>;
}
