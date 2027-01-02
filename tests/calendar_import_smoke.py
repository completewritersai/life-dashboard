from playwright.sync_api import sync_playwright, expect
import datetime,os,base64,json
seed={"tasks":[{"id":"t","text":"기존 작업","cat":"etc","done":False}],"events":[{"id":"existing","title":"가상 팟캐스트","start":"2027-01-09","time":"","color":4,"deadline":{"active":True,"done":False,"steps":[{"id":"s1","text":"기존 단계","done":True}]}}],"operations":{"mood":{"2027-01-02":{"score":4,"note":"유지"}}}}
fixture={"schema":1,"batches":[{"id":"sample","label":"가상 일정","events":[{"id":"a","title":"가상팟캐스트","start":"2027-01-09","time":"","color":1,"deadline":False},{"id":"b","title":"가상 마감 <img src=x>","start":"2027-01-11","time":"","color":2,"deadline":True},{"id":"c","title":"가상 미팅","start":"2027-02-05","time":"09:30","color":3,"deadline":False}]}]}
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or None,args=['--no-sandbox'])
 page=b.new_page(viewport={'width':390,'height':844},device_scale_factor=1,is_mobile=True,has_touch=True,timezone_id='Asia/Seoul')
 page.clock.install(time=datetime.datetime(2027,1,2,11,tzinfo=datetime.timezone(datetime.timedelta(hours=9))))
 errors=[];requests=[];mode='private';page.on('pageerror',lambda e:errors.append(str(e)))
 def mock(route):
  req=route.request;requests.append((req.method,req.url))
  h={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET, OPTIONS'}
  if req.method=='OPTIONS':return route.fulfill(status=204,headers=h)
  if req.url.endswith('/repos/test/private'):return route.fulfill(status=200,headers=h,json={'private':mode!='public','visibility':'public' if mode=='public' else 'private'})
  if req.url.endswith('/data/calendar-import.json'):
   data=fixture if mode!='invalid' else {'schema':1,'batches':[{'id':'bad','label':'잘못된 일정','events':[{'id':'bad','title':'실패','start':'2027-02-30','time':'','color':1,'deadline':False}]}]}
   return route.fulfill(status=200,headers=h,json={'encoding':'base64','content':base64.b64encode(json.dumps(data,ensure_ascii=False).encode()).decode()})
  if req.url.endswith('/data/assistant-inbox.json'):return route.fulfill(status=404,headers=h,json={})
  return route.fulfill(status=404,headers=h,json={})
 page.route('https://api.github.com/**',mock)
 page.add_init_script(f"""if(!localStorage.getItem('test-seeded')){{localStorage.setItem('life-dashboard-v1',JSON.stringify({json.dumps(seed,ensure_ascii=False)}));localStorage.setItem('life-dashboard-sync',JSON.stringify({{on:false,repo:'test/private',token:'fake-test-only'}}));localStorage.setItem('test-seeded','1');}}""")
 page.goto(os.environ.get('TEST_BASE_URL','http://127.0.0.1:8765/'))
 def state():return page.evaluate("JSON.parse(localStorage.getItem('life-dashboard-v1'))")
 def open_import():page.locator('[data-act=calendar-import-open]').click()
 dlg=page.locator('#dlg')
 before=state()
 open_import();expect(dlg.locator('[data-import-new]')).to_have_text('2건');expect(dlg.locator('[data-import-duplicate]')).to_have_text('1건')
 assert state()==before
 expect(dlg.locator('.import-event-row')).to_have_count(3)
 assert dlg.locator('img').count()==0
 dlg.screenshot(path='/tmp/calendar-import-test.png')
 dlg.get_by_role('button',name='취소').click();assert state()==before
 open_import();dlg.get_by_role('button',name='2건 추가').click();expect(dlg).not_to_be_visible()
 out=state();assert len(out['events'])==3 and out['calendarImportReceipts']==['sample']
 assert out['events'][0]==before['events'][0] and out['tasks']==before['tasks'] and out['operations']['mood']==before['operations']['mood']
 new=next(x for x in out['events'] if x['id']=='ci-sample-b');assert new['deadline']=={'active':True,'done':False,'steps':[]} and new['reminder']==-1
 meet=next(x for x in out['events'] if x['id']=='ci-sample-c');assert meet['time']=='09:30'
 page.reload();open_import();expect(dlg).to_contain_text('새로 가져올 일정이 없어요');dlg.get_by_role('button',name='닫기').click()
 # Delete an imported event; receipt prevents accidental restoration.
 page.locator('[data-act=cal-day][data-d="2027-01-11"]').click()
 page.locator('[data-act=ev-edit][data-id=ci-sample-b]').click()
 page.locator('[data-act=ev-del]').click();page.locator('[data-act=ev-del]').click()
 assert len(state()['events'])==2
 open_import();expect(dlg).to_contain_text('새로 가져올 일정이 없어요');dlg.get_by_role('button',name='닫기').click()
 # Public repo rejected before data file request, invalid batch is rejected atomically.
 mode='public';n=len([r for r in requests if 'calendar-import.json' in r[1]])
 open_import();expect(dlg).to_contain_text('비공개');assert len([r for r in requests if 'calendar-import.json' in r[1]])==n;dlg.get_by_role('button',name='닫기').click()
 mode='invalid';before=state();open_import();expect(dlg).to_contain_text('잘못된 일정');assert state()==before
 assert all(m in ('GET','OPTIONS') for m,u in requests)
 assert not errors,errors
 print('PASS read-only private batch, preview/cancel, exact duplicate skip, additive local import, deadline/time, receipts, deletion idempotence, malformed rejection, no unrelated writes')
 b.close()
