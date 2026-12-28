'use strict';
// Teacher-only planning data stays outside the public slides and assessment digest.
module.exports = function guide(course, plan) {
  const { slides } = course;
  const check = (ok, message) => { if (!ok) throw Error('教学手册 · ' + message); };
  const line = (s, name) => {
    check(typeof s === 'string' && s.trim(), '请补充' + name);
    return s.trim();
  };
  const duration = n => Number.isInteger(n) && n > 0 && n <= 1440;
  check(slides?.length && plan && duration(plan.minutes), '请提供课件和有效的总分钟数');
  check(Array.isArray(plan.targets) && plan.targets.length, '缺少学习目标');
  check(Array.isArray(plan.steps) && plan.steps.length, '缺少教学安排');
  const refs = pages => {
    check(Array.isArray(pages) && pages.length && pages.every(p => Number.isInteger(p) && p > 0 && p <= slides.length), '目标对应的页码缺失或超出课件');
    return pages.join('、');
  };
  const out = ['# '+course.title+' ｜ 教师手册',course.course+'　'+course.audience+'　'+plan.minutes+' 分钟',
    line(plan.basis,'学情和材料依据'), '## 怎样看出学生学会了'];
  for (const obj of plan.targets) {
    out.push('### '+line(obj.goal,'目标'), '教学见第 '+refs(obj.teach)+' 页，检查见第 '+refs(obj.assess)+' 页。',
      '**达标表现**　'+line(obj.pass,'具体表现'), '**还需要练习时**　'+line(obj.repair,'补救办法'));
  }
  const discuss = require('../assets/discussion-core.js');
  const active = slides.map(discuss.settings);
  if(active.some(Boolean)){
    out.push('## 全班追问','可用页码　'+active.flatMap((x,i)=>x?[i+1]:[]).join('、')+'。按下方教学安排使用。学生先独立选择，每人举手一次，教师录入人数。追问后再投。'+(active.some(x=>x?.transfer)?'若换题安排在课末，先返回课堂，届时回到本页，点“回看讨论”接着核对。':''),'记录仅在当前网页内，刷新或关闭前点“导出课堂记录”。把记录交给课匠可设计下一讲。演练票数与正式记录分开，不纳入成绩。');
  }
  out.push('## 课堂安排');
  let next=1, time=0;
  for (const part of plan.steps) {
    check(part.from===next && Number.isInteger(part.to) && part.to>=part.from && part.to<=slides.length,'请从第 '+next+' 页连续安排教学');
    check(duration(part.minutes),'第 '+next+' 页所在教学段缺少有效的分钟数');
    const range=part.from===part.to?part.from:part.from+'–'+part.to;
    out.push('### '+time+'–'+(time+part.minutes)+' 分钟　｜　第 '+range+' 页　'+slides[next-1].title.replace(/\s*\n\s*/g,''),
      line(part.guide,'教师讲解或提问'),'**听学生怎么说**　'+line(part.watch,'预期表现'),'**接下来**　'+line(part.respond,'相应追问'));
    for (let n=part.from;n<=part.to;n++) {
      const a=slides[n-1].ask;
      if(a)out.push('**第 '+n+' 页参考**　'+a.model);
    }
    next=part.to+1; time+=part.minutes;
  }
  check(next===slides.length+1,'未安排所有课件页');
  check(time===plan.minutes,'分段共 '+time+' 分钟，与总时长不符');
  if(active.some(x=>x?.transfer)){
    out.push('## 换题核对备忘','按课堂安排使用。同一检验情境只需做一次。未实际核对的作答不计入结果。');
    active.forEach((x,i)=>{
      if(x?.transfer)out.push('### 从第 '+(i+1)+' 页的两轮对照进入', x.transfer.task, '**判断依据**　'+x.transfer.standard, '**可参考**　'+x.transfer.model);
    });
  }
  return out.join('\n\n')+'\n';
};
