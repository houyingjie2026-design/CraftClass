let paused=false,grass=false,exposed=false,balanced=false,timer=null
document.addEventListener('pageleave',stop)
$('change').onclick=()=>{
 grass=!grass;$('backdrop').setAttribute('href',grass?'#field':'#sofa')
 document.querySelector('.cover').setAttribute('aria-label','同一只黑猫趴在'+(grass?'草地':'沙发')+'上')
 $('guess').textContent=grass?'狗':'猫'
 $('story').innerHTML=grass?'猫一动没动，模型却把它认成了狗。<br>它怎么会看走眼？':'相册把这张照片分到了「猫」那一栏。<br>如果把沙发换成草地呢？'
 $('change').querySelector('span').textContent=grass?'换回沙发':'换成草地'
}
function photo(cat,sofa,i,labeled=false,alt=false){
 let name=cat?'猫':'狗',bg=sofa?'沙发':'草地',crop=[78,17,130,48,103][i%5],y=[169,182,127,155][i%4]
 return '<svg preserveAspectRatio="xMidYMid slice" viewBox="'+crop+' '+y+' 506 355" role="img" aria-label="'+bg+(labeled&&!exposed?'':('上的'+name))+'"><use href="#'+(sofa?'sofa':'field')+'"/><g class="pet" transform="'+(i%3===1?'translate(670 0) scale(-1 1)':'')+'"><use href="#'+(cat?'cat':'dog')+(alt?'2':'')+'"/></g></svg>'
}
function samples(){
 let truth=[1,0,1,1,0,0,0,1,0,1],miss=balanced?[0,2,4,6,9]:[2,6]
 $('strip').innerHTML=truth.map((x,i)=>{
 let ok=!miss.includes(i)
 return '<div class="photo" style="--tilt:'+[-1,1,-.3,.9,-1.3][i%5]+'deg">'+photo(x,ok?x:!x,i,true,[1,3,6,7,8].includes(i))+'<span class="'+(ok?'':'wrong')+'">'+(ok?'✓':'✕')+' '+(x?'猫':'狗')+'</span></div>'
 }).join('')
 $('strip').classList.toggle('hiddenPets',!exposed)
 $('reveal').textContent=exposed?'再遮起来':'揭开照片'
 $('switchSet').hidden=!exposed
 $('switchSet').textContent=balanced?'看原来那批':'换一批照片'
 $('bias').textContent=exposed?(balanced?'只猜对 5 张。猫狗换了地方，靠背景猜就不灵了。':'猜对了 8 张。网络也可能学会这条捷径，因为它能让训练时的错误变少。'):'先猜一猜，十张里能猜对几张？'
}
$('reveal').onclick=()=>{exposed=!exposed;samples()}
$('switchSet').onclick=()=>{balanced=!balanced;samples()}
samples()
all('.prints').slice(0,2).forEach((el,i)=>el.innerHTML=photo(!i,1,i,false,i)+photo(i,0,i+2,false,i))
const tr=[68,76,83,89,92,93,94,95,95,96,96,97,97,98,98,98,99,99,99,99],va=[65,73,81,86,90,89,89,88,87,86,87,86,85,85,84,85,84,83,83,82]
const ink='#202330',red='#b83e1f',green='#006450',best=va.indexOf(Math.max(...va))+1
const line=(x,y,X,Y,color='#d2d2c2',w=1,dash='')=>'<line x1="'+x+'" y1="'+y+'" x2="'+X+'" y2="'+Y+'" stroke="'+color+'" stroke-width="'+w+'" stroke-dasharray="'+dash+'"/>'
const label=(x,y,t,col=ink,sz=21,anchor='middle',w=550)=>'<text font-size="'+sz+'" font-weight="'+w+'" x="'+x+'" y="'+y+'" fill="'+col+'" text-anchor="'+anchor+'">'+t+'</text>'
const circle=(x,y,r,c)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+c+'" stroke="#fffdf3" stroke-width="3"/>'
const curve=(data,x,y,col,dash='',width=5)=>'<polyline points="'+data.map((v,i)=>x(i+1)+','+y(v)).join(' ')+'" fill="none" stroke="'+col+'" stroke-width="'+width+'" stroke-linejoin="round" stroke-linecap="round" stroke-dasharray="'+dash+'"/>'
const X=i=>87+30*(i-1),Y=v=>359-7.45*(v-60)
function draw(n){
 n=Number(n);$('epoch').value=n
 let t=tr[n-1],v=va[n-1]
 $('training').textContent=t+'%';$('validation').textContent=v+'%'
 $('round').textContent='第 '+n+' 轮';$('keep').textContent='留下第 '+n+' 轮'
 $('explain').textContent='按验证准确率选一个模型，再核对。'
 let a=line(128,19,172,19,red,5)+label(186,27,'训练集',red,22,'start')+line(349,19,397,19,green,5,'11 5')+label(414,27,'验证集',green,22,'start')
 for(let i=60;i<=100;i+=10)a+=line(X(1),Y(i),X(20),Y(i))+label(70,Y(i)+7,i+'%',ink,20,'end')
 for(let i of [1,5,10,15,20])a+=label(X(i),394,i,ink,20)
 a+=label(368,429,'训练轮数')+curve(tr,X,Y,red)+curve(va,X,Y,green,'10 9')+line(X(n),48,X(n),360,ink,2,'4 4')+circle(X(n),Y(t),8,red)+circle(X(n),Y(v),8,green)
 let dir=n>15?-1:1
 for(let [z,c,aY] of [[t,red,-18],[v,green,33]]){
 let tx=X(n)+dir*45,ty=Y(z)+aY+(c===red?(n<=3?-77:n===4?-42:n<=9?-12:-5):n>3?10:0)
 a+='<rect x="'+(tx-35)+'" y="'+(ty-21)+'" width="70" height="28" fill="#fffdf3"/>'+label(tx,ty,z+'%',c,23,'middle',740)
 }
 $('chart').innerHTML=a
 $('chart').setAttribute('aria-label','第 '+n+' 轮，训练准确率 '+t+'%，验证准确率 '+v+'%。')
}
function stop(){paused=false;clearInterval(timer);timer=null;$('run').textContent='▶';$('run').title='从第一轮播放';$('run').setAttribute('aria-label',$('run').title)}
$('run').onclick=()=>{
 if(timer){stop();paused=true;$('run').title='继续播放';$('run').setAttribute('aria-label','继续播放');return}
 if(!paused)draw(1);paused=false;$('run').textContent='Ⅱ';$('run').title='暂停';$('run').setAttribute('aria-label','暂停')
 timer=setInterval(()=>{draw(+$('epoch').value+1);if(+$('epoch').value>=20)stop()},430)
}
$('epoch').oninput=e=>{stop();draw(e.target.value)}
function seek(e){
 let p=new DOMPoint(e.clientX,e.clientY).matrixTransform($('chart').getScreenCTM().inverse())
 stop();draw(Math.min(20,Math.max(1,1+Math.round((p.x-87)/30))))
}
$('chart').onpointerdown=e=>{$('chart').setPointerCapture(e.pointerId);seek(e)}
$('chart').onpointermove=e=>{if($('chart').hasPointerCapture(e.pointerId))seek(e)}
$('keep').onclick=()=>{
 stop();let n=+$('epoch').value,v=va[n-1]
 $('explain').textContent=n===best?'选对了。第 5 轮认对 90 张，是验证成绩最好的一轮。第 20 轮只认对 82 张。':'这一轮认对 '+v+' 张。第 5 轮认对 90 张，多认对 '+(90-v)+' 张。把圆点拖到第 5 轮看看。'
}
draw(20)
function early(w){
 let last=best+w,x=n=>30+50*(n-1),y=v=>139-(v-65)*3.92
 $('wait').textContent=w
 let a=curve(va.slice(0,last),x,y,green,'',3)
 for(let i=1;i<=10;i++){
 let c=i>last?'#818981':i===best?green:i===last?red:ink
 a+=label(x(i),179,i,c,19)
 if(i<=last)a+=circle(x(i),y(va[i-1]),7,c)+label(x(i),y(va[i-1])-14,va[i-1]+'%',c,16,'middle',680)
 }
 $('early').innerHTML=a+label(255,205,'训练轮数',ink,16)
 $('stoptext').textContent='第 '+last+' 轮停下，取回第 5 轮的模型。停下那一轮，验证准确率是 '+va[last-1]+'%。'
 all('[data-n]').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.n===w))
}
all('[data-n]').forEach(b=>b.onclick=()=>early(+b.dataset.n))
early(3)
function choose(i){
 all('[data-answer]').forEach((b,k)=>{b.setAttribute('aria-pressed',i===k);b.classList.toggle('miss',i===k&&k!==1)})
 $('again').hidden=i<0
 $('feedback').textContent=i<0?'想好理由，再选一个答案。':[
 '甲的两项成绩确实接近，但甲认错了 15 张。再比一比，两个模型在同一批新图片上谁错得少？',
 '选乙。它在验证集上少错 8 张。选定以后，再用独立的测试集估计它在新图片上的表现。',
 '看了测试分数才决定留谁，就相当于用考题挑人。先比较两个模型的验证错误数。'][i]
}
all('[data-answer]').forEach(b=>b.onclick=()=>choose(+b.dataset.answer))
$('again').onclick=()=>choose(-1)
