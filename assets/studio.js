// Presentation layer. The original teaching and scoring data stay separate.
document.body.dataset.design=c.design
const root=$('view'),nav=document.querySelector('nav'),foot=document.querySelector('footer')
const el=(tag,cls,parent,html='')=>{
 const node=document.createElement(tag);node.className=cls;node.innerHTML=html;parent.append(node);return node
}
const icon=path=>'<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8"><path d="'+path+'"/></svg>'
const closeIcon=icon('M6 6l12 12M18 6L6 18')
const arrow=icon('M4 12h16m-7-7 7 7-7 7')
const menu=el('dialog','contents',document.body)
const heading=el('div','mast',document.body,'<span class="courseName">'+safe(c.course)+'</span><span id="topic"></span>')
const openMenu=el('button','catalog',heading,icon('M3 6h18M3 12h18M3 18h18')+'目录')
openMenu.onclick=()=>menu.showModal()
heading.prepend(openMenu)
el('button','dismiss',menu,closeIcon).onclick=()=>menu.close()
menu.querySelector('button').ariaLabel='关闭目录'
el('h2','',menu,safe(c.title))
pages.forEach((q,i)=>{
 const button=el('button','chapter',menu,'<span>'+String(i+1).padStart(2,'0')+'</span> '+safe(q.title))
 button.onclick=()=>{menu.close();show(i)}
})
menu.append(nav);$('toc').hidden=$('theme').hidden=$('mode').hidden=true
nav.querySelector('b').hidden=true
$('full').onclick=async()=>{menu.close();try{await(document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen())}catch{$('full').textContent='此浏览器不支持全屏'}}
const full=el('button','projection',heading,icon('M9 4H4v5M15 4h5v5M4 15v5h5M20 15v5h-5'))
full.ariaLabel='切换全屏';full.title='全屏';full.onclick=$('full').onclick
document.body.prepend(heading)
const seq=el('div','sequence',foot)
pages.forEach((p,i)=>{const btn=el('button','',seq);btn.ariaLabel='第 '+(i+1)+' 页';btn.title=p.title;btn.onclick=()=>show(i)})
$('counter').after(seq)
$('prev').innerHTML=arrow;$('prev').ariaLabel='上页'
$('next').innerHTML=arrow;$('next').ariaLabel='下页'
const stateByPage=new Map()
const num=x=>String(+x.toFixed(2))
const fmt=x=>Math.abs(x-(+x.toFixed(2)))>1e-8?'≈ '+num(x):num(x)
const axisColor=['var(--hot)','var(--cold)']
function paint(p,i){
 const m=p.scene||{},copy=root.querySelector('.copy'),layout=root.querySelector('.layout')
 const state=stateByPage.get(i)||{};stateByPage.set(i,state)
 const kind=m.kind||'plain'
 document.body.dataset.scene=kind
 root.classList.add('deck',kind)
 if(m.reverse)root.classList.add('reverse')
 if(m.wide)root.classList.add('wide')
 if(!i)root.classList.add('opening')
 $('topic').textContent=c.title===p.title?'':c.title
 Array.from(seq.children).forEach((x,j)=>x.className=j<i?'past':j===i?'current':'')
 Array.from(menu.querySelectorAll('.chapter')).forEach((x,j)=>x.classList.toggle('current',i===j))
 $('counter').textContent=String(i+1).padStart(2,'0')+' / '+String(pages.length).padStart(2,'0')
 $('step').innerText='下一步'
 if(p.ask){
   const dlg=el('dialog','answer',root)
   const close=el('button','dismiss',dlg,closeIcon)
   close.ariaLabel='返回课堂';close.onclick=()=>dlg.close()
   el('h2','',dlg,safe(p.title))
   el('div','recap',dlg,safe(p.text))
   const recall=[]
   if(kind==='pair')m.labels.forEach((l,j)=>recall.push(l+'　'+m.values[j]))
   if(kind==='sample')m.labels.forEach((l,j)=>recall.push(l+'　'+m.groups[j].join('、')+'（'+m.unit+'）'))
   if(kind==='mix')recall.push(m.labels.map((l,j)=>l+'组均值 '+m.means[j]+m.unit).join('，')+'，共 '+m.n+' 份。')
   if(m.tickets)m.tickets.forEach((v,j)=>recall.push(p.ask.choices[j].label+'　'+v))
   if(kind==='swap')m.values.forEach((v,j)=>recall.push(m.labels[j]+'　'+m.before+v+m.after))
   if(recall.length)el('div','recall',dlg,safe(recall.join('\n')))
   dlg.append($('widget'))
   el('div','challenge',copy,safe(p.ask.prompt))
   const action=kind==='swap'?'写下你的解读':kind==='mix'?'写下规律':kind==='sample'?'写下我的判断':m.tickets?'我还有别的想法':c.design==='Ink'?'写下我的读法':'写下我的判断'
   const trigger=el('button','engage',copy,(responses.get(i)?.phase?'回看作答':action)+arrow)
   trigger.onclick=()=>{
     if(kind==='explore'){
       let hint=dlg.querySelector('.recall')
       if(!hint){hint=el('div','recall',dlg);dlg.querySelector('.recap').after(hint)}
       const f=state.frame
       hint.textContent=[...m.controls.map((a,i)=>a.label+' '+a.values[state.values[i]]),f.text,
         ...(f.cells||[]).map(x=>x.value+' '+x.tag),...(f.bars||[]).map(x=>x.label+' '+x.value+m.scale.unit)].join('　')
     }
     if(kind==='lines'||kind==='mix'||kind==='split'){
       let hint=dlg.querySelector('.recall')
       if(!hint){hint=el('div','recall',dlg);dlg.querySelector('.recap').after(hint)}
       hint.textContent=kind==='lines'?m.axis+' '+state.x+'　'+m.labels.map((v,j)=>v+' '+fmt(m.lines[j][0]*state.x+m.lines[j][1])+m.unit).join('，'):kind==='mix'?recall[0]+'\n'+root.querySelector('.slider span').textContent+'，均值 '+root.querySelector('.big').textContent:root.querySelector('.explain').textContent
     }
     dlg.showModal()
   }
   dlg.onclose=()=>{trigger.innerHTML=(responses.get(i)?.phase?'回看作答':action)+arrow}
 }
 if(!m.kind)return
 const frame=el('div','scene',layout)
 const panel=el('div','panel',frame)
 if(m.caption)el('div','caption',frame,safe(m.caption))
 if(kind==='explore'){
   const controls=m.controls,defaults=()=>controls.map(a=>a.initial)
   state.values??=defaults()
   const head=el('div','xpHead',panel),status=el('span','',head)
   const reset=el('button','xpReset',head,'还原')
   const ui=el('div','xpInputs',panel),view=el('section','xpView',panel)
   view.setAttribute('aria-live','polite')
   const choose=(i,v)=>{state.values[i]=v;render()}
   const sync=controls.map((a,i)=>{
     const block=el('div','xpBlock',ui),row=el('div','xpRow',block)
     const label=el('b','xpLabel',row,safe(a.label))
     if(a.type==='tabs'){
       const group=el('div','xpTabs',block)
       const tabs=a.values.map((v,j)=>{
         const b=el('button','',group,safe(v))
         b.onclick=()=>choose(i,j)
         return b
       })
       return v=>tabs.forEach((b,j)=>b.setAttribute('aria-pressed',j===v))
     }
     const value=el('span','xpValue',row)
     if(a.type==='steps'){
       const row2=el('div','xpSteps',block),prev=el('button','',row2,'← 上一步')
       const info=el('span','',row2),next=el('button','',row2,'下一步 →')
       prev.onclick=()=>choose(i,state.values[i]-1)
       next.onclick=()=>choose(i,state.values[i]+1)
       return v=>{
         prev.disabled=v===0;next.disabled=v===a.values.length-1
         value.textContent=a.values[v];info.textContent=(v+1)+' / '+a.values.length
       }
     }
     const range=el('input','xpRange',block)
     range.type='range';range.min=0;range.max=a.values.length-1;range.step=1;range.ariaLabel=a.label
     range.oninput=()=>choose(i,+range.value)
     return v=>{range.value=v;range.setAttribute('aria-valuetext',a.values[v]);value.textContent=a.values[v]}
   })
   function render(){
     const index=controls.reduce((n,a,i)=>n*a.values.length+state.values[i],0)
     const f=m.frames[index]
     state.frame=f
     sync.forEach((set,i)=>set(state.values[i]))
     status.textContent=controls.map((a,i)=>a.values[state.values[i]]).join('  ·  ')
     reset.disabled=controls.every((a,i)=>state.values[i]===a.initial)
     view.replaceChildren()
     if(f.image){const img=el('img','xpArt',view);img.src=c.art[f.image];img.alt=f.alt}
     const text=el('div','xpText',view)
     if(f.mark){
       const start=f.text.indexOf(f.mark)
       text.append(f.text.slice(0,start));el('mark','',text,safe(f.mark))
       text.append(f.text.slice(start+f.mark.length))
     }else text.textContent=f.text
     if(f.cells){
       const grid=el('div','xpCells',view)
       grid.style.setProperty('--cols',Math.min(8,f.cells.length))
       f.cells.forEach(cell=>{
         const b=el('div','xpCell '+cell.tone,grid)
         el('b','',b,safe(cell.value))
         if(cell.tag)el('small','',b,safe(cell.tag))
       })
     }
     if(f.bars)for(const item of f.bars){
       const b=el('div','xpBar',view)
       el('span','',b,safe(item.label))
       const track=el('div','xpTrack',b)
       el('i','',track).style.width=(100*item.value/m.scale.max)+'%'
       el('b','',b,safe(String(item.value)+m.scale.unit))
     }
     el('div','xpNote',view,safe(f.note))
   }
   reset.onclick=()=>{state.values=defaults();render()}
   render()
 }
 /* OPTIONAL_CONV */
 if(kind==='image'){
   const img=el('img','',panel);img.src=c.art[m.key];img.alt=m.alt
   if(m.tickets){
     const row=el('div','tickets',panel)
     m.tickets.forEach((v,j)=>{
       const b=el('button','ticket',row,'<small>'+safe(p.ask.choices[j].label)+'</small><b>'+safe(v)+'</b>')
       b.onclick=()=>{copy.querySelector('.engage').click();const r=$('options').querySelectorAll('input')[j];if(r.disabled)$('revise').click();r.click()}
     })
   }
 }
 if(kind==='pair')m.labels.forEach((label,j)=>el('section','pairitem',panel,'<small>'+safe(label)+'</small><div>'+safe(m.values[j])+'</div>'))
 if(m.wide){copy.after(frame);for(const e of [...copy.querySelectorAll('.challenge,.engage')])layout.append(e)}
 if(kind==='swap'){
   const quote=el('blockquote','',panel),row=el('div','switch',panel)
   const set=j=>{state.pick=j;quote.innerHTML=safe(m.before)+'<mark>'+safe(m.values[j])+'</mark>'+safe(m.after);Array.from(row.children).forEach((b,k)=>b.setAttribute('aria-pressed',k===j))}
   m.labels.forEach((name,j)=>{el('button','',row,safe(name)).onclick=()=>set(j)})
   set(state.pick??0)
 }
 if(kind==='split'){
   const selected=state.selected??=new Set()
   const big=el('div','big',panel),grid=el('div','pieces',panel),log=el('div','explain',panel)
   grid.style.gridTemplateColumns='repeat('+Math.min(m.parts,5)+',1fr)'
   function update(){
     const n=selected.size
     big.innerHTML='<span>'+safe(m.labels[0])+'</span> '+fmt(n*m.total/m.parts)+' <small>'+safe(m.unit)+'</small>'
     log.textContent=m.labels[0]+' '+n+' 份　'+m.labels[1]+' '+(m.parts-n)+' 份，共 '+m.total+' '+m.unit
     Array.from(grid.children).forEach((b,j)=>b.setAttribute('aria-pressed',selected.has(j)))
   }
   for(let j=0;j<m.parts;j++){
     const b=el('button','piece',grid,fmt(m.total/m.parts))
     b.ariaLabel='第 '+(j+1)+' 份，'+b.innerText+m.unit
     b.onclick=()=>{if(selected.has(j))selected.delete(j);else selected.add(j);update()}
   }
   update()
 }
 if(kind==='lines'||kind==='mix'){
   const isMix=kind==='mix',a=isMix?1:m.start,b=isMix?m.n-1:m.end
   const chart=el('div','live',panel),row=el('label','slider',panel)
   const label=el('span','',row),slider=el('input','',row)
   slider.type='range';slider.min=a;slider.max=b;slider.step=isMix?1:m.step;slider.value=state.x??(isMix?m.first:m.initial)
   const reset=el('button','reset',panel,'复位')
   reset.onclick=()=>{slider.value=isMix?m.first:m.initial;slider.oninput()}
   slider.oninput=()=>{
     const x=state.x=+slider.value
     if(isMix){
       const [u,v]=m.means,y=m.n-x,avg=(x*u+y*v)/m.n
       label.textContent=m.labels[0]+' × '+x+'　'+m.labels[1]+' × '+y
       chart.innerHTML='<div class="big">'+fmt(avg)+' <small>'+safe(m.unit)+'</small></div><div class="mixset">'+Array.from({length:m.n},(_,j)=>'<div style="background:'+axisColor[+(j>=x)]+'">'+(j<x?u:v)+'</div>').join('')+'</div><div class="explain">('+u+' × '+x+' + '+v+' × '+y+') ÷ '+m.n+'</div>'
     }else{
       const X=n=>60+450*(n-a)/(b-a),calc=([s,t],n)=>s*n+t
       const ys=m.lines.flatMap(l=>[calc(l,a),calc(l,b)]),min=Math.min(0,...ys),max=Math.max(0,...ys)
       const Y=n=>285-240*(n-min)/(max-min||1)
       label.textContent=m.axis+'　'+x
       chart.innerHTML='<svg role="img" aria-label="两条直线及当前数值" viewBox="0 0 555 340" style="color:inherit;font:18px sans-serif">'+
       [0,.25,.5,.75,1].map(r=>'<path d="M60 '+(285-240*r)+'h450" stroke="currentColor" opacity=".22"/><text x="50" y="'+(291-240*r)+'" fill="currentColor" text-anchor="end">'+num(min+r*(max-min))+'</text>').join('')+
       '<text x="60" y="25" fill="currentColor">'+safe(m.unit)+'</text><path d="M'+X(x)+' 42V285" stroke="currentColor" stroke-dasharray="6 5"/>'+
       [a,(a+b)/2,b].map(k=>'<text x="'+X(k)+'" y="317" fill="currentColor" text-anchor="middle">'+num(k)+'</text>').join('')+
       m.lines.map((l,j)=>'<path d="M60 '+Y(calc(l,a))+'L510 '+Y(calc(l,b))+'" stroke="'+axisColor[j]+'" stroke-width="5"/><circle cx="'+X(x)+'" cy="'+Y(calc(l,x))+'" r="'+(j?6:10)+'" fill="'+axisColor[j]+'"/>').join('')+'</svg><div class="legend">'+m.labels.map((v,j)=>'<span><i style="background:'+axisColor[j]+'"></i>'+safe(v)+' '+fmt(calc(m.lines[j],x))+safe(m.unit)+'</span>').join('')+'</div>'
     }
   };slider.oninput()
 }
 if(kind==='sample'){
   const max=Math.max(...m.groups.flat(),1)
   const bars=el('div','bars',panel)
   m.groups.forEach((g,j)=>{
     const group=el('div','group',bars)
     group.style.flex=g.length
     group.style.setProperty('--bar',axisColor[j])
     g.forEach((v,k)=>{
       const col=el('div','col',group)
       const bar=el('div','shaft',col,'<strong>'+v+'</strong>')
       bar.style.height=78*v/max+'%'
       const person=el('div','person',col,'<i></i><b></b>')
       person.style.setProperty('--tilt',((k%3)-1)*7+'deg')
     })
     el('div','groupname',group,safe(m.labels[j]))
   })
   el('div','barUnit',panel,safe(m.unit))
   if(m.flatten){
     const toggle=el('button','flatten',panel)
     function redraw(){
       toggle.innerText=state.flat?'还原个人记录':'把每组均分'
       Array.from(bars.children).forEach((g,j)=>{
         const list=m.groups[j],mean=list.reduce((s,v)=>s+v,0)/list.length
         g.querySelectorAll('.shaft').forEach((x,k)=>{const h=state.flat?mean:list[k];x.style.height=78*h/max+'%';x.firstChild.textContent=fmt(h)})
       })
     }
     toggle.onclick=()=>{state.flat=!state.flat;redraw()};redraw()
   }
 }
}
