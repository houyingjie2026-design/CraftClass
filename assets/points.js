function points(g,raw,max){
 if(!g||['manual','llm_rubric'].includes(g.type)||!raw.trim())return null
 const norm=x=>String(x).normalize('NFKC').trim(),v=norm(raw),e=norm(g.expected),mark=x=>x?max:0
 if(g.type==='numeric'){
 let a=v.replace(/^−/,'-'),u=norm(g.unit||'')
 if(u&&a.endsWith(u))a=a.slice(0,-u.length).trim()
 else if(g.requireUnit)return null
 if(g.allowFraction!==false){
 const m=a.match(/^([+-]?\d{1,12})\s*[/⁄]\s*([+-]?\d{1,12})$/u)
 if(m){if(+m[2]===0)return null;a=String(+m[1]/+m[2])}
 }
 if(!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(a)||!Number.isFinite(+a))return null
 const bound=Math.max(g.tolerance||0,Math.abs(+e)*(g.relative||0))
 return mark(Math.abs(+a- +e)<=bound+(bound?Number.EPSILON*Math.max(Math.abs(+e),Math.abs(+a))*2:0))
 }
 if(g.type==='multiple_choice'||g.type==='ordering'){
   const z=raw.split(/[,，]/).map(x=>x.trim()), key=g.expected.slice()
   if(g.type==='multiple_choice'){z.sort();key.sort()}
   return mark(JSON.stringify(z)===JSON.stringify(key))
 }
 const keys=[].concat(g.expected)
 if(g.type==='normalized_text'){
   const text=x=>norm(x).replace(/\s+/g,' ').toLowerCase()
   return mark(keys.some(x=>text(x)===text(raw)))
 }
 if(g.type==='symbolic')return [g.expected,...(g.accept||[])].some(x=>x.trim()===raw.trim())?max:null
 return mark(keys.some(x=>x.trim()===raw.trim()))
}

// Shared by the teacher page and the offline batch grader.
function verify(f, value) {
  const v = value.trim();
  if (!v) return ['未填写', false];
  if (f.kind === 'exact') return f.expected.includes(v) ? ['匹配', true] : ['复核等价答案', false];
  if (f.kind === 'number') {
    const numeric = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(v);
    if (!numeric || !Number.isFinite(+v) || (f.min != null && +v < f.min) || (f.max != null && +v > f.max))
      return ['复核单位或范围', false];
  }
  return [f.kind === 'artifact' ? '请核对原件或现场表现' : '待人工评阅', true];
}
function check(l, a) {
  const tests=l.fields.map(f=>{
    const rules=l.rubric.filter(r=>r.field===f.id&&r.grader&&!['manual','llm_rubric'].includes(r.grader.type))
    if(!rules.length)return verify(f,a.values[f.id])
    let scores=rules.map(r=>points(r.grader,a.values[f.id],r.max))
    let ref=rules.map(r=>[].concat(r.grader.expected).join('、')).join(' / ')
    if(scores.includes(null))return [a.values[f.id].trim()?'无法可靠判定，待复核':'未作答，待复核',false]
    let ok=scores.every((v,i)=>v===rules[i].max)
    return [(ok?'正确':'错误')+' · 参考答案 '+ref,ok]
  });
  const hits = tests.filter((x) => x[1]).length;
  const rule = l.rubric.find((x) => x.auto);
  const auto = rule && l.fields.every(f=>a.values[f.id].trim()) ? Math.round((10 * rule.max * hits) / tests.length) / 10 : null;
  return { tests, hits, auto, rule, issue: tests.findIndex((x) => !x[1]) };
}
function create(s) {
  validate(s);
  const grades = DB[s.lesson].labs.map((l, i) => ({
    id: l.id,
    points: createGrade(l,s.labs[i]),
    comment: '',
  }));
  return {s,grades,done:false,note:''}
}
function createGrade(l,a){
 return l.rubric.map(x=>x.auto?check(l,a).auto:points(x.grader,a.values[x.field]||'',x.max))
}
const gradeValue=g=>g.score??(g.points.includes(null)?null:sumPoints(g))
const pending=r=>r.grades.filter(g=>gradeValue(g)===null).length
function validateRow(r){
 validate(r.s)
 assert(typeof r.done==='boolean'&&str(r.note??'',2500),'记录格式有误')
 checkGrades(r.s,r.grades,r.done)
 return r
}
