'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const read = (folder, file) => fs.readFileSync(path.join(root, folder, file), 'utf8').replace(/^\uFEFF/, '');
const asset = (file) => read('assets', file);
const SRC = {
  discussion:asset('discussion.js'),discussionCss:asset('discussion.css'),logic:asset('discussion-core.js'),
  css: asset('ui.css'),
  convJS:asset('conv.js'),convCSS:asset('conv.css'),
  studio:asset('studio.js'), projection:asset('studio.css'),
  student: asset('student.js'),
  teacher: asset('points.js')+'\n'+asset('statistics.js')+'\n'+asset('teacher.js'),
  common: asset('common.js'),
  stage:asset('schedule.js')+'\n'+asset('stage.js'),themes:asset('themes.css'),paper:asset('paper.css'),review:asset('review.css'),
};
const shared = SRC.logic + '\n' + SRC.common + '\n' + asset('course.js');
const runtime = vm.runInNewContext(shared + '\n({clean,digest,files,basePage,safe,present,page})', { SRC });
function run(args) {
  const [input, out, mode] = args;
  if (mode && mode !== '--legacy') throw Error('未知参数 '+mode);
  if (!input || !out)
    throw Error('用法：node scripts/build.cjs 课程.json 输出目录或 --check。');
  const raw = JSON.parse(fs.readFileSync(input, 'utf8').replace(/^\uFEFF/, ''));
  if(mode !== '--legacy' && (raw.slides || raw.schema==='craftclass/lesson' || raw.design)) {
    if (!raw.slides?.length) throw Error('制作新课堂请提供 slides。');
    const {checkReference}=require('./reference.cjs');
    const anchor=checkReference(raw.plan?.reference);
    if(!['original','cat-book','teacher-provided'].includes(anchor.id)||raw.design!=='Album') throw Error('结构化课堂使用 Album，自主设计用 original，复用参考用 cat-book 或经核阅的 teacher-provided。仓库交互请用 book.cjs。');
    if(!raw.slides?.some(p=>p.scene || p.visual || ['function_plot','simulation','diagram'].includes(p.type)))throw Error('缺少学生能观察的图或材料。');
    if(!raw.slides?.some(p=>p.ask || ['explore','conv','mix','lines','split','swap','sample'].includes(p.scene?.kind) || ['simulation','function_plot'].includes(p.type))) throw Error('补充一次能核对结果的操作或个人作答。');
  }
  const standalone = raw.schema === 'craftclass/lesson';
  if (standalone && raw.labs?.length) throw Error('含作业请使用 craftclass/2');
  const c = runtime.clean(standalone ? {...raw, schema:'craftclass/2', labs:[]} : raw, standalone);
  const files = standalone ? {'课堂.html':runtime.present(c,true)} : runtime.files(c);
  if (standalone || raw.plan) {
    files['教学手册.md'] = require('./teaching.cjs')(c, raw.plan);
    if (!standalone) files['课程.json'] = JSON.stringify({...c,plan:raw.plan},null,2);
    else files['课程源文件.json'] = JSON.stringify(raw,null,2);
  }
  for (const [name, html] of Object.entries(files)) {
    if (name.endsWith('.html'))
      new vm.Script(html.slice(html.indexOf('<script>') + 8, html.lastIndexOf('</script>')));
  }
  console.log(c.course, c.title, runtime.digest(c), (c.slides?.length ?? '默认') + ' 页，' + c.labs.length + ' 项作业');
  if (out === '--check') return;
  const dest = path.resolve(out);
  if (fs.existsSync(dest)) throw Error('目录已存在，请为此版课程另选新目录');
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  const temp = fs.mkdtempSync(dest + '-tmp-');
  try {
    for (const [name, data] of Object.entries(files))
      fs.writeFileSync(path.join(temp, name), data, { flag: 'wx' });
    fs.renameSync(temp, dest);
  } catch (error) {
    for (const name of Object.keys(files)) {
      const file = path.join(temp, name);
      if (fs.existsSync(file)) fs.unlinkSync(file);
    }
    fs.rmdirSync(temp);
    throw error;
  }
}
if (require.main === module) {
  try {
    run(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
module.exports = { runtime };
