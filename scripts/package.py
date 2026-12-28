"""Build one requested lesson in a separate location and partition by audience."""
import argparse, shutil, sys, subprocess, json, tempfile, zipfile
from pathlib import Path

def run(source, dest, legacy=False, demo=None):
    dest=Path(dest).resolve()
    if dest.exists():
        raise FileExistsError(dest)
    dest.parent.mkdir(exist_ok=True,parents=True)
    with tempfile.TemporaryDirectory(dir=dest.parent) as tmp:
        lesson=Path(tmp)/'lesson'
        subprocess.run([shutil.which('node') or 'node',str(Path(__file__).with_name('build.cjs')),str(Path(source).resolve()),str(lesson)]+(["--legacy"] if legacy else []),check=True)
        full=(lesson/'课程.json').is_file()
        data=json.loads((lesson/('课程.json' if full else '课程源文件.json')).read_text(encoding='utf8'))
        public=['课堂.html']+(['作业.html'] if full else [])
        notes=['# '+data['title'],data['goal'],data.get('intro','')]
        for lab in data.get('labs',[]) or []:
            notes.extend(['## '+lab['id']+'　'+lab['title'],lab['goal'],lab['teach']['question'],lab['teach']['explain'],lab['teach']['example'],'随堂检查　'+lab['teach']['check'],'参考　'+lab['teach']['answer'],'### 作业核对',lab['solution']])
            notes.extend('- '+r['label']+'（'+str(r['max'])+' 分）　'+r['detail'] for r in lab['rubric'])
            notes.extend(['补讲　'+lab['remedy'],'迁移　'+lab['retest']])
        if full: (lesson/'教师备课与答案.md').write_text('\n\n'.join(notes),'utf8')
        deliver=Path(tmp)/'packages'
        deliver.mkdir()
        for name,files in [('学生包',public),('教师包',sorted(x.name for x in lesson.iterdir()))]:
            path=deliver/(name+'.zip')
            with zipfile.ZipFile(path,'w',zipfile.ZIP_DEFLATED) as z:
                for f in files:z.write(lesson/f,f)
            with zipfile.ZipFile(path) as z:
                if z.testzip() or set(z.namelist())!=set(files):raise ValueError(name)
        if demo:
            if not full or not data.get('plan') or not data.get('slides'):
                raise ValueError('完整实例需要带教案、课堂和作业的 craftclass/2 课程')
            trial=Path(tmp)/'trial'
            subprocess.run([shutil.which('node') or 'node',str(Path(__file__).with_name('demo.cjs')),
                            str(lesson/'课程.json'),str(Path(demo).resolve()),str(trial)],check=True)
            with zipfile.ZipFile(deliver/'完整演示.zip','w',zipfile.ZIP_DEFLATED) as z:
                for f in sorted(trial.iterdir()):
                    z.write(f,f.name)
            with zipfile.ZipFile(deliver/'完整演示.zip') as z:
                if z.testzip() or len(z.namelist())!=10:raise ValueError('演示分包校验失败')
        deliver.rename(dest)
if __name__=='__main__':
    parser=argparse.ArgumentParser(description='生成学生包和教师包，--demo 另生成独立的完整演示包')
    parser.add_argument('course')
    parser.add_argument('output')
    parser.add_argument('--legacy',action='store_true')
    parser.add_argument('--demo',metavar='模拟作答.json')
    args=parser.parse_args()
    try:
        run(args.course,args.output,args.legacy,args.demo)
    except (OSError,ValueError,subprocess.CalledProcessError) as exc:
        sys.exit('分包未完成。'+str(exc))
