from playwright.sync_api import sync_playwright, expect
import datetime, json, os
now=datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=9))).date()
week=now-datetime.timedelta(days=now.weekday())
last=week-datetime.timedelta(days=7)
existing={'v':1,'onboardDismissed':True,'tasks':[{'id':'keep','text':'기존 업무','cat':'etc','done':False,'day':'','due':'','created':now.isoformat()}],
          'events':[{'id':'keep-event','title':'기존 일정','start':now.isoformat()}],
          'reviews':[{'week':last.isoformat(),'wins':'기존 리뷰','lesson':'보존','next':['','','']}]}
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or None,args=['--no-sandbox'])
    page=b.new_page(viewport={'width':390,'height':844},device_scale_factor=1,is_mobile=True,has_touch=True,timezone_id='Asia/Seoul')
    errors=[]
    page.on('pageerror',lambda err:errors.append(str(err)))
    page.add_init_script(script=f"""if(!localStorage.getItem('test-seeded')){{localStorage.setItem('life-dashboard-v1',JSON.stringify({json.dumps(existing,ensure_ascii=False)}));localStorage.setItem('test-seeded','1');}}""")
    page.goto(os.environ.get('TEST_BASE_URL','http://127.0.0.1:8765/'))
    def open_review():
        page.locator('.tabs button[data-tab=more]').click()
        page.locator('[data-to=review]').click()
    open_review()
    if page.get_by_role('button',name='다음 주').is_enabled():page.get_by_role('button',name='다음 주').click()
    card=page.locator('#life-review')
    expect(card).to_contain_text('지난주보다 덜 지치고 있는가?')
    expect(card).to_contain_text('내 삶과 일에 남는 결과물이 생겼는가?')
    expect(card).to_contain_text('내가 좋아하는 시간과 선택권이 늘었는가?')
    assert card.locator('[aria-pressed=true]').count()==0
    def answer(key,value):return card.locator(f'[data-id={key}][data-answer={value}]')
    def state():return page.evaluate("JSON.parse(localStorage.getItem('life-dashboard-v1'))")
    page.locator('textarea[name=wins]').fill('아직 저장하지 않은 리뷰')
    answer('energy','yes').click()
    expect(answer('energy','yes')).to_have_attribute('aria-pressed','true')
    expect(page.locator('textarea[name=wins]')).to_have_value('아직 저장하지 않은 리뷰')
    answer('results','unsure').click();answer('choice','no').click()
    assert state()['operations']['lifeReview'][week.isoformat()]=={'energy':'yes','results':'unsure','choice':'no'}
    answer('choice','no').click()
    assert 'choice' not in state()['operations']['lifeReview'][week.isoformat()]
    expect(answer('choice','no')).to_have_attribute('aria-pressed','false')
    page.get_by_role('button',name='이전 주').click()
    expect(answer('energy','yes')).to_have_attribute('aria-pressed','false')
    expect(page.locator('textarea[name=wins]')).to_have_value('기존 리뷰')
    answer('energy','unsure').click()
    assert state()['operations']['lifeReview'][last.isoformat()]=={'energy':'unsure'}
    page.get_by_role('button',name='다음 주').click()
    expect(answer('energy','yes')).to_have_attribute('aria-pressed','true')
    page.reload()
    # The app preserves the selected tab, but reopens current review on Monday as applicable.
    if not card.is_visible():open_review()
    if page.get_by_role('button',name='다음 주').is_enabled():page.get_by_role('button',name='다음 주').click()
    expect(answer('results','unsure')).to_have_attribute('aria-pressed','true')
    assert state()['tasks'][0]['id']=='keep' and state()['events'][0]['id']=='keep-event'
    assert state()['reviews'][0]['wins']=='기존 리뷰'
    assert len(state()['reviews'])==1
    assert not errors,errors
    if os.environ.get('TEST_SCREENSHOT'):card.screenshot(path=os.environ['TEST_SCREENSHOT'])
    b.close()
    print('PASS: one-tap life review, optional/toggle, week isolation, original review and records retained, unsaved form preserved, reload')
