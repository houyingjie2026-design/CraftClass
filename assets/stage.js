(()=>{
const c=window.LESSON,$=x=>document.getElementById(x),safe=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const pages=c.slides||[{type:'cover',title:c.title,text:c.goal},...c.labs.flatMap(l=>[{type:'question',title:l.title,text:l.teach.question,items:[l.teach.explain,l.teach.example]},{type:'quiz',title:'试一试',text:l.teach.check,items:[l.teach.answer]}]),{type:'summary',title:'课后任务',text:c.intro||c.goal}]
let pos=Math.max(0,Math.min(pages.length-1,parseInt(location.hash.slice(2)) -1||0)),tick,sec=0,running=false
const themes=['Academic','Science','Literature','Laboratory','Blackboard']
document.body.innerHTML='<nav><b>课匠　/　'+safe(c.course)+'</b><select id="toc" aria-label="页面目录">'+pages.map((x,i)=>'<option value="'+i+'">'+(i+1)+'　'+safe(x.title)+'</option>').join('')+'</select><select id="theme" aria-label="配色主题">'+themes.map((t,i)=>'<option value="'+t+'">'+['学术','理工','人文','实验室','黑板'][i]+'</option>').join('')+'</select><button id="time">计时 0 s</button><button id="full">全屏</button><button id="mode">投屏</button></nav><progress id="meter"></progress><main id="view"></main><footer><span id="counter"></span><a href="作业.html">作业</a><button id="prev">← 上页</button><button id="step">揭晓</button><button class="primary" id="next">下页 →</button></footer>'
if(c.standalone)document.querySelector('footer a').remove()
const responses=new Map()
$('time').onclick=()=>{running=!running;$('time').textContent=(running?'暂停 ':'继续 ')+sec+' s'}
setInterval(()=>{if(running)$('time').textContent='暂停 '+(++sec)+' s'},1000)
$('theme').value=c.theme||themes[0];$('theme').onchange=()=>document.body.className=$('theme').value;$('theme').onchange()
$('full').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()
$('mode').onclick=()=>{$('mode').textContent=document.body.classList.toggle('quiet')?'退出投屏':'投屏'}
$('toc').onchange=()=>show(+$('toc').value);$('prev').onclick=()=>show(pos-1);$('next').onclick=()=>show(pos+1)
$('step').onclick=()=>{const x=document.querySelector('.part[hidden]');if(x){x.hidden=false;x.scrollIntoView({block:'nearest'})}$('step').hidden=!document.querySelector('.part[hidden]')}
document.onkeydown=e=>{if(document.querySelector('dialog[open]'))return;if(/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)||e.key===' '&&/BUTTON|SUMMARY/.test(e.target.tagName))return;if(e.key==='ArrowRight')c.design&&!$('step').hidden?$('step').click():show(pos+1);if(e.key==='ArrowLeft')show(pos-1);if(e.key===' '){e.preventDefault();$('step').click()}}
function figure(v){
 if(!v)return ''
 const note='<figcaption>'+safe(v.caption)+'</figcaption>'
 if(v.type==='quote')return '<figure class="excerpt"><blockquote>'+safe(v.text)+'</blockquote>'+note+'</figure>'
 const max=Math.max(...v.values)
 return '<figure class="chart">'+note+v.values.map((x,i)=>'<div class="measure"><span>'+safe(v.labels[i])+'</span><strong>'+x+' '+safe(v.unit)+'</strong><div><i style="width:'+100*(x/max)+'%"></i></div></div>').join('')+'</figure>'
}
function show(i){
if(i<0||i>=pages.length)return;clearInterval(tick);tick=null;pos=i;const p=pages[i],t=p.type,a=(p.items||[]).map(safe)
$('toc').value=i;$('meter').value=(i+1)/pages.length;$('counter').textContent=(i+1)+' / '+pages.length;$('prev').disabled=!i;$('next').disabled=i===pages.length-1
let lead='<p>'+safe(p.text)+'</p>',rest=a.map(x=>'<section class="part" hidden>'+x+'</section>').join('')
if(t==='comparison')rest='<article>'+a.map(x=>'<section>'+x+'</section>').join('')+'</article>'
if(t==='reading'){lead='<blockquote>'+safe(p.text)+'</blockquote>';rest=a.map(x=>{let [word,note]=x.split('｜');return '<details><summary>'+word+'</summary>'+ (note||'')+'</details>'}).join('')}
if(t==='diagram'||t==='timeline')rest='<ol class="flow">'+a.map(x=>'<li>'+x+'</li>').join('')+'</ol>'
if(t==='code')lead='<pre>'+safe(p.text).replace(/\b(for|if|while|return|else|def)\b/g,'<mark>$1</mark>')+'</pre>'
if(t==='cover')rest=!c.audience?'':'<section>'+safe(c.audience)+'</section>'
const visual=figure(p.visual)
$('view').className=t+(visual?' illustrated':'')
$('view').innerHTML='<div class="layout"><div class="copy"><h1>'+safe(p.title)+'</h1>'+lead+rest+'</div>'+visual+'</div><div id="widget"></div>'
$('step').hidden=!document.querySelector('.part[hidden]')
if(p.ask)activity(p.ask,i)
if(t==='function_plot')plot()
if(t==='simulation')cpu()
if(c.design)paint(p,i)
if(typeof prepareDiscussion==='function')prepareDiscussion(p,i)
scrollTo(0,0)
}
function activity(q,i){
 const box=$('widget'),opts=q.choices||[]
 const state=responses.get(i)||{value:'',pick:-1,phase:0,paper:false}
 responses.set(i,state)
 const options=opts.map((o,j)=>'<label><input type="radio" name="pick" value="'+j+'"> '+safe(o.label)+'</label>').join('')
 box.innerHTML='<div class="response"><label for="idea"><strong>'+safe(q.prompt)+'</strong></label>'+
 '<div id="options">'+options+'</div><textarea id="idea" rows="2" maxlength="4000" placeholder="写下想法和依据，翻页时保留，刷新后清空"></textarea>'+
 '<div class="row"><button class="primary" id="submitIdea">看反馈</button><button id="oral">已在纸上或口头回答</button></div>'+
 '<div aria-live="polite" id="clue"></div><div class="row"><button id="revise">再想一次</button><button id="compare">对照参考</button></div>'+
 '<section aria-live="polite" id="sample" hidden></section></div>'
 const input=$('idea'),choices=Array.from(box.querySelectorAll('input'))
 input.value=state.value
 input.oninput=()=>{state.value=input.value;sync()}
 choices.forEach((x,j)=>{
   x.checked=j===state.pick
   x.onchange=()=>{state.pick=j;sync()}
 })
 function sync(){
   const done=state.phase>0, current=opts[state.pick], ready=!opts.length||!!current
   input.readOnly=done
   choices.forEach(x=>x.disabled=done)
   $('submitIdea').disabled=!ready||!state.value.trim()
   $('submitIdea').hidden=$('oral').hidden=done
   $('oral').disabled=!ready
   $('clue').textContent=done?(current?.hint||q.hint||'先检查自己有没有给出依据，再和参考思路对照。'):''
   $('compare').hidden=state.phase!==1
   $('revise').hidden=!done
   $('sample').hidden=state.phase!==2
   $('sample').textContent=state.phase===2?q.model:''
   input.hidden=done&&state.paper&&!state.value.trim()
 }
 function submit(paper){
   state.phase=1;state.paper=paper;sync()
   $('clue').scrollIntoView({block:'nearest'})
 }
 $('submitIdea').onclick=()=>submit(false)
 $('oral').onclick=()=>submit(true)
 $('revise').onclick=()=>{state.phase=0;sync();input.focus()}
 $('compare').onclick=()=>{state.phase=2;sync();$('sample').scrollIntoView({block:'nearest'})}
 sync()
}

function plot(){
$('widget').innerHTML='<article><svg id="chart" viewBox="0 0 550 345"></svg><div><b>蓝色割线　·　橙色切线</b><p>Δq <input aria-label="产量增量" id="delta" type="range" min="0" max="4" step=".05" value="3"></p><div id="numbers"></div><math display="block"><mfrac><mrow><mi>ΔC</mi></mrow><mi>Δq</mi></mfrac><mo>→</mo><msup><mi>C</mi><mo>′</mo></msup><mo>(</mo><mn>4</mn><mo>)</mo></math></div></article>'
$('delta').oninput=()=>{let h=+$('delta').value,f=x=>x*x+3*x+20,X=x=>50+50*x,Y=y=>300-1.75*y
let svg='<path d="M50 10V300H535" stroke="currentColor" fill="none"/><g font-size="16" fill="currentColor"><text x="6" y="17">成本</text><text x="497" y="338">产量</text>'
for(let x=0;x<=9;x++)svg+='<text x="'+X(x)+'" y="320">'+x+'</text>'
for(let y=0;y<=150;y+=30)svg+='<text x="13" y="'+Y(y)+'">'+y+'</text>'
svg+='</g><polyline fill="none" stroke="currentColor" stroke-width="3" points="'+Array.from({length:91},(_,j)=>X(j/10)+','+Y(f(j/10))).join(' ')+'"/>'
for(let m of [11,11+h])svg+='<line x1="100" y1="'+Y(48-3*m)+'" x2="500" y2="'+Y(48+5*m)+'" stroke="'+(m===11?'#e57927':'#3782fa')+'" stroke-width="4"/>'
for(let x of [4,4+h])svg+='<circle cx="'+X(x)+'" cy="'+Y(f(x))+'" r="6" fill="var(--a)"/>'
$('chart').innerHTML=svg;$('numbers').innerHTML='Δq = '+h+'　ΔC = '+(h*(11+h)).toFixed(4)+' 元<p>平均变化率　'+(h?(11+h).toFixed(2):'差商无定义')+'</p><b>瞬时变化率　11 元／件</b>'};$('delta').oninput()}
function cpu(){
$('widget').innerHTML='<div class="row">'+['A','B','C','时间片'].map((n,i)=>'<label>'+n+' <input type="number" min="1" max="20" id="p'+i+'" value="'+[8,4,2,2][i]+'"></label>').join('')+'<select id="alg"><option>FCFS</option><option>SJF</option><option>RR</option></select></div><div id="gantt"></div><div class="row"><button id="one">单步</button><button id="play">播放</button><button id="reset">归零</button><button id="all">完成并比较</button><span id="stamp"></span></div><div id="stats"></div>'
let t=0,algs=['FCFS','SJF','RR'],mean=a=>(a.reduce((x,y)=>x+y,0)/a.length).toFixed(2)
function stop(){clearInterval(tick);tick=null;$('play').textContent='播放'}
function render(){let v=[0,1,2,3].map(i=>+$('p'+i).value)
if(!v.every(x=>Number.isInteger(x)&&x>=1&&x<=20)){stop();$('stats').textContent='请输入 1 至 20 的整数';$('gantt').innerHTML='';return}
let q=v.pop(),r=schedule(v,$('alg').value,q),n=r.trace.length;t=Math.min(n,t);let run=r.trace.slice(0,t)
let bars=[];run.forEach((x,j)=>{if(!j||x!==run[j-1])bars.push([x,1,j]);else bars.at(-1)[1]++})
$('gantt').innerHTML='<div class="track">'+bars.map(([x,w,j])=>'<div title="'+ 'ABC'[x]+' '+j+'–'+(j+w)+'" style="width:'+100*w/n+'%;background:'+['#85cdfa','#ffc472','#68dbc2'][x]+'">'+(w/n>.045?'ABC'[x]:'')+'</div>').join('')+'</div>'
$('stamp').textContent='t = '+t+' / '+n+(t?'　刚执行 '+ 'ABC'[run.at(-1)]:'')
$('stats').innerHTML='<table><tr><th>进程</th><th>剩余</th><th>累计等待</th><th>首次响应</th><th>周转</th></tr>'+v.map((x,i)=>{let used=run.filter(y=>y===i).length;return '<tr><td>'+ 'ABC'[i]+'</td><td>'+(x-used)+'</td><td>'+(Math.min(t,r.end[i])-used)+'</td><td>'+(used?r.first[i]:'—')+'</td><td>'+(used===x?r.end[i]:'—')+'</td></tr>'}).join('')+'</table>'
if(t===n){stop();$('stats').innerHTML+='<small>平均等待 / 平均响应 / 平均周转</small><div class="row">'+algs.map(a=>{let z=schedule(v,a,q);return '<b>'+a+'　'+[z.wait,z.first,z.end].map(mean).join(' / ')+'</b>'}).join('')+'</div>'}}
$('one').onclick=()=>{stop();t++;render()};$('play').onclick=()=>{if(tick)return stop();$('play').textContent='暂停';tick=setInterval(()=>{t++;render()},430)}
$('reset').onclick=()=>{stop();t=0;render()};$('all').onclick=()=>{t=100;render()};for(let n of ['alg','p0','p1','p2','p3'])$(n).oninput=$('reset').onclick;render()}
/* STUDIO */
/* DISCUSSION */
show(pos)
})()
