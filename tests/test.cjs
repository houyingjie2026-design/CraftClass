'use strict'
const fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const assert=require('node:assert/strict'),{spawnSync}=require('node:child_process')
const root=path.resolve(__dirname,'..'), tmp=fs.mkdtempSync(path.join(os.tmpdir(),'cc-check-'))
const read=p=>fs.readFileSync(p,'utf8'), parse=p=>JSON.parse(read(p))
const fixture=name=>parse(path.join(__dirname,name+'.json'))
const put=(name,v)=>{const p=path.join(tmp,name+'.json');fs.writeFileSync(p,JSON.stringify(v));return p}
const course=fixture('course'), expected=fixture('expected')
const input=path.join(__dirname,'course.json'), out=path.join(tmp,'课堂测试')
let passed=0
function test(name,fn){
  fn();console.log('✓',++passed,name)
}
function exec(bin,args,input,fail){
  const r=spawnSync(bin,args,{cwd:root,encoding:'utf8',input,maxBuffer:16*1024*1024})
  if(r.error)throw r.error
  if(fail){assert.equal(r.status,1,r.stderr);assert.match(r.stderr,fail)}
  else assert.equal(r.status,0,r.stderr)
  return r.stdout
}
const node=(script,args,fail)=>exec(process.execPath,['scripts/'+script+'.cjs',...args],undefined,fail)
const engine=(items,stats=false)=>JSON.parse(exec(process.execPath,['scripts/grading/engine.cjs',input,...(stats?['--summary']:[])],JSON.stringify(items)))
const batch=['correct','wrong','partial','revision','invalid'].map(fixture)
const [correct,wrong,partial,revision]=batch
const {results,version}=engine(batch)
const saved=(i,score)=>{
  const r=structuredClone(results[i])
  r.done=true;r.grades[3].score=score
  return r
}
const pending=[results[3],saved(0,7.5)],done=[saved(3,6),saved(0,7.5)]
const compare=(actual,key)=>{for(const [k,v] of Object.entries(expected[key]))assert.deepEqual(actual[k],v,k)}
const snap=pool=>({schema:'cc-work/2',version,pool})
try{
  test('技能入口和本地文档链接',()=>{
    const files=['SKILL.md','tests/自测.md',...fs.readdirSync(path.join(root,'references')).filter(n=>n.endsWith('.md')).map(n=>'references/'+n)]
    for(const f of files){
      const body=read(path.join(root,f))
      for(const [,target] of body.matchAll(/\]\(([^)]+)\)/g)){
        if(/^https?:|^#/.test(target))continue
        assert.ok(fs.existsSync(path.resolve(root,path.dirname(f),target.split('#')[0])),f+' '+target)
      }
    }
  })
  const disciplines=[['probability',25,3,50],['writing',20,2,30],['english',15,2,70]]
  for(const [kind,duration,n,score] of disciplines)test('自主设计、教学与订正 '+kind,()=>{
    const dir=path.join(tmp,kind),trial=dir+'-demo',file=path.join(__dirname,kind,'course.json'),c=parse(file)
    assert.equal(c.plan.minutes,duration);assert.equal(c.labs.length,n);assert.equal(c.plan.reference.id,'original')
    node('build',[file,dir]);node('demo',[file,path.join(__dirname,kind,'demo.json'),trial])
    const publicFiles=['课堂.html','作业.html'].map(f=>read(path.join(dir,f)))
    for(const html of publicFiles){
      assert.ok(!html.includes('卷积')&&!html.includes('SIM01'))
      for(const lab of c.labs)assert.ok(!html.includes(lab.solution))
    }
    const links=c.labs.map(l=>c.slides.findIndex(p=>p.knowledge_id===l.knowledge_id)+1)
    assert.ok(links.every(v=>v>0)&&publicFiles[1].includes('"links":'+JSON.stringify(links)))
    const get=name=>parse(path.join(trial,'模拟'+name+'.json'))
    assert.equal(get('反馈').total,score);assert.equal(get('订正').parent,get('首交').uid)
    assert.ok(get('订正').labs.every(x=>x.revision.length>0))
    const b=get('备份');assert.equal(b.pool.filter(x=>!x.done).length,1)
    assert.equal(b.pool.at(-1).s.lesson,c.id)
    assert.equal(read(path.join(trial,'模拟成绩.csv')).trim().split(/\r?\n/).at(-1).includes('"100"'),true)
  })
  test('交互条件组合、统一量纲、档位边界与原文标记',()=>{
    const c=fixture('probability/course'),m=c.slides[2].scene
    for(let i=0;i<18;i++){
      const f=m.frames[i],base=i<9?40:50,both=i%9*5
      assert.deepEqual(f.bars.map(x=>x.value),[base,both])
      assert.ok(f.text.includes((100*both/base)+'%'))
    }
    for(const mutate of [x=>x.frames.pop(),x=>x.controls[0].initial=8,x=>x.frames[0].bars[0].value=51,x=>x.frames[1].mark='不存在的原文']){
      const bad=structuredClone(c);mutate(bad.slides[2].scene)
      node('build',[put('bad-explore',bad),'--check'],/自定义交互/)
    }
  })
  test('离线图解样课生成',()=>{
    const dest=path.join(tmp,'sample.html')
    node('book',['assets/album/sample','--check']);node('book',['assets/album/sample',dest])
    assert.equal((read(dest).match(/<section id="p/g)||[]).length,6)
  })
  test('课程、作业、教师页及配套手册生成',()=>{
    node('build',[input,'--check']);node('build',[input,out])
    for(const name of ['课堂.html','作业.html','批改.html','教学手册.md','课程.json'])assert.ok(read(path.join(out,name)).includes(course.title))
  })
  test('卷积实验限定矩阵尺寸、数值与模式，拒绝错误输入',()=>{
    for(const [k,v] of [['kernel',[[1]]],['mode','guess'],['input',Array(5).fill([0,1,2,1,0])]]){
      const data=structuredClone(course);data.slides[0].scene[k]=v
      node('build',[put('bad-'+k,data),'--check'],/卷积/)
    }
  })
  test('学生端不含教师答案和评分配置',()=>{
    const html=n=>read(path.join(out,n+'.html')), teacher=html('批改')
    for(const value of [...course.labs.map(x=>x.solution),course.labs[3].fields[1].reference,'"expected":','"grader":']){
      assert.ok(teacher.includes(value));assert.ok(!html('课堂').includes(value)&&!html('作业').includes(value))
    }
  })
  test('不覆盖已有课程',()=>node('build',[input,out],/已存在/))
  test('拒绝缺少标准答案、课时不符',()=>{
    const c=structuredClone(course);delete c.labs[0].rubric[0].grader.expected
    node('build',[put('missing',c),'--check'],/标准答案/)
    node('build',[put('minutes',{...course,plan:{...course.plan,minutes:11}}),'--check'],/总时长/)
  })
  test('指定样课要有可核对的来源和观察记录',()=>{
    const c=structuredClone(course),r=c.plan.reference;r.id='teacher-provided'
    node('build',[put('custom',c),'--check'],/source/)
    r.source='模拟材料《卷积实验》第 2 页';r.observed='切换卷积步幅，输出采样位置随之改变。'
    node('build',[put('custom',c),'--check'])
  })
  for(const [i,key] of ['correct','wrong','partial'].entries())test('评分样例 '+key,()=>assert.deepEqual(results[i].grades.map(g=>g.points),expected[key]))
  test('拒绝其他版本，损坏记录不拖累有效作业',()=>{
    assert.match(results[4].error,/版本/)
    const mixed=engine([{},correct]).results;assert.ok(mixed[0].error);assert.ok(mixed[1].grades)
  })
  test('数值等价、除零、未填、无法解析',()=>{
    const rows=['５','５格','5e0','1/0','','未知'].map(v=>{const x=structuredClone(correct);x.labs[1].values.q1=v;return x})
    assert.deepEqual(engine(rows).results.map(x=>x.grades[1].points[0]),[4,4,4,null,null,null])
  })
  test('拒绝越界教师分数',()=>assert.match(engine([snap([saved(0,8.5)])]).results[0].error,/得分/))
  test('新轮待批保留旧成绩，保存后按最新轮次去重',()=>{
    compare(engine(pending,true).stats,'pending');compare(engine(done,true).stats,'saved')
    compare(engine(results.slice(0,2),true).stats,'unconfirmed')
  })
  test('零分、及格线和五个分数段',()=>{
    const rows=[0,59.5,60,69.5,70,79.5,80,89.5,90,100].map((v,i)=>{
      const r=saved(0,0);r.s.student=r.s.uid='S'+i
      let rest=v/5
      r.grades.forEach((g,j)=>{g.score=Math.min(j===3?8:4,rest);rest=Math.round((rest-g.score)*10)/10})
      return r
    })
    const z=engine(rows,true).stats
    assert.deepEqual(Object.values(z.分数段人数),[2,2,2,2,2])
    assert.deepEqual([z.中位数,z.及格率,z.最低分,z.最高分],[74.8,80,0,100])
  })
  test('模拟投票复算、拒绝负数票',()=>{
    const d=fixture('discussion')
    assert.match(node('brief',[put('discussion',d)]),/\+50 个百分点/)
    d.entries[0].after[1]=-1
    node('brief',[put('bad',d)],/人数/)
  })
  test('完整实例的首交、反馈、订正和双界面演示一致',()=>{
    const trial=path.join(tmp,'demo')
    node('demo',[input,path.join(__dirname,'demo.json'),trial])
    assert.equal(fs.readdirSync(trial).length,10)
    const get=name=>parse(path.join(trial,name+'.json'))
    const first=get('模拟首交'),fb=get('模拟反馈'),next=get('模拟订正'),backup=get('模拟备份')
    assert.deepEqual(fb.submission,first);assert.equal(next.parent,first.uid)
    assert.equal(fb.total,67.5);assert.equal(next.attempt,2)
    assert.ok(backup.pool.every(r=>r.s.demo===true))
    const stats=engine(backup.pool,true).stats
    assert.equal(stats.已确认人数,5);assert.equal(stats.待批份数,1)
    assert.equal(stats.已保存份数,6);assert.equal(stats.平均分,78)
    assert.ok(read(path.join(trial,'双界面演示.html')).includes('SIM01'))
    for(const name of ['作业.html','批改.html','课堂.html']){
      assert.ok(!read(path.join(out,name)).includes('SIM01'))
      assert.ok(!read(path.join(out,name)).includes('window.CC_TRIAL=true'))
    }
  })
  test('拒绝把非模拟记录或别的课程作为演示',()=>{
    for(const change of [{simulation:false},{lesson:'another'}]){
      node('demo',[input,put('invalid-demo',{...fixture('demo'),...change}),path.join(tmp,'reject')],/演示数据/)
    }
  })
  const py=[process.env.PYTHON,'python3','python'].filter(Boolean).find(bin=>
    spawnSync(bin,['-c','import sys, openpyxl; sys.exit(sys.version_info < (3,10))']).status===0)
  if(!py){
    if(process.argv.includes('--full'))throw Error('完整自测需要 Python 3.10+ 和 openpyxl，可用 PYTHON 指定解释器。')
    console.log('跳过分包与 Python 批量测试。完整自测请参阅 tests/自测.md。')
  }else{
    for(const [kind] of disciplines)test('跨学科三包与正式班级隔离 '+kind,()=>{
      const result=path.join(tmp,kind+'-result')
      exec(py,['scripts/package.py','tests/'+kind+'/course.json',result,'--demo','tests/'+kind+'/demo.json'])
      exec(py,['-c',`from zipfile import ZipFile
import sys
from pathlib import Path
for f in ['教师包','学生包','完整演示']:
    with ZipFile(Path(sys.argv[1])/(f+'.zip')) as z:
        assert not z.testzip()
        assert (f=='完整演示')==any(b'SIM01' in z.read(n) for n in z.namelist())
        if f=='学生包':assert set(z.namelist())=={'课堂.html','作业.html'}`,result])
    })
    test('教师包与学生包分离',()=>{
      const pkg=path.join(tmp,'packages')
      exec(py,['scripts/package.py',input,pkg])
      exec(py,['-c',`from zipfile import ZipFile
from pathlib import Path
import sys
p=Path(sys.argv[1])
with ZipFile(p/'学生包.zip') as s, ZipFile(p/'教师包.zip') as t:
    if set(s.namelist())!={'课堂.html','作业.html'} or not {'批改.html','教师备课与答案.md','课程.json'}<=set(t.namelist()):
        raise ValueError('分包内容错误')`,pkg])
    })
    test('同一课程生成三个包，正式包中无模拟作答',()=>{
      const dest=path.join(tmp,'all')
      exec(py,['scripts/package.py',input,dest,'--demo',path.join(__dirname,'demo.json')])
      assert.equal(fs.readdirSync(dest).length,3)
      exec(py,['-c',`from zipfile import ZipFile
from pathlib import Path
import sys
p=Path(sys.argv[1])
for file in ['教师包.zip','学生包.zip','完整演示.zip']:
    with ZipFile(p/file) as z:
        if z.testzip(): raise ValueError(file)
        demo=file=='完整演示.zip'
        if demo:
            if len(z.namelist())!=10 or '双界面演示.html' not in z.namelist(): raise ValueError(file)
        elif any(b'SIM01' in z.read(f) for f in z.namelist()): raise ValueError(file)
        if demo != (b'window.CC_TRIAL=true' in z.read('作业.html')): raise ValueError(file)`,dest])
    })
    const run=(key,docs,pool,expect=key)=>{
      const folder=path.join(tmp,key),dest=folder+'-result';fs.mkdirSync(folder)
      docs.forEach((x,i)=>put(key+'/'+i,x))
      exec(py,['scripts/grading/grade.py','--course',input,'--input',folder,'--output',dest,...(pool?['--confirmed',put(key+'-backup',snap(pool))]:[])])
      const s=parse(path.join(dest,'学情.json'));assert.equal(s.模拟,true)
      compare(s.成绩统计,expect)
      return {s,errors:parse(path.join(dest,'异常清单.json')),html:read(path.join(dest,'讲评.html'))}
    }
    test('待批轮次、重复与版本异常隔离',()=>{
      const {s,errors}=run('pending',[revision,correct,correct,batch[4]],pending)
      assert.deepEqual(s.确认成绩分布,{'90+':1});assert.equal(errors.length,2)
      assert.equal(s.成绩统计.各题得分率.E4,93.8)
    })
    test('已保存的订正覆盖旧轮统计',()=>{
      const {s}=run('saved',[correct,revision],done)
      assert.equal(s.成绩统计.各题得分率.E4,75)
    })
    test('只有整题分时不推断某一问的失分原因',()=>{
      const {s}=run('mixed',[partial],[saved(2,3)])
      assert.deepEqual(s.失分点频次,[['E4 整题失分（原因待核）',1]])
      assert.deepEqual(s.匿名数值示例,{})
    })
    test('投屏显示全部分问，只有一人可判时隐藏个人得分率',()=>{
      const {html}=run('projection',[partial],[saved(2,3)],'mixed')
      for(const question of course.labs){
        for(const field of question.fields)assert.ok(html.includes(field.label))
        assert.ok(!html.includes(question.solution))
      }
      assert.ok(!html.includes('已判点得分率')&&!html.includes('常见数值作答')&&!html.includes(partial.student))
    })
    test('没有确认记录时只出初核，保留已知错题依据',()=>{
      const {s,html}=run('unconfirmed',[correct,wrong])
      assert.match(html,/已判点得分率 50\.0%/)
      assert.deepEqual(s.确认成绩分布,{});assert.equal(s.仅供初核人数,2)
      assert.ok(s.失分点频次.some(([name])=>name==='E1 判断或计算'))
    })
  }
  console.log('通过 '+passed+' 项，浏览器交互另用 node tests/browser.cjs 验证。')
}finally{
  fs.rmSync(tmp,{recursive:true,force:true})
}
