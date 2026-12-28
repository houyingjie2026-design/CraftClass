function schedule(jobs,alg,q){
 const left=jobs.slice(),n=jobs.length,first=jobs.map(()=>-1),end=jobs.map(()=>0),queue=jobs.map((_,i)=>i),trace=[]
 if(alg==='SJF')queue.sort((i,j)=>jobs[i]-jobs[j])
 while(queue.length){
 const i=queue.shift(),len=Math.min(left[i],alg==='RR'?q:left[i])
 if(first[i]<0)first[i]=trace.length
 for(let k=0;k<len;k++)trace.push(i)
 left[i]-=len;end[i]=trace.length;if(left[i])queue.push(i)
 }
 return {trace,first,end,wait:end.map((v,i)=>v-jobs[i])}
}
if(typeof module==='object')module.exports=schedule
;
