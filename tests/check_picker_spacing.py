import subprocess,json,pathlib,sys
root=pathlib.Path(__file__).resolve().parents[1]
dest=root/'evidence/shared-picker-spacing'; dest.mkdir(parents=True,exist_ok=True)
phase=sys.argv[1] if len(sys.argv)>1 else 'after'
prefix=['agent-browser','--session','cj7-picker-qa','--json']
def run(*args):
 p=subprocess.run(prefix+list(args),capture_output=True,text=True,check=True);r=json.loads(p.stdout)
 if not r.get('success'):raise RuntimeError(r)
 return r.get('data',{})
def evaluate(js):
 r=run('eval',js).get('result');return json.loads(r) if isinstance(r,str) else r
def main():
 scenes=[('ranking','http://127.0.0.1:3196/fantasy/?area=ranking','.fantasy-ranking-explainer' if phase=='before' else '.fantasy-ranking-context'),('stats','http://127.0.0.1:3196/stats/','.stats-player-card'),('team','http://127.0.0.1:3183/times/jubalecsttv?season=COPA_JUNGE_7','.cj7-player-detail'),('players','http://127.0.0.1:3196/fantasy/?area=jogadores','[data-player-history]')]
 rows=[]
 for name,url,target in scenes:
  run('open',url);run('wait',target)
  for width in [320,390,768,1280]:
   run('set','viewport',str(width),'900');run('wait','500')
   r=evaluate("""JSON.stringify((()=>{const target=document.querySelector("""+json.dumps(target)+""");const controls=[...document.querySelectorAll('.cj-sort-button,.cj-disclosure')].filter(e=>e.getBoundingClientRect().width);return {width:innerWidth,doc:document.documentElement.scrollWidth,controls:controls.map(e=>{const r=e.getBoundingClientRect(),p=e.parentElement.getBoundingClientRect(),s=getComputedStyle(e);return {tag:e.tagName,text:e.textContent.trim().slice(0,80),width:r.width,height:r.height,display:s.display,topGap:r.top-p.top,bottomGap:p.bottom-r.bottom,bg:s.backgroundColor,border:s.borderTopColor}})}})())""")
   rows.append({'scene':name,**r})
   run('eval',"window.scrollTo({top:Math.max(0,document.querySelector("+json.dumps(target)+").getBoundingClientRect().top+scrollY-(document.querySelector('.portal-header')?.getBoundingClientRect().height||0)-70),behavior:'instant'})")
   run('screenshot',str(dest/(phase+'-'+name+'-'+str(width)+'.png')))
  print(phase+' '+name+' captured',flush=True)
 (dest/(phase+'-geometry.json')).write_text(json.dumps(rows,indent=2)+'\n')

if __name__=='__main__':
 main()
