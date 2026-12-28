"""本地批改。每次重读源文件，可修复异常后重跑。"""
from pathlib import Path
import shutil, argparse, json, subprocess, statistics as stats, html, collections
try:
    from openpyxl import Workbook
except ImportError:
    raise SystemExit('批量分析需要 openpyxl。请选用已安装该依赖的 Python，或直接用批改.html 评分并导出 CSV。')

def read(p):
    return json.loads(Path(p).read_text('utf-8-sig'),parse_constant=lambda x: (_ for _ in ()).throw(ValueError(x)))

def require(ok,why):
    if not ok: raise ValueError(why)

def key(x):
    return tuple(x[k] for k in ('student','uid','task','rule'))

def reviewed(rows,requests):
    pending={key(x):x for x in requests}
    accepted={}
    for r in rows:
        k=key(r)
        require(k in pending and k not in accepted,'重复或未知学生、作业或评分点')
        q=pending[k]
        n=r['score']
        require(type(n) in (int,float) and 0<=n<=q['max'] and (10*n)%1==0,'分数越界')
        require(isinstance(r['quote'],str) and r['quote'].strip() and r['quote'] in q['evidence'],'引文不在原答案中')
        require(all(isinstance(r[x],str) and r[x].strip() for x in ('reason','gap','advice')) and type(r['review']) is bool,'缺少评价依据')
        accepted[k]=r
    require(len(accepted)==len(pending),'评分点遗漏')
    return accepted

def main():
    ap=argparse.ArgumentParser()
    for name in ('course','input','output','reviews','confirmed','roster','calibration'):
        ap.add_argument('--'+name,type=Path,required=name in ('course','input','output'))
    a=ap.parse_args()
    require(a.input.is_dir() and a.input.resolve()!=a.output.resolve(),'输入应为独立的作业目录')
    node=shutil.which('node')
    require(node,'批量分析需要 Node.js 18 或更高版本')
    require(not a.output.exists() or (a.output.is_dir() and not any(a.output.iterdir())), '请使用新的输出目录，保留上次的分析结果')
    a.output.mkdir(parents=True,exist_ok=True)
    def engine(records,*options):
        cmd=[node,str(Path(__file__).with_name('engine.cjs')),str(a.course),*options]
        result=subprocess.run(cmd,input=json.dumps(records).encode(),stdout=subprocess.PIPE,check=True)
        return json.loads(result.stdout)
    def write(name,obj):
        (a.output/name).write_text(json.dumps(obj,ensure_ascii=False,indent=2) if not isinstance(obj,str) else obj,'utf8')
    errors=[]; docs=[]; files=[]
    for f in sorted(a.input.glob('*.json')):
        try:
            doc=read(f)
            require(isinstance(doc,dict) and doc.get('schema')=='cc-submission/2','不是学生作业')
            docs.append(doc);files.append(f.name)
        except Exception as e:errors.append([f.name,str(e)])
    if a.confirmed:
        snap=read(a.confirmed);require(snap.get('schema')=='cc-work/2','需教师快照');docs.append(snap)
    d=engine(docs)
    c=d['c'];labs=c['labs'];results=d['results']
    confirmed={}
    if a.confirmed:
        snapshot=results.pop()
        require(isinstance(snapshot,list),'无效教师快照')
        for x in snapshot:
            if x['done'] is True:
                require(x['s']['uid'] not in confirmed,'重复确认')
                confirmed[x['s']['uid']]=x
    seen=set();ids=set();pool=[];requests=[];demo=None
    for name,r in zip(files,results):
        if 'error' in r:errors.append([name,r['error']]);continue
        s=r['s'];pair=(s['student'],s['attempt'])
        if pair in seen or s['uid'] in ids:errors.append([name,'重复学生轮次或文件，保留首份，需核实']);continue
        if demo is None:demo=bool(s.get('demo'))
        if demo!=bool(s.get('demo')):errors.append([name,'模拟与正式记录混合']);continue
        seen.add(pair);ids.add(s['uid']);pool.append(r)
        for l,ans in zip(labs,s['labs']):
            for j,rub in enumerate(l['rubric']):
                if rub.get('grader',{}).get('type')!='llm_rubric':continue
                ev=ans['values'][rub['field']]
                if ev.strip():
                    requests.append(dict(student=s['student'],uid=s['uid'],task=l['id'],rule=rub['id'],question=next(f['label'] for f in l['fields'] if f['id']==rub['field']),goal=l["goal"],material=c["intro"],criterion=rub['detail'],max=rub['max'],evidence=ev))
    write('异常清单.json',errors)
    require(pool,'没有有效作业，见异常清单')
    groups=collections.defaultdict(list)
    for rq in requests:groups[rq['task']].append(rq)
    write('分题评阅请求.json',dict(version=d['version'],groups=groups))
    ai={}
    if a.reviews:
        reply=read(a.reviews);require(reply['version']==d['version'],'评阅版本不符')
        ai=reviewed(reply['items'],requests)
    table=[];reviews_by_uid={};final=[];errors_by=collections.Counter();examples={}
    whole_scores=set()
    for r in pool:
        s=r['s'];uid=s['uid'];st=s['student'];approved=confirmed.get(uid)
        if approved:require(approved['s']==s,'确认与作答内容不一致')
        review=[]
        for i,(l,g,ans) in enumerate(zip(labs,r['grades'],s['labs'])):
            if approved and approved['grades'][i].get('score') is not None:
                row=[st,uid,s['attempt'],l['id'],'整题',l.get('knowledge_id',l['id']),sum(x['max'] for x in l['rubric']),None,None,approved['grades'][i]['score'],'已确认']
                whole_scores.add((uid,l['id']))
                table.append(row);review.append(row)
                continue
            for j,(rub,v) in enumerate(zip(l['rubric'],g['points'])):
                rid=rub.get('id','R'+str(j+1));k=(st,uid,l['id'],rid);aiv=ai.get(k)
                raw=ans['values'].get(rub.get('field'), ' '.join(ans['values'].values()))
                if not raw.strip():v=None;g['points'][j]=None
                status='未作答' if not raw.strip() else '待复核' if v is None else '初核通过' if v==rub['max'] else '结果不符'
                human=approved['grades'][i]['points'][j] if approved else None
                row=[st,uid,s['attempt'],l['id'],rid,l.get('knowledge_id',l['id']),rub['max'],v,aiv['score'] if aiv else None,human,'已确认' if approved else status]
                table.append(row);review.append(row)
                if aiv:
                    g['points'][j]=aiv['score']
            g['comment']=g['comment'][:2500]
        if approved:
            final.append([st,uid,approved['total']])
            r.update(grades=approved['grades'], done=True, note=approved['note'])
        reviews_by_uid[uid]=(review,s)

    # Preserve all rounds in the workbook. Official statistics use the same
    # latest-saved selector as the offline page, including zero scores.
    report=engine(pool,'--summary')
    selected=dict(report['selected'])
    distribution=collections.Counter('90+' if x>=90 else '60–89' if x>=60 else '<60'
                                     for x in selected.values())
    # Keep provisional diagnostics for students without a saved submission.
    latest={}
    for uid,(rows,s) in reviews_by_uid.items():
        st=s['student']
        rank=(uid in selected,s['attempt'])
        if st not in latest or rank>latest[st][0]:
            latest[st]=(rank,rows,s)
    write('建议快照.json',{'schema':'cc-work/2','version':d['version'],'pool':pool})
    write('分点评阅.json',dict(columns=['代号','作业','轮次','题','点','知识点','满分','程序','AI建议','教师确认','状态'],rows=table,confirmed=final))
    wb=Workbook();ws=wb.active;ws.title='分点';ws.append(['代号','作业','轮次','题','点','知识点','满分','程序','AI建议','教师确认','状态'])
    for row in table:ws.append(row)
    ws.freeze_panes='B2';ws.auto_filter.ref=ws.dimensions
    sheet=wb.create_sheet('确认总分');sheet.append(['代号','作业','总分'])
    for r in final:sheet.append(r)
    for sh in wb:
        for row in sh:
            for cell in row:
                if cell.data_type=='f':cell.data_type='s'
    wb.save(a.output/'成绩.xlsx')
    def rates(rows):
        valid=[(x[9] if x[9]!=None else x[7],x[6]) for x in rows if x[9]!=None or x[7]!=None]
        return dict(有效点数=len(valid),待核点数=len(rows)-len(valid),满分点比例=round(sum(v==m for v,m in valid)/len(valid),3) if valid else None,得分率=round(sum(v for v,m in valid)/sum(m for v,m in valid),3) if valid else None)
    current=[x for _,rs,_ in latest.values() for x in rs]
    summary={
        '模拟':demo,'有效份数':len(pool),'首交':sum(r['s']['attempt']==1 for r in pool),
        '订正':sum(r['s']['attempt']>1 for r in pool),'独立复测':'需另建课次',
        '未提交':sorted(set(read(a.roster))-latest.keys()) if a.roster else '未提供名单',
        '未作答点数':sum(x[-1]=='未作答' for x in current),
        '说明':'正式成绩取每人已保存的最高轮次。成绩统计中的及格率、各题得分率用百分数。按题、按知识点的诊断用小数比例，尚无已保存成绩者仅参考最新提交中的可判点。缺分不补零。',
        '确认成绩分布':dict(distribution),'成绩统计':report['stats'],
        '仅供初核人数':len(latest)-len(selected)
    }
    for col,title in [(3,'按题'),(5,'按知识点')]:
        summary[title]={z:rates([x for x in current if x[col]==z]) for z in sorted(set(x[col] for x in current))}
    esc=html.escape
    body='<meta charset=utf-8><title>课匠 · 讲评</title><style>body{font:clamp(20px,2vw,40px)/1.65 sans-serif;background:#11263d;color:#fff;margin:0}section{box-sizing:border-box;padding:7vw;min-height:100vh;overflow-wrap:anywhere}b,summary{color:#70e6d8}summary{cursor:pointer}</style>'
    body+='<section><b>'+('模拟班级' if demo else '课堂讲评')+' · '+str(len(latest))+' 人</b><h1>'+esc(c['title'])+'</h1>已确认 '+str(len(selected))+' 人，取各自已保存的最新一轮。其余 '+str(len(latest)-len(selected))+' 人仅参考最新提交中的可判点。<p>向下翻页，点击展开练习。</p></section>'
    for i,l in enumerate(labs):
        q=summary['按题'][l['id']];ratio=q['得分率']
        full=[];wrong=[];contributors=0
        for _,rs,s in latest.values():
            z=[x for x in rs if x[3]==l['id']]
            if any(x[9] is not None or x[7] is not None for x in z):
                contributors+=1
            if all(x[9]!=None or x[7]!=None for x in z):full.append(all((x[9] if x[9]!=None else x[7])==x[6] for x in z))
            per_student=set()
            for j,x in enumerate(z):
                if (x[9] if x[9]!=None else x[7]) not in (None,x[6]):
                    # A teacher's overall score contains no subpart attribution.
                    if (s['uid'],l['id']) in whole_scores:
                        errors_by[l['id']+' 整题失分（原因待核）']+=1
                        continue
                    rule=l['rubric'][j]
                    errors_by[l['id']+' '+rule['label']]+=1
                    f=rule.get('field');v=s['labs'][i]['values'].get(f,'')
                    if v and len(v)<18 and all(ch in '0123456789.-+ ' for ch in v):per_student.add((f,v))
            wrong.extend(sorted(per_student))
        q.update(整题已判人数=len(full),整题满分率=round(sum(full)/len(full),3) if full else None)
        sample=collections.Counter(wrong).most_common(1)
        if sample:examples[l['id']]=sample[0]
        # Projection is public. Keep numerical results in the private report
        # when a rate could reveal one person's mark.
        title='先核对依据'
        if contributors>1 and ratio is not None:
            title='已判点得分率 '+format(ratio,'.1%')
        elif contributors==1:
            title='个人练习 · 先核对解题依据'
        body+='<section><b>'+esc(l['id']+'　'+title)+'</b><h1>'+esc(l['title'])+'</h1>'
        if c['intro']:
            body+='<p>'+esc(c['intro'])+'</p>'
        body+='<p>'+esc(l['goal'])+'</p>'
        for number,field in enumerate(l['fields'],1):
            prefix='第 '+str(number)+' 问　' if len(l['fields'])>1 else ''
            body+='<p>'+esc(prefix+field['label']).replace('\n','<br>')+'</p>'
            if field.get('options'):
                body+='<p>'+esc('　／　'.join(field['options']))+'</p>'
        if l.get('prompt'):
            body+='<p>'+esc(l['prompt'])+'</p>'
        if contributors>1 and sample and sample[0][1]>1:
            body+='<p>常见数值作答 '+esc(sample[0][0][1])+'，请解释如何得出。</p>'
        body+='<details><summary>复盘方法</summary>'+esc(l['remedy'])+'</details>'
        body+='<details><summary>换个条件再试</summary>'+esc(l['retest'])+'</details></section>'
    summary['失分点频次']=errors_by.most_common();summary['匿名数值示例']=examples
    summary['建议']='优先核对 '+errors_by.most_common(1)[0][0]+'，用讲评页变式复测。' if errors_by else '先核对待评依据，再决定补讲内容。'
    write('学情.json',summary);write('讲评.html',body)
    if a.calibration:
        cal=set(read(a.calibration));report={}
        for name,flag in [('校准',True),('独立验证',False)]:
            rows=[x for x in table if (x[0] in cal)==flag and x[8]!=None and x[9]!=None]
            for dim in sorted({(x[3],x[4]) for x in rows}):
                pairs=[(x[8],x[9]) for x in rows if (x[3],x[4])==dim]
                diff=[x-y for x,y in pairs]
                report[name+' '+'.'.join(dim)]=dict(n=len(diff),MAE=stats.mean(map(abs,diff)),偏差=stats.mean(diff),一致率=diff.count(0)/len(diff),相关性=stats.correlation(*zip(*pairs)) if len(pairs)>2 and all(len(set(t))>1 for t in zip(*pairs)) else None,建议='样本少，需复核' if len(diff)<10 else '检查偏差方向与评分锚点')
        write('校准.json',report)
    print('有效作业',len(pool),'份，异常',len(errors),'份，已确认',len(selected),
          '人，待批',report['stats']['待批份数'],'份，模型评阅请求',len(requests),'条')
if __name__=='__main__':
    try:
        main()
    except (OSError, ValueError, subprocess.CalledProcessError) as exc:
        raise SystemExit('批量分析未完成。'+str(exc))
