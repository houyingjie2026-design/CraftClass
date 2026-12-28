const id=Object.keys(DB)[0];let pool=[],idx=0;
const tag = (r) => r.s.student + ' · 第 ' + r.s.attempt + ' 次';
const course=DB[id],labs=course.labs, demo=window.CC_DEMO
const key='cc-basic-'+(demo?'demo-':'')+course.version
const trial=window.CC_TRIAL===true||!!demo
function cache(){
 if(trial)return true
 const ok=store(key,pool)
 $('warning').hidden=ok
 return ok
}
function renderComparison(l,a,auto,simulated,preview=false){
 const fields=l.fields
 const multi=fields.length>1
 const manual=fields.filter(f=>!f.reference&&!l.rubric.some(x=>x.field===f.id&&x.grader?.expected!=null))
 const parts=fields.map((f,j)=>{
  const bound=l.rubric.map((x,k)=>({...x,value:auto[k]})).filter(x=>x.field===f.id)
  const guide=bound.find(x=>x.grader?.expected!=null)
  const raw=a.values[f.id]
  const blank=!raw.trim()
  const process=f.kind==='derivation'
  const title=process?'推导过程':['numeric','number'].includes(f.kind)?'计算结果':'答案'
  const possible=bound.reduce((t,x)=>t+x.max,0)
  const correct=guide&&guide.value===guide.max
  const state=preview?'':blank?'未作答':!guide||guide.value==null?'待人工评分':correct?'回答正确':'回答错误'
  const expected=guide?.grader.expected??f.expected
  const ref=f.reference||(expected!=null?[].concat(expected).join(['multiple_choice','ordering'].includes(f.kind)?'、':' 或 ')+(f.unit?' '+f.unit:''):manual.length>1?bound.map(r=>r.detail).join(' ')||'见下方参考解析':l.solution)
  const examples=process?(simulated?'学生推导（模拟）':'学生推导'):simulated?'学生答案（模拟）':'学生答案'
  const label=!blank&&guide&&guide.value!=null&&multi?'自动判分　'+guide.value+' / '+guide.max+' 分':state
  const desc=multi&&j>0?'<div class="request">'+rich(f.label)+'</div>':''
  const optionText=f.options?'<div class="choicesText">'+f.options.map((v,n)=>String.fromCharCode(65+n)+'. '+esc(v)).join('　　 ')+'</div>':''
  return desc+optionText+'<div class="partRow"><div class="partHead">'+(multi?'<strong>第 '+(j+1)+' 问 · '+title+(possible?' · '+possible+' 分':'')+'</strong>':'')+'<span class="resultFlag '+(state==='待人工评分'?'manualFlag ':'')+(blank||!guide||guide.value==null?'pending':correct?'right':'wrong')+'">'+label+'</span></div>'+
   '<div class="compare"><div class="given"><b>'+examples+'</b><div class="submitted '+(blank?'noanswer':'')+(guide?' short':'')+'">'+(preview?'等待导入':blank?'未作答':esc(raw))+'</div></div>'+
   '<div class="reference"><b>'+(process?'参考推导':'参考答案')+'</b><div class="'+(guide?'short':'')+'">'+rich(String(ref))+'</div></div></div>'+
   (process?'<div class="criteria"><b>给分依据</b>　'+bound.map(x=>esc(x.detail)).join('　')+'</div>':'')+'</div>'
 }).join('')
 return '<div class="problem">'+rich(fields[0].label)+'</div>'+parts+
 (manual.length!==1?'<div class="explanation"><b>参考解析</b>　'+rich(l.solution)+'</div>':'')+
 (l.prompt?'<div class="extra">'+rich(l.prompt)+'<b>学生补充作答</b>　'+(preview?'等待导入':esc(a.evidence)||'未作答')+'</div>':'')+
 (a.followup?'<div class="extra"><b>迁移题</b>　'+esc(a.followup)+'</div>':'')+
 (a.revision?'<div class="extra"><b>学生订正</b>　'+esc(a.revision)+'</div>':'')
}

let active=Math.min(labs.length-1,Math.max(0,parseInt(location.hash.slice(2),10)-1||0))
function navigate(i,reset=true){
 active=i
 el('#sheet .stage>section').forEach((s,j)=>s.hidden=j!==i)
 $('before').disabled=i===0
 $('after').disabled=i===labs.length-1
 $('where').textContent='第 '+(i+1)+' / '+labs.length+' 题'
 rail()
 if(reset)scrollTo(0,0)
}
function rail(){
 const r=pool[idx]
 $('questionList').innerHTML=labs.map((l,j)=>{
 const v=r?gradeValue(r.grades[j]):undefined
 const t=!r?maxPoints(l)+'分':v===null?'待评':v+'分'
 return '<button aria-label="第'+(j+1)+'题 '+esc(l.title)+' '+t+'" type="button" data-num="'+j+'" class="'+(j===active?'chosen ':'')+(v===null?'pendingItem':r?'answered':'')+'"><i>'+(j+1)+'</i><span>'+esc(l.title)+'</span><em>'+t+'</em></button>'
 }).join('')
}
function wire(){
 $('questionList').onclick=e=>{const b=e.target.closest('button');if(b)navigate(+b.dataset.num)}
 $('before').onclick=()=>navigate(Math.max(0,active-1))
 $('after').onclick=()=>navigate(Math.min(labs.length-1,active+1))
 $('sheet').addEventListener('invalid',e=>{
  const first=$('sheet').querySelector('input:invalid')
  if(e.target===first)navigate(el('.scorebox input').indexOf(first))
 },true)
 navigate(active,false)
}

let viewingStats=!!demo?.stats, importing=false
function resetLocalView(){
 pool=[];idx=0;active=0;viewingStats=false
 $('open').value=''
 if($('dialog').open)$('dialog').close()
 $('dialog').replaceChildren()
 show()
 $('pick').focus()
}
function clearLocalRecords(edits){
 if(importing)return msg('作业导入中，请完成后再清除。')
 if(edits.size)return msg('请先回到批阅，确定或取消正在修改的分数。')
 const done=pool.filter(r=>r.done).length
 modal('清除本讲批改记录？',`<div class="stack">
   <p><b>${esc(course.title)}</b> · 本机共 ${pool.length} 份作业，已保存 ${done} 份，待批 ${pool.length-done} 份。</p>
   <p>会清除当前浏览器中本讲这一版本的学生作答、分数、评语和批阅进度。其他课程、学生端草稿和下载的文件会保留。</p>
   <p class="notice warn">清除后只能用教师备份恢复。请先核对备份，关闭本讲其他批改窗口。</p>
   <div class="between"><button id="keepData">取消</button><button id="backupFirst">下载教师备份</button><button id="eraseData" class="danger">确认清除本讲</button></div>
   <small id="eraseStatus" role="status"></small>
 </div>`)
 $('keepData').onclick=()=>$('dialog').close()
 $('backupFirst').onclick=()=>{
   $('backup').click()
   $('eraseStatus').textContent='已发起下载，请先确认备份保存成功。'
 }
 $('eraseData').onclick=()=>{
   try{
     localStorage.removeItem(key)
     if(localStorage.getItem(key)!==null)throw Error()
   }catch{
     $('eraseStatus').textContent='浏览器未能清除记录。请备份后检查浏览器的本地存储权限。'
     return
   }
   resetLocalView()
   msg('本讲的本机批改记录已清除。下载的文件已保留。')
 }
 $('keepData').focus()
}
if(!trial)window.addEventListener('storage',e=>{
 if(e.key===key&&e.newValue===null&&!importing){
   resetLocalView()
   msg('另一窗口已清除本讲的本机批改记录。')
 }
})
function show(){
 const r=pool[idx]
 $('app').innerHTML=`<main class="basic">
 <header><div><small>${esc(course.course)}　${trial?'试批演示 · 刷新重置':'教师批改'}</small><h1>${esc(course.title)}</h1></div>
 <nav class="viewNav" aria-label="教师视图">
   <button id="reviewTab" aria-controls="reviewView"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4H5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h13a2 2 0 0 0 2-2v-7M17 3l4 4-10 10-5 1 1-5Z"/></svg>批阅</button>
   <button id="statsTab" aria-controls="statsView"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h17M6 16v-5m6 5V4m6 12V8"/></svg>成绩统计</button>
 </nav>
 ${demo?'':'<button id="pick" class="primary">导入作业</button>'}</header>
<div id="warning" role="alert" hidden>浏览器无法保存，请在离开前点“备份批改”。</div>
 <div id="reviewView">
 ${r?`<div class="tools"><select aria-label="选择学生" id="who">${pool.map((x,i)=>`<option value="${i}" ${idx===i?'selected':''}>${esc(tag(x))}　${x.done?'已保存':'待评分'}</option>`).join('')}</select><button id="export">导出成绩</button>${demo?'':'<button id="backup" title="含作答、已保存成绩及待评进度，仅供教师保存">备份批改</button>'}</div>
 ${course.intro?'<details><summary>作业说明</summary>'+rich(course.intro)+'</details>':''}
 ${trial?'<p class="sampleNote">本页为模拟作业。蓝色栏展示模拟提交原文，绿色栏展示教师参考。</p>':r.s.context?'<p>学生备注　'+esc(r.s.context)+'</p>':''}
 <form id="sheet"><div class="workspace"><aside class="rail"><div class="railTitle">题目导航</div><nav id="questionList"></nav></aside><div class="stage">
 ${labs.map((l,i)=>{
 const a=r.s.labs[i],g=r.grades[i],v=gradeValue(g),auto=createGrade(l,a),partial=auto.some(n=>n===null)&&auto.some(n=>n!==null)
 return `<section id="q${i+1}">
 <div class="qtitle"><h2>第 ${i+1} 题　${esc(l.title)}</h2><span class="credit">${maxPoints(l)} 分</span></div>
 ${renderComparison(l,a,auto,!!demo||!!r.s.demo)}
 <div class="scorebox">
 ${partial&&l.fields.length>1?'<div class="scoreTip">填写各问的合计分。</div>':''}
 <div class="scorehead"><span>整题得分</span><button type="button" class="edit" hidden>修改</button><button type="button" class="cancel" hidden>取消</button></div>
 <div class="scoreline"><button type="button" class="minus" aria-label="第${i+1}题减0.5分">−</button>
 <input type="number" inputmode="decimal" aria-label="第${i+1}题得分" required step="0.5" min="0" max="${maxPoints(l)}" value="${v??''}" placeholder="待评">
 <button type="button" class="plus" aria-label="第${i+1}题加0.5分">+</button> / ${maxPoints(l)} 分</div></div>
 </section>`
 }).join('')}
<div class="pager"><button type="button" id="before">← 上一题</button><span id="where"></span><button type="button" id="after">下一题 →</button></div></div></div><details class="note"><summary>整份评语（选填）</summary><textarea id="note" rows="2" maxlength="2500">${esc(r.note||'')}</textarea></details>
 <div class="actions"><strong id="total" aria-live="polite"></strong><button type="button" id="feedback">下载反馈</button><button class="primary" id="confirm">保存成绩</button></div>
 </form>`:'<div class="pre">尚未导入作业。先浏览参考答案，导入 JSON 后即可评分。</div><div id="sheet"><div class="workspace"><aside class="rail"><div class="railTitle">题目导航</div><nav id="questionList"></nav></aside><div class="stage">'+labs.map((l,i)=>'<section id="q'+(i+1)+'"><h2>第 '+(i+1)+' 题　'+esc(l.title)+'</h2>'+renderComparison(l,{values:Object.fromEntries(l.fields.map(f=>[f.id,""]))},l.rubric.map(()=>null),false,true)+'</section>').join('')+'<div class="pager"><button type="button" id="before">← 上一题</button><span id="where"></span><button type="button" id="after">下一题 →</button></div></div></div></div>'}
 </div><div id="statsView" hidden></div>
 ${r&&!trial?'<div class="localTools noprint"><small>共用电脑上，请在离开前备份并清除记录。</small><button id="clearLocal" class="bare" type="button" aria-haspopup="dialog">清除本讲批改记录</button></div>':''}
 </main>`
 const edits=new Set()
 if($('clearLocal'))$('clearLocal').onclick=()=>clearLocalRecords(edits)
 function switchView(stats){
   viewingStats=stats
   $('reviewTab').setAttribute('aria-pressed',String(!stats))
   $('statsTab').setAttribute('aria-pressed',String(stats))
   $('reviewView').hidden=stats
   $('statsView').hidden=!stats
   if(stats)paintStats(index=>{
     if(index===idx){
       switchView(false)
       const todo=pool[index].grades.findIndex(g=>gradeValue(g)===null)
       if(todo>=0&&!edits.size)navigate(todo)
       return
     }
     if(edits.size&&!confirm('还有修改未确定。放弃本题修改并切换学生吗？'))return
     idx=index
     const first=pool[idx].grades.findIndex(g=>gradeValue(g)===null)
     active=Math.max(first,0)
     viewingStats=false
     show()
     scrollTo(0,0)
   })
   scrollTo(0,0)
 }
 $('reviewTab').onclick=()=>switchView(false)
 $('statsTab').onclick=()=>{if(!viewingStats)switchView(true)}
 wire()
 switchView(viewingStats)
 if(!r){if(!demo)$('pick').onclick=()=>$('open').click();return}
 if(!demo)$('pick').onclick=()=>{
   if(edits.size){switchView(false);return msg('请先确定或取消正在修改的分数')}
   $('open').click()
 }
 $('who').onchange=e=>{
   if(edits.size&&!confirm('还有修改未确定。放弃本题修改并切换学生吗？')){e.target.value=idx;return}
   idx=+e.target.value;show();scrollTo(0,0)
 }
 function status(){
 rail();const n=pending(r)
 el('#sheet .stage>section').forEach((section,i)=>{
   const complete=gradeValue(r.grades[i])!=null
   el('.manualFlag',section).forEach(f=>{
     f.textContent=complete?(r.done?'整题已保存':'整题已填分'):'待人工评分'
     f.classList.toggle('pending',!complete)
     f.classList.toggle('muted',complete)
   })
 })
 $('total').textContent=n?'还有 '+n+' 题待评分':(r.done?'已保存 · ':'')+'总分 '+scored(r.grades)+' / 100'
 $('feedback').hidden=!r.done
 $('who').options[idx].text=tag(r)+(r.done?'　已保存':'　待评分')
 }
 function change(){r.done=false;cache();status()}
 el('.scorebox').forEach((box,i)=>{
 const g=r.grades[i],a=createGrade(labs[i],r.s.labs[i]),automatic=!a.includes(null),original=sumPoints({points:a})
 const q=s=>box.querySelector(s),x=q('input'),edit=q('.edit'),cancel=q('.cancel'),minus=q('.minus'),plus=q('.plus')
 if(automatic&&gradeValue(g)==null){g.points=a;x.value=original}
 function sync(){
 const locked=automatic&&!edits.has(i)
 x.disabled=locked
 minus.hidden=plus.hidden=locked
 minus.disabled=x.value===''||+x.value<=0
 plus.disabled=+x.value>=+x.max
 edit.hidden=!automatic
 edit.textContent=locked?'修改':'确定'
 cancel.hidden=!automatic||locked
 q('span').textContent=automatic?(locked?(gradeValue(g)===original?'自动判分 · 已锁定':'已修改 · 原判 '+original):'原判 '+original+' 分'):'整题得分'
 }
 function commit(){
 if(x.validity.valid)g.score=+x.value
 else{delete g.score;g.points.fill(null)}
 change()
 }
 x.oninput=()=>{if(!automatic)commit();sync()}
 for(const [btn,step] of [[minus,-1],[plus,1]])btn.onclick=()=>{
 if(x.disabled)return
 if(step>0)x.stepUp();else x.stepDown()
 x.oninput()
 }
 edit.onclick=()=>{
 if(!edits.has(i)){edits.add(i);sync();x.focus();x.select();return}
 if(+x.value===gradeValue(g)&&x.value!==''){cancel.click();return}
 if(!x.reportValidity())return
 if(+x.value!==gradeValue(g))commit()
 edits.delete(i);sync()
 }
 cancel.onclick=()=>{x.value=gradeValue(g);edits.delete(i);sync()}
 x.onkeydown=e=>{if(automatic&&e.key==='Escape')cancel.click();if(automatic&&e.key==='Enter'){e.preventDefault();edit.click()}}
 sync()
 })
 $('note').oninput=e=>{r.note=e.target.value;change()}
 $('sheet').onsubmit=e=>{
 e.preventDefault()
 for(const i of [...edits])el('.edit')[i].click()
 checkGrades(r.s,r.grades,true)
 r.done=true
 const ok=cache();status()
 msg(trial?'模拟评分完成':ok?'成绩已保存':'本机未保存，请先下载教师备份')
 }
 $('feedback').onclick=()=>edits.size?msg('请先确定或取消正在修改的分数'):save((trial?'模拟-':'')+r.s.student+'-反馈.json',{schema:'cc-feedback/2',submission:r.s,total:scored(r.grades),note:r.note||'',grades:r.grades.map((g,i)=>({...g,comment:'',remedy:labs[i].remedy,retest:labs[i].retest}))})
 if(!demo)$('backup').onclick=()=>{
   if(edits.size)return msg('请先确定或取消正在修改的分数')
   save((trial?'模拟-':'')+id+'-教师备份.json',{schema:'cc-work/2',version:course.version,pool})
   msg('备份含学生作答与评语，仅供教师保管。在同版批改页点“导入作业”可恢复。')
 }
 $('export').onclick=()=>{
 if(edits.size)return msg('请先确定或取消正在修改的分数')
 const done=pool.filter(x=>x.done)
 if(!done.length)return msg('请先保存一份成绩')
 csv((trial?'模拟':'')+'成绩.csv',[['代号','提交次数',...labs.map((_,i)=>'第'+(i+1)+'题'),'百分制','整份评语'],...done.map(x=>[x.s.student,x.s.attempt,...x.grades.map(gradeValue),scored(x.grades),x.note||''])])
 }
 status()
}
$('open').onchange=async e=>{
 if(demo||importing)return
 importing=true
 const before=pool.length,errors=[]
 for(const file of Array.from(e.target.files)){
 try{
 const s=JSON.parse(await readFile(file,30000000))
 if(s.schema==='cc-work/2'){
   assert(s.version===course.version&&Array.isArray(s.pool)&&s.pool.length,'备份与本版课程不符或没有记录')
   if(!confirm(file.name+' 是批改记录，可能包含已确认成绩。仅恢复教师自己保存或核对过的文件。已有记录不会被覆盖，继续导入吗？'))continue
 }
 const incoming=s.schema==='cc-work/2'?s.pool:[create(s)]
 for(const r of incoming){
 try{
 validateRow(r)
 assert(!!r.s.demo===trial,trial?'演示页只接受模拟作业':'模拟作业请在模拟页体验')
 assert(!pool.some(x=>x.s.uid===r.s.uid||(x.s.student===r.s.student&&x.s.attempt===r.s.attempt)),'重复提交，已保留原记录')
 pool.push(r)
 }catch(err){errors.push(file.name+'　'+err.message)}
 }
 }catch(err){errors.push(file.name+'　'+(err instanceof SyntaxError?'文件格式错误，请重新导出 JSON':err.message))}
 }
 importing=false
 e.target.value=''
 if(pool.length>before)idx=before
 show();cache()
 msg('已导入 '+(pool.length-before)+' 份'+(errors.length?'。'+errors.join('；'):''))
}
try{pool=(demo?demo.pool:trial?[]:read(key,[])).map(validateRow).filter(r=>!!r.s.demo===trial)}catch(err){msg(err.message)}
show()

