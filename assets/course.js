'use strict';

// 老版单课以 labs 表示任务，保留键名，让既有课程可继续编辑。
function upgrade(raw) {
  if (!raw || !Array.isArray(raw.labs)) throw Error('请选用含 labs 数组的课程底稿');
  if (raw.schema && raw.schema !== 'craftclass/2') throw Error('无法识别的课程版本');
  if (raw.schema) return raw;
  const c = clone(raw);
  c.schema = 'craftclass/2';
  c.course = c.course || '原版课程';
  c.audience = c.audience || '';
  c.goal = c.goal || c.labs.map((l) => l.goal).join(' ');
  for (const l of c.labs) {
    l.mode = l.mode || '实践探究';
    if (Array.isArray(l.rubric) && l.rubric.every((x) => typeof x === 'string')) {
      l.rubric = [
        {
          label: '记录与短答',
          max: 10,
          detail: '按题目条件核对各栏的准确性和完整性。',
          auto: l.fields.every((f) => f.expected?.length),
        },
        ...l.rubric.map((detail, i) => ({
          label: ['证据', '解释', '迁移'][i] || '依据' + (i + 1),
          max: 5,
          detail,
        })),
      ];
    }
    for (const f of l.fields) if (f.expected?.length) f.kind = 'exact';
  }
  return c;
}

// Resolve private keys before creating the student-facing projection.
const objectiveTypes = {
  single_choice:'single_choice',multiple_choice:'multiple_choice',true_false:'boolean',
  numeric:'numeric',fill_blank:'normalized_text',ordering:'ordering',exact:'exact'
};
function defaultRules(l) {
  const fields=l.fields, rules=l.rubric == null && fields.every(f=>f.max!=null)
    ? fields.map((f,i)=>({field:f.id,label:'第 '+(i+1)+' 栏',max:f.max,detail:own(objectiveTypes,f.kind)?'核对提交的最终答案。':f.detail||'教师结合任务目标，核对作答依据、方法与结论。'}))
    : l.rubric;
  if(!Array.isArray(rules))return rules;
  const keyed=f=>own(objectiveTypes,f.kind)||(f.kind==='number'&&f.expected!=null);
  const autoLegacy=rules.some(r=>r?.auto);
  if(autoLegacy)return rules;
  return rules.map((r,i)=>{
    if(!r)return r;
    const f=r.field?fields.find(x=>x.id===r.field):fields.length===1?fields[0]:
      rules.length===fields.length&&!rules.some(x=>x.field)?fields[i]:null;
    if(r.field&&!f)throw Error(l.id+' 未找到作答栏 '+r.field);
    if(!f||!keyed(f))return r;
    if(!r.field&&rules.length!==fields.length&&!r.grader)return r;
    const expected=r.grader?.expected??r.expected??f.expected;
    const type=r.grader?.type||((f.kind==='fill_blank'&&typeof expected==='number')||f.kind==='number'?'numeric':objectiveTypes[f.kind]);
    const grader={...r.grader,type};
    if(!['manual','llm_rubric'].includes(type)){
      assert(expected!=null,l.id+' '+f.id+' 缺少客观题标准答案');
      grader.expected=expected;
      if(type==='numeric'){
        for(const k of ['tolerance','relative','requireUnit','allowFraction','unit']){
          if(grader[k]===undefined&&f[k]!==undefined)grader[k]=f[k];
        }
      }
    }
    return {...r,field:f.id,grader};
  });
}
function verifyRules(task){
  const {id,fields,rubric}=task;
  if(rubric.some(r=>r.auto))return;
  for(const f of fields){
    const all=rubric.filter(r=>r.field===f.id&&r.grader&&!['manual','llm_rubric'].includes(r.grader.type));
    if(own(objectiveTypes,f.kind))assert(all.length,id+' '+f.id+' 未绑定客观评分点，请分别指定 field 和标准答案');
    for(const r of all){
      const g=r.grader,e=g.expected, name=id+' '+f.id+' 标准答案与题型不符';
      const valid=x=>typeof x==='string'&&x.trim().length>0;
      const unique=a=>Array.isArray(a)&&a.length>0&&a.every(valid)&&new Set(a).size===a.length;
      if(['single_choice','multiple_choice','true_false','ordering'].includes(f.kind))assert(g.type===objectiveTypes[f.kind],name);
      if(g.type==='multiple_choice'||g.type==='ordering'){
        assert(unique(e)&&e.every(x=>f.options?.includes(x)),name);
        if(g.type==='ordering')assert(e.length===f.options.length,name);
      }else if(g.type==='single_choice'||g.type==='boolean')assert(f.options?.includes(e),name);
      else if(g.type==='numeric')assert((g.unit==null||valid(g.unit))&&[g.allowFraction,g.requireUnit].every(x=>x===undefined||typeof x==='boolean'),name);
      else if(g.type==='symbolic')assert(valid(e)&&(g.accept==null||Array.isArray(g.accept)&&g.accept.every(valid)),name);
      else assert(valid(e)||unique(e),name);
    }
  }
}

function clean(raw, standalone = false) {
  const c = upgrade(raw);
  function line(value, name, limit = 500, optional = false) {
    if (optional && value == null) return '';
    assert(str(value, limit) && (optional || value.trim()), name + ' 请填写文本，最多 ' + limit + ' 字');
    return value.trim();
  }
  function count(list, name, limit) {
    assert(
      Array.isArray(list) && list.length >= 1 && list.length <= limit,
      name + '需要 1 至 ' + limit + ' 项'
    );
  }
  const d = {
    schema: 'craftclass/2',
    id: line(c.id, '课次编号', 40),
    course: line(c.course, '课程名称', 100),
    title: line(c.title, '本讲主题', 120),
    audience: line(c.audience, '授课对象', 200, true),
    goal: line(c.goal, '学习目标', 1500),
    intro: line(c.intro, '课堂导语', 1200, true),
    source: line(c.source, '公开材料出处', 500, true),
    labs: [],
  };
  assert(
    /^[a-zA-Z0-9][a-zA-Z0-9_-]*$/.test(d.id) && !['constructor', 'prototype'].includes(d.id),
    '课次编号用字母、数字、短横线或下划线，以字母或数字开头'
  );
  if(c.slides){
    count(c.slides,'课件',200);
    d.theme=c.theme||'Academic';
    assert(['Academic','Science','Literature','Laboratory','Blackboard'].includes(d.theme),'主题无效');
    if(c.design){
      assert(['Album','Press','Ink','Orbit'].includes(c.design),'未知讲台风格')
      d.design=c.design
      d.art={}
      for(const [k,v] of Object.entries(c.art||{})){
        assert(/^[a-z][a-z0-9_-]{0,40}$/i.test(k)&&typeof v==='string'&&v.length<8500000&&/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/.test(v),'请使用内嵌位图 '+k)
        d.art[k]=v
      }
    }
    d.slides=c.slides.map((s,i)=>{
      assert('cover hook question concept comparison derivation diagram timeline function_plot simulation code reading case quiz summary'.split(' ').includes(s.type),'页面类型无效');
      const p={type:s.type,title:line(s.title,'标题',120),text:line(s.text,'正文',1500,true),knowledge_id:line(s.knowledge_id,'知识点',60,true)};
      if(s.items){count(s.items,'步骤',20);p.items=s.items.map(x=>line(x,'内容',800))}
      if(s.visual){
        const v=s.visual
        assert(['cover','hook','question','concept','case'].includes(s.type),'此类页面请使用正文或专用组件')
        const visual={type:v.type,caption:line(v.caption,'图注',75)}
        if(v.type==='quote')visual.text=line(v.text,'引文',150)
        else{
          assert(v.type==='bars','图形只支持 bars 或 quote')
          count(v.labels,'标签',6)
          assert(v.labels.length>=2&&Array.isArray(v.values)&&v.values.length===v.labels.length&&v.values.every(x=>Number.isFinite(x)&&x>=0)&&Math.max(...v.values)>0,'图表数值应非负且与标签一一对应，至少一项非零')
          visual.labels=v.labels.map(x=>line(x,'标签',10))
          visual.unit=line(v.unit,'单位',14,true)
          visual.values=v.values.slice()
        }
        p.visual=visual
      }
      if(s.ask!=null){
        const prefix='第 '+(i+1)+' 页', q=s.ask
        assert(['hook','question','concept','case','quiz','summary','derivation'].includes(p.type)&&!p.items&&!p.visual,prefix+' 作答页请用普通问题类型，不另配图或步骤')
        const ask={prompt:line(q.prompt,prefix+' 作答要求',500),model:line(q.model,prefix+' 参考解释',1800)}
        if(q.hint)ask.hint=line(q.hint,prefix+' 自查',500)
        if(q.choices!=null){
          count(q.choices,prefix+' 选项',6)
          assert(q.choices.length>=2,prefix+' 至少需要两个选项')
          ask.choices=q.choices.map(o=>({label:line(o.label,prefix+' 选项',180),hint:line(o.hint,prefix+' 反馈',500)}))
          for(const k of ['label','hint'])assert(new Set(ask.choices.map(o=>o[k])).size===ask.choices.length,prefix+' 选项和反馈应各有区别')
        }
        if(q.discuss!==undefined) {
          try{ask.discuss=Discussion.normalize(q.discuss,ask)}
          catch(e){throw Error(prefix+' · '+e.message)}
        }
        p.ask=ask
      }
      if(s.scene!=null){
        const m=s.scene,k=m.kind,e='第 '+(i+1)+' 页场景'
        assert(d.design&&!s.visual&&!['simulation','function_plot'].includes(p.type),e+' 请指定 design 且仅使用一种配图方式')
        const z={kind:k},word=x=>line(x,e,400),num=x=>Number.isFinite(x)&&Math.abs(x)<=1e6
        const pair=(arr,fn)=>{assert(Array.isArray(arr)&&arr.length===2,e+' 需两项');return arr.map(fn)}
        if(k==='image'){
          assert(typeof m.key==='string'&&own(d.art,m.key),e+' 缺少图片')
          z.key=m.key;z.alt=word(m.alt)
          if(m.tickets){
            z.tickets=pair(m.tickets,word)
            assert(p.ask?.choices?.length>=2,e+' 需要两个可选回答')
          }
        }else if(k==='pair'||k==='swap'){
          z.labels=pair(m.labels,word);z.values=pair(m.values,word)
          if(k==='swap'){z.before=word(m.before);z.after=word(m.after)}
        }else if(k==='split'){
          assert(Number.isInteger(m.parts)&&m.parts>=2&&m.parts<=20&&num(m.total)&&m.total>0,e+' 请检查总数与份数')
          z.total=m.total;z.parts=m.parts;z.labels=pair(m.labels,word);z.unit=word(m.unit)
        }else if(k==='lines'){
          z.labels=pair(m.labels,word);z.unit=word(m.unit);z.axis=word(m.axis)
          for(const key of ['start','end','initial','step']){assert(num(m[key]),e);z[key]=m[key]}
          assert(z.start<z.end&&z.start<=z.initial&&z.initial<=z.end&&z.step>0&&(z.end-z.start)/z.step<=10000,e+' 请检查范围')
          z.lines=pair(m.lines,r=>pair(r,v=>{assert(num(v),e);return v}))
        }else if(k==='sample'){
          z.labels=pair(m.labels,word);z.unit=word(m.unit)
          z.groups=pair(m.groups,a=>{count(a,e,8);assert(a.every(x=>num(x)&&x>=0),e);return a.slice()})
          z.flatten=m.flatten===true
        }else if(k==='explore'){
          const err=e+' 自定义交互'
          count(m.controls,err+'控件',3)
          z.controls=m.controls.map(a=>{
            assert(['tabs','steps','range'].includes(a?.type),err+' 控件类型不支持')
            count(a.values,err+'档位',a.type==='tabs'?6:101)
            const values=a.values.map(v=>line(v,err,60)),initial=a.initial??0
            assert(values.length>=2&&new Set(values).size===values.length&&Number.isInteger(initial)&&initial>=0&&initial<values.length,err+' 档位重复、过少或初值越界')
            return {label:line(a.label,err,80),type:a.type,values,initial}
          })
          const expected=z.controls.reduce((n,a)=>n*a.values.length,1)
          assert(expected<=1024&&Array.isArray(m.frames)&&m.frames.length===expected,err+' 条件组合与帧数不符或超过 1024 帧')
          if(m.scale){
            assert(num(m.scale.max)&&m.scale.max>0,err+' 比例尺需正上界')
            z.scale={max:m.scale.max,unit:line(m.scale.unit,err,24)}
          }
          z.frames=m.frames.map((v,j)=>{
            const why=err+' 第 '+(j+1)+' 帧'
            const f={text:line(v?.text,why,1000),note:line(v?.note,why,800)}
            if(v.mark!=null){
              f.mark=word(v.mark);assert(f.text.includes(f.mark),why+' 标记须是原文片段')
            }
            if(v.image!=null){
              assert(typeof v.image==='string'&&own(d.art,v.image),why+' 缺少图片')
              f.image=v.image;f.alt=word(v.alt)
            }
            if(v.cells!=null){
              count(v.cells,why,12)
              f.cells=v.cells.map(cell=>{
                const tone=cell?.tone??'normal'
                assert(['focus','muted','normal'].includes(tone),why+' 格子样式不支持')
                return {value:line(cell?.value,why,64),tag:line(cell?.tag,why,32,true),tone}
              })
            }
            if(v.bars!=null){
              count(v.bars,why,6)
              f.bars=v.bars.map(b=>{
                assert(z.scale&&num(b?.value)&&b.value>=0&&b.value<=z.scale.max,why+' 柱值超出比例尺或未设上界')
                return {label:line(b.label,why,60),value:b.value}
              })
            }
            return f
          })
          assert(new Set(z.frames.map(f=>JSON.stringify(f))).size>1,err+' 所有状态都相同')
        }else if(k==='conv'){
          for(const [key,n,lo] of [['input',5,0],['kernel',3,-2]]){
            const a=m[key]
            assert(Array.isArray(a)&&a.length===n&&a.every(row=>Array.isArray(row)&&row.length===n&&row.every(v=>Number.isInteger(v)&&v>=lo&&v<=(lo?2:1))),e+' 请检查卷积矩阵 '+key)
            z[key]=a.map(row=>row.slice())
          }
          assert(['window','compare','shape'].includes(m.mode),e+' 卷积模式无效')
          z.mode=m.mode
        }else if(k==='mix'){
          z.labels=pair(m.labels,word);z.unit=word(m.unit)
          z.means=pair(m.means,v=>{assert(num(v),e);return v})
          assert(Number.isInteger(m.n)&&m.n>=3&&m.n<=24&&Number.isInteger(m.first)&&m.first>=1&&m.first<m.n,e)
          z.n=m.n;z.first=m.first
        }else throw Error(e+' 类型无效')
        if(m.caption)z.caption=word(m.caption)
        if(m.reverse){assert(k!=='image'||i>0,e+' 首屏大图位置固定，请去掉 reverse');z.reverse=true}
        if(m.wide){assert(['pair','swap'].includes(k)&&!m.reverse,e+' 横排仅支持 pair 或 swap，且不与 reverse 同用');z.wide=true}
        p.scene=z
      }
      return p
    })
  }
  if(standalone){assert(d.slides?.length,'独立课件需要 slides');return d}
  count(c.labs, '本讲任务', 30);
  for (const [i, l] of c.labs.entries()) {
    const id = 'E' + (i + 1);
    assert(l && l.id === id, '任务编号请从 E1 连续排列，应为 ' + id);
    const task = {
      id,
      mode: line(l.mode, id + ' 活动类型', 40),
      title: line(l.title, id + ' 任务名', 100),
      goal: line(l.goal, id + ' 具体目标', 400),
      teach: {},
      fields: [],
      rubric: [],
    };
    if (l.minutes !== '' && l.minutes != null) {
      assert(
        /^\d+$/.test(String(l.minutes)) && +l.minutes > 0 && +l.minutes <= 1440,
        id + ' 活动时长需要 1 至 1440 之间的整数'
      );
      task.minutes = +l.minutes;
    }
    const teaching = {
      question: '引入问题',
      explain: '讲解要点',
      example: '课堂示范',
      check: '随堂练习',
      answer: '课堂讨论参考',
    };
    for (const [key, label] of Object.entries(teaching))
      task.teach[key] = line(l.teach?.[key], id + ' ' + label, 1200);
    task.prompt = line(l.prompt, id + ' 补充说明题', 1500, true);
    count(l.fields, id + ' 作答栏', 20);
    for (const [j, f] of l.fields.entries()) {
      const name = id + ' 第 ' + (j + 1) + ' 个作答栏';
      assert(
        f &&
          str(f.id, 50) &&
          /^[\p{L}\p{N}_]+$/u.test(f.id) &&
          !['__proto__', 'prototype', 'constructor'].includes(f.id) &&
          !task.fields.some((x) => x.id === f.id),
        name + ' 编号请使用不重复的文字、数字或下划线'
      );
      const field = {
        id: f.id,
        label: line(f.label, name + ' 题目', 1200),
        kind: f.kind,
        hint: line(f.hint, name + ' 教师备注', 800, true),
      };
      if(l.knowledge_id)task.knowledge_id=line(l.knowledge_id,'知识点',60)
      if(['single_choice','multiple_choice','true_false','ordering'].includes(f.kind)){
        const opts=f.kind==='true_false'?['正确','错误']:f.options;count(opts,name,30);
        field.options=opts.map(x=>line(x,'选项',250))
        assert(field.options.length>=2&&new Set(field.options).size===field.options.length&&!field.options.some(x=>/[,，]/.test(x)),'选项需唯一，勿含逗号')
      }
      if(f.reference)field.reference=line(f.reference,name+' 分栏参考',1500)
      if(f.unit)field.unit=line(f.unit,'单位',30)
      assert(['number','text','exact','artifact','single_choice','multiple_choice','true_false','fill_blank','numeric','short_answer','derivation','essay','code','ordering','experiment'].includes(field.kind), name + ' 作答方式无效');
      if (f.kind === 'exact') {
        count(f.expected, name + ' 可接受答案', 60);
        field.expected = f.expected.map((x) => line(x, name + ' 答案', 300));
      }
      if (f.kind === 'number') {
        for (const key of ['min', 'max']) {
          if (f[key] == null || f[key] === '') continue;
          assert(
            ['number', 'string'].includes(typeof f[key]) && String(f[key]).trim() && Number.isFinite(+f[key]),
            name + ' 范围无效'
          );
          field[key] = +f[key];
        }
        assert(!(field.min > field.max), name + ' 下限大于上限');
      }
      task.fields.push(field);
    }
    const resolved=defaultRules(l);
    count(resolved, id + ' 评价维度', 12);
    for (const [j, r] of resolved.entries()) {
      const name = id + ' 第 ' + (j + 1) + ' 个评价维度';
      assert(
        r && /^\d+$/.test(String(r.max)) && +r.max > 0 && +r.max <= 1000,
        name + ' 满分需为 1 至 1000 的整数'
      );
      const rule = {
        label: line(r.label, name + ' 名称', 60),
        max: +r.max,
        detail: line(r.detail, name + ' 给分依据', 800),
      };
      assert(!task.rubric.some((x) => x.label === rule.label), name + ' 名称重复');
      assert(r.auto === undefined || typeof r.auto === 'boolean', name + ' 自动建议须为布尔值');
      if (r.auto) {
        assert(
          task.fields.every((f) => f.kind === 'exact') && !task.rubric.some((x) => x.auto),
          id + ' 仅全部为固定答案时可指定一个等权初核维度'
        );
        rule.auto = true;
      }
      if(r.grader){
       const g=r.grader;
       rule.id=line(r.id||'R'+(j+1),'评分点',40);
       assert(!task.rubric.some(x=>x.id===rule.id)&&!r.auto&&task.fields.some(x=>x.id===r.field),'检查评分点与作答栏')
       rule.field=r.field;
       assert('exact normalized_text ordering single_choice multiple_choice boolean numeric symbolic llm_rubric manual'.split(' ').includes(g.type),'评分方法无效')
       if(!['manual','llm_rubric'].includes(g.type))assert(g.expected!=null,'缺标准答案')
       if(g.type==='numeric')assert(Number.isFinite(g.expected)&&[g.relative??0,g.tolerance??0].every(x=>Number.isFinite(x)&&x>=0)&&(!g.requireUnit||g.unit),'数值规则错误')
       if(g.type==='multiple_choice')assert(Array.isArray(g.expected)&&g.expected.length,'多选需数组')
       if(g.type==='boolean')assert(['正确','错误'].includes(g.expected),'判断题用正确或错误')
       rule.grader=clone(g)
      }
      task.rubric.push(rule);
    }
    for (const [key, label] of Object.entries({
      remedy: '补讲建议',
      retest: '迁移任务',
      solution: '教师参考',
    })) {
      task[key] = line(l[key], id + ' ' + label, 1500);
    }
    assert(
      task.retest !== task.prompt &&
        task.retest !== task.teach.check &&
        !task.fields.some((f) => f.label === task.retest),
      id + ' 请为迁移任务换一个情境或条件'
    );
    verifyRules(task);
    d.labs.push(task);
  }
  return d;
}

function digest(c) {
  let hash = 2166136261;
  for (const ch of JSON.stringify(c)) hash = Math.imul(hash ^ ch.codePointAt(0), 16777619);
  return c.id + '-' + (hash >>> 0).toString(36);
}

function safe(value) {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

function basePage(title, css, js, main = '') {
  return (
    '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' +
    esc(title) +
    '</title><style>' +
    css +
    '</style></head><body>' +
    main +
    '<scr' +
    'ipt>' +
    js +
    '<' +
    '/scr' +
    'ipt></body></html>'
  );
}

// 公共材料按白名单输出。教师备注、评分建议、复测与私有备课素材不进入学生文件。
function publicCourse(c) {
  const { id, course, title, goal, intro, audience, source } = c;
  return { id, course, title, goal, intro, audience, source };
}
function present(c, standalone=false) {
  const interactive=c.slides?.some(p=>Discussion.settings(p))
  const useConv=c.slides?.some(p=>p.scene?.kind==='conv')
  const include=(src,fragment)=>src.replace('/* OPTIONAL_CONV */',()=>useConv?fragment:'')
  const board=c.design?SRC.stage.replace('/* STUDIO */',()=>include(SRC.studio,SRC.convJS)):SRC.stage
  const script=board.replace('/* DISCUSSION */',()=>interactive?SRC.logic+'\n'+SRC.discussion:'')
  return basePage(c.title+' · 课堂',SRC.themes+(c.design?include(SRC.projection,SRC.convCSS):'')+(interactive?SRC.discussionCss:''),'window.LESSON='+safe({...publicCourse(c),standalone,design:c.design,art:c.art,theme:c.theme,slides:c.slides,labs:c.slides?[]:c.labs.map(({title,teach})=>({title,teach}))})+';\n'+script);

}

function page(teacher, c, trial=false, sample=null) {
  const labs = c.labs.map(({ id, mode, minutes, title, goal, fields, prompt, rubric }) => ({
    id,
    mode,
    minutes,
    title,
    goal,
    prompt,
    fields: fields.map(({ id, label, kind, options, unit }) => ({ id, label, kind, options, unit })),
    rubric: rubric.map(({ field, label, detail, max }) => ({ field, label, detail, max })),
  }));
  const data = teacher ? { ...c } : { ...publicCourse(c), labs };
  data.links=c.labs.map((l,i)=>c.slides?Math.max(1,c.slides.findIndex(p=>p.knowledge_id===l.knowledge_id&&p.type!=='cover')+1):2+i*2)
  const db = { [c.id]: { ...data, version: digest(c) } };
  const prefix=trial?'window.CC_TRIAL=true;'+(sample?'window.CC_DEMO='+safe(sample)+';':'')+'\n':'';
  const js = prefix+'const DB=' + safe(db) + ';\n' + SRC.common + '\n' + (teacher ? SRC.teacher : SRC.student);
  const main =
    '<div id="app"></div><input type="file" hidden id="open" accept=".json" ' +
    (teacher ? 'multiple' : '') +
    '><dialog id="dialog"></dialog><div id="toast" role="status" hidden></div><footer class="wrap">课匠 CraftClass　 /　' +
    esc(c.course) +
    '　 ·　' +
    esc(digest(c)) +
    '　 ·　文件在本机处理</footer>';
  return basePage((trial?'模拟演示 · ':'')+c.title + (teacher ? ' · 评阅' : ' · 作业'), SRC.css+(teacher?SRC.review:SRC.paper), js, main);
}

function files(raw) {
  const d = clean(raw);
  return {
    '课堂.html': present(d),
    '作业.html': page(false, d),
    '批改.html': page(true, d),
    '课程.json': JSON.stringify(d, null, 2),
    '使用说明.txt': [
      d.course + ' · ' + d.title + '　' + digest(d),
      '课堂.html、作业.html 放在同一文件夹。只把这两个文件发给学生。',
      '学生用答题卡逐题作答，点“检查并下载”，核对代号，下载后另行发送给教师。作品、音视频等按教师要求另交，JSON 仅含文字记录。',
      '教师打开批改.html，在“批阅”中可先浏览各问参考答案，再导入作业并选择学生。蓝色栏显示学生原文，空栏显示“未作答”，绿色栏显示教师参考。自动判分灰显锁定，点“修改”可调整，确定后重新锁定。人工评分每题只填一个分数，加减按钮每次调整 0.5 分。整份评语选填。保存后可下载反馈或导出成绩。换机前点“备份批改”，在同版空白批改页点“导入作业”恢复。请单独保管课程 JSON、批改页及评阅记录。',
      '在“成绩统计”中查看进度、分数段和各题得分率。每人取已保存的最高轮次，未保存的作业不进分布。点分数段筛选名单，点“待批”查看待批作业。统计页导出当前筛选名单，批阅页导出全部已保存轮次。',
      '共用电脑请先下载并核对教师备份，再到批阅或统计页底部点“清除本讲批改记录”。只清除本浏览器同版本的教师记录，已下载的文件需自行保管。学生可在“更多”里清空本讲草稿。',
      '学生在同版作业页导入反馈单，修改作答并完成迁移任务，再导出。',
      '本讲原始分按题累加，再折为百分制。已发布的版本请留存，改题后用新教学包开课。',
    ].join('\n'),
  };
}
