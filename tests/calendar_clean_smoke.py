from playwright.sync_api import sync_playwright, expect
import datetime, os
today='2026-12-27'
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or None,args=['--no-sandbox'])
    page=browser.new_page(viewport={'width':390,'height':844},device_scale_factor=1,is_mobile=True,has_touch=True,timezone_id='Asia/Seoul')
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.clock.install(time=datetime.datetime(2026,12,27,23,30,tzinfo=datetime.timezone(datetime.timedelta(hours=9))))
    page.goto(os.environ.get('TEST_BASE_URL','http://127.0.0.1:8765/'))
    page.locator('[data-tab=cal]').click()
    form=page.locator('form[data-form=task]')
    form.locator('input[name=task]').fill('초기 생성')
    form.get_by_role('button',name='추가').click()
    page.evaluate("""() => {
      const s=JSON.parse(localStorage.getItem('life-dashboard-v1'));
      s.tasks=[];s.cats=[{id:'writer',icon:'✍️',label:'작가'},{id:'cw',icon:'👣',label:'완결러들'},{id:'duto',icon:'🏦',label:'DUTO'},{id:'etc',icon:'📦',label:'기타'}];
      s.tasks.push({id:'old',text:'기존 일정과 목표',cat:'cw',goalId:'goal',due:'2026-12-27',day:'2026-12-27',done:false,created:'2026-12-26',doneDate:null});
      localStorage.setItem('life-dashboard-v1',JSON.stringify(s));
    }""")
    page.reload()
    page.locator('[data-tab=cal]').click()
    section=page.locator('.day-tasks')
    expect(section).to_be_visible()
    expect(section.locator('[data-keep=task-options]')).to_have_count(0)
    expect(section.locator('[data-act=open-cal],[data-act=task-unday]')).to_have_count(0)
    expect(section.locator('.task-category')).to_have_text('완결러들')
    page.locator('label.chip-radio').filter(has_text='DUTO').click()
    form.locator('input[name=task]').fill('MVP 확인')
    form.get_by_role('button',name='추가').click()
    page.locator('label.chip-radio').filter(has_text='완결러들').click()
    form.locator('input[name=task]').fill('12/28까지 문구 유지')
    form.get_by_role('button',name='추가').click()
    expect(section.locator('.task-category')).to_have_count(3)
    for row in section.locator('.task').all():
        expect(row.locator('button')).to_have_count(1)
        expect(row.locator('button')).to_have_attribute('data-act','del-task')
    state=page.evaluate("JSON.parse(localStorage.getItem('life-dashboard-v1'))")
    old=next(x for x in state['tasks'] if x['id']=='old')
    assert old['due']==today and old['goalId']=='goal'
    new=next(x for x in state['tasks'] if x['text']=='MVP 확인')
    assert new['cat']=='duto' and new['day']==today and not new['due'] and not new['goalId']
    plain=next(x for x in state['tasks'] if x['text']=='12/28까지 문구 유지')
    assert plain['cat']=='cw' and not plain['due']
    section.scroll_into_view_if_needed()
    section.screenshot(path='/tmp/life-calendar-clean.png')
    page.locator('[data-tab=today]').click()
    expect(page.locator('[data-ops-focus="0"] optgroup[label="오늘"]')).to_contain_text('MVP 확인')
    page.locator('[data-tab=cal]').click()
    section.locator('[data-act=toggle-task][data-id="'+new['id']+'"]').check()
    expect(section.locator('[data-act=toggle-task][data-id="'+new['id']+'"]')).to_be_checked()
    section.locator('[data-act=del-task][data-id="'+plain['id']+'"]').click()
    expect(section.locator('[data-task-text="'+plain['id']+'"]')).to_have_count(0)
    page.reload()
    page.locator('[data-tab=cal]').click()
    expect(section.locator('[data-act=toggle-task][data-id="'+new['id']+'"]')).to_be_checked()
    assert not errors,errors
    print('PASS calendar day compact rows, current category tags, existing due/goal preservation, plain entry, focus candidate, completion, deletion, reload')
    browser.close()
