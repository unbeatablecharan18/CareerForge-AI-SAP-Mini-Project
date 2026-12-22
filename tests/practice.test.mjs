import test from 'node:test';
import assert from 'node:assert/strict';
import {register} from 'tsx/esm/api';
import {planFor,reportLines,rounds} from '../src/practice.ts';
register();
const {checkProgram}=await import('../server/practice.ts');

test('30 days use weaknesses first and exclude strong skills',()=>{
  const tasks=planFor('Analyst',{skillGaps:[{status:'STRONG',skillName:'SQL'},{status:'PARTIAL',skillName:'Python'}]},{weakAreas:['Trade-offs']});
  assert.equal(tasks.length,30);
  assert.match(tasks[0],/Trade-offs/);
  assert.match(tasks[6],/Python/);
  assert.ok(!tasks.some(t=>t.includes('SQL')));
  assert.equal(new Set(planFor('Analyst')).size,30);
});
test('three interview tracks have distinct prompts',()=>{
  assert.equal(new Set(Object.values(rounds).flat()).size,9);
});
test('download includes authentic zero and unscored entries',()=>{
  const lines=reportLines({overallScore:0,strongAreas:[],weakAreas:[],criticalGapsDiscovered:[],nextSteps:[]},
    {questions:[{id:'q',questionText:'Question'}],evaluations:{},answers:{}});
  assert.ok(lines.includes('Overall 0/100'));
  assert.ok(lines.includes('Unscored'));
});
for(const [language,id] of Object.entries({Python:71,Java:62,C:50,'C++':54})){
  test(language+' runner contract with simulated judge',async()=>{
    for(let p=0;p<3;p++){
      const results=await checkProgram('https://judge.invalid',language,p,'example',async(url,opts)=>{
        const body=JSON.parse(opts.body);
        assert.equal(body.language_id,id);
        assert.equal(body.enable_network,false);
        const nums=body.stdin.trim().split(/\s+/).slice(1).map(Number);
        assert.equal(Number(body.expected_output),[nums.reduce((a,b)=>a+b),nums.filter(n=>n%2===0).length,Math.max(...nums)][p]);
        return Response.json({status:{id:3,description:'Accepted'}});
      });
      assert.equal(results.length,3);
      assert.ok(results.every(r=>r.passed));
    }
  });
}
test('unavailable judge cannot award a passing score',async()=>{
  await assert.rejects(checkProgram('https://judge.invalid','C',0,'sample',async()=>new Response(null,{status:503})));
});
