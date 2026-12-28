// Use the same saved records and rounded percentages as the teacher's CSV.
const gradeBands = [
  {min:0, label:'低于 60'}, {min:60, label:'60–69.9'}, {min:70, label:'70–79.9'},
  {min:80, label:'80–89.9'}, {min:90, label:'90–100'}
]
const displayNumber=x=>x==null?null:Math.round((x+1e-9)*10)/10
function classSummary(records){
  const latest=new Map(), waiting=[]
  records.forEach((r,index)=>{
    const item={r,index}
    if(!r.done){waiting.push(item);return}
    const prev=latest.get(r.s.student)
    if(!prev || prev.r.s.attempt<r.s.attempt)latest.set(r.s.student,item)
  })
  const saved=[...latest.values()].map(({r,index})=>{
    const score=scored(r.grades)
    const band=gradeBands.filter(b=>score>=b.min).length-1
    return {r,index,score,band}
  }).sort((a,b)=>a.r.s.student.localeCompare(b.r.s.student,'zh-CN',{numeric:true}))
  const n=saved.length, scores=saved.map(x=>x.score).sort((a,b)=>a-b)
  const counts=gradeBands.map((_,i)=>saved.filter(x=>x.band===i).length)
  const questions=labs.map((l,i)=>{
    const max=maxPoints(l),avg=n?saved.reduce((s,x)=>s+gradeValue(x.r.grades[i]),0)/n:0
    return {max,avg,rate:avg*100/max}
  })
  return {saved,waiting,n,counts,questions,graded:records.length-waiting.length,
    mean:n?scores.reduce((s,x)=>s+x,0)/n:null,
    median:n?(scores[Math.floor((n-1)/2)]+scores[Math.floor(n/2)])/2:null,
    pass:n?(n-counts[0])*100/n:null,high:scores[n-1],low:scores[0]}
}

function paintStats(openRecord){
  const {saved,waiting,n,counts,questions,graded,mean,median,pass,high,low}=classSummary(pool)
  const all=pool.length, fmt=x=>x==null?'—':String(displayNumber(x))
  const metric=(title,v,unit='')=>`<div><small>${title}</small><strong>${fmt(v)}${v==null?'':unit}</strong></div>`
  const peak=Math.max(1,...counts)
  const chart=gradeBands.map(({label},i)=>`
    <button type="button" data-band="${i}" aria-pressed="false" aria-label="${esc(label)} 分，${counts[i]} 人">
      <span class="plotArea"><span class="column" style="height:${counts[i]/peak*78}%"><b>${counts[i]}<em> 人</em></b></span></span>
      <span class="bandText">${esc(label)}</span>
    </button>`).join('')
  const rows=questions.map(({max,avg,rate},i)=>`
    <div class="rateLine">
      <div class="rateText"><span>${i+1}. ${esc(labs[i].title)}</span><small>${fmt(avg)} / ${max} 分</small><b>${fmt(rate)}%</b></div>
      <div class="bar"><i style="width:${Math.min(rate,100)}%"></i></div>
    </div>`).join('')
  $('statsView').innerHTML=`
    <div class="statBox summaryRow">
      <div class="statProgress">
        <div class="between"><small>批阅进度</small><button class="link" id="pendingLink" ${waiting.length?'':'disabled'}>待批 ${waiting.length} 份${waiting.length?' ›':''}</button></div>
        <strong>${graded} <em>/ ${all} 份</em></strong>
        <div class="bar"><i style="width:${all?100*graded/all:0}%"></i></div>
      </div>
      ${metric('平均分',mean)}${metric('中位数',median)}${metric('最高分',high)}${metric('最低分',low)}${metric('及格率<span> · ≥60 分</span>',pass,'%')}
    </div>
    <p class="statScope">${trial?'模拟数据 · ':''}按百分制统计 <b>${n} 人</b>，每人取已保存的最新一轮。批阅进度按提交份数计算。</p>
    ${n?`<div class="statCharts">
      <div class="statBox distribution">
        <div class="between"><h2>成绩分布</h2><small>点分数段查看名单</small></div>
        <div class="histogram">${chart}</div>
      </div>
      <div class="statBox questionStats">
        <div class="between"><h2>各题得分率</h2><small>平均得分 / 题目满分</small></div>
        <div class="rates">${rows}</div>
      </div>
    </div>`:`<div class="statBox emptyStats"><h2>${all?'还没有已保存的成绩':'还没有导入作业'}</h2>
        <p>${all?'在批阅页填完分数并点“保存成绩”，这里就会显示分布和各题得分率。':'导入同版作业或教师备份后，可以在这里查看进度和已保存的成绩。'}</p>
        <button class="primary" id="beginReview">${all?'去批阅':'导入作业'}</button></div>`}
    ${all?`<div class="statBox roster">
      <div class="between">
        <h2 id="rosterTitle" aria-live="polite"></h2>
        <div class="rosterTools">
          <input type="search" id="findStudent" aria-label="搜索学生代号" placeholder="搜索学生代号">
          <select id="subset" aria-label="筛选名单">
           <option value="all">全部已批学生</option>
           ${gradeBands.map(({label},i)=>`<option value="${i}">${esc(label)} 分</option>`).join('')}
           <option value="waiting">待批作业</option>
          </select>
          <button id="saveList">导出当前名单</button>
        </div>
      </div>
      <div class="rosterTable" id="rosterData"></div>
    </div>`:''}`
  if(!n)$('beginReview').onclick=()=>all?openRecord(waiting[0].index):$('open').click()
  if(!all)return
  const subset=$('subset'),search=$('findStudent')
  if(!n)subset.value='waiting'
  function refresh(){
    const mode=subset.value,todo=mode==='waiting',q=search.value.trim().toLowerCase()
    const list=(todo?waiting:saved).filter(x=>
      (todo||mode==='all'||x.band===+mode)&&x.r.s.student.toLowerCase().includes(q))
    el('#statsView [data-band]').forEach(btn=>btn.setAttribute('aria-pressed',String(btn.dataset.band===mode)))
    $('rosterTitle').textContent=(todo?'待批作业':'成绩明细')+' · '+list.length+(todo?' 份':' 人')
    $('saveList').disabled=!list.length
    const headings=['学生代号','轮次',...labs.map((_,i)=>'第 '+(i+1)+' 题'),todo?'进度':'百分制']
    const cells=({r,score})=>[r.s.student,r.s.attempt,...r.grades.map(g=>gradeValue(g)??'待评'),
      todo?(pending(r)?'待评 '+pending(r)+' 题':'待保存'):score]
    $('saveList').onclick=()=>csv((trial?'模拟':'')+(todo?'待批作业':'成绩明细')+'.csv',[headings,...list.map(cells)])
    $('rosterData').innerHTML=list.length?`<table>
      <thead><tr>${headings.map(h=>'<th scope="col">'+h+'</th>').join('')}<th scope="col">操作</th></tr></thead>
      <tbody>${list.map(x=>`<tr>${cells(x).map(v=>'<td>'+esc(v)+'</td>').join('')}
        <td><button class="link" data-record="${x.index}" aria-label="${esc(tag(x.r))} ${todo?'去批阅':'查看试卷'}">${todo?'去批阅':'查看试卷'} ›</button></td></tr>`).join('')}</tbody>
    </table>`:'<p class="noMatch">没有符合条件的记录</p>'
  }
  function choose(mode){
    subset.value=subset.value===mode&&mode!=='waiting'?'all':mode
    search.value=''
    refresh()
    $('rosterTitle').scrollIntoView({block:'start'})
  }
  $('pendingLink').onclick=()=>choose('waiting')
  el('#statsView [data-band]').forEach(b=>b.onclick=()=>choose(b.dataset.band))
  $('rosterData').onclick=e=>{
    const b=e.target.closest('[data-record]')
    if(b)openRecord(+b.dataset.record)
  }
  search.oninput=subset.onchange=refresh
  refresh()
}
