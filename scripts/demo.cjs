'use strict'
// Build only from fictional answers authored for this particular lesson.
const fs=require('node:fs'), path=require('node:path'), vm=require('node:vm')
const {runtime}=require('./build.cjs')
const load=file=>JSON.parse(fs.readFileSync(file,'utf8').replace(/^\uFEFF/,''))
const check=(ok,label)=>{if(!ok)throw Error(label)}
function build(courseFile,fixture,out){
  check(out,'用法 node scripts/demo.cjs 课程.json 演示.json 新目录')
  const raw=load(courseFile),d=load(fixture)
  check(raw.schema==='craftclass/2'&&raw.plan&&raw.slides?.length&&raw.labs?.length,'请提供有教案、课件和作业的课程')
  const c=runtime.clean(raw),labs=c.labs,version=runtime.digest(c)
  check(d.simulation===true&&d.lesson===c.id,'演示数据必须标明 simulation 为 true，lesson 与课程 id 相同')
  check(Array.isArray(d.students)&&d.students.length>=2&&d.students.length<=200,'需两名至两百名虚构学生')
  const library=['common','points','statistics'].map(f=>fs.readFileSync(path.join(__dirname,'../assets',f+'.js'),'utf8')).join('\n')
  const api=vm.runInNewContext(library+'\n;({create,validateRow,scored,gradeValue,checkFeedback,csvCell,classSummary,displayNumber})',{DB:{[c.id]:{...c,version}},labs})
  function record(row,n,first){
    const label='模拟作业 '+n+(first?' 订正':' 首交')
    const student='SIM'+String(n).padStart(2,'0')
    check(Array.isArray(row?.answers)&&row.answers.length===labs.length,label+' 的 answers 应逐题填写')
    check(row.pending===undefined||typeof row.pending==='boolean',label+' 的 pending 应为布尔值')
    check(!row.scores||(Array.isArray(row.scores)&&row.scores.length===labs.length),label+' 的 scores 应与题数相同')
    const s={schema:'cc-submission/2',demo:true,lesson:c.id,version,student,attempt:first?2:1,
      uid:student+(first?'_second':'_first'),context:'虚构作答，仅供演示。',labs:[]}
    if(first)s.parent=first.s.uid
    for(const [i,l] of labs.entries()){
      const a=[].concat(row.answers[i])
      check(a.length===l.fields.length&&a.every(x=>typeof x==='string'),label+' '+l.id+' 每问需要一个答案字符串')
      for(const [j,f] of l.fields.entries()){
        if(f.options&&a[j].trim()){
          const items=a[j].split(/[,，]/).map(x=>x.trim())
          check(items.every(x=>f.options.includes(x))&&new Set(items).size===items.length&&
            (['multiple_choice','ordering'].includes(f.kind)||items.length===1)&&
            (f.kind!=='ordering'||items.length===f.options.length),label+' '+l.id+' 请用题面选项原文')
        }
      }
      const revision=first?row.revisions?.[i]:'',evidence=row.evidence?.[i]??''
      check(!first||(typeof revision==='string'&&revision.trim()),label+' '+l.id+' 需提供订正理由和迁移作答')
      check(!l.prompt||row.pending||(typeof evidence==='string'&&evidence.trim()),label+' '+l.id+' 需要补充说明 evidence')
      s.labs.push({id:l.id,values:Object.fromEntries(l.fields.map((f,j)=>[f.id,a[j]])),evidence,revision,...(first?{followup:l.retest}:{})})
    }
    const r=api.create(s)
    r.note=row.note??'';r.done=!row.pending
    for(const [i,g] of r.grades.entries()){
      const v=row.scores?.[i],auto=api.gradeValue(g)
      if(v!=null){
        check(typeof v==='number'&&Number.isInteger(v*2),label+' '+g.id+' 只接受整数或半分')
        if(auto!==null)check(auto===v,label+' '+g.id+' 与客观判分不符')
        else g.score=v
      }
      check(!r.done||api.gradeValue(g)!==null,label+' '+g.id+' 缺少模拟教师整题分')
    }
    return api.validateRow(r)
  }
  const pool=d.students.map((r,i)=>record(r,i+1,null)),first=pool[0]
  check(first.done&&first.note.trim(),'第一份需要模拟评分和对本课有用的反馈 note')
  const next=record(d.revision,1,first)
  check(next.done,'订正示范需要模拟确认分数')
  const feedback=api.checkFeedback({schema:'cc-feedback/2',submission:first.s,total:api.scored(first.grades),note:first.note,
    grades:first.grades.map((g,i)=>({...g,remedy:labs[i].remedy,retest:labs[i].retest}))})
  pool.push(next)
  const summary=api.classSummary(pool)
  const csv=[['模拟代号','轮次',...labs.map((l,i)=>'第'+(i+1)+'题'),'百分制','模拟评语'],
    ...pool.filter(r=>r.done).map(r=>[r.s.student,r.s.attempt,...r.grades.map(api.gradeValue),api.scored(r.grades),r.note])]
  const text='模拟教学演示 · '+c.title+'\n\n'+
    '本包仅供教师演练。所有作答、评分及评语均为虚构。解压到同一文件夹，演示页刷新即重置。正式上课请使用教师包和学生包。\n\n'+
    '1. 打开「课堂.html」互动，再从「作业.html」试答。\n'+
    '2. 打开「双界面演示.html」查看 '+d.students.length+' 名模拟学生、'+pool.length+' 份提交。当前已确认 '+summary.n+' 人，平均 '+api.displayNumber(summary.mean)+' 分，待批 '+summary.waiting.length+' 份。切回批阅可试改分。\n'+
    '3. 打开「批改.html」，导入「模拟首交.json」，按题核对、评分并保存。首轮示范各题得分为 '+first.grades.map(api.gradeValue).join('、')+'，折合 '+feedback.total+' 分。\n'+
    '4. 在「作业.html」的“更多”导入「模拟反馈.json」试订正。也可在「批改.html」导入「模拟订正.json」。订正示范各题得分为 '+next.grades.map(api.gradeValue).join('、')+'，折合 '+api.scored(next.grades)+' 分。\n'+
    '5. 要直接看全班结果，刷新「批改.html」后导入「模拟备份.json」。模拟成绩 CSV 保留所有已保存轮次，统计时每人只算已保存的最高轮次。\n'
  const files={'先读我.txt':text,'课堂.html':runtime.present(c),'作业.html':runtime.page(false,c,true),
    '批改.html':runtime.page(true,c,true),'双界面演示.html':runtime.page(true,c,true,{stats:true,pool}),
    '模拟首交.json':first.s,'模拟反馈.json':feedback,'模拟订正.json':next.s,'模拟备份.json':{schema:'cc-work/2',version,pool},
    '模拟成绩.csv':'\uFEFF'+csv.map(line=>line.map(api.csvCell).join(',')).join('\r\n')}
  for(const [name,file] of Object.entries(files)){
    if(name.endsWith('.html'))new vm.Script(file.slice(file.indexOf('<script>')+8,file.lastIndexOf('</script>')))
    if(name.endsWith('.json'))check(Buffer.byteLength(JSON.stringify(file,null,2))<=30000000,'模拟记录过大，请减少演示人数')
  }
  fs.mkdirSync(path.dirname(path.resolve(out)),{recursive:true})
  fs.mkdirSync(out)
  for(const [name,file] of Object.entries(files))fs.writeFileSync(path.join(out,name),typeof file==='string'?file:JSON.stringify(file,null,2),{flag:'wx'})
  console.log('模拟演示已生成，'+summary.n+' 人已评分，'+summary.waiting.length+' 份待批。')
}
try{build(...process.argv.slice(2))}catch(e){console.error(e.message);process.exitCode=1}
