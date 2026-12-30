from playwright.sync_api import sync_playwright, expect
import base64, datetime, json, os

today=datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=9))).date().isoformat()
fixture={'schema':1,'updated':today+'T00:00:00Z','items':[
    {'id':'work-a','system':'revenue','owner':'assistant','title':'상품 검증','reason':'구매 근거'},
    {'id':'work-b','system':'duto','owner':'assistant','title':'다른 업무','work':{'status':'review_ready','revision':'bad','summary':'<img src=x onerror=alert(1)>','recommendation':'proceed','recommendationReason':'테스트','resultUrl':'javascript:alert(1)'}},
    {'id':'user-task','system':'drama','owner':'user','title':'직접 진행할 일'}
]}
work=fixture['items'][0]
existing={'v':1,'onboardDismissed':True,'tasks':[{'id':'existing','text':'기존 업무','cat':'etc','done':False,'day':'','due':'','created':today,'doneDate':None}],
          'events':[{'id':'old-event','title':'기존 일정','start':today,'time':'10:00'}]}
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or None,args=['--no-sandbox'])
    page=b.new_page(viewport={'width':390,'height':844},device_scale_factor=1,is_mobile=True,has_touch=True,timezone_id='Asia/Seoul')
    errors=[];requests=[];fail=False
    page.on('pageerror',lambda err:errors.append(str(err)))
    def mock(route):
        req=route.request; requests.append((req.method,req.url))
        headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET, OPTIONS, PUT'}
        if req.method=='OPTIONS':return route.fulfill(status=204,headers=headers)
        if req.url.endswith('/repos/test/private'):return route.fulfill(status=200,headers=headers,json={'private':True,'visibility':'private'})
        if req.url.endswith('/data/assistant-inbox.json') and req.method=='GET':
            if fail:return route.fulfill(status=503,headers=headers,json={'message':'unavailable'})
            return route.fulfill(status=200,headers=headers,json={'encoding':'base64','content':base64.b64encode(json.dumps(fixture,ensure_ascii=False).encode()).decode()})
        return route.fulfill(status=404,headers=headers,json={'message':'not found'})
    page.route('https://api.github.com/**',mock)
    page.add_init_script(script=f"""if(!localStorage.getItem('test-seeded')){{localStorage.setItem('life-dashboard-v1',JSON.stringify({json.dumps(existing,ensure_ascii=False)}));localStorage.setItem('life-dashboard-sync',JSON.stringify({{on:false,repo:'test/private',token:'fake-test-only'}}));localStorage.setItem('test-seeded','1');}}""")
    page.goto(os.environ.get('TEST_BASE_URL','http://127.0.0.1:8765/'))
    page.locator('.tabs button[data-tab=today]').click()
    inbox=page.locator('#assistant-inbox')
    card=page.locator('[data-work-id="work-a"]')
    def refresh():
        page.get_by_role('button',name='새로고침',exact=True).click()
        expect(inbox).to_contain_text('확인 완료',timeout=10000)
    def result(rev):
        work['work']={'status':'review_ready','revision':rev,'summary':'검토 결과 요약','evidence':'구매 언급 확인','uncertainties':'실제 수수료 미확인',
                      'recommendation':'hold','recommendationReason':'수수료 검증 필요','resultUrl':'https://example.com/result','sourceUrl':'https://example.com/source'}
        refresh()
    expect(inbox).to_contain_text('확인 완료',timeout=10000)
    assert page.locator('[data-act=work-approve]').count()==0
    page.locator('[data-act=inbox-accept][data-id=work-a]').click()
    expect(card).to_contain_text('수락 · 비서 확인 대기')
    work['work']={'status':'in_progress','revision':'progress-1','summary':'판매 조건 확인 중'}
    refresh();expect(card).to_contain_text('비서 작업 중')
    result('review-1')
    expect(card).to_contain_text('검토 대기')
    expect(card).to_contain_text('비서 추천: 보류')
    expect(card.get_by_role('link',name='결과물 열기 ↗')).to_have_attribute('href','https://example.com/result')
    card.get_by_text('근거·남은 불확실성').click()
    expect(card).to_contain_text('구매 언급 확인')
    expect(card).to_contain_text('실제 수수료 미확인')
    assert page.locator('a[href^="javascript:"]').count()==0
    assert page.locator('.ops-proposal img').count()==0
    if os.environ.get('TEST_SCREENSHOT'):
        card.get_by_text('근거·남은 불확실성').click()
        page.wait_for_timeout(2500)
        card.evaluate("el=>el.scrollIntoView({block:'center'})")
        card.screenshot(path=os.environ['TEST_SCREENSHOT'])
    # Unavailable feed disables review actions, and stale data must not be approved.
    fail=True
    page.get_by_role('button',name='새로고침',exact=True).click()
    expect(inbox).to_contain_text('새로고침 실패',timeout=10000)
    expect(card.get_by_role('button',name='결과 승인')).to_be_disabled()
    fail=False;refresh()
    card.get_by_role('button',name='결과 승인').click()
    expect(card).to_contain_text('결과 승인 · 다음 단계 확인 대기')
    assert card.get_by_role('button',name='결과 승인').count()==0
    page.reload();expect(inbox).to_contain_text('확인 완료',timeout=10000)
    expect(card).to_contain_text('결과 승인 · 다음 단계 확인 대기')
    result('review-2')
    card.get_by_role('button',name='수정 요청').click()
    page.locator('textarea[name=note]').fill('수수료 확인 후 다시 알려줘')
    page.get_by_role('button',name='요청',exact=True).click()
    expect(card).to_contain_text('수정 요청 · 비서 확인 대기')
    expect(card).to_contain_text('수수료 확인 후 다시 알려줘')
    result('review-3')
    card.get_by_role('button',name='보류',exact=True).click()
    page.get_by_text('검토 보류 1개',exact=True).click()
    expect(card).to_contain_text('검토 보류')
    card.get_by_role('button',name='결과 승인').click()
    expect(card).to_contain_text('결과 승인 · 다음 단계 확인 대기')
    work['work']={'status':'completed','revision':'done-1','summary':'준비 결과 전달 완료','resultUrl':'https://example.com/result'}
    refresh()
    page.get_by_text('완료한 비서 업무 1개',exact=True).click()
    expect(card).to_contain_text('준비 결과 전달 완료')
    # A user-owned accepted proposal still creates exactly one independent task.
    page.get_by_text('다른 제안 1개',exact=True).click()
    page.locator('[data-act=inbox-accept][data-id=user-task]').click()
    state=page.evaluate("JSON.parse(localStorage.getItem('life-dashboard-v1'))")
    d=next(x for x in state['operations']['decisions'] if x['id']=='work-a')
    assert d['status']=='accepted' and d['owner']=='assistant'
    assert [(x['revision'],x['status']) for x in d['reviews']]==[('review-1','approved'),('review-2','revision_requested'),('review-3','approved')]
    assert d['reviews'][1]['note']=='수수료 확인 후 다시 알려줘'
    assert len(state['events'])==1 and any(t['id']=='existing' for t in state['tasks'])
    assert sum(t.get('assistantProposalId')=='user-task' for t in state['tasks'])==1
    assert not any(t.get('assistantProposalId')=='work-a' for t in state['tasks'])
    assert all(m in ('GET','OPTIONS') for m,u in requests),requests
    assert not errors,errors
    print('PASS: accepted work status, result revision/approve/revise/defer, stale lock, safe links, local persistence, no automatic tasks or external writes')
    b.close()
