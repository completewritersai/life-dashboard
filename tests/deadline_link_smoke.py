from playwright.sync_api import sync_playwright, expect
import datetime, os, json
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or None,args=['--no-sandbox'])
 page=b.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True,timezone_id='Asia/Seoul')
 page.clock.install(time=datetime.datetime(2027,1,2,11,0,tzinfo=datetime.timezone(datetime.timedelta(hours=9))))
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 base=os.environ.get('TEST_BASE_URL','http://127.0.0.1:8765/')
 seed={"tasks":[{"id":"existing","text":"기존 일","cat":"etc","day":"2027-01-02","done":False}],"events":[{"id":"a","title":"가상 MVP","start":"2027-01-09","color":2,"deadline":{"active":True,"done":False,"steps":[{"id":"s1","text":"화면 검수","done":False},{"id":"s2","text":"최종 확인","done":False}]}},{"id":"b","title":"가상 원고","start":"2027-01-18","color":4,"deadline":{"active":True,"done":False,"steps":[]}}],"operations":{"focus":{"2027-01-02":"existing"}}}
 page.add_init_script(f"""if(!localStorage.getItem('test-seeded')){{localStorage.setItem('life-dashboard-v1',JSON.stringify({json.dumps(seed,ensure_ascii=False)}));localStorage.setItem('test-seeded','1');}}""")
 page.goto(base+'#today')
 def state():return page.evaluate("JSON.parse(localStorage.getItem('life-dashboard-v1'))")
 def evt(): return next(x for x in state()['events'] if x['id']=='a')
 def linked(): return [x for x in state()['tasks'] if x.get('deadlineRef',{}).get('eventId')=='a']
 card=page.locator('.deadline-today')
 expect(card).to_contain_text('가상 MVP');expect(card).to_contain_text('화면 검수')
 expect(card).to_contain_text('0%');assert len(state()['tasks'])==1
 card.get_by_role('button',name='오늘 할 일로',exact=True).click()
 assert len(linked())==1 and linked()[0]['day']=='2027-01-02'
 tid=linked()[0]['id'];assert state()['operations']['focus']['2027-01-02']=='existing'
 expect(card).to_contain_text('오늘 할 일에 연결됨');expect(card.locator('[data-act=deadline-plan-step]')).to_have_count(0)
 page.locator('[data-ops-focus="1"]').select_option(tid)
 page.locator('[data-focus-row="1"] [data-act=toggle-task]').click()
 assert evt()['deadline']['steps'][0]['done'] and linked()[0]['done']
 expect(card).to_contain_text('50%');expect(card).to_contain_text('최종 확인')
 card.scroll_into_view_if_needed();card.screenshot(path='/tmp/milestone-today.png')
 card.get_by_role('button',name='전체 2개 ›').click()
 progress=page.locator('[data-deadline-id=a]')
 expect(progress).to_contain_text('1/2 단계')
 progress.locator('[data-act=deadline-step]').first.click()
 assert not evt()['deadline']['steps'][0]['done'] and not linked()[0]['done']
 expect(progress).to_contain_text('오늘 할 일에 연결됨')
 # Stage check marks linked task again and next-stage plan creates only one linked task.
 progress.locator('[data-act=deadline-step]').first.click()
 progress.locator('[data-act=deadline-plan-step]').click()
 assert len(linked())==2
 tid2=next(x for x in linked() if x['deadlineRef']['stepId']=='s2')['id']
 progress.scroll_into_view_if_needed();progress.screenshot(path='/tmp/milestone-progress.png')
 page.locator('[data-tab=cal]').click()
 page.locator('[data-act=cal-today]').click()
 page.locator('[data-act=cal-task-view][data-v=tasks]').click()
 expect(page.locator('[data-task-text="'+tid2+'"]')).to_be_visible()
 expect(page.locator('.task').filter(has=page.locator('[data-task-text="'+tid2+'"]'))).to_contain_text('마감 단계')
 # Removing the planned task does not mark the stage done.
 page.locator('[data-act=del-task][data-id="'+tid2+'"]').click()
 assert not evt()['deadline']['steps'][1]['done']
 page.locator('[data-act=cal-task-view][data-v=progress]').click()
 progress.locator('[data-act=deadline-plan-step]').click()
 assert len(linked())==2
 # Rename/remove a stage detaches rather than deletes historic task data.
 progress.get_by_role('button',name='편집').click()
 form=page.locator('form[data-form=event]');form.locator('[name=deadlineSteps]').fill('화면 검수\n변경된 단계')
 form.get_by_role('button',name='저장',exact=True).click()
 assert len(linked())==1 and len(state()['tasks'])==3
 assert any(x['text']=='가상 MVP · 최종 확인' and not x.get('deadlineRef') for x in state()['tasks'])
 # Keep both previous records after deleting deadline.
 progress.get_by_role('button',name='편집').click();page.locator('[data-act=ev-del]').click();page.locator('[data-act=ev-del]').click()
 assert len(linked())==0 and len(state()['tasks'])==3
 page.reload();assert len(state()['tasks'])==3
 assert not errors,errors
 print('PASS nearest deadline, explicit next-step link, focus preserved, no duplicate, bidirectional completion/reopen, remove task without completion, detach on stage/event deletion, persistence')
 b.close()
