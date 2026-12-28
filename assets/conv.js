 if(kind==='conv'){
   // One single-channel cross-correlation without bias. Keep view state per page.
   const head=el('div','cvHead',panel)
   const tools=el('div','cvTools',panel),grids=el('div','cvGrids',panel)
   const board=(cls)=>{
     const col=el('div','cvCol',grids),label=el('div','cvLabel',col)
     const grid=el('div','cvGrid '+cls,col)
     return {label,grid}
   }
   const src=board('cvSrc'),ker=board('cvKer'),out=board('cvOut')
   const info=el('div','cvInfo',panel),loc=el('strong','',info),eq=el('div','cvEq',info)
   info.setAttribute('aria-live','polite')
   const buttons=[]
   function toggle(key,txt){
     const b=el('button','cvToggle',tools,txt)
     b.dataset.cv=key
     b.onclick=()=>{state[key]=!state[key];state.idx=null;draw()}
     buttons.push(b)
   }
   if(m.mode==='compare'){toggle('trans','核的行列互换');toggle('neg','权重取反');toggle('relu','开启 ReLU')}
   if(m.mode==='shape'){toggle('stride','步幅改为 2');toggle('pad','四周补一圈 0')}
   function draw(){
     const p=state.pad?1:0,s=state.stride?2:1,w=5+2*p,n=Math.floor((w-3)/s)+1
     const a=state.idx??=Math.floor(n/2)*n+Math.floor(n/2)
     const r=Math.floor(a/n),c=a%n,y=r*s,x=c*s
     const get=(i,j)=>m.input[i-p]?.[j-p]??0
     const k=m.kernel.map((row,i)=>row.map((v,j)=>(state.neg?-1:1)*(state.trans?m.kernel[j][i]:v)))
     const terms=(i,j)=>k.map((row,u)=>row.map((v,t)=>v*get(i*s+u,j*s+t)))
     const sum=arr=>arr.flat().reduce((a,b)=>a+b,0)
     const raw=sum(terms(r,c)),act=v=>state.relu?Math.max(0,v):v
     head.innerHTML='<b>单通道实验</b><span>步幅 '+s+'　填充 '+p+'　偏置 0</span>'
     for(const b of buttons)b.setAttribute('aria-pressed',!!state[b.dataset.cv])
     for(const [block,size,name] of [[src,w,p?'补零后':'输入'],[ker,3,'卷积核'],[out,n,state.relu?'激活后':'输出']]){
       block.label.textContent=name+' '+size+'×'+size
       block.grid.style.gridTemplateColumns='repeat('+size+',1fr)'
       block.grid.replaceChildren()
     }
     for(let i=0;i<w;i++)for(let j=0;j<w;j++){
       const v=get(i,j),pad=p&&(i===0||j===0||i===w-1||j===w-1)
       el('span',pad?'cvPad':v?'cvLight':'cvDark',src.grid,String(v))
     }
     const win=el('div','cvWindow',src.grid)
     Object.assign(win.style,{top:100*y/w+'%',left:100*x/w+'%',width:300/w+'%',height:300/w+'%'})
     const tone=v=>v===0?'cvZero':v>0?'cvPos':'cvNeg'
     for(const v of k.flat())el('span',tone(v),ker.grid,String(v))
     for(let i=0;i<n;i++)for(let j=0;j<n;j++){
       const idx=i*n+j,v=act(sum(terms(i,j)))
       const b=el('button',tone(v),out.grid,String(v))
       b.ariaLabel='第 '+(i+1)+' 行第 '+(j+1)+' 列，值 '+v
       b.setAttribute('aria-pressed',idx===a)
       b.onclick=()=>{state.idx=idx;draw();out.grid.children[idx].focus({preventScroll:true})}
     }
     loc.textContent='第 '+(r+1)+' 行 · 第 '+(c+1)+' 列　'+(state.relu?'ReLU('+raw+') = ':'输出 ')+act(raw)
     eq.replaceChildren()
     const lines=terms(r,c).map(row=>sum(row))
     k.forEach((row,i)=>{
       const expression=row.map((v,j)=>get(y+i,x+j)+' × '+(v<0?'('+v+')':v)).join(' + ')
       const line=el('div','cvTerm',eq)
       el('span','',line,'行 '+(i+1))
       el('span','',line,expression)
       el('b','',line,'= '+lines[i])
     })
     el('div','cvTotal',eq,'合计　'+lines.map(v=>v<0?'('+v+')':v).join(' + ')+' = '+raw)
   }
   draw()
 }
