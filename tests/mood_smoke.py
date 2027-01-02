from playwright.sync_api import sync_playwright, expect
import datetime, json, os
from pathlib import Path

now=datetime.date(2027,1,2)
day=now.isoformat()
yesterday=(now-datetime.timedelta(days=1)).isoformat()
last_month=(now-datetime.timedelta(days=2)).isoformat()
last_week=(now-datetime.timedelta(days=7)).isoformat()
seed={'v':1,'onboardDismissed':True,'tasks':[{'id':'keep','text':'기존 업무','cat':'etc','done':False,'day':day,'due':''}],
      'events':[{'id':'event','title':'기존 일정','start':day}],
      'operations':{'journey':[{'id':'j1','date':day,'action':'산책','feeling':'','minutes':None}],
                    'lifeReview':{'2026-12-28':{'energy':'yes'}}}}
base=os.environ.get('TEST_BASE_URL','http://127.0.0.1:8765/')
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or '/usr/bin/chromium',args=['--no-sandbox'])
    page=browser.new_page(viewport={'width':390,'height':844},device_scale_factor=1,is_mobile=True,has_touch=True,timezone_id='Asia/Seoul')
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.clock.install(time=datetime.datetime(2027,1,2,3,0,tzinfo=datetime.timezone.utc))
    page.add_init_script(f"""if(!localStorage.getItem('test-seeded')){{localStorage.setItem('life-dashboard-v1',JSON.stringify({json.dumps(seed,ensure_ascii=False)}));localStorage.setItem('test-seeded','1');}}""")
    page.goto(base)
    def state(): return page.evaluate("JSON.parse(localStorage.getItem('life-dashboard-v1'))")
    def card(): return page.locator('#mood-card')
    def rate(n): card().locator(f'[data-score="{n}"]').tap()
    def edit_note(note,score=None):
        dialog=page.locator('#dlg')
        if score is not None: dialog.locator(f'[data-score="{score}"]').tap()
        dialog.locator('textarea[name=note]').fill(note)
        dialog.get_by_role('button',name='저장',exact=True).tap()
    # Calendar is schedule-only; rate and edit on Today.
    expect(card()).to_have_count(0)
    page.locator('.tabs [data-tab=today]').tap()
    expect(card()).to_contain_text('오늘 기분')
    rate(4)
    assert state()['operations']['mood']=={day:{'score':4,'note':''}}
    page.locator('.tabs [data-tab=today]').tap()
    expect(card().locator('[data-score="4"]')).to_have_attribute('aria-pressed','true')
    card().get_by_role('button',name='+ 이유 메모').tap()
    edit_note('가족과 산책 <기쁨>')
    expect(card()).to_contain_text('가족과 산책 <기쁨>')
    rate(5)
    assert state()['operations']['mood'][day]=={'score':5,'note':'가족과 산책 <기쁨>'}
    # Mobile quick card and stats layouts.
    if os.environ.get('TEST_SCREENSHOT'):
        page.clock.fast_forward(2600)
        card().screenshot(path=os.environ['TEST_SCREENSHOT'])
    card().get_by_role('button',name='통계 ›').tap()
    stats=page.locator('#mood-stats')
    expect(stats).to_contain_text('2027년 1월')
    expect(stats).to_contain_text('5.0')
    expect(stats).to_contain_text('1일')
    stats.locator(f'[data-d="{yesterday}"]').tap()
    edit_note('어제 메모',3)
    expect(stats).to_contain_text('4.0')
    expect(stats).to_contain_text('2일')
    # Previous month and prior week; missing days excluded.
    stats.get_by_role('button',name='이전 기간').tap()
    expect(stats).to_contain_text('2026년 12월')
    stats.locator(f'[data-d="{last_month}"]').tap()
    edit_note('지난달',1)
    expect(stats).to_contain_text('1.0')
    stats.get_by_role('button',name='다음 기간').tap()
    stats.get_by_role('button',name='주간').tap()
    expect(stats).to_contain_text('3.0') # 1+3+5, 3 recorded days
    expect(stats).to_contain_text('3일')
    stats.get_by_role('button',name='이전 기간').tap()
    expect(stats).to_contain_text('0일')
    assert stats.locator('[data-act=mood-edit]').count()==7
    stats.locator(f'[data-d="{last_week}"]').tap()
    edit_note('',2)
    expect(stats).to_contain_text('2.0')
    stats.get_by_role('button',name='다음 기간').tap()
    expect(stats).to_contain_text('3.0')
    # Future days rendered neither in stats nor editable calendar.
    assert stats.locator('[data-d="2027-01-03"]').count()==0
    if os.environ.get('STATS_SCREENSHOT'):stats.screenshot(path=os.environ['STATS_SCREENSHOT'])
    # Edit then delete, requiring second click.
    page.locator('.mood-history').filter(has_text='어제 메모').tap()
    edit_note('수정된 이유',4)
    expect(stats).to_contain_text('3.3')
    page.locator('.mood-history').filter(has_text='수정된 이유').tap()
    delete=page.locator('#dlg [data-act=mood-delete]')
    delete.tap()
    assert yesterday in state()['operations']['mood']
    delete.tap()
    assert yesterday not in state()['operations']['mood']
    expect(stats).to_contain_text('3.0')
    page.reload()
    expect(page.locator('#mood-stats')).to_be_visible()
    assert state()['operations']['mood'][day]=={'score':5,'note':'가족과 산책 <기쁨>'}
    assert state()['tasks'][0]['id']=='keep' and state()['events'][0]['id']=='event'
    assert state()['operations']['journey'][0]['id']=='j1'
    assert state()['operations']['lifeReview']['2026-12-28']=={'energy':'yes'}
    assert len(state()['operations']['mood'])==3
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    page.locator('.tabs [data-tab=cal]').tap()
    # No mood entry card on any calendar day, including past and today.
    page.locator('[data-act=cal-day][data-d="'+day+'"]').first.tap()
    expect(card()).to_have_count(0)
    page.locator('[data-act=cal-day][data-d="2027-01-03"]').first.tap()
    expect(card()).to_have_count(0)
    # Actual export/import roundtrip in fresh browser storage, without a remote connection.
    page.goto(base+'#settings')
    with page.expect_download() as file:
        page.get_by_role('button',name='⬇️ 내보내기').click()
    backup=file.value.path()
    payload=json.loads(Path(backup).read_text())
    assert payload['operations']['mood']==state()['operations']['mood']
    other=browser.new_page()
    other.goto(base+'#settings')
    other.locator('input[data-act=import]').set_input_files({'name':'mood-backup.json','mimeType':'application/json','buffer':Path(backup).read_bytes()})
    other.locator('#dlg [data-ask="1"]').click()
    expect(other.locator('#dlg')).not_to_be_visible()
    assert other.evaluate("JSON.parse(localStorage.getItem('life-dashboard-v1')).operations.mood")==payload['operations']['mood']
    # Invalid backup record is not silently overwritten.
    bad=browser.new_page()
    bad.add_init_script("""localStorage.setItem('life-dashboard-v1', JSON.stringify({tasks:[],operations:{mood:{'2027-01-02':{score:6,note:''}}}}))""")
    bad.goto(base+'#today')
    expect(bad.get_by_text('기존 기록 보호 중')).to_be_visible()
    assert bad.evaluate("JSON.parse(localStorage.getItem('life-dashboard-v1')).operations.mood['2027-01-02'].score")==6
    assert not errors,errors
    browser.close()
    print('PASS: calendar-free mood, Today single-tap, optional note, week/month/date boundaries, history edit/delete, reload, backup roundtrip, existing data, invalid record preservation, mobile width')
