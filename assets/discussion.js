
// In-class counts exist only in this open document. Keep the individual activity independent.
const meeting = (() => {
 const D=Discussion, sessions=new Map(), modal=document.createElement('dialog')
 const launch=document.createElement('button')
 const letter=i=>String.fromCharCode(65+i)
 const pct=x=>(x>0?'+':'')+x+' 个百分点'
 const control=(act,label,css='')=>`<button type="button" data-do="${act}" class="${css}">${label}</button>`
 let index=0,active,config,slide,interval
 modal.id='discussion'
 modal.setAttribute('aria-labelledby','discussionTitle')
 document.body.append(modal)
 launch.id='classTalk';launch.textContent='全班追问'
 launch.title='教师手动计票。刷新或关闭前请导出课堂记录。'
 if(c.design)document.querySelector('.mast .projection').before(launch)
 else $('step').before(launch)
 function setup(p,i){
   config=D.settings(p);slide=p;index=i
   launch.hidden=!config
   if(!config){active=null;return}
   active=sessions.get(i)
   launch.textContent=active?.after?'回看讨论':active?'继续追问':'全班追问'
 }
 const detect=()=>active?.sim?'模拟演练':'课堂记录'
 const close=()=>modal.close()
 const fresh=sim=>({step:0,sim,left:60,first:[],second:[],outcome:[]})
 launch.onclick=()=>{
   if(!active){active=fresh(false);sessions.set(index,active)}
   render();modal.showModal()
 }
 modal.onclose=()=>{stop();setup(slide,index)}
 function stop(){clearInterval(interval);interval=null}
 function tick(){
   if(!$('talkClock'))return
   $('talkClock').textContent=active.left===0?'时间到，可继续':(interval?'暂停　':'计时　')+Math.floor(active.left/60)+'∶'+String(active.left%60).padStart(2,'0')
 }
 function toggle(){
   if(interval)stop()
   else{
     if(!active.left)active.left=60
     interval=setInterval(()=>{active.left--;if(!active.left)stop();tick()},1000)
   }
   tick()
 }
 function controls(prev,next,extra=''){
   return '<div class="talkControls">'+(prev||'')+'<span></span>'+extra+(next||'')+'</div>'
 }
 function evidence(){
   const m=slide.scene||{}, lines=[]
   if(m.kind==='sample'){lines.push(m.unit);m.groups.forEach((g,i)=>lines.push(m.labels[i]+'　'+g.join('、')))}
   if(m.kind==='pair')m.labels.forEach((t,i)=>lines.push(t+'　'+m.values[i]))
   if(m.tickets)m.tickets.forEach((v,i)=>lines.push(config.options[i].label+'　'+v))
   if(m.kind==='swap')m.values.forEach(v=>lines.push(m.before+v+m.after))
   if(m.kind==='mix')lines.push(m.labels.map((x,j)=>x+'组均值 '+m.means[j]+m.unit).join('，')+'，共 '+m.n+' 份。')
   const brief=m.kind==='sample'&&slide.ask.discuss?.question&&config.question!==slide.ask.prompt
   const recap=brief?'<details><summary>回看题干</summary>'+safe(slide.text)+'</details>':safe(slide.text)
   return '<div class="talkMaterial">'+recap+(lines.length?'<div class="talkFacts">'+lines.map(x=>'<div>'+safe(x)+'</div>').join('')+'</div>':'')+'</div>'
 }
 function formRows(labels,field){
   const saved=active[field]
   return `<div class="countList">${labels.map((x,j)=>`<label><b>${letter(j)}</b><span>${safe(x)}</span><input inputmode="numeric" type="text" maxlength="5" aria-label="${letter(j)} 人数" data-count="${j}" autocomplete="off" placeholder="0" value="${safe(saved[j]??'').replaceAll('"','&quot;')}"><span>人</span></label>`).join('')}</div>
     <div class="countFoot"><span id="talkTotal" aria-live="polite"></span><small>空格按 0 人计</small></div>`
 }
 function readCounts(){
   const fields=[...modal.querySelectorAll('[data-count]')]
   const field=active.step===0?'first':active.step===2?'second':'outcome'
   if(!fields.length)return []
   active[field]=fields.map(el=>el.value.normalize('NFKC').trim())
   const counts=active[field].map(x=>/^([0-9]{1,4})?$/.test(x)?Number(x):NaN)
   $('talkTotal').textContent=counts.some(Number.isNaN)?'人数只填 0–9999 的整数':'共 '+D.sum(counts)+' 人'
   modal.querySelector('[data-do="accept"]').disabled=!D.validCounts(counts,fields.length)
   return counts
 }
 function votes(again){
   const blank=active.first.every(x=>!x)
   return `<div class="talkGrid"><div class="talkText"><h2 id="discussionTitle">${safe(config.question)}</h2>${evidence()}</div>
    <div><div class="talkHint">${again?'遮住上一轮票数，再独立选一次。':'每人选一项，教师按举手人数计票。'}</div>
    ${formRows(config.options.map(o=>o.label),again?'second':'first')}</div></div>
    ${controls(again?control('back','返回追问'):control('demo','试用模拟票数',active.sim||!blank?'noDemo':''),control('accept',again?'对照两轮结果':'根据回答追问','talkPrimary'))}`
 }
 function probe(){
   const n=D.sum(active.before)
   const opts=D.ranking(active.before)
   const question=config.options[active.probe]
   return `<div class="talkGrid"><div class="talkText"><div class="talkHint">请同桌互相解释，先听理由再作判断。</div>
   <h2 id="discussionTitle">${safe(question.hint)}</h2>
   <button id="talkClock" type="button" data-do="timer">计时　1∶00</button>
   <details><summary>回看题目</summary><p>${safe(config.question)}</p>${evidence()}</details></div>
   <div><div class="talkHint">第一轮 · ${n} 人　点选一行可切换追问</div>
   <div class="probeList">${opts.map(i=>`<button data-choice="${i}" aria-pressed="${active.probe===i}"><span><b>${letter(i)}</b>　${safe(config.options[i].label)}</span><strong>${active.before[i]} 人</strong><i><u style="width:${100*active.before[i]/n}%"></u></i></button>`).join('')}</div>
   <div class="talkHint">${safe(D.select(config,active.before).why)}</div></div></div>
   ${controls(control('back','修改首轮人数'),control('next','再投一次','talkPrimary'))}`
 }
 function entry(i,state){
   const p=pages[i]
   return D.entry({page:i+1,title:p.title,...D.settings(p),before:state.before,after:state.after,probe:state.probe,observed:state.observed})
 }
 function diff(){
   const stat=D.evidence(entry(index,active))
   const key=stat.rows[stat.j]
   const headline=key?'“'+key.label+'”的选择占比从 '+key.pre+'% 到 '+key.post+'%':'再看这几种想法，证据变了吗？'
   const chart=stat.rows.map((row,j)=>`<div class="deltaLine">
    <div><b>${letter(j)}</b>　${safe(row.label)}</div>
    <div class="deltaBars">${[[row.before,stat.n,row.pre],[row.after,stat.m,row.post]].map(([n,m,p])=>`<div><i><u style="width:${100*n/m}%"></u></i><span>${n} 人　${p}%</span></div>`).join('')}</div>
    <span class="change">${pct(row.delta)}</span></div>`).join('')
   return `<h2 id="discussionTitle">${safe(headline)}</h2>
    <div class="talkLegend"><span>首轮 ${stat.n} 人</span><span>再投 ${stat.m} 人</span></div>
    ${chart}<p>${safe(stat.follow)}</p><p class="talkHint">${safe(stat.note)}</p>
    <details><summary>展开课堂参考</summary><p>${safe(slide.ask.model)}</p></details>
    ${controls(control('back','修改再投人数'),config.transfer?control('next','换个情境检验','talkPrimary'):control('save','导出课堂记录','talkPrimary'),config.transfer?control('save','导出记录'):'')}`
 }
 function transferPage(){
   const q=config.transfer
   return `<div class="talkText"><div class="talkHint">先独立作答，暂不展示判据和参考。</div><h2 id="discussionTitle">${safe(q.task)}</h2>
   <div class="talkHint">请在纸上写下判断和依据，再请教师核对。</div></div>
   ${controls(control('back','回看两轮'),control('next','已经作答，核对依据','talkPrimary'))}`
 }
 function observe(){
   const q=config.transfer
   return `<div class="talkGrid"><div class="talkText"><div class="talkHint">只记录教师实际核对的作品或回答。</div><h2 id="discussionTitle">${safe(q.standard)}</h2>
   <details><summary>参考与说明</summary><p>${safe(q.model)}</p></details>
   <details><summary>回看迁移题</summary><p>${safe(q.task)}</p></details></div>
   <div><div class="talkHint">未查看的作答不计入任何一栏。</div>${formRows(['符合上面判据','还需补足证据'],'outcome')}</div></div>
   ${controls(control('back','返回题目'),control('accept','查看本次观察','talkPrimary'),control('skip','未核对，跳过'))}`
 }
 function finish(){
   const stat=D.evidence(entry(index,active)),counts=active.observed
   const headline=counts?'核对 '+D.sum(counts)+' 份，'+counts[0]+' 份符合判据':'已保留两轮投票，迁移表现待核对'
   return `<div class="talkText"><h2 id="discussionTitle">${headline}</h2>
    ${counts?`<div class="outcome"><i style="width:${counts[0]*100/D.sum(counts)}%"></i></div>
      <div class="talkLegend"><span>符合判据 ${counts[0]} 份</span><span>待补证据 ${counts[1]} 份</span></div>`:''}
    <p>${safe(counts?stat.focus:'尚无独立作答证据，不能根据再投结果判断掌握程度。')}</p>
    <p class="talkHint">将课堂记录交给装有课匠的 AI，告诉它“据此设计下一讲三分钟开场”。记录只含题目和汇总数据，刷新页面后本次计数清空。</p></div>
    ${controls(control('back','修改核对结果'),control('save','导出课堂记录','talkPrimary'),control('compare','回看两轮'))}`
 }
 function render(){
   stop()
   const steps=['独立判断','同伴追问','再次判断','两轮对照','独立迁移','核对证据','课堂小结']
   const screens=[()=>votes(false),probe,()=>votes(true),diff,transferPage,observe,finish]
   const n=active.step
   modal.innerHTML=`<div class="talkHead">
    <span>${active.sim?'模拟演练　/　':''}第 ${index+1} 页<em class="stepDot" style="font-style:normal">　·　</em><em class="stepName">${steps[n]}</em></span>
    ${active.sim||n||active.after?control('reset','本题重来'):''}${control('close','返回课堂　×')}</div>
    <div class="talkBody">${screens[n]()}</div><div id="talkMessage" role="status"></div>`
   readCounts()
   if(n===1)tick()
   if(modal.open){const heading=$('discussionTitle');heading.tabIndex=-1;heading.focus({preventScroll:true})}
   modal.scrollTop=0
 }
 function reset(){
   if(!confirm('清空本题两轮票数和观察记录，重新计数？'))return
   active=fresh(false);sessions.set(index,active);render()
 }
 function save(){
   const entries=[...sessions].filter(([i,state])=>state.after&&state.sim===active.sim).sort((a,b)=>a[0]-b[0]).map(([i,state])=>entry(i,state))
   const payload={schema:'cc-discussion/1',lesson:c.id,title:c.title,course:c.course,design:c.design,simulation:active.sim,entries}
   const a=document.createElement('a'),url=URL.createObjectURL(new Blob([JSON.stringify(payload,null,2)],{type:'application/json'}))
   a.href=url;a.download=c.id+'-'+detect()+'-'+Date.now()+'.json';document.body.append(a);a.click();a.remove()
   setTimeout(()=>URL.revokeObjectURL(url),30000)
   $('talkMessage').textContent='已发起下载，含 '+entries.length+' 处'+(active.sim?'模拟':'已完成')+'讨论。可把文件交给课匠，安排下一讲。'
 }
 function stepBack(){
   active.step--
   render()
 }
 function demo(){
   if(active.sim||active.first.some(Boolean))return
   const n=config.options.length
   const anchor=config.options.findIndex(o=>o.label===config.anchor)
   const lead=anchor===0?1:0,peer=anchor<0?1:anchor
   active.sim=true
   active.first=Array(n).fill(1)
   active.second=Array(n).fill(1)
   active.first[lead]=16;active.first[peer]=30-16-n+2
   active.second[lead]=7;active.second[peer]=30-7-n+2
   active.outcome=[14,6]
   render()
 }
 function accept(){
   const values=readCounts()
   if(!D.validCounts(values,active.step===5?2:config.options.length))return
   if(active.step===0){
     const changed=String(active.before)!==String(values)
     if(changed&&active.after&&!confirm('修改第一轮后需重新录入再投和迁移记录，继续吗？'))return
     if(changed){
       if(active.after){active.second=[];active.outcome=[]}
       delete active.after;delete active.observed
       active.before=values;active.probe=D.select(config,values).chosen;active.left=60
     }
   }else if(active.step===2){
     if(active.observed&&String(active.after)!==String(values)){
       if(!confirm('更改再投统计后需要重新核对迁移记录，继续吗？'))return
       delete active.observed;active.outcome=[]
     }
     active.after=values
   }
   else if(active.step===5)active.observed=values
   active.step++;render()
 }
 modal.addEventListener('input',e=>{
   if(!e.target.matches('[data-count]'))return
   readCounts()
   const demoButton=modal.querySelector('[data-do="demo"]')
   if(demoButton)demoButton.classList.toggle('noDemo',active.sim||active.first.some(Boolean))
 })
 modal.addEventListener('keydown',e=>{
   if(e.key!=='Enter'||!e.target.matches('[data-count]'))return
   e.preventDefault()
   const next=modal.querySelectorAll('[data-count]')[Number(e.target.dataset.count)+1]
   if(next){next.focus();next.select()}else modal.querySelector('[data-do="accept"]').focus()
 })
 modal.addEventListener('click',e=>{
   const b=e.target.closest('button')
   if(!b)return
   if(b.dataset.choice!==undefined){
     const j=Number(b.dataset.choice)
     if(j!==active.probe&&active.after){
       if(!confirm('换追问后须重新记录第二轮和迁移结果，继续吗？'))return
       delete active.after;delete active.observed;active.second=[];active.outcome=[]
     }
     active.probe=j;active.left=60;render();return
   }
   const actions={close,demo,reset,save,timer:toggle,accept,
     back:stepBack,next:()=>{active.step++;render()},
     skip:()=>{delete active.observed;active.outcome=[];active.step=6;render()},
     compare:()=>{active.step=3;render()}}
   actions[b.dataset.do]?.()
 })
 return setup
})()
function prepareDiscussion(p,i){meeting(p,i)}
