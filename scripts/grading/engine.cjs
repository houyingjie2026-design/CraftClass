'use strict'
const fs=require('node:fs'), vm=require('node:vm'), {runtime}=require('../build.cjs')
const c=runtime.clean(JSON.parse(fs.readFileSync(process.argv[2],'utf8').replace(/^\uFEFF/,'')))
const version=runtime.digest(c)
const read=f=>fs.readFileSync(__dirname+'/../../assets/'+f+'.js','utf8')
const lib=['common','points','statistics'].map(read).join('\n')+
  '\n;({create,validateRow,scored,classSummary,gradeBands,displayNumber})'
const run=vm.runInNewContext(lib,{DB:{[c.id]:{...c,version}},labs:c.labs,crypto:require('node:crypto').webcrypto})
const data=JSON.parse(fs.readFileSync(0,'utf8'))

function evaluate(x){
  try {
    if(x.schema!=='cc-work/2')return run.create(x)
    if(x.version!==version||!Array.isArray(x.pool))throw Error('快照版本不符')
    return x.pool.map(r=>{
      const {s,grades,done,note}=run.validateRow(r)
      return {s,grades,done,note:note??'',total:run.scored(grades)}
    })
  } catch(e){return {error:e.message}}
}

// Summarise only the records accepted and matched to originals by grade.py.
function summary(records){
  const {saved,waiting,n,counts,questions,graded,mean,median,pass,high,low}=run.classSummary(records.map(run.validateRow))
  const number=run.displayNumber
  const stats={
    已保存份数:graded,待批份数:waiting.length,已确认人数:n,
    平均分:number(mean),中位数:number(median),最高分:number(high),最低分:number(low),及格率:number(pass),
    分数段人数:Object.fromEntries(run.gradeBands.map((b,i)=>[b.label,counts[i]])),
    各题得分率:Object.fromEntries(questions.map((q,i)=>[c.labs[i].id,n?number(q.rate):null]))
  }
  return {stats,selected:saved.map(({r,score})=>[r.s.uid,score])}
}
process.stdout.write(JSON.stringify(process.argv[3]==='--summary'?summary(data):{c,version,results:data.map(evaluate)}))
