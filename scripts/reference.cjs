'use strict'
const references = [
 {id:'original',use:'结构化单课或完整课程根据学习任务自主设计，说明材料、操作、证据、边界和迁移。'},
 {id:'teacher-provided',use:'教师明确指定并已核阅的实例。source 写材料名和位置，observed 写亲自观察到的教学动作。'},
 {id:'cat-book',source:'assets/album/猫和沙发.html',use:'左问右图、原位操作、数据对照、换情境检验'},
 {id:'seeing-theory',source:'https://github.com/seeingtheory/Seeing-Theory',demo:'https://seeing-theory.brown.edu/basic-probability/index.html',use:'同屏操作与分布变化'},
 {id:'playground',source:'https://github.com/tensorflow/playground',demo:'https://playground.tensorflow.org/',use:'播放或单步，参数与结果联动'},
 {id:'cnn-explainer',source:'https://github.com/poloclub/cnn-explainer',demo:'https://poloclub.github.io/cnn-explainer/',use:'从整体结构下钻到一次计算，能回到原处'}
]
function checkReference(r){
 const ref=references.find(x=>x.id===r?.id)
 if(!ref)throw Error('缺少认可的参考来源。请查阅 references/样课与制作.md 并填写 reference.id。')
 const fields=['example','action','evidence','limit','transfer']
 if(ref.id==='teacher-provided')fields.push('source','observed')
 if(ref.demo)fields.push('observed')
 const seen=new Set()
 for(const k of fields){
  let s=r[k]
  if(typeof s!=='string'||s.trim().length<4||s.length>1500||seen.has(s.trim())||/^(待填|待补|TODO|TBD|同上|略|参考样课$)/i.test(s.trim()))throw Error('reference.'+k+' 需填写这节课可核对的具体内容')
  seen.add(s.trim())
 }
 return ref
}
module.exports={references,checkReference}
if(require.main===module)console.log(JSON.stringify(references,null,2))
