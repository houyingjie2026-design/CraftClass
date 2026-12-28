const $=id=>document.getElementById(id), all=q=>[...document.querySelectorAll(q)],pages=all('main > section')
let current=0
function grain(){
let g=document.createElement('canvas');g.width=g.height=220
let ctx=g.getContext('2d'),d=ctx.createImageData(220,220)
for(let i=0;i<d.data.length;i+=4){
 let v=Math.random()*255;d.data[i]=d.data[i+1]=d.data[i+2]=v;d.data[i+3]=Math.random()<.36?160:30
}
ctx.putImageData(d,0,0);document.documentElement.style.setProperty('--grain','url('+g.toDataURL()+')')
}
grain()
pages.forEach((el,i)=>{
 for(let root of [$('dots'),document.querySelector('nav')]){
 let b=document.createElement('button'),t=el.dataset.name;b.title=t;b.setAttribute('aria-label',t)
 if(root!==$('dots'))b.textContent=(i+1)+'　'+t
 b.onclick=()=>go(i);root.append(b)
 }
})
function go(n){
 document.dispatchEvent(new Event('pageleave'))
 if($('menu').open)$('menu').close()
 current=Math.max(0,Math.min(n,pages.length-1))
 pages.forEach((el,i)=>{el.hidden=i!==current;for(let root of [$('dots'),document.querySelector('nav')])root.children[i].toggleAttribute('aria-current',current===i)})
 $('count').textContent=(current+1)+' / '+pages.length
 $('prev').disabled=!current
 let last=current===pages.length-1
 $('next').title=last?'回到首页':'下一页（→）';$('next').setAttribute('aria-label',last?'回到首页':'下一页');$('next').classList.toggle('again',last)
 try{history.replaceState(null,'','#p'+(current+1))}catch{};window.scrollTo(0,0)
}
$('prev').onclick=()=>go(current-1);$('next').onclick=()=>go((current+1)%pages.length)
$('toc').onclick=()=>$('menu').showModal()
$('menu').onclick=e=>{if(e.target===$('menu')&&e.clientX<$('menu').getBoundingClientRect().left)$('menu').close()}
$('fs').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{$('fs').hidden=true}}
if(!document.fullscreenEnabled)$('fs').hidden=true
document.addEventListener('keydown',e=>{
 if($('menu').open||e.altKey||e.ctrlKey||e.metaKey||e.target.matches('input'))return
 if(e.key==='ArrowRight')go(current+1)
 if(e.key==='ArrowLeft')go(current-1)
 if(e.key==='f'||e.key==='F')$('fs').click()
})

go(parseInt(location.hash.slice(2))-1||0)
