'use strict'
// Compile local authoring fragments. Never evaluate input JavaScript at build time.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')
const {checkReference}=require('./reference.cjs')
const template=path.resolve(__dirname,'../assets/album')
function build(dir,output){
 if(!dir||!output)throw Error('node scripts/book.cjs 新课源目录 --check 或 新课文件.html')
 const read=(root,name)=>fs.readFileSync(path.join(root,name),'utf8').replace(/^\uFEFF/,'')
 const from=name=>read(template,name)
 const optional=name=>fs.existsSync(path.join(dir,name))?read(dir,name):''
 const c=JSON.parse(read(dir,'book.json'))
 const ref=checkReference(c.reference)
 const escape=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
 for(const k of ['title','course','topic'])if(typeof c[k]!=='string'||!c[k].trim())throw Error('缺少 '+k)
 const pages=read(dir,'pages.html'),logic=read(dir,'interactions.js'),art=optional('art.svg'),notes=optional('notes.html')
 const source=pages+art+notes
 if(/<(?:script|style|link|iframe|object|embed|base)\b|\son\w+\s*=|javascript\s*:/i.test(source)||/<\/script\b/i.test(logic))throw Error('交互仅写在 interactions.js，版式使用样课统一样式，不添加外部脚本或独立主题。')
 if(/\s(?:src|poster)\s*=\s*["'](?!data:)|<(?:use|image)\b[^>]*href\s*=\s*["'](?!#|data:)|\b(?:fetch|XMLHttpRequest|WebSocket)\s*\(/i.test(source+'\n'+logic))throw Error('教学资源须内嵌，外部阅读仅放普通链接。')
 if(/全班追问|试用模拟票数|导出课堂记录/.test(pages))throw Error('图解课堂仅支持个人操作。')
 const parts=[...pages.matchAll(/<section\b([^>]*)>([\s\S]*?)<\/section>/gi)]
 if(!parts.length||parts.length!==(pages.match(/<section\b/gi)||[]).length)throw Error('每页用一个独立的 section，不能嵌套。')
 parts.forEach(([,attrs,body],i)=>{
  const id='p'+(i+1)
  if(!attrs.includes('id="'+id+'"')||!(/data-name="[^"]+"/.test(attrs)))throw Error('检查页码和目录名称 '+id)
  if(!/<h[12]\b/.test(body)||!/<p\b/.test(body))throw Error(id+' 需要标题和可见讲解。')
  if(!i&&(!body.includes('class="hero"')||!body.includes('class="picture"')||!/<(?:svg|img|canvas)\b/.test(body)))throw Error('开场使用样课 hero 与 picture 布局并提供可观察的图。')
  if(i&&!/class="sheet(?: |")/.test(body))throw Error(id+' 使用样课 sheet、sheet split 或 sheet plot。')
 })
 if(!/<(?:button|input|select)\b/.test(pages)||!/(?:addEventListener|\.on(?:input|change|click|pointer\w+))/.test(logic))throw Error('至少实现一处可以观察结果的操作。')
 if(ref.id==='seeing-theory'&&!/type=["']range|onpointer|pointermove/.test(source+logic))throw Error('补上可拖动的变量。')
 if(ref.id==='playground'&&!/播放|单步|走一步|下一步/.test(pages))throw Error('补上播放或逐步操作。')
 if(ref.id==='cnn-explainer'&&!/返回|回到|收起|总览/.test(pages+logic))throw Error('局部计算需要回到全图的入口。')
 const js=from('nav.js')+'\n;(()=>{\n'+logic+'\n})()'
 new vm.Script(js)
 const values={TITLE:escape(c.title),TOPIC:escape(c.topic),COURSE:escape(c.course),BADGE:escape(c.badge||''),STYLE:from('album.css'),ART:art,PAGES:pages,NOTES:notes,LOGIC:js}
 const html=from('shell.html').replace(/\{\{([A-Z]+)\}\}/g,(_,k)=>values[k])
 if(output!=='--check'){
  if(!/\.html$/i.test(output))throw Error('成品文件以 .html 结尾。')
  fs.mkdirSync(path.dirname(output),{recursive:true})
  fs.writeFileSync(output,html,{flag:'wx'})
 }
 console.log(c.title,'·',parts.length,'页 ·',ref.id,'· 结构检查通过，需试播核对画面与内容。')
}
try{build(...process.argv.slice(2))}catch(e){console.error(e.message);process.exitCode=1}
