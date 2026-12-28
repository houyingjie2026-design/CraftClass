'use strict'
// The teacher counts responses. No per-student identifiers, no inference of individual changes.
const Discussion = (() => {
 const sum = values => values.reduce((n,x)=>n+x,0)
 const pct = (n,d) => +(100*n/d).toFixed(1)
 const check = (condition,why) => { if(!condition)throw Error(why) }
 function line(v,max,label) {
   check(typeof v==='string' && v.trim() && v.trim().length<=max, label+'应为 1 至 '+max+' 字')
   return v.trim()
 }
 function optionsOf(data) {
   check(Array.isArray(data)&&data.length>=2&&data.length<=6,'全班追问需要 2–6 种不同的回答')
   const options=data.map(x=>({label:line(x?.label,180,'回答'),hint:line(x?.hint,500,'追问')}))
   for(const key of ['label','hint'])check(new Set(options.map(o=>o[key])).size===options.length,'每种回答和对应追问应互不相同')
   return options
 }
 function transferOf(x){
   return { task:line(x?.task,900,'迁移题'),standard:line(x?.standard,420,'达标依据'),model:line(x?.model,900,'迁移参考') }
 }
 function normalize(raw,ask) {
   if(raw===false)return false
   check(raw&&typeof raw==='object'&&!Array.isArray(raw),'discuss 请提供对象或 false')
   const x={question:line(raw.question??ask.prompt,900,'全班问题')}
   if(!ask.choices)x.options=optionsOf(raw.options)
   else check(raw.options===undefined,'沿用原选项时请省略 discuss.options')
   if(raw.anchor!==undefined){
     x.anchor=line(raw.anchor,180,'参考选项')
     check((ask.choices||x.options).some(o=>o.label===x.anchor),'参考选项必须与一个回答完全一致')
   }
   if(raw.transfer!==undefined){
     x.transfer=transferOf(raw.transfer)
     check(![x.question,ask.prompt].includes(x.transfer.task),'迁移题请更换条件或情境')
   }
   return x
 }
 function settings(slide) {
   const q=slide.ask,d=q?.discuss
   if(!q||!d||!(q.choices||d?.options))return null
   return {question:d?.question||q.prompt,options:q.choices||d.options,anchor:d?.anchor,transfer:d?.transfer}
 }
 function validCounts(values,size) {
   return Array.isArray(values)&&values.length===size&&values.every(x=>Number.isSafeInteger(x)&&x>=0&&x<=9999)&&sum(values)>0
 }
 function ranking(values){
   return values.map((_,i)=>i).filter(i=>values[i]>0).sort((a,b)=>values[b]-values[a]||a-b)
 }
 function select(config,votes) {
   const active=ranking(votes)
   const target=config.options.findIndex(x=>x.label===config.anchor)
   const candidates=active.filter(i=>i!==target)
   const chosen=candidates[0]??active[0]
   const tie=candidates.length>1&&votes[candidates[0]]===votes[candidates[1]]
   const why=active.length===1?'本轮投票集中在一项，换个条件检验理由。':
     tie?'有选项票数并列，可切换要讨论的想法。':
     target<0?'从得票最多的解读开始，再听另一种依据。':'先听听分歧从哪里来，请用证据回应。'
   return {chosen,why}
 }
 function entry(raw){
   check(raw&&Number.isInteger(raw.page)&&raw.page>=1&&raw.page<=200,'记录页码无效')
   const options=optionsOf(raw.options)
   const saved={page:raw.page,title:line(raw.title,120,'页标题'),question:line(raw.question,900,'问题'),options}
   if(raw.anchor!==undefined){
     check(options.some(o=>o.label===raw.anchor),'找不到对应的参考选项')
     saved.anchor=raw.anchor
   }
   for(const key of ['before','after']){
     check(validCounts(raw[key],options.length),'请核对投票人数及选项数量')
     saved[key]=raw[key].slice()
   }
   check(Number.isInteger(raw.probe)&&saved.before[raw.probe]>0,'追问选项不在本轮记录中')
   saved.probe=raw.probe
   if(raw.transfer!==undefined)saved.transfer=transferOf(raw.transfer)
   if(raw.observed!==undefined){
     check(saved.transfer&&validCounts(raw.observed,2),'迁移任务的两项人数无效')
     saved.observed=raw.observed.slice()
   }
   return saved
 }
 function evidence(raw) {
   const x=entry(raw),n=sum(x.before),m=sum(x.after)
   const rows=x.options.map(({label},i)=>({label,before:x.before[i],after:x.after[i],
     pre:pct(x.before[i],n),post:pct(x.after[i],m),
     delta:+(100*(x.after[i]/m-x.before[i]/n)).toFixed(1)}))
   const j=x.options.findIndex(o=>o.label===x.anchor)
   const voted=ranking(x.after),alt=voted.find(i=>i!==j)
   const key=k=>String.fromCharCode(65+k)
   const follow=j<0?(voted.length>1?
       '请选 '+key(voted[0])+' 与 '+key(voted[1])+' 的同学各举一条证据，再说一句证据不能说明的事。':
       '大家都选了 '+key(voted[0])+'。请试着替另一种看法寻找依据，再说说它的局限。'):
     alt==null?'再投都选了参考项。换个条件独立检验，看看理由是否成立。':
     !x.after[j]?'再投没有人选择参考项。先核对题设，再检验 '+key(alt)+' 的依据。':
     '再投有 '+x.after[alt]+' 人选择 '+key(alt)+'。请选 '+key(alt)+' 和 '+key(j)+' 的同学各解释一步，找出分歧。'
   const note=n!==m?'两轮参与人数不同，只比较选项占比。':'相同人数不代表参与者相同，无法追踪个人改答。'
   let focus=j<0?'保留不同解读，请分别找出证据和无法推出的结论。':
     '对照选择与理由，再换一个条件让学生独立判断。'
   if(x.observed){
     const [yes,no]=x.observed
     focus=no>0?'下次独立作答时，请学生补足这项证据。'+x.transfer.standard:
       '本次观察的 '+yes+' 份均满足判据。可改变一个适用条件，再检查边界。'
   }
   return {n,m,rows,j,note,focus,follow}
 }
 return {sum,pct,normalize,settings,validCounts,ranking,select,entry,evidence,line}
})()
if(typeof module!=='undefined'&&module.exports)module.exports=Discussion
