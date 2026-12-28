const id=Object.keys(DB)[0],course=DB[id],labs=course.labs
const trial=window.CC_TRIAL===true
let index=Math.min(labs.length-1,Math.max(0,parseInt(location.hash.slice(2),10)-1||0)),s=empty(id),fb=null,stored=null
const key=()=>'cc-work-v2-'+course.version
function complete(a,i){
 return (!labs[i].prompt||!!a.evidence.trim())&&labs[i].fields.every(f=>{
   const v=a.values[f.id].trim()
   if(f.kind!=='ordering')return !!v
   const items=v.split(/[,，]/).map(x=>x.trim())
   return items.length===f.options.length&&new Set(items).size===items.length&&items.every(x=>f.options.includes(x))
 })&&(s.attempt===1||!!a.revision.trim())
}
const missing=()=>labs.map((_,i)=>i).filter(i=>!complete(s.labs[i],i))
function info(){
 if(trial){$('saved').textContent='模拟 · 刷新重置';return}
 $('saved').textContent=stored===null?'自动保存':stored?'已存本机':'请及时下载'
 $('saved').className=stored===false?'warm':'ok'
}
function persist(){
 if(trial)return
 stored=store(key(),{s,fb})
 info()
}
function identity(){
 return `<label class="identity">学生代号<input id="student" maxlength="32" placeholder="如 S01" value="${esc(s.student)}" ${s.attempt>1?'readonly':''}></label>`
}
function tableBody(v){
 const data=v.split('\n').map(r=>r.split('\t'))
 const cols=Math.max(3,...data.map(row=>row.length))
 return data.map((row,r)=>'<tr>'+Array.from({length:cols},(_,j)=>`<td><input aria-label="第${r+1}行第${j+1}列" value="${esc(row[j]||'')}"></td>`).join('')+'</tr>').join('')
}
function answerField(f,i,j,v){
 const a=`data-f="${j}" data-q="${i}"`
 const name='pick'+i+'_'+j, kind=f.kind,unit=f.unit?'<span class="unit">'+esc(f.unit)+'</span>':''
 const l=labs[i],multi=l.fields.length>1
 const bound=l.rubric.filter(r=>r.field===f.id)
 const score=multi?bound.reduce((n,r)=>n+r.max,0):maxPoints(l)
 const role=kind==='derivation'?'推导过程':kind==='ordering'?'排序':f.options?'选择答案':multi&&['numeric','number'].includes(kind)?'计算结果':'我的答案'
 const heading='<div class="fieldName"><b>'+(multi?'第 '+(j+1)+' 问 · ':'')+role+'</b><small>'+(score?score+' 分':'')+'</small></div>'
 const label=`<div class="stem" id="${name}">${rich(f.label)}</div>${heading}`
 const attr=`${a} aria-labelledby="${name}" maxlength="10000"`
 if(f.options&&kind!=='ordering'){
  return label+`<div class="choices ${kind==='true_false'?'binary':''}" role="group" aria-labelledby="${name}">`+f.options.map((o,n)=>`<label class="opt"><input type="${kind==='multiple_choice'?'checkbox':'radio'}" name="${name}" ${a} value="${esc(o)}" ${v.split(',').includes(o)?'checked':''}>${kind==='true_false'?'':'<span class="letter">'+(n<26?String.fromCharCode(65+n):n+1)+'</span>'}<span>${inlineText(o)}</span></label>`).join('')+'</div>'
 }
 if(kind==='fill_blank'){
  const text=f.label.split(/_{2,}/)
  return heading+`<label class="stem blank">${inlineText(text[0])} <input ${a} maxlength="10000" placeholder="在此填空" value="${esc(v)}">${unit} ${inlineText(text.slice(1).join('____'))}</label>`
 }
 if(kind==='experiment'){
  const tab=v.includes('\t')&&v.split('\n').length<=60&&v.split('\n').every(r=>r.split('\t').length<=12)||!v
  return label+`<div class="labdata" ${a}><div class="actions"><button data-table="switch" class="link">${tab?'切换为文本':'切换为表格'}</button><button data-table="row" ${tab?'':'hidden'}>加一行</button><button data-table="col" ${tab?'':'hidden'}>加一列</button></div><div class="scroll" ${tab?'':'hidden'}><table><tbody>${tab?tableBody(v||'\n'):''}</tbody></table></div><textarea maxlength="10000" aria-label="实验记录" rows="4" ${tab?'hidden':''}>${esc(v)}</textarea></div>`
 }
 if(kind==='ordering')return label+`<div class="actions order" ${a}>${f.options.map(o=>`<button data-option="${esc(o)}">${esc(o)}</button>`).join('')}<button class="link" data-back>撤销一步</button></div><input class="ordered" ${attr} value="${esc(v)}" placeholder="依次点击选项，或用逗号分隔">`
 const tips={artifact:'填写作品名、页码或展示记录，原件另交',code:'输入代码',derivation:'请写出推导过程',essay:'在此撰写正文'}
 if(['text','artifact','code','derivation','essay','short_answer'].includes(kind))
  return label+`<textarea class="${kind==='code'?'code':''}" rows="${kind==='code'||kind==='essay'?6:3}" spellcheck="false" ${attr} placeholder="${tips[kind]||'写下你的回答'}">${esc(v)}</textarea>`+unit
 return label+`<div class="numeric"><input ${attr} value="${esc(v)}" placeholder="${['number','numeric'].includes(kind)?'输入数值或分数':'填写答案'}">${unit}</div>`
}
function question(l,i){
 const a=s.labs[i],g=fb?.grades[i],multi=l.fields.length>1
 const fieldBits=l.fields.map((f,j)=>'<div class="field">'+answerField(f,i,j,a.values[f.id])+'</div>').join('')
 return `<article id="q${i}" data-index="${i}" ${i===index?'':'hidden'}>
 <div class="between qhead"><h2>第 ${i+1} 题　${esc(l.title)}</h2><span class="credit">${maxPoints(l)} 分</span></div>
 ${g?'<div class="notice"><b>上次得分　'+sumPoints(g)+' / '+maxPoints(l)+'</b>'+rich(g.remedy)+'</div>':''}
 ${fieldBits}
 ${l.prompt?`<label>${rich(l.prompt)}<textarea data-extra="evidence" placeholder="补充思路与依据">${esc(a.evidence)}</textarea></label>`:''}
 ${s.attempt>1?`<label><strong>订正与迁移</strong>${rich(g?.retest||a.followup||'请说明修改理由。')}<textarea data-extra="revision" placeholder="写下订正理由和迁移题答案">${esc(a.revision)}</textarea></label>`:''}
 <details class="rubric"><summary>评分要求与课堂回看</summary>${l.rubric.map(r=>'<p><b>'+esc(r.label)+'　'+r.max+' 分</b>　'+esc(r.detail)+'</p>').join('')}<a href="${linkPage(id,l)}" target="_blank">回看对应课堂 ↗</a></details></article>`
}
function status(){
 const n=labs.length-missing().length
 $('progress').innerHTML='已答 <b>'+n+' / '+labs.length+'</b>'+bar(n,labs.length)
 $('navgrid').innerHTML=labs.map((l,i)=>{
  const done=complete(s.labs[i],i)
  return '<button aria-label="第'+(i+1)+'题 '+esc(l.title)+(done?' 已完成':' 未完成')+'" data-jump="'+i+'" class="'+(done?'answered ':'')+(i===index?'chosen':'')+'"><i>'+(i+1)+'</i><span>'+esc(l.title)+'</span><em>'+(done?'✓':maxPoints(l)+'分')+'</em></button>'
 }).join('')
}
function jump(i){
 index=i
 el('article').forEach((a,j)=>a.hidden=i!==j)
 $('prev').disabled=!i
 $('next').textContent=i===labs.length-1?'检查并下载':'下一题 →'
 $('pos').textContent='第 '+(i+1)+' / '+labs.length+' 题'
 status()
 el('article:not([hidden]) textarea').forEach(fitArea)
 scrollTo(0,0)
}

function draw(){
 const mins=labs.reduce((t,l)=>t+(l.minutes||0),0)
 $('app').innerHTML=`<header class="topline"><div class="wrap">${brand}<span class="course">${trial?'模拟作业':'学生作业'}　/　${esc(course.course)}</span><small id="saved" aria-live="polite"></small>${drop('更多',`<button id="in">导入作业或反馈</button><button id="extra">补充信息与历史</button><a href="课堂.html" target="_blank">回看课堂 ↗</a><button id="clear" class="danger">清空本讲草稿</button>`)}</div></header>
 <main class="wrap paper"><section class="intro"><h1>${esc(course.title)}</h1>
 <div class="meta">${labs.length} 道题　·　${totalMax(course)} 分${labs.every(l=>l.minutes)?"　·　建议 "+mins+" 分钟":""}　·　第 ${s.attempt} 次作答</div>
 <details><summary>答题与提交说明</summary><div class="lead">${rich(course.intro)}</div></details>
 ${fb?'<p class="notice">上次成绩 '+fb.total+' 分。'+esc(fb.note||'')+'</p>':''}</section>
 <div class="workspace"><aside class="rail"><div class="railTitle">答题卡</div><div id="progress"></div><nav id="navgrid"></nav><button id="finish" class="primary">检查并下载</button></aside>
 <div class="stage">${labs.map(question).join('')}<div class="pager"><button id="prev">← 上一题</button><span id="pos"></span><button id="next" class="primary">下一题 →</button></div></div></div></main>`
 $('prev').onclick=()=>jump(Math.max(index-1,0))
 $('next').onclick=()=>index===labs.length-1?checkPaper():jump(index+1)
 $('finish').onclick=checkPaper
 $('app').onclick=act
 $('app').oninput=update
 $('in').onclick=()=>$('open').click()
 $('clear').onclick=()=>{if(confirm('清空本课作答和反馈？已下载的文件会保留。')){s=empty(id);fb=null;resetView();draw();persist()}}
 $('extra').onclick=()=>{
   modal('补充信息与历史',`<div class="stack">${identity()}<label>补充说明<textarea id="context" maxlength="3000" placeholder="如小组分工、另交的文件">${esc(s.context)}</textarea></label><p>本次为第 ${s.attempt} 次作答。可从「更多」导入保留的作业或反馈。</p>${fb?'<details><summary>查看上一次作答</summary>'+fb.submission.labs.map((a,i)=>'<p class="answer">'+(i+1)+'．'+esc([...Object.values(a.values),a.evidence,a.revision].join('\n'))+'</p>').join('')+'</details>':''}<small>${trial?'模拟作业仅在本页暂存。':'当前浏览器保存一份草稿。'}课次 ${esc(course.version)}</small></div>`)
   $('context').oninput=e=>{s.context=e.target.value;persist()};bindIdentity()
 }
 info();jump(index)
}
function resetView(){
 index=0
}
function put(t,v){
 const i=+t.dataset.q,f=labs[i].fields[+t.dataset.f]
 s.labs[i].values[f.id]=v
 persist();status()
}
function update(e){
 const t=e.target,box=t.closest('.labdata')
 if(box){
   const v=t.tagName==='TEXTAREA'?t.value:el('tr',box).map(r=>el('input',r).map(x=>x.value).join('\t')).join('\n')
   put(box,v)
   if(v.length>10000)msg('本项超过 10000 字，请缩短后下载。')
 }else if(t.dataset.f!==undefined)put(t,t.type==='checkbox'?el('input[name='+t.name+']:checked').map(x=>x.value).join(','):t.value)
 else if(t.dataset.extra){s.labs[+t.closest('article').dataset.index][t.dataset.extra]=t.value;persist();status()}
 fitArea(t)
}
function act(e){
 const b=e.target.closest('button')
 if(!b)return
 const d=b.dataset
 if(d.jump!==undefined)jump(+d.jump)
 if(d.table){
  const box=b.closest('.labdata'),tb=box.querySelector('tbody'),area=box.querySelector('textarea'),wrap=box.querySelector('.scroll')
  if(d.table==='switch'){
   if(!area.hidden){
    if(area.value.split('\n').length>60||area.value.split('\n').some(r=>r.split('\t').length>12))return msg('表格最多 60 行、12 列，当前请用文本。')
    tb.innerHTML=tableBody(area.value)
   }else area.value=s.labs[+box.dataset.q].values[labs[+box.dataset.q].fields[+box.dataset.f].id]
   area.hidden=!area.hidden;wrap.hidden=!area.hidden
   el('button',box).slice(1).forEach(x=>x.hidden=!area.hidden)
   b.textContent=area.hidden?'切换为文本':'切换为表格'
   fitArea(area)
  }else{
   if(d.table==='row'&&tb.rows.length<60){
    const tr=tb.rows[0].cloneNode(true);el('input',tr).forEach(x=>x.value='');tb.append(tr)
   }else if(d.table==='col'&&tb.rows[0].cells.length<12)el('tr',tb).forEach(tr=>tr.insertCell().innerHTML='<input>')
   else return msg('已到表格上限，最长 60 行、12 列。')
   el('tr',tb).forEach((tr,i)=>el('input',tr).forEach((t,j)=>t.setAttribute('aria-label','第'+(i+1)+'行第'+(j+1)+'列')))
  }
 }
 if(d.option||d.back!==undefined){
  const t=b.closest('.field').querySelector('.ordered'),parts=t.value.split(/[,，]/).map(x=>x.trim()).filter(Boolean)
  if(d.option){if(!parts.includes(d.option))parts.push(d.option)}else parts.pop()
  t.value=parts.join(',');put(t,t.value)
 }
}
function bindIdentity(){
 $('student').oninput=e=>{s.student=e.target.value.trim();if($('problem'))$('problem').textContent='';persist()}
}
function checkPaper(){
 const link=a=>a.length?a.map(i=>`<button data-return="${i}">第 ${i+1} 题</button>`).join(''):'无'
 modal('检查并下载',`<div class="stack"><b>已完成 ${labs.length-missing().length} / ${labs.length} 题</b>${bar(labs.length-missing().length,labs.length)}
 <div class="actions">未完成　${link(missing())}</div>
 ${identity()}<small>使用老师分配的个人或小组代号。可用字母、数字、短横线和下划线，首位为字母或数字。</small>
 <div id="problem" role="alert" class="bad"></div><p>${trial?'这是模拟作业，请用演示包里的批改页导入。':'草稿只存在这台设备上。下载后，请把文件发给老师。'}</p>
 <div class="between"><button id="back">继续答题</button><button id="export" class="primary">${icon(glyph.save)}${missing().length?'仍要下载未完成作业':'下载作业'}</button></div></div>`)
 bindIdentity()
 if(!s.student)$('student').focus()
 el('[data-return]').forEach(b=>b.onclick=()=>{$('dialog').close();jump(+b.dataset.return)})
 $('back').onclick=()=>$('dialog').close()
 $('export').onclick=()=>{
   try{
    s.student=s.student.trim()
    if(!validName(s.student)){$('student').focus();throw Error('请检查学生代号，例如 S01。')}
    if(!s.labs.some(a=>[...Object.values(a.values),a.evidence,a.revision].some(x=>x.trim())))throw Error('还没有作答，请至少填写一项。')
    if(trial)s.demo=true
    validate(s);s.uid=uid();s.at=time();persist()
    const name=(trial?'模拟-':'')+course.version+'-'+s.student+'-第'+s.attempt+'次.json'
    save(name,s)
    modal(trial?'模拟提交':'最后一步，发给老师',`<div class="stack"><b>${trial?'已发起模拟下载。':'已发起下载，尚未交给老师。'}</b><p>${trial?'在演示包的批改.html 里导入，刷新后可从头体验。':'请在下载记录中找到这个文件，按老师要求发送。'}</p><div class="notice">${esc(name)}</div><button class="primary" id="done">返回作业</button></div>`)
    $('done').onclick=()=>$('dialog').close()
   }catch(e){$('problem').textContent=e.message}
 }
}
$('open').onchange=async e=>{
 const file=e.target.files[0];e.target.value=''
 if(!file)return
 try{
  const data=JSON.parse(await readFile(file,30000000)),feedback=data.schema==='cc-feedback/2'?checkFeedback(data):null
  const draft=clone(feedback?feedback.submission:validate(data))
  assert(!!draft.demo===trial,trial?'请导入模拟作业或模拟反馈':'模拟数据请用演示包打开')
  if(feedback){
    assert(draft.attempt<999,'已达到最大轮次')
    draft.attempt++;draft.parent=draft.uid;draft.uid=uid()
    draft.labs.forEach((a,i)=>{a.revision='';a.followup=feedback.grades[i].retest})
  }
  if(!confirm('载入 '+draft.student+' 的'+(feedback?'反馈':'作业')+'并替换当前草稿？'))return
  s=draft;fb=feedback;resetView();draw();persist();window.scrollTo(0,0);msg(feedback?'已载入反馈，请完成订正。':'已恢复作业。')
 }catch(err){msg('导入失败　'+(err instanceof SyntaxError?'请选择老师的反馈文件或已下载的作业。':err.message))}
}
try{
 const cached=trial?{}:read(key(),{})
 if(cached.s&&!cached.s.demo){
  validate({...cached.s,student:validName(cached.s.student)?cached.s.student:'draft'})
  if(cached.fb)fb=checkFeedback(cached.fb)
  s=cached.s;stored=true
 }
}catch{msg('草稿无法恢复，请通过「更多」导入以前下载的作业。')}
draw()
