import type { JobProfile, SkillGapItem } from './db.ts';

const groups = [['javascript','js'],['typescript','ts'],['node.js','nodejs','node js'],
  ['react','react.js','reactjs'],['postgresql','postgres'],['kubernetes','k8s'],
  ['aws','amazon web services'],['machine learning','ml'],['c#','c sharp']];
const escape = (s:string) => s.replace(/[.*+?^$(){}|[\]\\]/g,'\\$&');
const action = /\b(built|implemented|deployed|developed|optimized|created|maintained|tested|designed|migrated|integrated|automated|shipped|debugged|wrote)\b/i;

export function evidenceMatch(job: JobProfile, resume: string, posting: string) {
  const rows: SkillGapItem[] = [];
  const seen = new Set<string>();
  const lines = resume.split(/[\r\n]+/).map(s=>s.trim()).filter(Boolean);
  let required = 0, preferred = 0, earned = 0, optional = 0;
  for (const [items, mandatory] of [[job.requiredSkills,true],[job.preferredSkills,false]] as const) {
    if (!Array.isArray(items)) continue;
    for (const item of items) {
      const name = typeof item?.name === 'string' ? item.name.trim() : '';
      if (!name || name.length > 80 || rows.length >= 80) continue;
      const key = name.toLowerCase();
      const aliases = groups.find(g=>g.includes(key)) ?? [key];
      if (seen.has(aliases[0])) continue;
      const pattern = new RegExp('(?<![\\p{L}\\p{N}_+#])(?:'+aliases.map(escape).join('|')+')(?![\\p{L}\\p{N}_+#])','iu');
      if (!pattern.test(posting)) continue;
      seen.add(aliases[0]);
      const hits = lines.filter(line => pattern.test(line) && !/\b(no experience|unfamiliar|never used|not familiar|without experience)\b/i.test(line));
      const project = hits.find(line => action.test(line) && line.length <= 320);
      const points = project ? 1 : hits.length ? 0.5 : 0;
      if (mandatory) {required++; earned += points;}
      else {preferred++; optional += points;}
      const line = project || hits[0];
      const start = line ? Math.max(0,line.search(pattern)-70) : 0;
      rows.push({
        skillName:name, category:typeof item.category === 'string' ? item.category : 'Technical',
        priority:mandatory ? (item.importance === 'critical' ? 'CRITICAL':'HIGH') : 'MEDIUM',
        status:project ? 'STRONG' : hits.length ? 'PARTIAL':'NOT DEMONSTRATED',
        evidence:line ? line.slice(start,start+320) : 'Not demonstrated in the submitted resume.',
        jobRequirement:(mandatory ? 'Required':'Preferred')+' · '+name,
        whyMatters: name+' appears in the target role description.',
        gapExplanation:project ? 'An action and skill appear together.' : line ? 'Mentioned without a specific action.' : 'No matching phrase found.',
        learningAction:project ? 'Prepare a measurable outcome and explain one trade-off.' : 'Build a small example using '+name+' and document a test and its result.',
        interviewQuestions:['Describe one decision you made using '+name+'. How did you test it?']
      });
    }
  }
  if (!rows.length) return null;
  return {
    overallScore: Math.round(100*(2*earned+optional)/(2*required+preferred)),
    technicalScore: Math.round(100*(earned+optional)/rows.length),
    preferredSkillCoverage: preferred ? Math.round(100*optional/preferred) : undefined,
    evidenceSummary:{required, preferred, earned, optional, coaching:'local' as 'local'|'Gemini'},
    skillGaps:rows,
    strengths:rows.filter(r=>r.status==='STRONG').map(r=>r.skillName),
    weaknesses:rows.filter(r=>r.status!=='STRONG').map(r=>r.skillName)
  };
}
