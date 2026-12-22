import type {CompatibilityMatch,InterviewReport,InterviewSession} from './types.ts';

export const rounds={
  Technical:['How would you design a service using SKILL?','How would you test a failure in that service?','What would you measure before optimizing it?'],
  HR:['Why are you interested in ROLE?','Tell me about a setback and what you changed.','Which piece of feedback changed your approach to work?'],
  Managerial:['How would you prioritize two urgent requests with limited capacity?','Describe a disagreement over scope. How did you resolve it?','How would you help a teammate who is missing commitments?']
};
export function planFor(role:string,match?:CompatibilityMatch|null,report?:InterviewReport){
  const topics=[...new Set([...(report?.weakAreas??[]),...(match?.skillGaps??[]).filter(g=>g.status!=='STRONG').map(g=>g.skillName)])].filter(Boolean);
  if(!topics.length) topics.push(role+' fundamentals','testing and debugging','project communication');
  const actions=['Explain the basics of','Build a small example for','Write three edge cases for','Compare two approaches to','Record a two-minute explanation of','Review mistakes and repeat a task on'];
  return Array.from({length:30},(_,i)=>{
    const topic=topics[Math.floor(i/6)%topics.length];
    return 'Day '+(i+1)+' · '+actions[i%6]+' '+topic+'.';
  });
}
export function download(name:string,lines:string[]){
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([lines.join('\n')],{type:'text/plain;charset=utf-8'}));
  a.download=name;
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),10000);
}
export function reportLines(report:InterviewReport,session:InterviewSession){
  return ['CareerForge interview report',session.jobTitle||session.mode,report.createdAt,
    'Overall '+report.overallScore+'/100','Technical accuracy '+report.technicalAccuracyScore,
    'Problem solving '+report.problemSolvingScore,'Completeness '+report.completenessScore,
    'Role relevance '+report.roleRelevanceScore,'Communication '+report.communicationScore,
    '', 'Strengths',...report.strongAreas,'','Practice priorities',...report.weakAreas,
    ...report.criticalGapsDiscovered,'','Next steps',...report.nextSteps,
    ...session.questions.flatMap((q,i)=>{
      const e=session.evaluations[q.id];
      return ['',String(i+1)+'. '+q.questionText,session.answers[q.id]||'',e?.codeAnswer||'',
        e?'Score '+e.weightedScore+'/100':'Unscored',e?.improvementAdvice||''];
    })];
}
