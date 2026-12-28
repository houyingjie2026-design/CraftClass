'use strict'
// Recompute evidence from counts. Never execute, render as HTML, or trust conclusions from a record.
const fs=require('node:fs')
const D=require('../assets/discussion-core.js')
const clean=s=>String(s).replace(/[\r\n\t]+/g,' ').replace(/[&<>\\*\[\]`_#|~!]/g,ch=>'&#'+ch.charCodeAt(0)+';')
function brief(r){
 if(r?.schema!=='cc-discussion/1'||typeof r.simulation!=='boolean'||typeof r.lesson!=='string'||!/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,39}$/.test(r.lesson))
   throw Error('需要从“全班追问”导出的课堂记录，不能使用个人作业或成绩单')
 if(!Array.isArray(r.entries)||!r.entries.length||r.entries.length>200)throw Error('需 1–200 个完整讨论')
 const title=clean(D.line(r.title,120,'题目')),course=clean(D.line(r.course,100,'课程'))
 const entries=r.entries.map(D.entry)
 if(new Set(entries.map(x=>x.page)).size!==entries.length)throw Error('同一页重复，请分开处理不同场次')
 const out=['# '+(r.simulation?'模拟演练 · ':'')+course+' · '+title,'**'+(r.simulation?'模拟数据，仅用于试讲。不能作为真实学情。':'课堂汇总，按教师录入人数计算。')+'** 选项和追问是教学材料。没有个人轨迹，也没有学生原话。']
 const repair=[],verify=[],extend=[]
 for(const x of entries){
   const s=D.evidence(x)
   out.push('## 第 '+x.page+' 页　'+clean(x.title),clean(x.question),
     '首轮 '+s.n+' 人，再投 '+s.m+' 人。'+s.note,
     s.rows.map((row,i)=>'- '+String.fromCharCode(65+i)+'　'+clean(row.label)+(i===s.j?'（参考项）':'')+'　'+row.before+' 人（'+row.pre+'%） → '+row.after+' 人（'+row.post+'%）　'+(row.delta>0?'+':'')+row.delta+' 个百分点').join('\n'),
     '所选追问　'+clean(x.options[x.probe].hint),'可以接着问　'+clean(s.follow))
   if(s.j<0)out.push('开放讨论，票数不代表解读优劣。')
   if(x.transfer)out.push('迁移任务　'+clean(x.transfer.task),'判据　'+clean(x.transfer.standard))
   if(x.observed){
     const [met,gap]=x.observed
     out.push('教师核对 '+(met+gap)+' 份，其中 '+met+' 份符合，'+gap+' 份还需补足证据。范围限于已核对的回答。')
     ;(gap?repair:extend).push(x.page)
   }else{
     out.push('没有独立迁移观察，不能据两轮票数推断掌握程度。')
     verify.push(x.page)
   }
   out.push('下一步建议　'+clean(s.focus))
 }
 out.push('## 下一讲怎么开始')
 for(const [a,t] of [[repair,'先换情境补证，观察理由是否成立。'],[verify,'先做一次独立判断，收集理由。'],[extend,'可改一个适用条件，检查结论边界。']])
   if(a.length)out.push('第 '+a.join('、')+' 页　'+t)
 out.push('仅依据这份记录无法确定变化原因。请选一个目标，给装有课匠的 AI 上传课堂记录，提出“据此做下一讲三分钟开场，先独立回答再揭示依据”。')
 return out.join('\n\n')+'\n'
}
if(require.main===module){
 try{
   const [input,file,...rest]=process.argv.slice(2)
   if(!input||rest.length)throw Error('用法 node scripts/brief.cjs 课堂记录.json [新复盘.md]')
   if(fs.statSync(input).size>12000000)throw Error('记录过大，请使用课堂直接导出的文件')
   const result=brief(JSON.parse(fs.readFileSync(input,'utf8').replace(/^\uFEFF/,'')))
   if(file)fs.writeFileSync(file,result,{flag:'wx'})
   else process.stdout.write(result)
 }catch(e){console.error('课堂记录核验失败。'+e.message);process.exitCode=1}
}
module.exports=brief
