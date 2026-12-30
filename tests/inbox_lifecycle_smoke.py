from playwright.sync_api import sync_playwright, expect
import base64, datetime, json, os
today=datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=9))).date().isoformat()
item={'id':'pilot','system':'revenue','owner':'assistant','title':'상품 검증'}
fixture={'schema':1,'updated':today+'T00:00:00Z','items':[item]}
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or None,args=['--no-sandbox'])
    page=browser.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True,timezone_id='Asia/Seoul')
    requests=[]; errors=[]; fail=False; writes=[]
    page.on('pageerror',lambda err:errors.append(str(err)))
    def mock(route):
        req=route.request
        headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET, OPTIONS, PUT'}
        if req.method=='OPTIONS':return route.fulfill(status=204,headers=headers)
        if req.url.endswith('/repos/test/private'):return route.fulfill(status=200,headers=headers,json={'private':True,'visibility':'private'})
        if req.url.endswith('/data/assistant-inbox.json'):
            assert req.method=='GET'
            return route.fulfill(status=200,headers=headers,json={'encoding':'base64','content':base64.b64encode(json.dumps(fixture,ensure_ascii=False).encode()).decode()})
        if req.url.endswith('/data/state.json'):
            if req.method=='PUT':
                if fail:return route.fulfill(status=503,headers=headers,json={'message':'unavailable'})
                body=req.post_data_json
                writes.append(json.loads(base64.b64decode(body['content'])))
                return route.fulfill(status=200,headers=headers,json={'content':{'sha':'synthetic-'+str(len(writes))}})
            return route.fulfill(status=404,headers=headers,json={'message':'not found'})
        return route.fulfill(status=404,headers=headers,json={})
    page.route('https://api.github.com/**',mock)
    page.add_init_script("""if(!localStorage.getItem('seed')){localStorage.setItem('life-dashboard-v1',JSON.stringify({v:1,onboardDismissed:true,tasks:[],events:[]}));localStorage.setItem('life-dashboard-sync',JSON.stringify({on:true,repo:'test/private',token:'fake-test-only'}));localStorage.setItem('seed','1');}""")
    page.goto(os.environ.get('TEST_BASE_URL','http://127.0.0.1:8765/'))
    page.locator('.tabs button[data-tab=today]').click()
    box=page.locator('#assistant-inbox'); card=page.locator('[data-work-id=pilot]')
    def refresh(work):
        item['work']=work
        page.get_by_role('button',name='새로고침',exact=True).click()
        expect(box).to_contain_text('확인 완료')
    def delivery():expect(page.locator('#ops-delivery-status')).to_contain_text('저장소 전달 완료',timeout=10000)
    expect(box).to_contain_text('확인 완료')
    fail=True
    page.locator('[data-act=inbox-accept][data-id=pilot]').click()
    expect(page.locator('#ops-delivery-status')).to_contain_text('전달 실패',timeout=10000)
    fail=False
    page.get_by_role('button',name='지금 전달',exact=True).click(); delivery()
    assert writes[-1]['state']['operations']['decisions'][0]['status']=='accepted'
    rev={'status':'review_ready','revision':'prep-1','summary':'준비 결과','recommendation':'proceed','recommendationReason':'근거 확인','nextAction':'비용표 최종 검토'}
    refresh(rev)
    assert card.get_by_role('button',name='다음 준비 맡기기').count()==0
    card.get_by_role('button',name='결과 승인').click();delivery()
    card.get_by_role('button',name='다음 준비 맡기기').click(); delivery()
    expect(card).to_contain_text('다음 준비 요청')
    assert writes[-1]['state']['operations']['decisions'][0]['execution']['revision']=='prep-1'
    refresh({'status':'blocked','revision':'exec-blocked','phase':'execution','executionOf':'prep-1','summary':'공식 자료 접근 오류'})
    expect(card).to_contain_text('작업 보류 · 확인 필요')
    card.get_by_role('button',name='재시도 요청').click();delivery()
    assert writes[-1]['state']['operations']['decisions'][0]['control']['status']=='retry_requested'
    refresh({'status':'completed','revision':'exec-result','phase':'execution','executionOf':'prep-1','summary':'검토 완료','outcome':'검증 가능한 판매량은 없음'})
    page.get_by_text('완료한 비서 업무 1개',exact=True).click()
    expect(card).to_contain_text('검증 가능한 판매량은 없음')
    card.get_by_role('button',name='실제 성과 기록 (선택)').click()
    page.locator('textarea[name=note]').fill('첫 판매 없음')
    page.get_by_role('button',name='저장',exact=True).click();delivery()
    assert writes[-1]['state']['operations']['decisions'][0]['outcomes'][0]['note']=='첫 판매 없음'
    # New independent work can be cancelled without treating the local request as acknowledgement.
    fixture['items'].append({'id':'pilot2','system':'duto','owner':'assistant','title':'별도 안전한 테스트'})
    refresh(item['work'])
    page.locator('[data-act=inbox-accept][data-id=pilot2]').click();delivery()
    c2=page.locator('[data-work-id=pilot2]');c2.get_by_role('button',name='업무 중단').click()
    page.locator('#dlg').get_by_role('button',name='확인',exact=True).click();delivery()
    expect(c2).to_contain_text('중단 요청')
    fixture['items'][1]['work']={'status':'cancelled','revision':'cancel-1','summary':'중단 확인'}
    refresh(item['work'])
    page.get_by_text('완료한 비서 업무 2개',exact=True).click()
    expect(c2).to_contain_text('중단 확인')
    assert not errors,errors
    print('PASS: failed delivery/manual retry, explicit next prep, blocked/retry, outcome, cancellation and preservation')
    browser.close()
