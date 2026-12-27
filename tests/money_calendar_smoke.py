from playwright.sync_api import sync_playwright, expect
import datetime,json,os
now=datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=9)))
day=now.date().isoformat()
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or None,args=['--no-sandbox'])
 page=b.new_page(viewport={'width':390,'height':844},device_scale_factor=1,is_mobile=True,has_touch=True,timezone_id='Asia/Seoul',accept_downloads=True)
 errors=[];page.on("pageerror",lambda e:errors.append(str(e)))
 page.clock.install()
 page.goto(os.environ.get('TEST_BASE_URL','http://127.0.0.1:8765/'))
 expect(page.locator('.cal')).to_be_visible()
 assert page.locator('.tabs button').count()==4
 # Add a real timed test event with ten-minute reminder, then export .ics.
 page.locator('[data-act=ev-add]').click()
 page.locator('input[name=title]').fill('테스트 일정')
 page.locator('input[name=hasTime]').check()
 time=(now+datetime.timedelta(minutes=5)).strftime('%H:%M')
 page.locator('input[name=time]').fill(time)
 page.locator('select[name=reminder]').select_option('10')
 page.locator('form[data-form=event] button[type=submit], form[data-form=event] button.btn.primary').click()
 expect(page.locator('.remind-card')).to_contain_text('테스트 일정')
 page.clock.fast_forward(31000)
 expect(page.locator('#toast')).to_contain_text('테스트 일정')
 page.locator('.ev-row').filter(has_text='테스트 일정').click()
 with page.expect_download() as download:
  page.get_by_role('button',name='저장된 일정 캘린더 파일 받기',exact=False).click()
 content=open(download.value.path(),'r',encoding='utf8').read()
 assert 'BEGIN:VALARM' in content and 'TRIGGER:-PT10M' in content and 'SUMMARY:테스트 일정' in content
 page.get_by_role('button',name='취소',exact=True).click()
 # Finance: transaction amounts, plan and balances, no details in regular state
 page.locator('.tabs button[data-tab=money]').click()
 expect(page.get_by_role('heading',name='돈 관리')).to_be_visible()
 for typ,amount in [('income',1000000),('fixed',200000),('living',100000),('interest',20000),('principal',150000),('saving',50000),('invest',70000)]:
  form=page.locator('form[data-form=money-entry]')
  form.get_by_text('날짜·종류·메모 (선택)',exact=True).click()
  form.locator('select[name=type]').select_option(typ)
  form.locator('input[name=amount]').fill(str(amount))
  form.locator('input[name=note]').fill('로컬 전용 거래 메모' if typ=='income' else '')
  form.get_by_role('button',name='저장').click()
 expect(page.locator('.money-net')).to_contain_text('410,000원')
 expect(page.locator('.money-head')).to_contain_text('150,000원')
 page.get_by_text('이번 달 돈 계획 · 빚·저축·투자',exact=True).click()
 plan=page.locator('form[data-form=money-plan]')
 # Inspect mobile form geometry: both grids have identical row gaps, sections and save button never touch.
 gaps=plan.evaluate("""el => {
   const grid = el.querySelectorAll('.grid2'), rect=x=>x.getBoundingClientRect();
   const gap = (a,b) => Math.round(rect(b).top-rect(a).bottom);
   return {top: gap(grid[0],el.querySelector('.money-balance')),
     section:gap(el.querySelectorAll('.money-row')[2],el.querySelector('h3')),
     balance:gap(el.querySelector('h3 + .hint'),grid[1]),
     save:gap(grid[1],el.querySelector('button.btn.block')),
     rows:[gap(grid[0].children[0],grid[0].children[2]),gap(grid[1].children[0],grid[1].children[2])],
     cols:[...grid].map(g=>Math.round(rect(g.children[1]).left-rect(g.children[0]).right))};
 }""")
 assert gaps=={'top':16,'section':18,'balance':12,'save':16,'rows':[14,14],'cols':[10,10]},gaps
 if os.environ.get('TEST_MONEY_PLAN_SCREENSHOT'):plan.screenshot(path=os.environ['TEST_MONEY_PLAN_SCREENSHOT'])

 for key,amount in [('income',1200000),('fixed',200000),('principal',200000),('saving',100000),('invest',50000),('debt',1200000),('emergency',300000)]:
  plan.locator('input[name='+key+']').fill(str(amount))
 plan.get_by_role('button',name='월 계획 저장').click()
 expect(page.locator('.money-head')).to_contain_text('1,200,000원')
 main,fin=page.evaluate("([JSON.parse(localStorage.getItem('life-dashboard-v1')),JSON.parse(localStorage.getItem('life-dashboard-money-v1'))])")
 assert len(fin['entries'])==7
 assert '로컬 전용 거래 메모' not in json.dumps(main,ensure_ascii=False)
 assert main['operations']['moneySummary'] is None
 assert fin['balances'][day[:7]]['debt']==1200000
 if os.environ.get('TEST_MONEY_SCREENSHOT'):page.screenshot(path=os.environ['TEST_MONEY_SCREENSHOT'],full_page=True)
 page.reload()
 expect(page.locator('.money-net')).to_contain_text('410,000원')
 expect(page.locator('.money-head')).to_contain_text('1,200,000원')
 page.get_by_text('거래 기록 7개',exact=True).click()
 row=page.locator('.money-row').filter(has_text='로컬 전용 거래 메모')
 row.get_by_role('button',name='수정',exact=True).click()
 form=page.locator('form[data-form=money-entry]');form.locator('input[name=amount]').fill('1100000');form.get_by_role('button',name='수정 저장').click()
 expect(page.locator('.money-net')).to_contain_text('510,000원')
 expect(page.get_by_text('거래 기록 7개',exact=True)).to_be_visible()
 with page.expect_download() as backup:
  page.get_by_role('button',name='돈 기록 백업').click()
 copied=json.load(open(backup.value.path()))
 assert copied['v']==1 and len(copied['entries'])==7
 # Explicit summary-sharing never includes the individual records, memo, or balance. Mock all GitHub requests.
 page.route('https://api.github.com/**',lambda route: route.fulfill(status=404,headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*'},json={'message':'not found'}))
 page.evaluate("localStorage.setItem('life-dashboard-sync',JSON.stringify({on:true,repo:'test/private',token:'mock-only'}))")
 page.reload()
 page.get_by_role('button',name='월 합계만 비서 공유').click()
 page.get_by_role('button',name='확인',exact=True).click()
 shared=page.evaluate("JSON.parse(localStorage.getItem('life-dashboard-v1')).operations.moneySummary")
 assert shared['actual']['income']==1100000 and shared['plan']['principal']==200000
 assert set(shared)=={'month','actual','plan','updated'} and 'debt' not in shared['plan']
 assert '로컬 전용 거래 메모' not in json.dumps(shared,ensure_ascii=False)
 page.get_by_role('button',name='앞으로 공유하지 않기').click()
 page.get_by_role('button',name='확인',exact=True).click()
 assert page.evaluate("JSON.parse(localStorage.getItem('life-dashboard-v1')).operations.moneySummary") is None
 page.locator('.tabs button[data-tab=more]').click()
 for lab in ['주간 리뷰','비전·목표','성장 실험','설정·백업']:
  expect(page.get_by_role('button',name=lab,exact=False)).to_be_visible()
 assert not errors, errors
 print('PASS: calendar default, alert display, alarm ICS, finance entry edit and calculations, plan, debt balances, separate local-only data, backup, navigation.')
 b.close()
