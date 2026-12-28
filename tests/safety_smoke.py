"""Regression checks for data safety and UI fixes; uses synthetic records only."""
from playwright.sync_api import sync_playwright, expect
import json,base64,datetime,os
D=datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=9))).date().isoformat()
BASE=os.environ.get('TEST_BASE_URL','http://127.0.0.1:8765/')
OLD={'v':1,'onboardDismissed':True,'tasks':[{'id':'local','text':'내 기기 기록','cat':'etc','done':False,'created':D,'day':'','due':'','doneDate':None}],'cats':[{'id':'etc','label':'기타','icon':'📦'}],'events':[]}
NEW={**OLD,'tasks':[{'id':'remote','text':'다른 기기 최신 기록','cat':'etc','done':False,'created':D,'day':'','due':'','doneDate':None}]}
MONEY={'v':1,'entries':[{'id':'cash','date':D,'type':'income','amount':12345,'note':'local money'}],'plans':{},'balances':{}}
PROPOSAL={'schema':1,'updated':D+'T00:00:00Z','items':[{'id':'p-test','system':'duto','owner':'user','title':'테스트 제안'}]}
SYNC={'repo':'test/private','token':'mock-only','on':False,'sha':'old-sha'}
def b64(o):return base64.b64encode(json.dumps(o,ensure_ascii=False).encode()).decode()
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or None,args=['--no-sandbox'])
 def seed(state=OLD,sync=None,money=None,standalone=False):
  page=b.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True,timezone_id='Asia/Seoul',accept_downloads=True)
  errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
  values={}
  if state is not None:values['life-dashboard-v1']=json.dumps(state,ensure_ascii=False)
  if sync is not None:values['life-dashboard-sync']=json.dumps(sync)
  if money is not None:values['life-dashboard-money-v1']=json.dumps(money)
  page.add_init_script(script=f"if(!localStorage.getItem('test-seed')){{for(const [k,v] of Object.entries({json.dumps(values,ensure_ascii=False)}))localStorage.setItem(k,v);localStorage.setItem('test-seed','1');}}"+("Object.defineProperty(navigator,'standalone',{value:true});" if standalone else ''))
  return page,errors
 class Remote:
  def __init__(self,page,state=NEW,private=True,conflicts=0):
   self.state=state;self.private=private;self.conflicts=conflicts;self.sha='newer-sha';self.puts=[];self.inbox_fail=False
   page.route('https://api.github.com/**',self.route)
  def route(self,route):
   req=route.request;headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET,OPTIONS,PUT'}
   if req.method=='OPTIONS':return route.fulfill(status=204,headers=headers)
   if req.url.endswith('/repos/test/private'):return route.fulfill(status=200,headers=headers,json={'private':self.private,'visibility':'private' if self.private else 'public'})
   if req.url.endswith('/assistant-inbox.json'):return route.fulfill(status=500 if self.inbox_fail else 200,headers=headers,json={'message':'error'} if self.inbox_fail else {'encoding':'base64','content':b64(PROPOSAL)})
   if req.url.endswith('/state.json'):
    if req.method=='GET':
     if self.state is None:return route.fulfill(status=404,headers=headers,json={'message':'missing'})
     return route.fulfill(status=200,headers=headers,json={'sha':self.sha,'encoding':'base64','content':b64({'app':'life-dashboard','version':'2026.12.25.3','updated':D+'T05:00:00Z','state':self.state})})
    if req.method=='PUT':
     payload=req.post_data_json;self.puts.append(payload)
     if self.conflicts:
      self.conflicts-=1;self.sha='changed-again-sha';return route.fulfill(status=409,headers=headers,json={'message':'conflict'})
     if (self.state is not None and payload.get('sha')!=self.sha) or (self.state is None and payload.get('sha')):return route.fulfill(status=409,headers=headers,json={'message':'stale sha'})
     self.state=json.loads(base64.b64decode(payload['content']))['state'];self.sha='saved-sha'
     return route.fulfill(status=200,headers=headers,json={'content':{'sha':self.sha}})
   return route.fulfill(status=404,headers=headers)
 def local(page,key='life-dashboard-v1'):
  return page.evaluate('(k)=>JSON.parse(localStorage.getItem(k))',key)
 # daily focus appears in both views, not just Today.
 page,errors=seed();page.goto(BASE);page.locator('[data-tab=today]').click();page.locator('[data-ops-focus=\"0\"]').select_option('local');page.locator('[data-tab=cal]').click()
 expect(page.locator('.day-tasks')).to_contain_text('내 기기 기록')
 assert not errors,errors;page.close()
 # Conflict: one failed PUT, never retries with newer SHA. Local/remote remain intact.
 page,errors=seed(sync={**SYNC,'on':True},money=MONEY);remote=Remote(page,conflicts=1);page.clock.install();page.goto(BASE+'#settings')
 page.locator('[data-act=sync-now]').click()
 expect(page.locator('#sync-status')).to_contain_text('자동 올리기 중단')
 assert len(remote.puts)==1 and remote.state['tasks'][0]['id']=='remote'
 assert local(page)['tasks'][0]['id']=='local'
 assert local(page,'life-dashboard-sync')['on'] is False
 page.locator('[data-act=sync-now]').click();page.clock.fast_forward(25000);assert len(remote.puts)==1
 # independent remote backup download verified
 with page.expect_download() as d:page.locator('#sync-recovery [data-act=sync-remote-download]').click()
 downloaded=json.load(open(d.value.path()));assert downloaded['tasks'][0]['id']=='remote'
 # remote restore stores previous local snapshot, keeps money, does not write remote.
 page.locator('#sync-recovery [data-act=sync-remote-restore]').click();page.get_by_role('button',name='확인',exact=True).click()
 expect(page.locator('#sync-status')).to_contain_text('자동 올리기는 꺼져')
 assert local(page)['tasks'][0]['id']=='remote'
 assert local(page,'life-dashboard-rescue-local-v1')['state']['tasks'][0]['id']=='local'
 assert local(page,'life-dashboard-money-v1')['entries'][0]['amount']==12345
 assert len(remote.puts)==1 and not errors,errors
 page.close()
 # First connection must not overwrite a different existing backup, even without a SHA.
 page,errors=seed(sync={'repo':'test/private','token':'mock-only','on':False});remote=Remote(page);page.goto(BASE+'#settings');page.locator('[data-act=sync-now]').click()
 expect(page.locator('#sync-status')).to_contain_text('이미 원격 백업')
 assert not remote.puts and remote.state['tasks'][0]['id']=='remote'
 # Explicit selection safely stores previous remote record and uses exact SHA.
 page.locator('#sync-recovery [data-act=sync-local-select]').click();page.get_by_role('button',name='확인',exact=True).click()
 expect(page.locator('#sync-status')).to_contain_text('올렸어요')
 assert len(remote.puts)==1 and remote.puts[0]['sha']=='newer-sha' and remote.state['tasks'][0]['id']=='local'
 assert local(page,'life-dashboard-rescue-remote-v1')['state']['tasks'][0]['id']=='remote'
 assert not errors,errors;page.close()
 # Even explicitly selected local record never retries if the remote changes mid-resolution.
 page,errors=seed(sync={**SYNC,'conflict':True});remote=Remote(page,conflicts=1);page.goto(BASE+'#settings');page.locator('#sync-recovery [data-act=sync-local-select]').click();page.get_by_role('button',name='확인',exact=True).click()
 expect(page.locator('#sync-status')).to_contain_text('다른 버전의 원격 백업')
 assert len(remote.puts)==1 and remote.state['tasks'][0]['id']=='remote'
 assert local(page,'life-dashboard-rescue-remote-v1')['state']['tasks'][0]['id']=='remote'
 assert not errors,errors;page.close()
 # Turning auto-upload off cancels the queued timer rather than sending later.
 page,errors=seed(sync={**SYNC,'on':True});remote=Remote(page);page.clock.install();page.goto(BASE+'#settings')
 page.locator('#sync-on').uncheck();page.clock.fast_forward(25000)
 assert not remote.puts and not local(page,'life-dashboard-sync')['on'] and not errors,errors
 page.close()
 # Public repo must never receive personal records or proposals.
 page,errors=seed(sync=SYNC);remote=Remote(page,private=False);page.goto(BASE+'#settings');page.locator('[data-act=sync-now]').click()
 expect(page.locator('#sync-status')).to_contain_text('비공개')
 assert not remote.puts and not errors,errors;page.close()
 # Brand-new private repository can create backup exactly once.
 page,errors=seed(sync={'repo':'test/private','token':'mock-only','on':False});remote=Remote(page,state=None);page.goto(BASE+'#settings');page.locator('[data-act=sync-now]').click()
 expect(page.locator('#sync-status')).to_contain_text('올렸어요')
 assert len(remote.puts)==1 and 'sha' not in remote.puts[0] and remote.state['tasks'][0]['id']=='local'
 assert not errors,errors;page.close()
 # Cached proposal can be viewed, but cannot be accepted until fresh.
 page,errors=seed(sync=SYNC);remote=Remote(page);page.goto(BASE+'#today');expect(page.locator('#assistant-inbox')).to_contain_text('테스트 제안')
 remote.inbox_fail=True;page.get_by_role('button',name='새로고침',exact=True).click();expect(page.locator('#assistant-inbox')).to_contain_text('새로고침 실패')
 expect(page.locator('[data-act=inbox-accept][data-id=p-test]')).to_be_disabled()
 assert not local(page)['operations']['decisions']
 remote.inbox_fail=False;page.get_by_role('button',name='새로고침',exact=True).click();expect(page.locator('[data-act=inbox-accept][data-id=p-test]')).to_be_enabled();page.locator('[data-act=inbox-accept][data-id=p-test]').click()
 assert local(page)['operations']['decisions'][0]['status']=='accepted' and not errors,errors
 page.close()
 # Standalone empty app sees recovery warning directly on default calendar.
 page,errors=seed(state=None,standalone=True);page.goto(BASE);expect(page.get_by_text('사파리에서 쓰던 기록이 안 보이나요?',exact=True)).to_be_visible();assert not errors,errors;page.close()
 # Reset is local-only, preserves private remote and money, and retains recovery snapshot.
 page,errors=seed(sync={**SYNC,'on':True},money=MONEY);remote=Remote(page);page.clock.install();page.goto(BASE+'#settings');page.locator('[data-act=reset]').click();expect(page.locator('#dlg')).to_contain_text('돈 기록과 원격 백업은 그대로')
 page.get_by_role('button',name='지우기',exact=True).click();page.clock.fast_forward(25000)
 assert local(page)['tasks']==[] and local(page,'life-dashboard-money-v1')['entries'][0]['amount']==12345
 assert local(page,'life-dashboard-rescue-local-v1')['state']['tasks'][0]['id']=='local'
 assert not remote.puts and remote.state['tasks'][0]['id']=='remote' and not errors,errors
 page.close()
 # A calendar-only user is not incorrectly told the app is empty.
 event_only={**OLD,'tasks':[],'events':[{'id':'ev','title':'달력만 사용하는 사람','start':D,'end':'','time':'','color':0,'shape':'arrow'}]}
 page,errors=seed(state=event_only,standalone=True);page.goto(BASE)
 expect(page.get_by_text('달력만 사용하는 사람',exact=True).first).to_be_visible()
 assert page.get_by_text('사파리에서 쓰던 기록이 안 보이나요?',exact=True).count()==0
 assert not errors,errors;page.close()
 # Invalid backup must not overwrite local state; valid restore is locally rescued and pauses sync.
 page,errors=seed(sync={**SYNC,'on':True});remote=Remote(page);page.goto(BASE+'#settings')
 page.locator('input[data-act=import]').set_input_files({'name':'bad.json','mimeType':'application/json','buffer':b'{"tasks":null}'})
 expect(page.locator('#toast')).to_contain_text('읽을 수 없어요')
 assert local(page)['tasks'][0]['id']=='local'
 page.locator('input[data-act=import]').set_input_files({'name':'unsafe.json','mimeType':'application/json','buffer':json.dumps({'tasks':[{'id':'bad"attribute','text':'test'}]}).encode()})
 expect(page.locator('#toast')).to_contain_text('읽을 수 없어요')
 assert local(page)['tasks'][0]['id']=='local'
 page.locator('input[data-act=import]').set_input_files({'name':'valid.json','mimeType':'application/json','buffer':json.dumps(NEW).encode()})
 expect(page.locator('#dlg')).to_contain_text('돈 기록과 원격 백업은 변경하지')
 page.get_by_role('button',name='확인',exact=True).click()
 expect(page.locator('#sync-status')).to_contain_text('자동 올리기 중단')
 assert local(page)['tasks'][0]['id']=='remote' and not remote.puts
 assert local(page,'life-dashboard-rescue-local-v1')['state']['tasks'][0]['id']=='local'
 assert not errors,errors;page.close()
 # Corrupt existing localStorage is never overwritten by startup's default state.
 page,errors=seed(state=None)
 raw='{"tasks":null}'
 page.add_init_script(script=f"if(!localStorage.getItem('life-dashboard-v1'))localStorage.setItem('life-dashboard-v1',{json.dumps(raw)})")
 page.goto(BASE)
 expect(page.get_by_role('heading',name='기존 기록 보호 중')).to_be_visible()
 assert page.evaluate("localStorage.getItem('life-dashboard-v1')")==raw
 with page.expect_download() as d:page.get_by_role('button',name='기존 원본 백업').click()
 assert open(d.value.path()).read()==raw
 page.get_by_role('button',name='복구 설정').click()
 page.locator('input[data-act=import]').set_input_files({'name':'valid.json','mimeType':'application/json','buffer':json.dumps(OLD).encode()})
 page.get_by_role('button',name='확인',exact=True).click()
 expect(page.get_by_role('heading',name='기존 기록 보호 중')).to_have_count(0)
 assert local(page)['tasks'][0]['id']=='local'
 assert local(page,'life-dashboard-rescue-local-v1')['raw']==raw and not errors,errors
 page.close()
 # Impossible text dates remain plain text; calendar follows midnight only when viewing today.
 page,errors=seed()
 page.clock.install(time=datetime.datetime.fromisoformat(D+'T23:59:30+09:00'))
 page.goto(BASE)
 form=page.locator('form[data-form=task]')
 form.locator('input[name=task]').fill('잘못 입력 2/31까지')
 form.get_by_role('button',name='추가').click()
 data=local(page);task=next(x for x in data['tasks'] if '잘못 입력' in x['text'])
 assert not task['due'] and '2/31' in task['text']
 page.locator('.cal-head h2').click()
 page.clock.fast_forward(61000)
 expect(page.locator('.cd.sel')).to_have_attribute('data-d',(datetime.date.fromisoformat(D)+datetime.timedelta(days=1)).isoformat())
 assert not errors,errors;page.close()
 # Removing the next-week target in a saved review clears the obsolete pending item.
 page,errors=seed();page.goto(BASE+'#review')
 # On Mondays the app intentionally opens the previous week for review.
 if page.get_by_role('button',name='다음 주').is_enabled(): page.get_by_role('button',name='다음 주').click()
 page.locator('input[name=next0]').fill('임시 다음 주 목표')
 page.locator('form[data-form=review] button.primary').click()
 assert local(page)['vision']['week'].get('pending')
 page.locator('input[name=next0]').fill('')
 page.locator('form[data-form=review] button.primary').click()
 assert not local(page)['vision']['week'].get('pending')
 assert not errors,errors;page.close()
 print('PASS: all five original issues; private-only; safe imports/corrupt original; invalid dates; midnight calendar; cleared old review goals.')
 b.close()
