from playwright.sync_api import sync_playwright, expect
import datetime, json, os
now='2027-01-02'
seed={
 'v':1,'onboardDismissed':True,
 'cats':[{'id':'drama','icon':'🎬','label':'드라마'},{'id':'duto','icon':'💡','label':'듀토'},{'id':'etc','icon':'📦','label':'기타'}],
 'tasks':[{'id':'t1','text':'완료 1','cat':'drama','done':True,'day':'2026-12-30','doneDate':'2026-12-31'},
          {'id':'t2','text':'완료 2','cat':'duto','done':True,'day':now,'doneDate':now},
          {'id':'f','text':'진행','cat':'duto','done':False,'day':now},
          {'id':'old','text':'작년','cat':'etc','done':True,'day':'2026-12-20','doneDate':'2026-12-20'},
          {'id':'future','text':'미래','cat':'etc','done':True,'day':'2027-01-03','doneDate':'2027-01-03'}],
 'operations':{
   'mood':{'2026-12-31':{'score':2,'note':'임의 메모'},'2027-01-02':{'score':4,'note':'또 다른 메모'},'2027-01-03':{'score':5,'note':''}},
   'recovery':{'2026-12-31':['sleep','rest'],'2027-01-01':['exercise','exercise','meals'],'2027-01-02':['sleep'],'2027-01-03':['exercise']},
   'focus':{'2026-12-31':'t1','2027-01-02':'f','2027-01-01':'missing'},
   'focusExtra':{'2027-01-02':['t2']},
   'journey':[{'id':'j1','date':'2026-12-31','action':'독서','feeling':'','minutes':30},
              {'id':'j2','date':'2027-01-01','action':'산책','feeling':'','minutes':45},
              {'id':'j3','date':now,'action':'독서','feeling':'','minutes':None},
              {'id':'j4','date':'2027-01-03','action':'미래','feeling':'','minutes':60}],
   'lifeReview':{'2026-12-28':{'energy':'yes'}}
 }}
money={'v':1,'plans':{},'balances':{},'entries':[
 {'id':'m1','date':'2026-12-31','type':'living','amount':5000,'note':'합성'},
 {'id':'m2','date':'2027-01-01','type':'other','amount':12000,'note':'합성'},
 {'id':'m3','date':now,'type':'interest','amount':2000,'note':''},
 {'id':'m4','date':now,'type':'fixed','amount':3000,'note':''},
 {'id':'m5','date':now,'type':'principal','amount':10000,'note':''},
 {'id':'m6','date':now,'type':'saving','amount':20000,'note':''},
 {'id':'m7','date':now,'type':'invest','amount':30000,'note':''},
 {'id':'m8','date':now,'type':'income','amount':100000,'note':''},
 {'id':'m9','date':'2027-01-03','type':'living','amount':50000,'note':''}]}
base=os.environ.get('TEST_BASE_URL','http://127.0.0.1:8765/')
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or None,args=['--no-sandbox'])
    page=b.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True,timezone_id='Asia/Seoul')
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.clock.install(time=datetime.datetime(2027,1,2,3,0,tzinfo=datetime.timezone.utc))
    page.add_init_script(f"""if(!localStorage.getItem('test-seeded')){{localStorage.setItem('life-dashboard-v1',JSON.stringify({json.dumps(seed,ensure_ascii=False)}));localStorage.setItem('life-dashboard-money-v1',JSON.stringify({json.dumps(money,ensure_ascii=False)}));localStorage.setItem('test-seeded','1');}}""")
    page.goto(base+'#today')
    before=page.evaluate("[localStorage.getItem('life-dashboard-v1'),localStorage.getItem('life-dashboard-money-v1')]")
    page.get_by_role('button',name='일상 통계 ›').tap()
    stats=page.locator('#life-stats')
    expect(stats).to_be_visible()
    def expect_stat(key,value):expect(stats.locator(f'[data-stat="{key}"]')).to_contain_text(value)
    expect_stat('mood-average','3.0');expect_stat('mood-days','2일')
    expect_stat('recovery-sleep','2일');expect_stat('recovery-exercise','1일');expect_stat('recovery-meals','1일');expect_stat('recovery-rest','1일')
    expect_stat('like-count','3번');expect_stat('like-time','1시간 15분')
    expect(stats.locator('.stats-likes')).to_contain_text('독서')
    expect_stat('work-done','2개');expect_stat('focus-days','2일')
    expect(stats.locator('.stats-work')).to_contain_text('듀토')
    expect_stat('spend-total','22,000원');expect_stat('spend-living','5,000원');expect_stat('spend-other','12,000원')
    assert stats.locator('.stats-spark-col').count()==6
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    if os.environ.get('TEST_SCREENSHOT'):page.screenshot(path=os.environ['TEST_SCREENSHOT'],full_page=True)
    stats.get_by_role('button',name='월간').tap()
    expect_stat('mood-average','4.0');expect_stat('mood-days','1일');expect_stat('like-time','45분');expect_stat('work-done','1개');expect_stat('spend-total','17,000원')
    expect(stats.get_by_role('button',name='다음 기간')).to_be_disabled()
    stats.get_by_role('button',name='이전 기간').tap()
    expect_stat('mood-average','2.0');expect_stat('spend-total','5,000원');expect_stat('work-done','2개')
    stats.get_by_role('button',name='이전 기간').tap()
    expect_stat('mood-average','—');expect_stat('spend-empty','기록된 지출이 없어요')
    expect_stat('like-time','—')
    assert page.evaluate("[localStorage.getItem('life-dashboard-v1'),localStorage.getItem('life-dashboard-money-v1')]")==before
    stats.get_by_role('button',name='다음 기간').tap()
    stats.get_by_role('button',name='기분·메모 보기 ›').tap()
    expect(page.locator('#mood-stats')).to_contain_text('2026년 12월')
    page.go_back()
    expect(stats).to_be_visible()
    stats.get_by_role('button',name='돈 관리 ›').tap()
    expect(page.locator('.money-head')).to_contain_text('2026년 12월')
    page.go_back()
    stats.get_by_role('button',name='주간 리뷰 ›').tap()
    expect(page.locator('#life-review')).to_contain_text('삶의 점검')
    expect(page.locator('#life-review [data-id=energy][data-answer=yes]')).to_have_attribute('aria-pressed','true')
    page.locator('.tabs [data-tab=more]').tap()
    page.locator('[data-to=stats]').tap()
    expect(stats).to_be_visible()
    # Existing entry points update the derived dashboard, not a separate data store.
    stats.get_by_role('button',name='오늘로').tap()
    page.locator('#mood-card [data-score="5"]').tap()
    page.get_by_role('button',name='일상 통계 ›').tap()
    expect_stat('mood-average','3.5')
    # Empty legacy state and corrupt money remain distinct, with no inferred amount.
    empty=b.new_page()
    empty.goto(base+'#stats')
    expect(empty.locator('[data-stat=mood-average]')).to_contain_text('—')
    expect(empty.locator('[data-stat=spend-empty]')).to_be_visible()
    assert empty.locator('.stats-spark').count()==0
    corrupt=b.new_page()
    corrupt.add_init_script("localStorage.setItem('life-dashboard-money-v1','broken')")
    corrupt.goto(base+'#stats')
    expect(corrupt.locator('.stats-money')).to_contain_text('돈 기록을 읽지 못했어요')
    assert corrupt.evaluate("localStorage.getItem('life-dashboard-money-v1')")=='broken'
    assert not errors,errors
    b.close()
    print('PASS: combined life stats, recorded mood mean, recovery distinct days, I Like known time, task/focus counts, expense categories, year boundaries, no write, drill-down, existing data update, empty/corrupt data, mobile')
