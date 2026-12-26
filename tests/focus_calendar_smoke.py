from playwright.sync_api import sync_playwright, expect
import datetime,json,os
t=datetime.date(2026,12,26)
today=t.isoformat()
past=(t-datetime.timedelta(days=1)).isoformat()
future=(t+datetime.timedelta(days=1)).isoformat()
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or None,args=['--no-sandbox'])
 page=b.new_page(viewport={'width':390,'height':844},device_scale_factor=1,is_mobile=True,has_touch=True,timezone_id='Asia/Seoul')
 errors=[];page.on("pageerror",lambda e:errors.append(str(e)))
 page.clock.install(time=datetime.datetime(2026,12,26,9,30,tzinfo=datetime.timezone(datetime.timedelta(hours=9))))
 page.goto(os.environ.get('TEST_BASE_URL','http://127.0.0.1:8765/'))
 def add(day,txt):
  page.locator('[data-tab=cal]').click()
  page.locator('[data-act=cal-day][data-d="'+day+'"]').click()
  form=page.locator('form[data-form=task]')
  form.locator('input[name=task]').fill(txt)
  form.get_by_role('button',name='추가').click()
 def options(group):
  return page.locator('[data-ops-focus] optgroup[label^="'+group+'"]').locator('option')
 add(today,'오늘 첫 작업')
 page.locator('[data-tab=today]').click()
 expect(options('오늘')).to_contain_text('오늘 첫 작업')
 current=options('오늘').first.get_attribute('value')
 page.locator('[data-ops-focus]').select_option(current)
 add(today,'오늘 추가한 작업')
 add(past,'지난 날 작업')
 add(future,'내일 작업')
 page.locator('[data-tab=today]').click()
 expect(options('오늘')).to_have_count(2)
 assert options('오늘').all_text_contents()==['오늘 첫 작업','오늘 추가한 작업']
 assert options('지난 미완료').all_text_contents()==['지난 날 작업']
 assert options('예정').all_text_contents()==['내일 작업']
 expect(options('지난 미완료')).to_contain_text('지난 날 작업')
 expect(options('예정')).to_contain_text('내일 작업')
 expect(page.locator('[data-ops-focus]')).to_have_value(current)
 expect(page.locator('.ops-focus')).to_contain_text('오늘 첫 작업')
 state=page.evaluate("JSON.parse(localStorage.getItem('life-dashboard-v1'))")
 assert len(state['tasks'])==4 and {a['text']:a['day'] for a in state['tasks']}=={'오늘 첫 작업':today,'오늘 추가한 작업':today,'지난 날 작업':past,'내일 작업':future}
 page.reload()
 expect(options('오늘')).to_have_count(2)
 page.locator('.ops-focus').get_by_role('button',name='완료',exact=True).click()
 expect(options('오늘')).to_have_count(1)
 expect(page.locator('.ops-focus')).to_contain_text('완료')
 # Next day automatically changes focus candidates without duplicated tasks.
 page.clock.fast_forward(24*60*60*1000)
 page.reload()
 expect(options('오늘')).to_contain_text('내일 작업')
 expect(options('지난 미완료').filter(has_text='오늘 추가한 작업')).to_have_count(1)
 assert not errors,errors
 print('PASS: calendar task creation immediately visible in date-grouped focus candidates, no duplicate state or override; past/future groups, completed task, reload and next day.')
 b.close()
