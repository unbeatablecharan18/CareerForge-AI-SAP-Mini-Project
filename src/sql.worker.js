import initSqlJs from 'sql.js';
import wasmUrl from 'sql.js/dist/sql-wasm.wasm?url';

const fixtures = [
  "(1,'Data',82),(2,'Web',64),(3,'Data',90),(4,'Web',80)",
  "(5,'Cloud',81),(6,'Cloud',40),(7,'Web',81),(8,'Data',20),(9,'Data',75)",
  "(11,'QA',60),(12,'QA',60),(13,'Data',40)"
];
const solutions = [
  'SELECT id FROM attempts WHERE score >= 80 ORDER BY score DESC, id ASC',
  'SELECT team, MAX(score) FROM attempts GROUP BY team ORDER BY team',
  'SELECT id FROM attempts a WHERE score > (SELECT AVG(score) FROM attempts b WHERE b.team=a.team) ORDER BY id'
];

self.onmessage = async ({data:{query,index}}) => {
  try {
    const sql = query.trim().replace(/;$/, '');
    if (!/^select\b/i.test(sql) || sql.includes(';') || sql.length>2000)
      throw Error('Enter a single SELECT statement of up to 2,000 characters.');
    const SQL = await initSqlJs({locateFile:()=>wasmUrl});
    let passed=0, preview;
    for (const rows of fixtures) {
      const db=new SQL.Database();
      try {
        db.run('CREATE TABLE attempts(id INTEGER PRIMARY KEY,team TEXT,score INTEGER)');
        db.run('INSERT INTO attempts VALUES '+rows);
        db.run('PRAGMA query_only=ON');
        const expected=db.exec(solutions[index])[0]?.values ?? [];
        const stmt=db.prepare(sql);
        const actual=[];
        try {
          while (actual.length<=expected.length && stmt.step()) actual.push(stmt.get());
        } finally { stmt.free(); }
        if (!preview) preview=JSON.stringify(actual).slice(0,350);
        if (JSON.stringify(expected)===JSON.stringify(actual)) passed++;
      } finally { db.close(); }
    }
    self.postMessage({passed,preview,total:fixtures.length});
  } catch (error) { self.postMessage({error:error.message}); }
};
