'use strict';
const $ = (id) => document.getElementById(id),
  el = (q, node = document) => Array.from(node.querySelectorAll(q));
const esc = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch])
  );
const clone = (x) => JSON.parse(JSON.stringify(x)),
  time = () => new Date().toISOString(),
  uid = () =>
    Array.from(crypto.getRandomValues(new Uint8Array(10)), (i) => i.toString(16).padStart(2, '0')).join('');
const assert = (c, m) => {
    if (!c) throw Error(m);
  },
  str = (s, max = 10000) => typeof s === 'string' && s.length <= max,
  own = (x, k) => Object.prototype.hasOwnProperty.call(x, k);
let timer;
function msg(s) {
  $('toast').textContent = s;
  $('toast').hidden = false;
  clearTimeout(timer);
  timer = setTimeout(() => ($('toast').hidden = true), 5000);
}
function modal(title, body) {
  $('dialog').innerHTML =
    `<div class="between"><h2>${esc(
      title
    )}</h2><button onclick="$('dialog').close()">关闭</button></div><div class="rule"></div>` + body;
  $('dialog').showModal();
}
function save(name, data, type = 'application/json') {
  const a = document.createElement('a'),
    url = URL.createObjectURL(
      new Blob([type === 'application/json' ? JSON.stringify(data, null, 2) : data], { type })
    );
  a.download = name;
  a.href = url;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
function store(k, v) {
  try {
    localStorage.setItem(k, JSON.stringify(v));
    return true;
  } catch {
    return false;
  }
}
function read(k, f) {
  try {
    return JSON.parse(localStorage.getItem(k)) ?? f;
  } catch {
    return f;
  }
}
const validName = (s) => str(s, 32) && /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,31}$/.test(s);
function csvCell(v) {
  v = String(v ?? '');
  return '"' + (/^[\s]*[=+@-]/.test(v) ? "'" : '') + v.replaceAll('"', '""') + '"';
}
function csv(name, rows) {
  save(name, '\uFEFF' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n'), 'text/csv;charset=utf-8');
}
async function readFile(f, max = 1000000) {
  assert(f && f.size <= max, '文件过大或未选择文件');
  return (await f.text()).replace(/^\uFEFF/, '');
}

const maxPoints = (task) => task.rubric.reduce((sum, rule) => sum + rule.max, 0);
const sumPoints = (g) => g.score ?? Math.round(g.points.reduce((a, b) => a + b, 0) * 10) / 10;
const linkPage = (id, task) => '课堂.html#p' + (DB[id].links?.[DB[id].labs.indexOf(task)]||1);
function validate(s) {
  assert(
    s?.schema === 'cc-submission/2' && str(s.lesson, 40) && own(DB, s.lesson),
    '请导入本讲通用版作业 JSON'
  );
  const c = DB[s.lesson];
  assert(s.version === c.version, '这份作业属于其他课程或版本，请用发布时的配套页面');
  assert(
    validName(s.student) &&
      validName(s.uid) &&
      Number.isSafeInteger(s.attempt) &&
      s.attempt >= 1 &&
      s.attempt <= 999,
    '代号、作业标识或次数无效'
  );
  assert(s.attempt === 1 ? s.parent == null : validName(s.parent), '上一轮标识无效');
  assert(str(s.context, 3000), '补充说明过长');
  assert(Array.isArray(s.labs) && s.labs.length === c.labs.length, '任务数量不符');
  for (const [i, l] of c.labs.entries()) {
    const a = s.labs[i];
    assert(
      a?.id === l.id &&
        a.values &&
        typeof a.values === 'object' &&
        !Array.isArray(a.values) &&
        Object.keys(a.values).length === l.fields.length &&
        str(a.evidence) &&
        str(a.revision),
      '任务顺序、作答或订正格式不符'
    );
    for (const f of l.fields)
      assert(own(a.values, f.id) && str(a.values[f.id], 10000), '缺少作答或内容过长 ' + l.id + ' ' + f.id);
  }
  return s;
}
function empty(id) {
  const labs = DB[id].labs.map((l) => ({
    id: l.id,
    values: Object.fromEntries(l.fields.map((f) => [f.id, ''])),
    evidence: '',
    revision: '',
  }));
  return {
    schema: 'cc-submission/2',
    version: DB[id].version,
    lesson: id,
    student: '',
    attempt: 1,
    uid: uid(),
    context: '',
    labs,
  };
}
function scored(gs) {
  if (!gs.length || gs.some((g) => g.score == null && g.points.includes(null))) return null;
  const total = gs.reduce((n, g) => n + sumPoints(g), 0);
  const max = Object.values(DB)[0].labs.reduce((n, l) => n + maxPoints(l), 0);
  return Math.round((total * 1000) / max) / 10;
}
function checkGrades(s, gs, done) {
  assert(Array.isArray(gs) && gs.length === s.labs.length, '评分记录不完整');
  for (const [i, g] of gs.entries()) {
    const l = DB[s.lesson].labs[i];
    assert(
      g?.id === l.id &&
        str(g.comment??"", 2500) &&
        Array.isArray(g.points) &&
        g.points.length === l.rubric.length,
      '评分记录格式错误'
    );
    assert(
      g.points.every(
        (n, j) =>
          n === null || (Number.isFinite(n) && n >= 0 && n <= l.rubric[j].max && Number.isInteger(n * 10))
      ),
      '分值越界或超过一位小数'
    );
    if(g.score!=null)assert(Number.isFinite(g.score)&&g.score>=0&&g.score<=maxPoints(l)&&Number.isInteger(g.score*10),'整题得分无效')
    if (done) assert(g.score!=null || !g.points.includes(null), '请填写 ' + g.id + ' 的得分');
  }
}
function checkFeedback(o) {
  assert(o?.schema === 'cc-feedback/2', '请选择教师反馈单');
  validate(o.submission);assert(str(o.note??"",2500),"评语过长");
  checkGrades(o.submission, o.grades, true);
  assert(
    o.grades.every((g) => str(g.retest, 1500) && g.retest.trim() && str(g.remedy, 1500)),
    '反馈缺少迁移任务'
  );
  assert(o.total === scored(o.grades), '反馈合计不符');
  return o;
}

// Shared, offline question renderer. Only text and the small markup subset below are interpreted.
const icon=(d,size=18)=>`<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`
const glyph={
 book:'M3 4q5-1 9 2 4-3 9-2v15q-5-1-9 2-4-3-9-2zM12 6v15',
 down:'M6 9l6 6 6-6', next:'m9 6 6 6-6 6', flag:'M5 21V4q4-3 8 0 3 2 7 0v10q-4 2-7 0-4-3-8 0',
 check:'M4 12l5 5L20 6', save:'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',
 upload:'M12 16V3m-5 5 5-5 5 5M4 16v4h16v-4', grid:'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z'
}
const brand=`<b class="brand">${icon(glyph.book,23)}课匠</b>`
const drop=(name,body)=>`<details class="drop"><summary>${name} ${icon(glyph.down,15)}</summary><div class="menu">${body}</div></details>`
if(typeof document!=="undefined")document.addEventListener('click',e=>el('.drop[open]').forEach(d=>{if(!d.contains(e.target)||e.target.closest('button,a'))d.open=false}))
if(typeof document!=="undefined")document.addEventListener('keydown',e=>{if(e.key==='Escape')el('.drop').forEach(d=>d.open=false)})
function mathText(src){
 const tokens=src.match(/\\[a-zA-Z]+|[0-9]+(?:\.\d+)?|[^\s]/gu)||[]
 if(tokens.length>250)return esc(src)
 let i=0
 const symbols={sum:'∑',pi:'π',mu:'μ',alpha:'α',beta:'β',sigma:'σ',Delta:'Δ',theta:'θ',times:'×',div:'÷',cdot:'·',le:'≤',ge:'≥',leq:'≤',geq:'≥',neq:'≠',infty:'∞',pm:'±',int:'∫',approx:'≈',to:'→',in:'∈',lambda:'λ',partial:'∂',rho:'ρ'}
 function atom(){
   let t=tokens[i++]
   if(!t||t==='}')throw Error()
   if(t==='{'){let x=seq();if(tokens[i++]!=='}')throw Error();return '<mrow>'+x+'</mrow>'}
   if(t==='\\frac'||t==='\\dfrac')return '<mfrac>'+atom()+atom()+'</mfrac>'
   if(t==='\\lim')return '<mi mathvariant="normal">lim</mi>'
   if(t==='\\sqrt')return '<msqrt>'+atom()+'</msqrt>'
   if(t==='\\bar'||t==='\\overline')return '<mover>'+atom()+'<mo>¯</mo></mover>'
   if(t.startsWith('\\')){const k=t.slice(1);if(!own(symbols,k))throw Error();t=symbols[k]}
   const tag=/^\d/.test(t)?'mn':/\p{L}/u.test(t)?'mi':'mo'
   return '<'+tag+'>'+esc(t)+'</'+tag+'>'
 }
 function seq(){
   let result=''
   while(i<tokens.length&&tokens[i]!=='}'){
     const base=atom();let sup='',sub=''
     while(tokens[i]==='^'||tokens[i]==='_'){if(tokens[i++]==='^')sup=atom();else sub=atom()}
     const tag=sup&&sub?'msubsup':sup?'msup':sub?(base.endsWith('>lim</mi>')?'munder':'msub'):''
     result+=tag?'<'+tag+'>'+base+sub+sup+'</'+tag+'>':base
   }
   return result
 }
 try{const m=seq();if(i!==tokens.length)throw Error();return '<math aria-label="'+esc(src)+'">'+m+'</math>'}catch{return esc(src)}
}
function inlineText(s){
 return String(s).split(/(\$[^$\n]+\$|!\[[^\]\n]*\]\(data:image\/(?:png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+\))/g).map((v,i)=>{
  if(!(i%2))return esc(v)
  if(v[0]==='$')return mathText(v.slice(1,-1))
  const k=v.indexOf('](')
  return '<img loading="lazy" alt="'+esc(v.slice(2,k))+'" src="'+esc(v.slice(k+2,-1))+'">'
 }).join('')
}
function rich(s){
 let table=false,out=''
 for(const line of String(s||'').split('\n')){
   if(/^\|.+\|$/.test(line.trim())){
     if(/^[\s|:-]+$/.test(line))continue
     const tag=table?'td':'th'
     if(!table)out+='<div class="scroll"><table>'
     table=true
     out+='<tr>'+line.trim().slice(1,-1).split('|').map(x=>'<'+tag+'>'+inlineText(x.trim())+'</'+tag+'>').join('')+'</tr>'
   }else{
     if(table)out+='</table></div>'
     table=false
     out+=line.startsWith('材料｜')?'<blockquote>'+inlineText(line.slice(3))+'</blockquote>':'<div>'+inlineText(line)+'</div>'
   }
 }
 return out+(table?'</table></div>':'')
}
const countOf=(a,b)=>a+' / '+b
const percent=(a,b)=>b?Math.round(a/b*1000)/10+'%':'—'
const bar=(a,b)=>'<div class="bar"><i style="width:'+(b?100*a/b:0)+'%"></i></div>'
const totalMax=c=>c.labs.reduce((n,l)=>n+maxPoints(l),0)
function fitArea(t){
 if(t.tagName==='TEXTAREA'&&t.offsetWidth){t.style.height='auto';t.style.height=Math.max(86,t.scrollHeight+4)+'px'}
}
