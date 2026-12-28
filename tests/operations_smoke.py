from playwright.sync_api import sync_playwright, expect
import json, base64, datetime, os
today=datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=9))).date().isoformat()
fixture={"schema":1,"updated":today+"T00:00:00Z","items":[
 {"id":"proposal-1","system":"revenue","owner":"user","title":"검증할 디지털 상품","reason":"수요 근거","success":"첫 유료 구매","due":today,"sourceUrl":"https://example.com/proof"},
 {"id":"proposal-2","system":"duto","owner":"assistant","title":"MVP 자료 비교","reason":"비서가 준비"},
 {"id":"proposal-3","system":"drama","owner":"user","title":"작법 참고 자료"},
 {"id":"proposal-4","system":"completewriters","owner":"user","title":"파생 콘텐츠 보류"},
 {"id":"malicious","system":"revenue","owner":"user","title":"<img src=x onerror=alert(1)>","sourceUrl":"javascript:alert(1)"}
]}
existing={"v":1,"onboardDismissed":True,"tasks":[{"id":"old-task","text":"기존 중요 업무","cat":"drama","done":False,"due":today,"day":"","created":today,"doneDate":None},{"id":"backlog","text":"기존 대기 업무","cat":"etc","done":False,"due":"","day":"","created":today,"doneDate":None}],"events":[{"id":"old-event","title":"기존 확정 일정","start":today,"end":"","time":"10:00","color":0,"shape":"block"}],"structure":{"title":"기존 개인 비전","areas":[],"dropped":[]},"cats":[{"id":"drama","label":"드라마","icon":"🎬"},{"id":"etc","label":"기타","icon":"📦"}]}
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or None,args=['--no-sandbox'])
 page=b.new_page(viewport={'width':390,'height':844},device_scale_factor=1,is_mobile=True,has_touch=True,timezone_id='Asia/Seoul')
 errors=[]
 requests=[]
 page.on("pageerror",lambda e: errors.append(str(e)))
 def mock(route):
  req=route.request
  requests.append((req.method,req.url))
  headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET, OPTIONS, PUT'}
  if req.method=='OPTIONS': return route.fulfill(status=204,headers=headers)
  if req.url.endswith('/repos/test/private'): return route.fulfill(status=200,headers=headers,json={'private':True,'visibility':'private'})
  if req.url.endswith('/data/assistant-inbox.json') and req.method=='GET': return route.fulfill(status=200,headers=headers,json={'encoding':'base64','content':base64.b64encode(json.dumps(fixture,ensure_ascii=False).encode()).decode()})
  return route.fulfill(status=404,headers=headers,json={'message':'not found'})
 page.route('https://api.github.com/**',mock)
 page.add_init_script(script=f"""if(!localStorage.getItem('test-seeded')){{localStorage.setItem('life-dashboard-v1',JSON.stringify({json.dumps(existing,ensure_ascii=False)}));localStorage.setItem('life-dashboard-sync',JSON.stringify({{on:false,repo:'test/private',token:'fake-test-only'}}));localStorage.setItem('test-seeded','1');}}""")
 page.goto(os.environ.get('TEST_BASE_URL','http://127.0.0.1:8765/'))
 expect(page.locator('.cal')).to_be_visible()
 page.locator('.tabs button[data-tab=today]').click()
 expect(page.get_by_role('heading',name='오늘의 운영판')).to_be_visible()
 expect(page.locator('#assistant-inbox')).to_contain_text('검증할 디지털 상품',timeout=10000)
 expect(page.locator('.ops-card').first).to_contain_text('기존 확정 일정')
 expect(page.locator('.ops-card').first).to_contain_text('기존 중요 업무')
 expect(page.locator('a[href^="javascript:"]')).to_have_count(0)
 expect(page.locator('.ops-proposal img')).to_have_count(0)
 page.get_by_role('button',name='운동',exact=True).click()
 expect(page.get_by_role('button',name='✓ 운동')).to_have_attribute('aria-pressed','true')
 page.locator('[data-ops-focus=\"0\"]').select_option('old-task')
 expect(page.locator('[data-focus-row=\"0\"]')).to_contain_text('기존 중요 업무')
 page.locator('[data-focus-row=\"0\"]').get_by_role('button',name='완료',exact=True).click()
 expect(page.locator('[data-focus-row=\"0\"]')).to_contain_text('완료')
 page.locator('[data-act=inbox-accept][data-id=proposal-1]').click()
 state=page.evaluate("JSON.parse(localStorage.getItem('life-dashboard-v1'))")
 assert sum(t.get('assistantProposalId')=='proposal-1' for t in state['tasks'])==1
 assert state['structure']['title']=='기존 개인 비전'
 assert len(state['events'])==1
 page.locator('[data-act=inbox-accept][data-id=proposal-2]').click()
 page.locator('[data-act=inbox-reject][data-id=proposal-3]').click()
 page.locator('[data-act=inbox-defer][data-id=proposal-4]').click()
 page.get_by_text('보류한 제안 1개',exact=True).click()
 expect(page.locator('[data-act=inbox-accept][data-id=proposal-4]')).to_be_visible()
 page.get_by_role('button',name='새로고침',exact=True).click()
 expect(page.locator('#assistant-inbox')).to_contain_text('확인 완료',timeout=10000)
 assert page.locator('[data-act=inbox-accept][data-id=proposal-1]').count()==0
 page.reload()
 expect(page.locator('[data-focus-row=\"0\"]')).to_contain_text('완료')
 expect(page.get_by_role('button',name='✓ 운동')).to_have_attribute('aria-pressed','true')
 expect(page.locator('#assistant-inbox')).to_contain_text('확인 완료')
 assert page.locator('[data-act=inbox-accept][data-id=proposal-1]').count()==0
 state=page.evaluate("JSON.parse(localStorage.getItem('life-dashboard-v1'))")
 assert sum(t.get('assistantProposalId')=='proposal-1' for t in state['tasks'])==1
 assert sum(t.get('assistantProposalId')=='proposal-2' for t in state['tasks'])==0
 assert {d['id']:d['status'] for d in state['operations']['decisions']}=={'proposal-1':'accepted','proposal-2':'accepted','proposal-3':'rejected','proposal-4':'deferred'}
 assert all(method in ('GET','OPTIONS') for method,url in requests), requests
 if os.environ.get('TEST_SCREENSHOT'): page.screenshot(path=os.environ['TEST_SCREENSHOT'],full_page=True)
 page.locator('.tabs button[data-tab=more]').click()
 page.locator('[data-to=review]').click()
 # On Mondays the app intentionally opens the previous week for review.
 if page.get_by_role('button',name='다음 주').is_enabled(): page.get_by_role('button',name='다음 주').click()
 expect(page.get_by_role('heading',name='이번 주 운영 기록')).to_be_visible()
 expect(page.locator('.ops-card')).to_contain_text('기존 중요 업무')
 expect(page.locator('.ops-card')).to_contain_text('운동')
 print('PASS: legacy data preserved; focus selection/completion, health, read-only inbox, accept-once, assistant delegation, reject/defer, reload, weekly review, escaped content.')
 assert not errors, errors
 b.close()
