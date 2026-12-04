# Synthetic local UI only; no PostgreSQL, remote auth or provider.
import subprocess,json,pathlib,time
cli=['/opt/homebrew/bin/agent-browser','--session','apostuca-email-local-ui-20261019','--json']
def b(*args):
 r=json.loads(subprocess.check_output(cli+list(args),text=True));assert r['success'],r.get('error');return r['data']
def e(code):return b('eval',code)['result']
def w(code):b('wait','--fn',code)
report={'environment':'synthetic loopback gateway; real header/styles/UI module; no real auth or DB','checks':[],'widths':[]}
try:
 b('open','http://127.0.0.1:4537/');w("!document.querySelector('[name=apostuca_email]').disabled");assert e("document.querySelector('[name=apostuca_email]').checked")==False
 b('check','[name=apostuca_email]');b('click','#apostuca-email-preferences button');w("document.querySelector('#apostuca-email-preferences [role=status]').textContent.includes('Preferência salva')");report['checks'].append('explicit opt-in saved; sending remains disabled')
 b('open','http://127.0.0.1:4537/');w("!document.querySelector('[name=apostuca_email]').disabled");assert e("document.querySelector('[name=apostuca_email]').checked")==True;report['checks'].append('saved state survives reload in synthetic gateway')
 b('uncheck','[name=apostuca_email]');b('click','#apostuca-email-preferences button');w("document.querySelector('#apostuca-email-preferences [role=status]').textContent.includes('login e recuperação')");report['checks'].append('opt-out preserves auth email independence')
 e("document.querySelector('[name=apostuca_email]').focus()");b('press','Space');assert e("document.querySelector('[name=apostuca_email]').checked")==True;b('press','Tab');assert e("document.activeElement.matches('#apostuca-email-preferences button')")==True;report['checks'].append('keyboard toggles checkbox and reaches Save')
 for width in [320,390,768,1280]:
  b('set','viewport',str(width),'1000');time.sleep(0.25);assert e('document.documentElement.scrollWidth<=innerWidth')==True
  sizes=e("({label:document.querySelector('.account-email-consent').getBoundingClientRect().height,button:document.querySelector('#apostuca-email-preferences button').getBoundingClientRect().height})");assert sizes['label']>=44 and sizes['button']>=44
  audit=b('a11y','--selector','#apostuca-email-preferences');
  if audit['counts']['violations']:print(json.dumps(audit))
  assert audit['counts']['violations']==0
  b('screenshot',str(pathlib.Path(f'docs/apostuca/email-local/preferences-{width}.png').resolve()));report['widths'].append({'width':width,'overflow':False,'sizes':sizes,'a11y':audit['counts']})
 report['errors']=b('errors')['errors'];assert report['errors']==[]
 pathlib.Path('docs/apostuca/email-local/browser-evidence.json').write_text(json.dumps(report,indent=2)+'\n');print(json.dumps(report))
finally:b('close')
