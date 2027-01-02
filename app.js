(() => {
  'use strict';

  /* ---------- 기본 도구 ---------- */
  const KEY = 'life-dashboard-v1';
  const APP_VERSION = '2027.01.02.5'; // 올릴 때마다 version.json 과 index.html 의 ?v= 도 같이 바꿈
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
  const pad = (n) => String(n).padStart(2, '0');
  const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const today = () => ymd(new Date());
  const parseYmd = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const addDays = (s, n) => { const d = parseYmd(s); d.setDate(d.getDate() + n); return ymd(d); };
  const weekStart = (s = today()) => { const d = parseYmd(s); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return ymd(d); };
  const LIFE_QUESTIONS = [
    ['energy','지난주보다 덜 지치고 있는가?'],
    ['results','내 삶과 일에 남는 결과물이 생겼는가?'],
    ['choice','내가 좋아하는 시간과 선택권이 늘었는가?']
  ];
  const LIFE_ANSWERS = [['yes','그렇다'],['unsure','애매하다'],['no','아니다']];
  const monthKey = (s = today()) => s.slice(0, 7);
  const quarterKey = (s = today()) => `${s.slice(0, 4)}-Q${Math.floor((Number(s.slice(5, 7)) - 1) / 3) + 1}`;
  const num = (v) => { const n = Number(String(v ?? '').replace(/[^\d.-]/g, '')); return Number.isFinite(n) ? n : 0; };
  const DAYS = ['일', '월', '화', '수', '목', '금', '토'];
  const shortDate = (s) => { const d = parseYmd(s); return `${d.getMonth() + 1}/${d.getDate()}(${DAYS[d.getDay()]})`; };

  // 할 일 종류 (설정에서 추가·삭제). '기타'는 지운 종류의 일이 모이는 곳이라 지울 수 없음
  const DEFAULT_CATS = () => [
    { id: 'drama', icon: '🎬', label: '드라마' },
    { id: 'footprint', icon: '👣', label: '발자취' },
    { id: 'serial', icon: '📚', label: '연재' },
    { id: 'etc', icon: '📦', label: '기타' },
  ];
  // 요일별 규칙 (0=일 … 6=토). kind가 있으면 연재 보드에서 한 일로 자동 체크
  const DEFAULT_RULES = () => ({
    1: [{ id: 'r-mon', text: '💰 경제' }],
    2: [{ id: 'r-tue', text: '🏃 운동' }],
    3: [{ id: 'r-wed', text: '🗣️ 영어' }],
    4: [{ id: 'r-thu', text: '🏃 운동' }],
    5: [{ id: 'r-fri', text: '🗣️ 영어' }],
    6: [{ id: 'r-sat1', text: '🎬 드라마' }, { id: 'r-sat2', text: '👣 발자취 1회 발행' }],
    0: [{ id: 'r-sun1', text: '🎬 드라마' }, { id: 'r-sun2', text: '📅 지난주 검수분 예약', kind: 'reserve' },
      { id: 'r-sun3', text: '📤 웹소설 5화 출력', kind: 'out', work: 'wn' }, { id: 'r-sun4', text: '📤 숏노블 5화 출력', kind: 'out', work: 'sn' }],
  });
  const DEFAULT_SERIALS = () => [
    { id: 'wn', name: '웹소설', batch: 5, next: 1, eps: [] },
    { id: 'sn', name: '숏노블', batch: 5, next: 1, eps: [] },
  ];
  // 올해의 큰 구조 (비전 탭 맨 위, 고치기 가능)
  const DEFAULT_STRUCTURE = () => ({
    title: '건강을 기반으로 창작과 사업을 지속하는 1년',
    areas: [
      ['건강', '수면·운동·식사·휴식', '회복 시간 먼저 확보'],
      ['디지털 상품', '실제 구매와 순수익 검증', '한 상품씩'],
      ['드라마', '권리 보호·집필·납품·정산', '합의된 단계 완성'],
      ['DUTO', 'MVP 완성·사용자 검증·창업지원 준비', '가설 하나씩'],
      ['완결러들', '수업→팟캐스트→발행→파생 콘텐츠', '에피소드 한 편씩'],
      ['리서치', '다섯 운영 분야의 판단 지원', '필요한 정보만'],
    ].map(([name, role, cadence], i) => ({ id: 'a' + i, name, role, cadence })),
    dropped: [],
    principle: '건강을 먼저 지키고, 한 번에 한 가지 핵심 결과에 집중한다.',
  });
  const catList = () => state.cats;
  const catOf = (id) => state.cats.find((c) => c.id === id) || state.cats.find((c) => c.id === 'etc');

  /* ---------- 상태 ---------- */
  const defaultState = () => ({
    v: 1,
    onboardDismissed: false,
    tasks: [],
    slots: {},
    events: [],                                   // 일정 [{id, title, start, end, time, color, shape}]
    calendarImportReceipts: [],                    // 이미 가져온 일괄 등록 배치 ID; 삭제한 일정 재등록 방지
    calView: { holidays: true, due: true, hiddenColors: [], colorNames: {} }, // 달력에 보일 것
    experiments: [],                              // 성장 실험 [{id, think, test, start, end, status:'run'|'done', result, what, learn, change, from, doneDate}]
    vision: {
      y10: '', y5: '', y3: '', y1: '',
      why: { y10: '', y5: '', y3: '', y1: '' },   // 목표마다 목적(왜)
      peaks: { y10: [], y5: [], y3: [], y1: [] }, // 작은 산(이정표) · 산마다 작은 목표(steps)
      checkins: [],                               // 한 달 점검 [{month, score, note, y1, y3, y5, y10}]
      goals: [],
      quarter: { key: '', text: '', prev: '' },
      month: { key: '', text: '', prev: '' },
      week: { key: '', items: ['', '', ''], prev: [] },
    },
    cats: DEFAULT_CATS(),                         // 할 일 종류
    rules: DEFAULT_RULES(),                       // 요일별 규칙
    ruleLog: {},                                  // 규칙 체크 {날짜: [규칙 id]}
    serials: DEFAULT_SERIALS(),                   // 연재 작품과 화별 상태 (out 출력 완료 → checked 검수 완료 → reserved 예약 완료)
    structure: DEFAULT_STRUCTURE(),               // 올해의 큰 구조
    parked: [],                                   // 보류함 [{id, text, note, created}]
    reviews: [],
    operations: { focus: {}, focusExtra: {}, recovery: {}, decisions: [], moneySummary: null, journey: [], lifeReview: {}, mood: {} },
  });

  function merge(base, data) {
    const out = { ...base, ...data };
    out.vision = { ...base.vision, ...(data.vision || {}) };
    ['quarter', 'month', 'week', 'why', 'peaks'].forEach((k) => { out.vision[k] = { ...base.vision[k], ...(out.vision[k] || {}) }; });
    if (out.vision.y3 == null) out.vision.y3 = '';
    delete out.routines; // 매주 루틴 기능은 없앰
    // 가계부(빚·수입·고정비)는 화면에서 뺐지만, 적어 둔 기록은 지우지 않고 백업에 그대로 남김
    if (!Array.isArray(out.experiments)) out.experiments = [];
    if (!Array.isArray(out.events)) out.events = [];
    out.calView = { ...base.calView, ...(data.calView || {}) };
    if (!Array.isArray(out.calView.hiddenColors)) out.calView.hiddenColors = [];
    if (!out.calView.colorNames || typeof out.calView.colorNames !== 'object') out.calView.colorNames = {};
    // 회사 생활 규칙으로 바뀌기 전 기록: 옛 할 일 종류를 새 종류로 옮김 (보너스 → 드라마, 나머지 → 기타)
    if (!Array.isArray(data.cats) || !data.cats.length) {
      out.cats = DEFAULT_CATS();
      (out.tasks || []).forEach((t) => { t.cat = t.cat === 'bonus' ? 'drama' : 'etc'; });
    }
    if (!out.cats.some((c) => c.id === 'etc')) out.cats.push({ id: 'etc', icon: '📦', label: '기타' });
    (out.tasks || []).forEach((t) => { if (!out.cats.some((c) => c.id === t.cat)) t.cat = 'etc'; });
    if (!out.rules || typeof out.rules !== 'object') out.rules = DEFAULT_RULES();
    for (let d = 0; d < 7; d++) if (!Array.isArray(out.rules[d])) out.rules[d] = [];
    if (!out.ruleLog || typeof out.ruleLog !== 'object') out.ruleLog = {};
    if (!Array.isArray(out.serials)) out.serials = DEFAULT_SERIALS();
    if (!out.structure || !Array.isArray(out.structure.areas)) out.structure = DEFAULT_STRUCTURE();
    if (!Array.isArray(out.structure.dropped)) out.structure.dropped = [];
    if (!Array.isArray(out.parked)) out.parked = [];
    // 기존 기록은 그대로 두고 새 운영 필드만 보강한다.
    const op = out.operations && typeof out.operations === 'object' && !Array.isArray(out.operations) ? out.operations : {};
    out.operations = {
      focus: op.focus && typeof op.focus === 'object' && !Array.isArray(op.focus) ? op.focus : {},
      focusExtra: op.focusExtra && typeof op.focusExtra === 'object' && !Array.isArray(op.focusExtra) ? op.focusExtra : {},
      recovery: op.recovery && typeof op.recovery === 'object' && !Array.isArray(op.recovery) ? op.recovery : {},
      decisions: Array.isArray(op.decisions) ? op.decisions.filter(d => d && typeof d.id === 'string') : [],
      moneySummary: op.moneySummary && typeof op.moneySummary === 'object' && !Array.isArray(op.moneySummary) ? op.moneySummary : null,
      journey: Array.isArray(op.journey) ? op.journey : [],
      lifeReview: plainRecord(op.lifeReview) ? op.lifeReview : {},
      mood: plainRecord(op.mood) ? op.mood : {}
    };
    if (!out.vision.climbInit) {
      Object.values(out.vision.peaks).forEach((list) => { const first = (list || []).find((pk) => !pk.done); if (first) first.climbing = true; });
      out.vision.climbInit = true;
    }
    // 예전 '다음 한 걸음'은 그 산의 첫 작은 목표로 옮김
    Object.values(out.vision.peaks).forEach((list) => (list || []).forEach((pk) => {
      if (!Array.isArray(pk.steps)) pk.steps = pk.next ? [{ id: uid(), text: pk.next, done: false, doneDate: '' }] : [];
      delete pk.next;
    }));
    return out;
  }

  const plainRecord = x => !!x&&typeof x==='object'&&!Array.isArray(x);
  const validRecordId = x => plainRecord(x)&&(!('id' in x)||(typeof x.id==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x.id)));
  const validJourneyDate = d => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().slice(0,10) === d;
  const validJourneyRecord = r => validRecordId(r) && typeof r.id === 'string' && validJourneyDate(r.date)
    && typeof r.action === 'string' && !!r.action.trim() && r.action.length <= 160
    && typeof r.feeling === 'string' && r.feeling.length <= 500
    && (r.minutes === null || (Number.isInteger(r.minutes) && r.minutes >= 1 && r.minutes <= 1440));
  const validDeadline = x => plainRecord(x) && typeof x.active==='boolean' && typeof x.done==='boolean' &&
    Array.isArray(x.steps) && x.steps.length<=12 && x.steps.every(y=>validRecordId(y)&&typeof y.id==='string'&&typeof y.text==='string'&&!!y.text.trim()&&y.text.length<=100&&typeof y.done==='boolean') &&
    new Set(x.steps.map(y=>y.id)).size===x.steps.length;
  const REPEAT_LABELS={daily:'매일',weekly:'매주',fortnightly:'2주마다',monthly:'매월',yearly:'매년'};
  const validRepeat=(r,start)=>plainRecord(r)&&Object.hasOwn(REPEAT_LABELS,r.freq)&&validJourneyDate(start)&&
    typeof r.until==='string'&&(!r.until||(validJourneyDate(r.until)&&r.until>=start))&&
    Array.isArray(r.except)&&r.except.every(validJourneyDate)&&new Set(r.except).size===r.except.length;
  function validateMainRecord(d) {
    if(d.operations?.focusExtra!==undefined&&(!plainRecord(d.operations.focusExtra)||Object.values(d.operations.focusExtra).some(x=>!Array.isArray(x)||x.length>2||x.some(id=>typeof id!=='string'))))return false;
    if(!plainRecord(d)||!Array.isArray(d.tasks)||!d.tasks.every(validRecordId))return false;
    if(d.calendarImportReceipts!==undefined&&(!Array.isArray(d.calendarImportReceipts)||d.calendarImportReceipts.some(x=>typeof x!=='string'||!/^[-A-Za-z0-9_]{1,60}$/.test(x))||new Set(d.calendarImportReceipts).size!==d.calendarImportReceipts.length))return false;
    for(const k of ['events','experiments','cats','serials','parked','reviews'])if(k in d&&(!Array.isArray(d[k])||!d[k].every(validRecordId)))return false;
    if(d.events?.some(e=>e.repeat!=null&&(!validRepeat(e.repeat,e.start)||e.deadline?.active||!!(e.end&&e.end!==e.start))))return false;
    if(d.events?.some(e=>e.deadline!==undefined&&(!validDeadline(e.deadline)||(e.deadline.active&&(!validJourneyDate(e.start)||!!(e.end&&e.end!==e.start))))))return false;
    if(d.events?.some(e=>typeof e.start!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(e.start)))return false;
    if(d.serials?.some(w=>'eps' in w&&(!Array.isArray(w.eps)||!w.eps.every(validRecordId))))return false;
    if(d.reviews?.some(x=>'next' in x&&!Array.isArray(x.next)))return false;
    if(d.vision!==undefined&&!plainRecord(d.vision))return false;
    const v=d.vision||{};
    for(const k of ['goals','checkins'])if(k in v&&(!Array.isArray(v[k])||!v[k].every(validRecordId)))return false;
    if(v.week!==undefined&&(!plainRecord(v.week)||('items' in v.week&&!Array.isArray(v.week.items))))return false;
    if(v.peaks!==undefined&&(!plainRecord(v.peaks)||Object.values(v.peaks).some(l=>!Array.isArray(l)||!l.every(validRecordId)||l.some(pk=>'steps' in pk&&(!Array.isArray(pk.steps)||!pk.steps.every(validRecordId))))))return false;
    if(d.rules!==undefined&&(!plainRecord(d.rules)||Object.values(d.rules).some(x=>!Array.isArray(x)||!x.every(validRecordId))))return false;
    if(d.tasks.some(x=>x.deadlineRef!==undefined&&(!plainRecord(x.deadlineRef)||!['eventId','stepId'].every(k=>typeof x.deadlineRef[k]==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x.deadlineRef[k])))))return false;
    if(d.tasks.some(x=>['day','due','doneDate'].some(k=>x[k]!=null&&x[k]!==''&&(typeof x[k]!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(x[k])))))return false;
    if(d.events?.some(e=>e.end&&(typeof e.end!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(e.end))||e.time&&(typeof e.time!=='string'||!/^([01]\d|2[0-3]):[0-5]\d$/.test(e.time))))return false;
    if(d.operations?.journey!==undefined && (!Array.isArray(d.operations.journey)||!d.operations.journey.every(validJourneyRecord)||new Set(d.operations.journey.map(r=>r.id)).size!==d.operations.journey.length))return false;
    if(d.operations?.lifeReview!==undefined&&(!plainRecord(d.operations.lifeReview)||Object.entries(d.operations.lifeReview).some(([week,answers])=>!validJourneyDate(week)||weekStart(week)!==week||!plainRecord(answers)||Object.entries(answers).some(([key,value])=>!LIFE_QUESTIONS.some(q=>q[0]===key)||!LIFE_ANSWERS.some(a=>a[0]===value)))))return false;
    if(d.operations?.mood!==undefined&&(!plainRecord(d.operations.mood)||Object.entries(d.operations.mood).some(([day,r])=>!validJourneyDate(day)||!plainRecord(r)||!Number.isInteger(r.score)||r.score<1||r.score>5||typeof r.note!=='string'||r.note.length>300)))return false;
    if(d.ruleLog!==undefined&&(!plainRecord(d.ruleLog)||Object.values(d.ruleLog).some(x=>!Array.isArray(x))))return false;
    return true;
  }
  let localLoadError=false,localRawRecovery='';
  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw!==null) {
        localRawRecovery=raw;
        const data=JSON.parse(raw);
        if(!validateMainRecord(data))throw Error('bad local record');
        const out=merge(defaultState(),data);
        localRawRecovery='';
        return out;
      }
    } catch (e) { localLoadError=true; }
    return defaultState();
  }

  let state = load();
  let saveWarned = false;
  function save() {
    if(localLoadError){if(!saveWarned){toast('기존 기록을 보호하기 위해 저장이 중지됐어요. 백업 복구를 먼저 확인해 주세요.');saveWarned=true;}return false;}
    try { localStorage.setItem(KEY, JSON.stringify(state)); }
    catch (e) { if (!saveWarned) { toast('저장이 안 돼요. 설정 → 내보내기로 백업해 주세요.'); saveWarned = true; } return false; }
    queueSync();
    return true;
  }

  /* ---------- 🤖 비서 연결: 기록을 내 비공개 GitHub 저장소에 자동으로 올림 ---------- */
  // 토큰은 이 폰에만 따로 저장하고, 기록(state)·백업·기록 복사에는 절대 넣지 않음
  const SYNC_KEY = 'life-dashboard-sync';
  const SYNC_FILE = 'data/state.json';
  const SYNC_WAIT = 20000; // 마지막으로 고친 뒤 이만큼 조용하면 올림 (저장소에 기록이 너무 많이 쌓이지 않게)
  let sync = (() => {
    try { return { on: false, repo: '', token: '', ...JSON.parse(localStorage.getItem(SYNC_KEY) || '{}') }; }
    catch (e) { return { on: false, repo: '', token: '' }; }
  })();
  const saveSync = () => { try { localStorage.setItem(SYNC_KEY, JSON.stringify(sync)); } catch (e) { /* 저장소를 못 쓰는 환경 */ } };
  const syncReady = () => !!(typeof sync.repo==='string' && /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(sync.repo) && !sync.repo.split('/').some(x=>x==='.'||x==='..') && sync.token);
  const normRepo = (v) => String(v || '').trim().replace(/^https?:\/\/github\.com\//, '').replace(/\.git$/, '').replace(/\/+$/, '');
  // 아이폰은 체크박스·버튼을 눌러도 입력칸을 '벗어난 것'으로 안 쳐서 change가 안 옴 → 누르는 순간 칸에 적힌 값을 직접 읽어 저장
  function syncApplyInputs() {
    const r = $('#sync-repo'), t = $('#sync-token');
    let changed = false;
    if (r && normRepo(r.value) !== sync.repo) { sync.repo = normRepo(r.value); changed = true; }
    if (t && t.value.trim() && t.value.trim() !== sync.token) { sync.token = t.value.trim(); changed = true; }
    if (changed) { sync.lastHash = null; sync.sha = undefined; sync.lastOk=''; sync.lastMode=''; sync.lastErr = ''; sync.conflict=false; clearTimeout(syncTimer); syncTimer=null; }
    saveSync();
  }
  // 화면을 다시 그리지 않고 설정 카드만 맞춤 (다시 그리면 누르던 버튼이 사라져서 눌림이 씹힘)
  function refreshSyncUi(clearToken) {
    const tok = $('#sync-token'), repo = $('#sync-repo'), on = $('#sync-on'), clr = $('#sync-clear'), st = $('#sync-status'), hint = $('#sync-on-hint');
    if (tok) { if (clearToken) tok.value = ''; tok.placeholder = sync.token ? '저장됨 ●●●● (바꾸려면 새로 붙여넣기)' : 'github_pat_…'; }
    if (repo && document.activeElement !== repo) repo.value = sync.repo;
    if (on) on.checked = !!sync.on;
    if (hint) hint.hidden = !!(sync.on || sync.lastOk);
    if (clr) clr.hidden = !(sync.token || sync.repo);
    if (st) st.textContent = syncStatus();
    const recover=$('#sync-recovery'); if(recover)recover.hidden=!sync.conflict;
    refreshDecisionDelivery();
  }
  let syncTimer = null, syncBusy = false, syncAgain = false;
  const hashOf = (str) => { let h = 5381; for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) | 0; return h; };
  const toB64 = (str) => { // 한글이 깨지지 않게 UTF-8로 바꾼 뒤 base64
    const bytes = new TextEncoder().encode(str);
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(bin);
  };
  const ghHeaders = conn=>({Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28',Authorization:`Bearer ${conn.token}`});
  const ghFetch = (path,opts={},conn=sync)=>fetch(`https://api.github.com/repos/${conn.repo}/contents/${path}`,{...opts,headers:ghHeaders(conn)});
  const currentConnection=conn=>sync.repo===conn.repo&&sync.token===conn.token;
  async function verifyPrivateRepo(conn){
    const r=await fetch(`https://api.github.com/repos/${conn.repo}`,{headers:ghHeaders(conn),cache:'no-store'});
    if(!r.ok)throw Error(syncWhy(r.status));
    const data=await r.json();
    if(data.private!==true||(data.visibility&&data.visibility!=='private'))throw Error('개인 기록은 비공개(Private) 저장소에만 올릴 수 있어요.');
  }
  const syncHash=body=>`${body.length}:${hashOf(body)}`;
  const SYNC_RESCUE_LOCAL='life-dashboard-rescue-local-v1', SYNC_RESCUE_REMOTE='life-dashboard-rescue-remote-v1';
  async function fetchRemoteBackup(conn,{allowMissing=false,verified=false}={}){
    if(!verified)await verifyPrivateRepo(conn);
    const r=await ghFetch(SYNC_FILE,{cache:'no-store'},conn);
    if(r.status===404&&allowMissing)return null;
    if(!r.ok)throw Error(syncWhy(r.status));
    const file=await r.json();
    if(!file.sha||file.encoding!=='base64'||typeof file.content!=='string')throw Error('원격 백업 파일을 읽을 수 없어요.');
    const bytes=Uint8Array.from(atob(file.content.replace(/\s/g,'')),c=>c.charCodeAt(0));
    const doc=JSON.parse(new TextDecoder().decode(bytes));
    const d=doc?.state;
    if(doc?.app!=='life-dashboard'||!validateMainRecord(d))throw Error('기존 원격 파일의 기록 형식을 확인할 수 없어요. 덮어쓰지 않았어요.');
    return {sha:file.sha,state:d,updated:typeof doc.updated==='string'&&!Number.isNaN(Date.parse(doc.updated))?doc.updated:''};
  }
  function markConflict(message='다른 버전의 원격 백업이 있어요. 두 기록을 보호하기 위해 자동 올리기를 중지했어요.'){
    sync.conflict=true;sync.on=false;sync.lastErr=message;
    clearTimeout(syncTimer);syncTimer=null;
  }
  function rescueBackup(key,data){
    try { localStorage.setItem(key,JSON.stringify({savedAt:new Date().toISOString(),state:data}));return true; }
    catch { toast('복구용 백업을 저장할 수 없어요. 기록을 먼저 내려받아 주세요.');return false; }
  }
  function rescueCurrentRecord(){
    if(!localLoadError)return rescueBackup(SYNC_RESCUE_LOCAL,state);
    try {
      if(!localRawRecovery)throw Error('missing raw');
      localStorage.setItem(SYNC_RESCUE_LOCAL,JSON.stringify({savedAt:new Date().toISOString(),raw:localRawRecovery}));
      return true;
    } catch {toast('기존 원본을 복구 사본으로 저장하지 못했어요. 원본을 먼저 내려받아 주세요.');return false;}
  }
  function readRescue(key){
    try {const raw=localStorage.getItem(key);return raw?JSON.parse(raw):null;}catch{return null;}
  }
  const syncWhy = (code) => ({
    401: '토큰이 맞지 않거나 기간이 끝났어요',
    403: '권한이 없어요. 토큰에 이 저장소의 Contents 읽기·쓰기 권한이 있는지 확인해 주세요',
    404: '저장소를 못 찾았어요. 이름과, 토큰의 저장소 선택을 확인해 주세요',
  }[code] || `GitHub 오류 (${code})`);
  const syncWhen = (iso) => { const d = new Date(iso); return `${d.getMonth() + 1}/${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  function syncStatus() {
    if (!syncReady()) return '아직 연결 안 됐어요. 저장소와 토큰을 넣고 [지금 올리기]를 눌러 주세요.';
    if (sync.conflict) return `⚠️ 자동 올리기 중단 · ${sync.lastErr||'백업 기록을 확인해 주세요.'}`;
    if (sync.lastErr) return `⚠️ ${sync.lastErr}`;
    if (!sync.lastOk) return '연결 정보를 저장했어요. [지금 올리기]로 확인해 주세요.';
    return `✅ ${syncWhen(sync.lastOk)}에 ${sync.lastMode==='read'?'원격 기록을 확인했어요':'올렸어요'}${sync.on ? '' : ' (자동 올리기는 꺼져 있어요)'}`;
  }
  // 자동 충돌 해결 금지: 비교 대상 SHA로 한 번만 쓰고, 충돌하면 최신 원격 백업을 보호한다.
  async function pushSync(force,confirmedSha=null) {
    if(localLoadError)return {ok:false,msg:'기기 기록을 먼저 복구해야 동기화할 수 있어요.'};
    if(!force&&!confirmedSha&&!sync.on)return {ok:false,msg:'자동 올리기가 꺼져 있어요.'};
    if(!syncReady())return {ok:false,msg:'비공개 저장소 이름과 토큰을 확인해 주세요.'};
    if(sync.conflict&&!confirmedSha)return {ok:false,msg:sync.lastErr||'백업 충돌을 먼저 해결해 주세요.'};
    if(syncBusy){syncAgain=true;return {ok:false,msg:'다른 저장 작업이 진행 중이에요.'};}
    const conn={repo:sync.repo,token:sync.token}, body=JSON.stringify(state), h=syncHash(body);
    if(!force&&h===sync.lastHash)return {ok:true,msg:'바뀐 게 없어요'};
    syncBusy=true;
    const initialSha=confirmedSha||sync.sha;
    let res={ok:false,msg:'연결이 변경됐어요.'};
    try{
      await verifyPrivateRepo(conn);
      if(!currentConnection(conn))return res;
      let sha=initialSha;
      if(!sha){
        const existing=await fetchRemoteBackup(conn,{allowMissing:true,verified:true});
        if(!currentConnection(conn))return res;
        if(existing){
          if(JSON.stringify(existing.state)===body){
            sync.sha=existing.sha;sync.lastHash=h;sync.lastOk=existing.updated||new Date().toISOString();sync.lastMode='read';sync.lastErr='';sync.conflict=false;
            res={ok:true,msg:'같은 기록이라 기존 백업을 그대로 연결했어요.'};
            return res;
          }
          markConflict('이미 원격 백업이 있어요. 이 기기 기록과 비교 후 복구 방법을 선택해 주세요.');
          res={ok:false,msg:sync.lastErr};return res;
        }
      }
      if(!currentConnection(conn)||(sync.conflict&&!confirmedSha))return res;
      const content=toB64(JSON.stringify({app:'life-dashboard',version:APP_VERSION,updated:new Date().toISOString(),state:JSON.parse(body)}));
      const r=await ghFetch(SYNC_FILE,{method:'PUT',body:JSON.stringify({message:`기록 ${today()} ${new Date().toTimeString().slice(0,5)}`,content,...(sha?{sha}:{})})},conn);
      if(!currentConnection(conn)) return res;
      if(r.status===409||r.status===422){markConflict();res={ok:false,msg:sync.lastErr};return res;}
      if(!r.ok)throw Error(syncWhy(r.status));
      const file=await r.json();
      if(!currentConnection(conn))return res;
      if(typeof file?.content?.sha!=='string')throw Error('저장 응답을 확인하지 못했어요. 다시 확인해 주세요.');
      sync.sha=file.content.sha;sync.lastHash=h;sync.lastOk=new Date().toISOString();sync.lastMode='write';sync.lastErr='';sync.conflict=false;
      res={ok:true,msg:'비서 저장소에 올렸어요'};
      return res;
    }catch(e){
      if(currentConnection(conn)){sync.lastErr=e instanceof TypeError?'인터넷 연결을 확인해 주세요.':e.message;res={ok:false,msg:sync.lastErr};}
      return res;
    }finally{
      syncBusy=false;saveSync();refreshSyncUi(false);
      if(syncAgain){syncAgain=false;queueSync();}
    }
  }
  function decisionDelivery() {
    if(!syncReady())return '비서 연결 필요';
    if(localLoadError||sync.conflict)return '전달 중단 · 복구 설정 확인';
    if(sync.lastErr)return '전달 실패 · '+sync.lastErr;
    if(syncBusy)return '저장소에 전달 중…';
    if(sync.lastOk&&sync.lastHash===syncHash(JSON.stringify(state)))return '저장소 전달 완료 · 비서 확인은 별도';
    return sync.on?'전달 대기 중':'이 기기에 저장됨 · 자동 전달 꺼짐';
  }
  function refreshDecisionDelivery(){
    const label=$('#ops-delivery-status'), btn=$('#ops-delivery-send');
    if(label)label.textContent=decisionDelivery();
    if(btn){btn.disabled=syncBusy||!!sync.conflict||localLoadError||!syncReady();btn.hidden=!!(sync.lastOk&&sync.lastHash===syncHash(JSON.stringify(state))&&!sync.lastErr);}
  }
  function sendDecisionSoon(){
    if(sync.on&&syncReady()&&!sync.conflict&&!localLoadError){
      clearTimeout(syncTimer);syncTimer=null;
      void pushSync(false);
    }
    refreshDecisionDelivery();
  }
  function queueSync(){
    if(localLoadError||!sync.on||sync.conflict||!syncReady())return;
    clearTimeout(syncTimer);
    syncTimer=setTimeout(()=>{syncTimer=null;if(sync.on&&!sync.conflict&&!localLoadError)pushSync(false)},SYNC_WAIT);
  }
  async function openRemoteRecovery(mode){
    if(!syncReady()){toast('비공개 저장소와 토큰을 먼저 확인하세요.');return;}
    if(syncBusy){toast('저장 작업이 끝난 뒤 다시 시도하세요.');return;}
    const conn={repo:sync.repo,token:sync.token};
    try{
      const remote=await fetchRemoteBackup(conn);
      if(!currentConnection(conn))return;
      if(mode==='download'){downloadBlob(JSON.stringify(remote.state,null,2),'나의운영실-원격백업-'+today()+'.json','application/json');toast('원격 백업을 받았어요.');return;}
      if(mode==='restore'){
        if(!await ask('원격 백업의 기록을 이 기기로 가져올까요? 현재 기록을 별도 복구 백업으로 보존하고 돈 기록은 그대로 두어요. 자동 올리기는 다시 선택할 때까지 꺼져요.'))return;
        if(!currentConnection(conn)||syncBusy)return;
        if(!rescueCurrentRecord())return;
        clearTimeout(syncTimer);syncTimer=null;sync.on=false;
        state=merge(defaultState(),remote.state);localLoadError=false;localRawRecovery='';saveWarned=false;applyPendingWeek();rollPeriods();
        sync.sha=remote.sha;sync.lastHash=syncHash(JSON.stringify(state));sync.lastOk=remote.updated||new Date().toISOString();sync.lastMode='read';sync.conflict=false;sync.lastErr='';sync.on=false;
        saveSync();save();render();toast('원격 기록을 가져왔어요. 기존 기기 기록도 복구 백업에 남겨 두었어요.');return;
      }
      if(mode==='local'){
        if(!await ask('원격 백업을 이 기기의 복구 백업으로 보존한 뒤 현재 기기 기록을 새 원격 백업으로 저장할까요? 원격 기록이 다시 바뀌면 저장이 중단돼요.'))return;
        if(!currentConnection(conn)||syncBusy)return;
        if(!rescueBackup(SYNC_RESCUE_REMOTE,remote.state))return;
        // 자동 재시도 대신 명시적으로 확인한 원격 SHA에 한 번만 저장
        const r=await pushSync(true,remote.sha);
        if(r.ok){sync.on=true;saveSync();queueSync();}
        render();toast(r.ok?'이 기기 기록으로 연결했어요. 원격 기록도 복구 백업에 보존했어요.':r.msg);
      }
    }catch(e){toast(e instanceof TypeError?'인터넷 연결을 확인하세요.':e.message);}
  }
  /* ---------- 비서 제안함: 별도 읽기 전용 파일, 수락만 로컬 상태에 반영 ---------- */
  const INBOX_FILE = 'data/assistant-inbox.json';
  const OPS_SYSTEMS = [
    ['health','🌿','건강'], ['revenue','💰','디지털 상품'], ['drama','🎬','드라마'],
    ['duto','🧩','DUTO'], ['completewriters','🎙️','완결러들']
  ];
  const HEALTH_ITEMS = [['sleep','수면'],['exercise','운동'],['meals','식사'],['rest','휴식']];
  const opsSystem = key => OPS_SYSTEMS.find(x => x[0] === key);
  const validDate = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0,10) === value;
  const safeLink = value => {
    try { const u = new URL(value); return u.protocol === 'https:' && !u.username && !u.password ? u.href : ''; }
    catch { return ''; }
  };
  const cleanText = (value, max) => typeof value === 'string' ? value.trim().slice(0,max) : '';
  let inbox = { items: [], updated: '', loading: false, status: '아직 확인하지 않았어요.', repo: '' };
  let inboxRequest = 0;
  // Work is published separately by the assistant; user decisions never update the inbox file.
  const WORK_STATES = ['in_progress','review_ready','completed','blocked','cancelled'];
  const WORK_RECOMMEND = {proceed:'진행',hold:'보류',stop:'중단'};
  const REVIEW_LABELS = {approved:'결과 승인 · 다음 단계 확인 대기',revision_requested:'수정 요청 · 비서 확인 대기',deferred:'검토 보류'};
  function normalizeWork(raw) {
    if(!plainRecord(raw)||!WORK_STATES.includes(raw.status))return null;
    const revision=cleanText(raw.revision,100);
    if(!/^[A-Za-z0-9][A-Za-z0-9_-]{0,99}$/.test(revision))return null;
    const summary=cleanText(raw.summary,800), recommendation=Object.prototype.hasOwnProperty.call(WORK_RECOMMEND,raw.recommendation)?raw.recommendation:'';
    const recommendationReason=cleanText(raw.recommendationReason,500);
    // A reviewable result needs a real summary and reason, not only a claimed state.
    if(raw.status==='review_ready'&&(!summary||!recommendation||!recommendationReason))return null;
    if(['completed','blocked','cancelled'].includes(raw.status)&&!summary)return null;
    return {status:raw.status,revision,summary,evidence:cleanText(raw.evidence,1200),
      uncertainties:cleanText(raw.uncertainties,800),recommendation,recommendationReason,
      resultUrl:safeLink(raw.resultUrl),sourceUrl:safeLink(raw.sourceUrl),updated:cleanText(raw.updated,80),
      nextAction:cleanText(raw.nextAction,300),phase:raw.phase==='execution'?'execution':'preparation',
      executionOf:cleanText(raw.executionOf,100),outcome:cleanText(raw.outcome,500)};
  }
  function normalizeInbox(doc) {
    if (!doc || doc.schema !== 1 || !Array.isArray(doc.items)) throw Error('지원하지 않는 제안함 형식이에요.');
    const seen = new Set();
    const items = [];
    for (const raw of doc.items.slice(0, 100)) {
      const id = cleanText(raw?.id,100), title = cleanText(raw?.title,200), system = opsSystem(raw?.system);
      if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,99}$/.test(id) || seen.has(id) || !title || !system) continue;
      seen.add(id);
      items.push({id,title,system:system[0],owner:raw.owner === 'assistant' ? 'assistant':'user',
        reason:cleanText(raw.reason,1000), success:cleanText(raw.success,500),
        sourceUrl:safeLink(raw.sourceUrl), due:validDate(raw.due)?raw.due:'',
        expires:validDate(raw.expires)?raw.expires:'',work:normalizeWork(raw.work)});
    }
    return {items,updated:cleanText(doc.updated,80)};
  }
  function renderInboxWhenSafe(force = false) {
    if (tab === 'today' && (force || (!$('#dlg')?.open && !document.activeElement?.matches('input,textarea,select')))) render();
  }
  async function pullAssistantInbox(force = false) {
    if (!syncReady()) { inbox = {items:[], updated:'', loading:false,status:'설정에서 비서 연결을 먼저 확인해 주세요.',repo:''}; renderInboxWhenSafe(force); return; }
    const repo = sync.repo, conn={repo:sync.repo,token:sync.token}, request = ++inboxRequest;
    if (inbox.repo !== repo) inbox = {items:[],updated:'',loading:false,status:'',repo};
    inbox.loading = true; inbox.status = '제안을 확인하고 있어요…'; renderInboxWhenSafe(force);
    try {
      await verifyPrivateRepo(conn);
      if(request!==inboxRequest||!currentConnection(conn))return;
      const r = await ghFetch(INBOX_FILE, {cache:'no-store'},conn);
      if (request !== inboxRequest || !currentConnection(conn)) return;
      if (r.status === 404) { inbox.items = []; inbox.updated = ''; inbox.status = '아직 제안 파일이 없거나 접근할 수 없어요.'; }
      else {
        if (!r.ok) throw Error(syncWhy(r.status));
        const file = await r.json();
        if (typeof file.content !== 'string' || file.encoding !== 'base64') throw Error('제안 파일 내용을 읽을 수 없어요.');
        const bytes = Uint8Array.from(atob(file.content.replace(/\s/g,'')), c => c.charCodeAt(0));
        const data = normalizeInbox(JSON.parse(new TextDecoder().decode(bytes)));
        Object.assign(inbox, data);
        inbox.status = '확인 완료';
      }
    } catch(e) { if (request === inboxRequest && currentConnection(conn)) inbox.status = '새로고침 실패 · ' + (e instanceof TypeError ? '인터넷 연결을 확인해 주세요' : e.message) + (inbox.items.length ? ' (이전 제안)' : ''); }
    finally { if (request === inboxRequest && currentConnection(conn)) { inbox.loading = false; renderInboxWhenSafe(force); } }
  }
  const inboxDecision = id => state.operations.decisions.find(x => x.id === id);
  function addOpsCategories() {
    for (const [id, icon, label] of OPS_SYSTEMS) if (!state.cats.some(c => c.id === id)) state.cats.push({id,icon,label});
  }
  function decideInbox(id,status) {
    if(inbox.loading||inbox.status!=='확인 완료'){toast('최신 제안을 확인한 뒤 처리해 주세요.');return;}
    const p = inbox.repo === sync.repo && syncReady() ? inbox.items.find(x => x.id === id) : null;
    if (!p || (p.expires && p.expires < today())) { toast('지난 제안이에요. 새로고침해 주세요.'); return; }
    const old = inboxDecision(id);
    if (old?.status === 'accepted') { toast('이미 수락한 제안이에요.'); return; }
    const priorTasks=state.tasks.slice(),priorCats=state.cats.slice();
    const decision = {id,status,date:today(),owner:p.owner,system:p.system,title:p.title,reason:p.reason,success:p.success,sourceUrl:p.sourceUrl,due:p.due};
    if (status === 'accepted' && p.owner === 'user') {
      let task = state.tasks.find(t => t.assistantProposalId === id);
      if (!task) {
        const [cat,icon,label] = opsSystem(p.system);
        if (!state.cats.some(c => c.id === cat)) state.cats.push({id:cat,icon,label});
        task = {id:uid(),text:p.title,cat,goalId:null,peakId:null,stepId:null,done:false,created:today(),doneDate:null,due:p.due,day:'',assistantProposalId:id};
        state.tasks.push(task);
      }
      decision.taskId = task.id;
    }
    state.operations.decisions = state.operations.decisions.filter(x=>x.id!==id).concat(decision);
    if(!save()){state.operations.decisions=state.operations.decisions.filter(x=>x.id!==id);if(old)state.operations.decisions.push(old);state.tasks=priorTasks;state.cats=priorCats;return;}
    render();sendDecisionSoon();
    toast(status==='accepted' ? (p.owner==='user'?'할 일에 추가했어요. 오늘 집중할 일은 직접 골라 주세요.':'비서에게 맡길 일로 표시했어요. 실제 실행은 별도로 확인해요.') : status==='deferred'?'보류했어요. 언제든 다시 볼 수 있어요.':'거절한 제안으로 기록했어요.');
  }
  const workReview = (d,revision) => Array.isArray(d?.reviews) ? d.reviews.find(x=>x?.revision===revision&&Object.prototype.hasOwnProperty.call(REVIEW_LABELS,x.status)) : null;
  function currentReview(id,revision) {
    if(localLoadError||inbox.loading||inbox.status!=='확인 완료'||inbox.repo!==sync.repo||!syncReady())return null;
    const d=inboxDecision(id), p=inbox.items.find(x=>x.id===id), work=p?.work;
    if(d?.status!=='accepted'||d.control?.status==='cancel_requested'||work?.status!=='review_ready'||work.revision!==revision)return null;
    const previous=workReview(d,revision);
    if(previous&&previous.status!=='deferred')return null;
    return {d,p,work,previous};
  }
  function decideWorkReview(id,revision,status,note='') {
    if(!Object.prototype.hasOwnProperty.call(REVIEW_LABELS,status))return false;
    const current=currentReview(id,revision);
    if(!current){toast('새로고침 후 최신 결과를 확인해 주세요.');return false;}
    if(current.previous?.status===status){toast('이미 보류한 결과예요.');return false;}
    const {d}=current, previous=d.reviews;
    const record={revision,status,date:today(),updated:new Date().toISOString(),note:cleanText(note,500)};
    d.reviews=(Array.isArray(previous)?previous:[]).filter(x=>x?.revision!==revision).concat(record);
    if(!save()){if(previous===undefined)delete d.reviews;else d.reviews=previous;return false;}
    closeDlg();render();sendDecisionSoon();
    toast(status==='approved'?'결과를 승인했어요. 외부 실행은 별도 확인해요.':status==='revision_requested'?'수정 요청을 기록했어요.':'검토를 보류했어요.');
    return true;
  }
  function openWorkRevision(id,revision) {
    if(!currentReview(id,revision)){toast('새로고침 후 최신 결과를 확인해 주세요.');return;}
    const dlg=$('#dlg');
    dlg.innerHTML=`<form class="dlg" data-form="inbox-revision" data-id="${esc(id)}" data-revision="${esc(revision)}">
      <h2>수정 요청</h2><label class="field"><span>바꾸고 싶은 점 (선택)</span><textarea name="note" maxlength="500" placeholder="한 줄이면 충분해요."></textarea></label>
      <div class="row end"><button type="button" class="btn ghost" data-close>취소</button><button type="submit" class="btn primary">요청</button></div></form>`;
    openDlg(dlg);
  }
  function workDecisionContext(id,revision){
    if(localLoadError||inbox.loading||inbox.status!=='확인 완료'||inbox.repo!==sync.repo||!syncReady())return null;
    const d=inboxDecision(id), p=inbox.items.find(x=>x.id===id);
    if(d?.status!=='accepted'||!p||(!p.work&&d.owner!=='assistant')||(p.work?.revision||'')!==revision)return null;
    return {d,p,w:p.work};
  }
  function saveWorkField(d,key,value){
    const old=d[key];d[key]=value;
    if(!save()){if(old===undefined)delete d[key];else d[key]=old;return false;}
    closeDlg();render();sendDecisionSoon();return true;
  }
  async function requestWorkControl(id,revision,status){
    let cur=workDecisionContext(id,revision);
    if(!cur||cur.d.control?.status==='cancel_requested')return;
    const {d,w}=cur;
    const allowed=status==='cancel_requested'?(!['completed','cancelled'].includes(w?.status)||hasExecutionRequest(d,w)):w?.status==='blocked';
    if(!allowed)return;
    if(status==='cancel_requested'&&!await ask('비서 업무를 중단할까요? 기존 결과와 내 할 일은 그대로 보존돼요. 전달 후 비서가 중단 여부를 확인해요.'))return;
    cur=workDecisionContext(id,revision);
    if(!cur||cur.d.control?.status==='cancel_requested')return;
    if(status==='retry_requested'&&cur.d.control?.status===status&&cur.d.control?.revision===revision)return;
    if(saveWorkField(cur.d,'control',{revision,status,updated:new Date().toISOString()}))toast(status==='cancel_requested'?'중단 요청을 저장했어요.':'재시도 요청을 저장했어요.');
  }
  function hasExecutionRequest(d,w){
    return !!(w&&d.execution?.status==='requested'&&d.execution.revision===w.revision&&w.phase!=='execution');
  }
  function canRequestExecution(d,w){
    return !!(w&&d.control?.status!=='cancel_requested'&&['review_ready','completed'].includes(w.status)&&w.phase!=='execution'&&w.recommendation==='proceed'&&w.nextAction&&workReview(d,w.revision)?.status==='approved'&&!hasExecutionRequest(d,w));
  }
  function requestExecution(id,revision){
    const cur=workDecisionContext(id,revision);
    if(!cur||!canRequestExecution(cur.d,cur.w))return;
    if(saveWorkField(cur.d,'execution',{revision,status:'requested',updated:new Date().toISOString()}))toast('다음 준비를 요청했어요. 외부 실행은 별도 확인해요.');
  }
  function openWorkOutcome(id,revision){
    const cur=workDecisionContext(id,revision);
    if(!cur||cur.w?.status!=='completed'||cur.w.phase!=='execution')return;
    const existing=Array.isArray(cur.d.outcomes)?cur.d.outcomes.find(x=>x.revision===revision):null;
    const dlg=$('#dlg');dlg.innerHTML=`<form class="dlg" data-form="work-outcome" data-id="${esc(id)}" data-revision="${esc(revision)}">
      <h2>실제 성과 (선택)</h2><label class="field"><span>확인한 결과 한 줄</span><textarea name="note" maxlength="500" required placeholder="예: 첫 유료 주문 1건, 순이익 12,000원">${esc(existing?.note||'')}</textarea></label>
      <div class="row end"><button type="button" class="btn ghost" data-close>취소</button><button type="submit" class="btn primary">저장</button></div></form>`;openDlg(dlg);
  }
  function saveWorkOutcome(id,revision,note){
    const cur=workDecisionContext(id,revision);
    if(!cur||cur.w?.status!=='completed'||cur.w.phase!=='execution'||!cleanText(note,500))return;
    const entries=Array.isArray(cur.d.outcomes)?cur.d.outcomes:[];
    if(saveWorkField(cur.d,'outcomes',entries.filter(x=>x.revision!==revision).concat({revision,note:cleanText(note,500),updated:new Date().toISOString()})))toast('실제 성과를 기록했어요.');
  }
    // 앱을 닫거나 다른 앱으로 넘어갈 때 기다리던 게 있으면 바로 올림
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && syncTimer) { clearTimeout(syncTimer); syncTimer = null; if(sync.on&&!sync.conflict&&!localLoadError)pushSync(false); }
  });

  // 기간이 바뀌면(새 분기·새 달·새 주) 지난 내용을 참고용으로 넘기고 비움
  function rollPeriods() {
    const v = state.vision;
    const q = quarterKey(), m = monthKey(), w = weekStart();
    if (v.quarter.key !== q) { if (v.quarter.key) v.quarter.prev = v.quarter.text; v.quarter.key = q; v.quarter.text = ''; }
    if (v.month.key !== m) { if (v.month.key) v.month.prev = v.month.text; v.month.key = m; v.month.text = ''; }
    if (v.week.key !== w) {
      if (v.week.key && v.week.key < w) { v.week.prev = v.week.items.filter(Boolean); v.week.key = w; v.week.items = ['', '', '']; }
      else if (!v.week.key) { v.week.key = w; }
    }
  }

  /* ---------- 계산 ---------- */
  function weekStats(ws) {
    const we = addDays(ws, 6);
    const inWeek = (d) => d && d >= ws && d <= we;
    const done = state.tasks.filter((t) => t.done && inWeek(t.doneDate));
    let ruleDoneN = 0, ruleTotal = 0;
    for (let i = 0; i < 7; i++) { const d = addDays(ws, i); if (d > today()) break; const k = dayScore(d); ruleDoneN += k.done; ruleTotal += k.total; }
    const eps = state.serials.flatMap((w) => w.eps);
    return {
      expRun: state.experiments.filter((x) => x.start && x.start <= we && (x.status !== 'done' || x.doneDate >= ws)).length,
      expDone: state.experiments.filter((x) => x.status === 'done' && inWeek(x.doneDate)).length,
      done: done.length,
      rules: `${ruleDoneN}/${ruleTotal}`,
      checked: eps.filter((e) => inWeek(e.chk)).length,
      reserved: eps.filter((e) => inWeek(e.res)).length,
      linked: done.filter((t) => t.goalId || t.peakId).length,
      peaks: allPeaks().filter((pk) => pk.done && inWeek(pk.doneDate)).length,
      steps: allPeaks().reduce((a, pk) => a + (pk.steps || []).filter((st) => st.done && inWeek(st.doneDate)).length, 0),
    };
  }

  const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const isEmptyState = () => !localLoadError&&!state.tasks.length&&!state.events.length&&!state.experiments.length&&!state.parked.length&&!state.reviews.length
    && !Object.values(state.ruleLog).some(a=>a?.length) && !state.serials.some(x=>x.eps?.length) && !Object.values(state.operations.focus).some(Boolean) && !Object.values(state.operations.focusExtra).some(a=>a?.some(Boolean))
    && !state.operations.journey.length && !Object.keys(state.operations.mood).length && !state.vision.goals.length&&!Object.values(state.vision.peaks).some(x=>x?.length)&&!state.vision.y10&&!state.vision.y5&&!state.vision.y3&&!state.vision.y1;
  const TRANSFER_TAG = '나의운영실기록:';

  /* ---------- 작은 산(이정표) ---------- */
  const HORIZONS = [['y10', '10년'], ['y5', '5년'], ['y3', '3년'], ['y1', '1년']];
  const allPeaks = () => HORIZONS.flatMap(([h, label]) => (state.vision.peaks[h] || []).map((pk) => ({ ...pk, h, hLabel: label })));
  const findPeak = (id) => { for (const [h] of HORIZONS) { const pk = (state.vision.peaks[h] || []).find((x) => x.id === id); if (pk) return pk; } return null; };
  const peakListOf = (id) => HORIZONS.map(([h]) => state.vision.peaks[h] || []).find((l) => l.some((x) => x.id === id));
  const findStep = (pk, sid) => (pk && pk.steps || []).find((s) => s.id === sid);
  const curStep = (pk) => (pk.steps || []).find((s) => !s.done);
  // 목록 안에서 한 칸 위/아래로 옮기기
  const moveIn = (list, id, d) => {
    const i = list.findIndex((x) => x.id === id), j = i + d;
    if (i < 0 || j < 0 || j >= list.length) return false;
    [list[i], list[j]] = [list[j], list[i]];
    return true;
  };
  // 작은 목표를 다 이루면 산 정상에 도착한 것으로 처리
  function syncPeakDone(pk, undo) {
    const st = pk.steps || [];
    if (!st.length) return;
    const all = st.every((s) => s.done);
    if (all && !pk.done) { pk.done = true; pk.doneDate = today(); toast('🏔️ 정상 도착! 작은 산 하나를 넘었어요'); }
    else if (undo && !all && pk.done) { pk.done = false; pk.doneDate = ''; }
  }
  // 지금 오르는 산: 산마다 켜고 끔 (여러 개 가능). 넘은 산은 빠짐
  const climbingIn = (h) => (state.vision.peaks[h] || []).filter((pk) => pk.climbing && !pk.done);
  const climbingAll = () => HORIZONS.flatMap(([h, label]) => climbingIn(h).map((pk) => ({ pk, h, label })));
  const ym = (s) => (s ? `${s.slice(0, 4)}.${s.slice(5, 7)}` : '');

  // 산 하나 = 1점. 작은 목표가 있으면 이룬 만큼 부분 점수
  const peakScore = (pk) => (pk.done ? 1 : pk.steps && pk.steps.length ? pk.steps.filter((s) => s.done).length / pk.steps.length : 0);
  const peakPct = (h) => { const l = state.vision.peaks[h] || []; return l.length ? Math.round((l.reduce((a, pk) => a + peakScore(pk), 0) / l.length) * 100) : null; };
  const latePeaks = () => allPeaks().filter((pk) => !pk.done && pk.due && pk.due < today().slice(0, 7));
  const addMonths = (ymStr, n) => { const [y, m] = ymStr.split('-').map(Number); const d = new Date(y, m - 1 + n, 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; };
  // 점검할 달: 월말 3일 전부터는 이번 달, 새 달 첫 5일은 지난달
  function checkMonth() {
    const d = new Date();
    const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    if (d.getDate() >= last - 2) return monthKey();
    if (d.getDate() <= 5) return addMonths(monthKey(), -1);
    return null;
  }
  const checkinFor = (mk) => (state.vision.checkins || []).find((c) => c.month === mk);

  // 산 하나의 길: 🏁 ━ 작은 목표들 ━ 🏔️ (작은 목표를 이룰수록 정상에 가까워짐)
  function trail(pk) {
    const steps = pk.steps || [];
    if (!steps.length) return '';
    const cur = pk.done ? -1 : steps.findIndex((s) => !s.done);
    const dots = steps.map((s, i) => {
      const cls = s.done ? 'done' : i === cur ? 'here' : '';
      const icon = s.done ? '✓' : i === cur ? '🚶' : i + 1;
      return `<span class="tr-seg ${s.done ? 'done' : ''}"></span><span class="tr-dot ${cls}" title="${esc(s.text)}">${icon}</span>`;
    }).join('');
    return `<div class="trail" aria-hidden="true"><span class="tr-end">🏁</span>${dots}<span class="tr-seg ${pk.done ? 'done' : ''}"></span><span class="tr-end summit-end ${pk.done ? 'reached' : ''}">${pk.done ? '🚩' : '🏔️'}</span></div>`;
  }

  /* ---------- 📈 한 달 점검 ---------- */
  const SCORES = [[0, '제자리'], [25, '조금'], [50, '절반쯤'], [75, '많이'], [100, '훌쩍']];
  let ckDraft = null;   // 점검 입력 중인 값
  let ckPick = null;    // 그래프에서 고른 달

  function checkinChart(list) {
    const W = 320, H = 170, L = 30, R = 10, T = 12, B = 24;
    const n = list.length;
    const band = (W - L - R) / n;
    const bw = Math.min(22, band * 0.5);
    const y = (v) => T + (1 - v / 100) * (H - T - B);
    const base = y(0);
    const grid = [0, 50, 100].map((g) => `<line x1="${L}" x2="${W - R}" y1="${y(g)}" y2="${y(g)}" class="ck-grid"/><text x="${L - 6}" y="${y(g) + 4}" class="ck-axis" text-anchor="end">${g}</text>`).join('');
    const bars = list.map((c, i) => {
      const x = L + band * i + (band - bw) / 2;
      const top = y(c.score);
      const r = Math.min(4, base - top);
      return r > 0.5 ? `<path class="ck-bar" d="M${x},${base}V${top + r}Q${x},${top} ${x + r},${top}H${x + bw - r}Q${x + bw},${top} ${x + bw},${top + r}V${base}Z"/>` : `<rect class="ck-bar" x="${x}" y="${base - 1}" width="${bw}" height="1"/>`;
    }).join('');
    const pts = list.map((c, i) => (c.y1 == null ? null : [L + band * i + band / 2, y(c.y1), c.y1])).filter(Boolean);
    const line = pts.length > 1 ? `<polyline class="ck-line" points="${pts.map((q) => `${q[0]},${q[1]}`).join(' ')}"/>` : '';
    const dots = pts.map((q) => `<circle class="ck-dot" cx="${q[0]}" cy="${q[1]}" r="4"/>`).join('');
    const last = pts[pts.length - 1];
    const lastLabel = last ? `<text x="${Math.min(last[0] + 6, W - R)}" y="${Math.max(last[1] - 8, T + 8)}" class="ck-label" text-anchor="${last[0] + 30 > W ? 'end' : 'start'}">${last[2]}%</text>` : '';
    const every = n > 6 ? 2 : 1;
    const xl = list.map((c, i) => ((n - 1 - i) % every === 0 ? `<text x="${L + band * i + band / 2}" y="${H - 6}" class="ck-axis" text-anchor="middle">${Number(c.month.slice(5))}월</text>` : '')).join('');
    const hits = list.map((c, i) => `<rect class="ck-hit ${ckPick === i ? 'on' : ''}" x="${L + band * i}" y="${T}" width="${band}" height="${H - T - B}" data-act="ck-pick" data-i="${i}"><title>${Number(c.month.slice(5))}월 · 체감 ${c.score} · 1년 진행 ${c.y1 ?? '-'}%</title></rect>`).join('');
    return `<svg viewBox="0 0 ${W} ${H}" class="ck-chart" role="img" aria-label="한 달 점검 그래프">${grid}${bars}${line}${dots}${lastLabel}${xl}${hits}</svg>`;
  }

  function checkinCard() {
    const cm = checkMonth() || monthKey();
    const done = checkinFor(cm);
    const list = [...(state.vision.checkins || [])].sort((a, b) => a.month.localeCompare(b.month)).slice(-12);
    const editing = !!ckDraft;
    const mLabel = `${Number(cm.slice(5))}월`;
    let form;
    if (editing) {
      form = `<p style="font-weight:700;margin-top:4px">${mLabel}에 산을 얼마나 올랐다고 느끼나요?</p>
        <div class="ck-scores">${SCORES.map(([v, l]) => `<button class="chip ${ckDraft.score === v ? 'on' : ''}" data-act="ck-score" data-v="${v}">${l}<small>${v}</small></button>`).join('')}</div>
        <input id="ck-note" value="${esc(ckDraft.note)}" placeholder="한 줄 기록 (예: 첫 워크숍 공지 올림)" autocomplete="off" style="margin-top:8px">
        <div class="row" style="margin-top:8px"><button class="btn primary" data-act="ck-save" ${ckDraft.score == null ? 'disabled' : ''}>점검 저장</button><button class="btn ghost" data-act="ck-cancel">취소</button></div>
        <p class="hint">저장하면 지금 1년·3년·5년·10년 작은 산 진행률도 함께 기록돼요.</p>`;
    } else if (done) {
      form = `<div class="row between"><p>✓ <b>${mLabel} 점검 완료</b> · 체감 ${SCORES.find(([v]) => v === done.score)?.[1] || done.score}</p><button class="btn sm" data-act="ck-edit">고치기</button></div>`;
    } else {
      form = `<button class="btn primary block" data-act="ck-edit">📈 ${mLabel} 점검하기</button>`;
    }
    const pick = list.length ? list[ckPick != null && list[ckPick] ? ckPick : list.length - 1] : null;
    return `<section class="card" id="checkin">
      <div class="card-head"><h2>📈 한 달 점검</h2><span class="muted">${list.length}달 기록</span></div>
      ${form}
      ${list.length ? `<div class="ck-legend"><span><i class="sw-bar"></i>체감 오름 (0~100)</span><span><i class="sw-dot"></i>1년 작은 산 진행률 %</span></div>
        ${checkinChart(list)}
        <p class="ck-detail">${pick ? `<b>${pick.month.slice(0, 4)}년 ${Number(pick.month.slice(5))}월</b> · 체감 ${pick.score} · 1년 ${pick.y1 ?? '-'}% · 3년 ${pick.y3 ?? '-'}% · 5년 ${pick.y5 ?? '-'}%${pick.note ? `<br>📝 ${esc(pick.note)}` : ''}` : ''}</p>
        <details><summary class="muted small">표로 보기</summary>
          <table class="ck-table"><thead><tr><th>달</th><th>체감</th><th>1년</th><th>3년</th><th>5년</th><th>10년</th><th>기록</th></tr></thead><tbody>
          ${[...list].reverse().map((c) => `<tr><td>${ym(c.month)}</td><td>${c.score}</td><td>${c.y1 ?? '-'}%</td><td>${c.y3 ?? '-'}%</td><td>${c.y5 ?? '-'}%</td><td>${c.y10 ?? '-'}%</td><td>${esc(c.note)}</td></tr>`).join('')}
          </tbody></table></details>` : '<p class="hint">매달 말에 한 번씩 점검하면, 막대(체감)와 선(실제 진행률)으로 내가 오른 길이 쌓여요.</p>'}
    </section>`;
  }

  function stepsBlock(pk) {
    const steps = pk.steps || [];
    const n = steps.filter((x) => x.done).length;
    const cs = curStep(pk);
    return `<div class="steps-box">
      <div class="row between"><span class="small"><b>🪜 작은 목표</b>${steps.length ? ` · ${n}/${steps.length}` : ''}</span>${steps.length && !pk.done ? `<span class="muted small">다 이루면 정상 🏔️</span>` : ''}</div>
      ${trail(pk)}
      ${steps.map((st, i) => `<div class="step ${st.done ? 'done' : ''} ${cs && st.id === cs.id ? 'here' : ''}">
        <input type="checkbox" data-act="step-toggle" data-id="${pk.id}" data-sid="${st.id}" ${st.done ? 'checked' : ''} aria-label="이뤘어요">
        <textarea class="step-text grow-text" rows="1" data-peak="${pk.id}" data-step="${st.id}" aria-label="작은 목표">${esc(st.text)}</textarea>
        <span class="mv-pair"><button class="mv" data-act="step-move" data-id="${pk.id}" data-sid="${st.id}" data-n="-1" ${i === 0 ? 'disabled' : ''} aria-label="위로">▲</button><button class="mv" data-act="step-move" data-id="${pk.id}" data-sid="${st.id}" data-n="1" ${i === steps.length - 1 ? 'disabled' : ''} aria-label="아래로">▼</button></span>
        <button class="icon-btn" data-act="step-del" data-id="${pk.id}" data-sid="${st.id}" aria-label="삭제">✕</button>
      </div>`).join('')}
      <form class="add-step" data-form="step" data-id="${pk.id}">
        <input name="step" placeholder="${steps.length ? '작은 목표 더하기' : '예: 공모전 원고 완성 → 투고 → 계약'}" autocomplete="off">
        <button class="btn sm">추가</button>
      </form>
    </div>`;
  }

  function peaksBlock(h) {
    const list = state.vision.peaks[h] || [];
    const done = list.filter((pk) => pk.done).length;
    const pct = peakPct(h) || 0;
    const late = (pk) => !pk.done && pk.due && pk.due < today().slice(0, 7);
    return `<div class="peaks">
      <div class="row between"><h3>⛰️ 작은 산</h3>${list.length ? `<span class="muted small">${done}/${list.length} 넘음 · ${pct}%</span>` : ''}</div>
      ${list.length ? `<div class="bar thin" style="margin-top:6px"><i style="width:${pct}%"></i></div>` : ''}
      ${list.length ? '<p class="hint" style="margin-top:4px">🚶 버튼으로 지금 오르는 산을 여러 개 고를 수 있어요. ▲▼로 순서를 바꿔요.</p>' : ''}
      ${list.map((pk, i) => `<div class="peak ${pk.done ? 'done' : ''} ${pk.climbing && !pk.done ? 'here' : ''}">
        <div class="peak-top">
          <input type="checkbox" data-act="peak-toggle" data-id="${pk.id}" ${pk.done ? 'checked' : ''} aria-label="넘었어요">
          <textarea class="peak-text grow-text" rows="1" data-peak="${pk.id}" data-field="text" aria-label="작은 산">${esc(pk.text)}</textarea>
          <span class="mv-pair"><button class="mv" data-act="peak-move" data-id="${pk.id}" data-n="-1" ${i === 0 ? 'disabled' : ''} aria-label="위로">▲</button><button class="mv" data-act="peak-move" data-id="${pk.id}" data-n="1" ${i === list.length - 1 ? 'disabled' : ''} aria-label="아래로">▼</button></span>
          <button class="icon-btn" data-act="peak-del" data-id="${pk.id}" aria-label="삭제">✕</button>
        </div>
        <div class="peak-meta">
          ${pk.done ? '' : `<button type="button" class="climb-btn ${pk.climbing ? 'on' : ''}" data-act="peak-climb" data-id="${pk.id}" aria-pressed="${pk.climbing ? 'true' : 'false'}">${pk.climbing ? '🚶 지금 오르는 중' : '＋ 지금 오르기'}</button>`}
          ${pk.done ? `<span class="tag done-tag">🚩 ${ym(pk.doneDate)} 정상 도착</span>` : `<label class="due ${late(pk) ? 'late' : ''}">목표 <input type="month" data-peak="${pk.id}" data-field="due" value="${esc(pk.due || '')}"></label>`}
        </div>
        ${stepsBlock(pk)}
      </div>`).join('')}
      <form class="add-task" data-form="peak" data-h="${h}" style="margin-top:10px">
        <input name="peak" placeholder="${list.length ? '다음 작은 산 추가' : '목표까지 가는 중간 지점 (예: 웹소설 영상화 되기)'}" autocomplete="off">
        <button class="btn">추가</button>
      </form>
    </div>`;
  }

  /* ---------- 공통 조각 ---------- */
  const goalName = (id) => (state.vision.goals.find((g) => g.id === id) || {}).text;

  /* ---------- 오늘 ---------- */
  let newCat = null;
  let pendingPeak = null; // '오늘 할 일로' 누른 작은 산
  let pendingStep = null; // 그 산의 작은 목표
  let newGoal = '';

  /* ---------- 돈 관리: 상세 기록은 이 브라우저에만 별도 보관 ---------- */
  const MONEY_KEY = 'life-dashboard-money-v1';
  const MONEY_TYPES = [['income','수입'],['fixed','고정비'],['living','생활비'],['other','기타'],['interest','이자'],['principal','빚 원금 상환'],['saving','저축'],['invest','투자 납입']];
  const PLAN_FIELDS = [['income','예상 수입'],['fixed','고정비 예산'],['living','생활비 예산'],['other','기타 지출 예산'],['interest','이자 예정'],['principal','원금 상환 목표'],['saving','저축 목표'],['invest','투자 납입 목표']];
  const emptyMoney = () => ({v:1, entries:[], plans:{}, balances:{}});
  const moneyType = id => MONEY_TYPES.find(x=>x[0]===id);
  const validMoneyMonth = v => typeof v === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(v);
  const moneyNumber = v => typeof v === 'number' && Number.isSafeInteger(v) && v>=0 && v<=1e12;
  function parseMoney(raw) {
    if (!raw || raw.v!==1 || !Array.isArray(raw.entries) || !raw.plans || !raw.balances) throw Error('지원하지 않는 돈 기록 형식이에요.');
    const out=emptyMoney(), seen=new Set();
    for (const x of raw.entries) {
      if (!x || typeof x.id!=='string'||!x.id||seen.has(x.id)||!validDate(x.date)||!moneyType(x.type)||!moneyNumber(x.amount)||x.amount===0) throw Error('잘못된 거래 기록이 있어요.');
      seen.add(x.id); out.entries.push({id:x.id,date:x.date,type:x.type,amount:x.amount,note:cleanText(x.note,120)});
    }
    for (const [key, row] of Object.entries(raw.plans)) {
      if (!validMoneyMonth(key)||!row||typeof row!=='object') throw Error('잘못된 월 계획이에요.');
      out.plans[key]={};
      for (const [k] of PLAN_FIELDS) if (moneyNumber(row[k])) out.plans[key][k]=row[k];
    }
    for (const [key, row] of Object.entries(raw.balances)) {
      if (!validMoneyMonth(key)||!row||typeof row!=='object') throw Error('잘못된 잔액 기록이에요.');
      out.balances[key]={};
      for (const k of ['debt','emergency','investment']) if (moneyNumber(row[k])) out.balances[key][k]=row[k];
    }
    return out;
  }
  let moneyWarning='', money=emptyMoney();
  try { const raw=localStorage.getItem(MONEY_KEY); if(raw) money=parseMoney(JSON.parse(raw)); }
  catch { moneyWarning='기존 돈 기록을 읽지 못했어요. 덮어쓰지 않도록 저장을 중지했어요. 백업부터 확인해 주세요.'; }
  let moneyMonth=monthKey(), legacyOpen=false;
  function moneySave(next=money) {
    if (moneyWarning) { toast(moneyWarning); return false; }
    try { localStorage.setItem(MONEY_KEY,JSON.stringify(next)); money=next; return true; }
    catch { toast('돈 기록을 저장하지 못했어요. 백업을 확인해 주세요.'); return false; }
  }
  const won = v => new Intl.NumberFormat('ko-KR').format(v)+'원';
  const moneyActual = m => {
    const totals=Object.fromEntries(MONEY_TYPES.map(([k])=>[k,0]));
    for(const e of money.entries) if(e.date.slice(0,7)===m) totals[e.type]+=e.amount;
    return totals;
  };
  const moneyNet = x => (x.income||0)-MONEY_TYPES.filter(([k])=>k!=='income').reduce((n,[k])=>n+(x[k]||0),0);
  const moneyCount = m => money.entries.filter(e=>e.date.slice(0,7)===m).length;
  const moneyInput = (key,label,value) => `<label class="field"><span>${label}</span><input name="${key}" type="number" min="0" max="1000000000000" step="1" inputmode="numeric" placeholder="미입력" value="${moneyNumber(value)?value:''}"></label>`;
  const moneyMonthLabel = m => `${m.slice(0,4)}년 ${Number(m.slice(5))}월`;
  const EXPENSE_TYPES=new Set(['fixed','living','other','interest']);
  function moneyWeeks(m){
    const first=m+'-01', next=ymd(new Date(Number(m.slice(0,4)),Number(m.slice(5,7)),1)), last=addDays(next,-1);
    const out=[];
    for(let start=weekStart(first);start<=last;start=addDays(start,7)){
      const end=addDays(start,6);
      const entries=money.entries.filter(e=>e.date>=start&&e.date<=end&&EXPENSE_TYPES.has(e.type));
      out.push({start,end,amount:entries.reduce((n,e)=>n+e.amount,0),count:entries.length});
    }
    return out;
  }
  const moneyShortDate=d=>Number(d.slice(5,7))+'/'+Number(d.slice(8));
  function moneyWeekCard(m){
    const weeks=moneyWeeks(m);
    return `<section class="card money-weekly"><div class="card-head"><h2>주별 지출</h2><span class="muted small">월~일</span></div>
      <p class="hint">고정비·생활비·기타·이자 · 월 경계 포함</p>
      ${weeks.map(w=>`<div class="money-week-row ${w.start<=today()&&today()<=w.end?'current':''}" data-week-start="${w.start}"><span>${esc(moneyShortDate(w.start))}~${esc(moneyShortDate(w.end))}${w.start<=today()&&today()<=w.end?' · 이번 주':''}</span><b>${won(w.amount)}</b></div>`).join('')}
      </section>`;
  }
  function renderMoney() {
    const m=moneyMonth, actual=moneyActual(m), plan=money.plans[m]||{}, bal=money.balances[m]||{};
    const entries=money.entries.filter(e=>e.date.slice(0,7)===m).sort((a,b)=>b.date.localeCompare(a.date)||b.id.localeCompare(a.id));
    const row=e=>`<div class="money-row"><span><small class="muted">${esc(shortDate(e.date))} · ${esc(moneyType(e.type)[1])}</small><b>${e.type==='income'?'+':'−'}${won(e.amount)}</b>${e.note?`<small>${esc(e.note)}</small>`:''}</span><button class="btn sm ghost" data-act="money-edit" data-id="${esc(e.id)}">수정</button><button class="icon-btn" data-act="money-delete" data-id="${esc(e.id)}" aria-label="거래 삭제">✕</button></div>`;
    const editing=money.entries.find(x=>x.id===moneyEditId);
    const share=state.operations.moneySummary;
    const entryDate=editing?.date||today(), entryType=editing?.type||'living';
    return `<div class="stack">
      <form class="card" data-form="money-entry" id="money-entry">
      <div class="card-head"><h2>${editing?'돈 기록 수정':'＋ 지출 기록'}</h2>${editing?'<button class="btn sm ghost" type="button" data-act="money-edit-cancel">취소</button>':''}</div>
      <div class="money-entry-type-row"><p class="muted small" data-money-entry-context>${entryDate===today()?'오늘':esc(shortDate(entryDate))} · ${esc(moneyType(entryType)[1])}</p><div class="money-quick-types" role="group" aria-label="빠른 지출 종류">${[['living','생활비'],['other','기타']].map(([k,l])=>`<button type="button" class="chip ${entryType===k?'on':''}" data-act="money-quick-type" data-v="${k}" aria-pressed="${entryType===k}">${l}</button>`).join('')}</div></div>
      <div class="money-quick-row">${moneyInput('amount','금액 (원)',editing?.amount)}<button type="submit" class="btn primary">${editing?'수정 저장':'저장'}</button></div>
      <details class="money-entry-extra" ${editing?'open':''}><summary>날짜·종류·메모 (선택)</summary>
      <div class="grid2"><label class="field"><span>날짜</span><input type="date" name="date" required value="${esc(entryDate)}"></label><label class="field"><span>종류</span><select name="type">${MONEY_TYPES.map(([k,l])=>`<option value="${k}" ${entryType===k?'selected':''}>${l}</option>`).join('')}</select></label></div>
      <label class="field"><span>메모 · 선택</span><input name="note" maxlength="120" value="${esc(editing?.note||'')}" placeholder="계좌번호·카드번호는 넣지 마세요"></label></details>
      </form>
      <section class="card money-head"><div class="card-head"><h2>💰 돈 관리</h2><span class="tag">이 기기에 저장</span></div>
      <div class="row between"><button class="btn sm ghost" data-act="money-month" data-n="-1" aria-label="이전 달">‹</button><strong>${moneyMonthLabel(m)}</strong><button class="btn sm ghost" data-act="money-month" data-n="1" aria-label="다음 달">›</button></div>
      ${moneyWarning?`<p class="hint">${esc(moneyWarning)}</p>`:''}
      <p class="hint">입력한 금액만 표시해요. 실제 계좌 잔액이나 수익률을 추정하지 않아요.</p>
      <div class="money-summary"><div><small>수입 기록</small><b>${won(actual.income)}</b></div><div><small>지출·상환·납입</small><b>${won(actual.income-moneyNet(actual))}</b></div><div class="money-net"><small>현금 흐름 차액 · 계좌 잔액 아님</small><b>${won(moneyNet(actual))}</b></div></div>
      ${entries.length?'':'<p class="hint">이번 달 기록이 아직 없어요.</p>'}
      ${actual.other?`<div class="money-row"><span>기타 지출</span><b>${won(actual.other)}</b></div>`:''}<div class="money-row"><span>빚 원금 상환</span><b>${won(actual.principal)}</b></div><div class="money-row"><span>이자</span><b>${won(actual.interest)}</b></div><div class="money-row"><span>저축</span><b>${won(actual.saving)}</b></div><div class="money-row"><span>투자 납입</span><b>${won(actual.invest)}</b></div>
      ${moneyNumber(bal.debt)?`<p class="money-balance">직접 기록한 남은 빚 <b>${won(bal.debt)}</b></p>`:''}
      </section>
      ${moneyWeekCard(m)}
      <details class="card ops-details money-plan" ${moneyPlanOpen?'open':''} data-keep="money-plan"><summary>이번 달 돈 계획 · 빚·저축·투자</summary>
      <p class="hint">직접 정한 목표만 넣어요. 자동 투자나 대출 상환은 하지 않아요.</p>
      <form data-form="money-plan"><div class="grid2">${PLAN_FIELDS.map(([k,l])=>moneyInput(k,l,plan[k])).join('')}</div>
      <p class="money-balance">${Object.keys(plan).length?`입력한 계획 기준 차액 <b>${won(moneyNet(plan))}</b>`:'아직 월 계획이 없어요.'}</p>
      <div class="money-row"><span>원금 상환: 기록 / 목표</span><b>${won(actual.principal)} / ${moneyNumber(plan.principal)?won(plan.principal):'미설정'}</b></div>
      <div class="money-row"><span>저축: 기록 / 목표</span><b>${won(actual.saving)} / ${moneyNumber(plan.saving)?won(plan.saving):'미설정'}</b></div>
      <div class="money-row"><span>투자: 기록 / 목표</span><b>${won(actual.invest)} / ${moneyNumber(plan.invest)?won(plan.invest):'미설정'}</b></div>
      <h3>잔액 직접 기록 (선택)</h3><p class="hint">월말이나 확인한 날의 잔액을 직접 입력하세요. 거래 기록에서 자동 차감하지 않아요.</p>
      <div class="grid2">${moneyInput('debt','남은 빚',bal.debt)}${moneyInput('emergency','비상금 잔액',bal.emergency)}${moneyInput('investment','투자 잔액',bal.investment)}</div>
      <button class="btn block primary">월 계획 저장</button></form></details>
      <details class="card ops-details" ${moneyHistoryOpen?'open':''} data-keep="money-history"><summary>거래 기록 ${entries.length}개</summary>${entries.map(row).join('')||'<p class="muted small">아직 기록 없음</p>'}</details>
      <section class="card"><h3>개인 기록·비서 공유</h3><p class="hint">새로 기록한 거래·메모·잔액은 비서용 GitHub에 자동으로 올라가지 않아요. 원할 때만 이번 달 합계와 예산 목표를 공유해요. 기존 앱 백업과 별개예요.</p>
      <div class="row"><button class="btn sm" data-act="money-export">돈 기록 백업</button><label class="btn sm"><input type="file" data-money-import accept=".json,application/json" hidden>백업 가져오기</label><button class="btn sm ghost" data-act="money-share"  ${!syncReady()||!sync.on||sync.conflict||moneyWarning||(!entries.length&&!Object.keys(plan).length)?'disabled':''}>월 합계만 비서 공유</button></div>
      ${share?`<p class="hint">공유 기록: ${esc(share.month||'')} 월 합계. 이전 GitHub 커밋은 남을 수 있어요. <button class="btn sm ghost" data-act="money-unshare">앞으로 공유하지 않기</button></p>`:'<p class="hint">아직 월 합계를 공유하지 않았어요.</p>'}
      </section></div>`;
  }
  let moneyEditId='', moneyPlanOpen=false, moneyHistoryOpen=false;
  function downloadBlob(text, name, type) {
    const a=document.createElement('a'); a.href=URL.createObjectURL(new Blob([text],{type})); a.download=name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(a.href),1000);
  }
  document.addEventListener('toggle',e=>{
    const k=e.target.dataset?.keep;
    if(k==='legacy') legacyOpen=e.target.open;
    if(k==='money-plan') moneyPlanOpen=e.target.open;
    if(k==='money-history') moneyHistoryOpen=e.target.open;
  },true);
  function renderMore() {
    return `<div class="stack"><section class="card"><h2>더보기</h2><p class="hint">필요한 관리 화면만 열어 보세요.</p><div class="more-links">
      ${[['stats','📊','일상 통계'],['review','📝','주간 리뷰'],['mood','⭐','기분 기록·통계'],['vision','🧭','비전·목표'],['grow','🌱','성장 실험'],['settings','⚙️','설정·백업']].map(([k,i,l])=>`<button data-act="go" data-to="${k}" class="btn">${i} ${l}</button>`).join('')}
    </div><button class="btn sm ghost" data-act="open-legacy">기존 오늘 화면의 상세 관리</button></section></div>`;
  }

  /* ---------- 일정 파일 내보내기 (알림 없음) ---------- */
  const eventAt=e=>e.time&&validDate(e.start)?new Date(e.start+'T'+e.time+':00'):null;
  const icsEscape=v=>String(v??'').replace(/\\/g,'\\\\').replace(/\r?\n/g,'\\n').replace(/;/g,'\\;').replace(/,/g,'\\,');
  const icsDate=d=>d.replace(/-/g,'');
  const icsStamp=d=>d.toISOString().replace(/[-:]/g,'').replace(/\.\d{3}Z/,'Z');
  function exportEventReminder(e){
    if(!e||!validDate(e.start))return;
    const at=eventAt(e), lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Life Dashboard//Operations//KO','CALSCALE:GREGORIAN','BEGIN:VEVENT','UID:'+icsEscape(e.id)+'@life-dashboard','DTSTAMP:'+icsStamp(new Date()),'SUMMARY:'+icsEscape(e.title)];
    if(at&&!Number.isNaN(at.getTime())){
      lines.push('DTSTART:'+icsStamp(at));

    }else{
      lines.push('DTSTART;VALUE=DATE:'+icsDate(e.start),'DTEND;VALUE=DATE:'+icsDate(addDays(evEnd(e),1)));
    }
    if(e.repeat&&!e.seriesId){
      const rule={daily:'DAILY',weekly:'WEEKLY',fortnightly:'WEEKLY;INTERVAL=2',monthly:'MONTHLY',yearly:'YEARLY'}[e.repeat.freq];
      if(rule)lines.push('RRULE:FREQ='+rule+(e.repeat.until?';UNTIL='+icsDate(e.repeat.until)+(at?'T235959Z':''):''));
      for(const day of e.repeat.except)lines.push(at?'EXDATE:'+icsStamp(new Date(day+'T'+e.time+':00')):'EXDATE;VALUE=DATE:'+icsDate(day));
    }
    lines.push('END:VEVENT','END:VCALENDAR','');
    // RFC 5545: UTF-8 줄을 75 octet 이하로 접되 문자를 자르지 않는다.
    const fold=line=>{let chunk='',size=0,out=[];for(const c of line){const n=new TextEncoder().encode(c).length;if(size+n>75){out.push(chunk);chunk=' ';size=1;}chunk+=c;size+=n;}out.push(chunk);return out.join('\r\n');};
    downloadBlob(lines.map(fold).join('\r\n'),'나의운영실-일정-'+e.start+'.ics','text/calendar;charset=utf-8');
    toast('캘린더 파일을 받았어요. 필요하면 아이폰 캘린더에 추가하세요.');
  }
  // 첫 우선순위는 이전 버전과 동일한 키로 유지하고 두 개의 선택 슬롯을 더한다.
  function focusIds(day) {
    const extra=Array.isArray(state.operations.focusExtra[day])?state.operations.focusExtra[day]:[];
    const seen=new Set();
    return [state.operations.focus[day]||'',extra[0]||'',extra[1]||''].map(id=>{
      if(!id||seen.has(id)||!state.tasks.some(x=>x.id===id))return '';
      seen.add(id);return id;
    });
  }
  function setFocus(day,rank,id) {
    const slots=focusIds(day);
    if(rank<0||rank>2||!Number.isInteger(rank))return;
    if(id&&(!state.tasks.some(x=>x.id===id&&!x.done)||slots.some((x,i)=>x===id&&i!==rank)))return;
    slots[rank]=id;
    if(slots[0])state.operations.focus[day]=slots[0];else delete state.operations.focus[day];
    if(slots[1]||slots[2])state.operations.focusExtra[day]=slots.slice(1);else delete state.operations.focusExtra[day];
  }
  function operationsTodayCard() {
    const t = today(), open = state.tasks.filter(x=>!x.done).sort((a,b)=>(a.day===t?0:1)-(b.day===t?0:1)||(a.due||'9999').localeCompare(b.due||'9999'));
    const ids=focusIds(t);
    // 달력의 날별 할 일을 그대로 후보로 사용한다. 데이터 복제/자동 선택 없이 날짜별로 구분.
    const todayTasks=open.filter(x=>x.day===t||x.due===t);
    const pastTasks=open.filter(x=>!todayTasks.includes(x)&&((x.day&&x.day<t)||(x.due&&x.due<t)));
    const futureTasks=open.filter(x=>!todayTasks.includes(x)&&!pastTasks.includes(x)&&((x.day&&x.day>t)||(x.due&&x.due>t)));
    const otherTasks=open.filter(x=>!todayTasks.includes(x)&&!pastTasks.includes(x)&&!futureTasks.includes(x));
    const groups=[['오늘',todayTasks],['지난 미완료',pastTasks],['예정',futureTasks],['기타',otherTasks]];
    const rankRow=(id,rank)=>{
      const chosen=state.tasks.find(x=>x.id===id);
      const option=x=>`<option value="${esc(x.id)}" ${chosen?.id===x.id?'selected':''} ${ids.some((v,i)=>v===x.id&&i!==rank)?'disabled':''}>${esc(x.text)}</option>`;
      return `<div class="ops-focus priority-row" data-focus-row="${rank}"><span class="priority-number">${rank+1}</span>
        <select data-ops-focus="${rank}" aria-label="집중 우선순위 ${rank+1}"><option value="">선택 안 함</option>${chosen?.done?`<option value="${esc(chosen.id)}" selected>${esc(chosen.text)} (완료)</option>`:''}${groups.map(([label,list])=>list.length?`<optgroup label="${esc(label)}">${list.map(option).join('')}</optgroup>`:'').join('')}</select>
        ${chosen?`<button class="btn sm ${chosen.done?'ghost':'primary'}" data-act="toggle-task" data-id="${esc(chosen.id)}" aria-label="${chosen.done?'완료 취소':'완료'}">${chosen.done?'✓ 완료':'완료'}</button>`:''}
      </div>`;
    };
    const due = open.filter(x=>x.due && x.due<=t);
    const events = eventsInRange(t,t).sort(evSort);
    const recovery = Array.isArray(state.operations.recovery[t]) ? state.operations.recovery[t] : [];
    const week = state.vision.week.items.filter(Boolean);
    return `<section class="card ops-card">
      <div class="card-head"><h2>🌿 오늘의 운영판</h2><button class="btn sm ghost" data-act="stats-open">일상 통계 ›</button></div>
      <div class="ops-health"><h3>회복 시간 먼저 확보</h3><p class="hint">시간을 확보했을 때만 체크해요. 점수나 할당량은 없어요.</p><div class="ops-health-grid">
      ${HEALTH_ITEMS.map(([id,label])=>`<button type="button" class="ops-health-btn ${recovery.includes(id)?'on':''}" aria-pressed="${recovery.includes(id)}" data-act="ops-health" data-id="${id}">${recovery.includes(id)?'✓ ':''}${label}</button>`).join('')}
      </div></div>
      ${week.length?`<p class="ops-week muted small">이번 주 핵심: ${esc(week[0])}</p>`:''}
      <h3>오늘 할 일 (집중)</h3>
      ${ids.map(rankRow).join('')}
      ${deadlineTodayCard()}
      <h3>오늘 일정 · 마감</h3>
      ${events.length?events.slice(0,2).map(x=>`<p class="ops-line">📅 ${esc(x.time||'종일')} · ${esc(x.title)}</p>`).join(''):'<p class="muted small">앱에 기록된 오늘 일정 없음</p>'}
      ${due.length?due.slice(0,2).map(x=>`<p class="ops-line">⏰ ${esc(x.text)} <span class="muted small">${esc(shortDate(x.due))}</span></p>`).join(''):'<p class="muted small">오늘까지 기록된 미완료 마감 없음</p>'}
      ${events.length>2||due.length>2?'<button class="btn sm ghost" data-act="go" data-to="cal">전체 일정 보기</button>':''}
      <p class="hint">밀린 일 때문에 운동·식사·수면·휴식을 줄이지 않아요.</p>
      </section>`;
  }
  /* ---------- 일일 기분 기록: 점수는 기분의 표시, 목표 달성률이 아님 ---------- */
  const MOOD_LABELS = ['매우 힘들었어','조금 힘들었어','그저 그랬어','좋았어','아주 좋았어'];
  const moodDateOkay = day => validJourneyDate(day) && day <= today();
  const moodStars = (score, day, editing=false) => `<div class="mood-stars" role="group" aria-label="기분 별점 1~5">
    ${MOOD_LABELS.map((label,i)=>`<button type="button" data-act="${editing?'mood-edit-score':'mood-rate'}" data-d="${esc(day)}" data-score="${i+1}" aria-label="${i+1}점 · ${label}" aria-pressed="${score===i+1}" class="mood-star ${score>=i+1?'filled':''}">${score>=i+1?'★':'☆'}</button>`).join('')}
  </div>`;
  function moodCard(day=today(), compact=false){
    if(!moodDateOkay(day))return '';
    const r=state.operations.mood[day], score=r?.score||0;
    return `<section class="${compact?'mood-in-calendar':'card mood-card'}" id="mood-card"><div class="card-head"><h${compact?'3':'2'}>⭐ ${day===today()?'오늘 기분':'이날 기분'}</h${compact?'3':'2'}><button class="btn sm ghost" data-act="mood-open" data-d="${esc(day)}">통계 ›</button></div>
      ${moodStars(score,day)}
      <div class="mood-caption"><span class="muted small">${score?`${score}점 · ${MOOD_LABELS[score-1]}`:'별 하나만 눌러도 바로 기록돼요.'}</span>${r?`<button class="btn sm ghost" data-act="mood-edit" data-d="${esc(day)}">${r.note?'메모 수정':'+ 이유 메모'}</button>`:''}</div>
      ${r?.note?`<p class="mood-note">${esc(r.note)}</p>`:''}
      ${compact?'':'<p class="hint">기록은 선택이에요. 기존 개인 백업에 포함되며, 성과 점수에는 반영하지 않아요.</p>'}
    </section>`;
  }
  function setMood(day,score,note){
    if(localLoadError||!moodDateOkay(day)||!Number.isInteger(score)||score<1||score>5||typeof note!=='string'||note.length>300)return false;
    const previous=state.operations.mood;
    state.operations.mood={...previous,[day]:{score,note}};
    if(!save()){state.operations.mood=previous;return false;}
    return true;
  }
  function openMoodEdit(day){
    if(!moodDateOkay(day)||localLoadError)return;
    const r=state.operations.mood[day], dlg=$('#dlg');
    dlg.innerHTML=`<form class="dlg" data-form="mood" data-d="${esc(day)}"><h2>⭐ ${shortDate(day)} 기분</h2>
      ${moodStars(r?.score||0,day,true)}<input type="hidden" name="score" value="${r?.score||''}">
      <p class="muted small" data-mood-label>${r?MOOD_LABELS[r.score-1]:'별점을 선택해 주세요.'}</p>
      <label class="field"><span>왜 이런 기분이 들었어? (선택)</span><textarea name="note" maxlength="300" placeholder="한 줄이면 충분해요.">${esc(r?.note||'')}</textarea></label>
      <p class="hint">기기와 기존 백업에 저장돼요. 비서 동기화를 켜면 비공개 저장소에도 포함되니 민감한 내용은 생략해도 돼요.</p>
      <div class="row end">${r?`<button type="button" class="btn ghost danger" data-act="mood-delete" data-d="${esc(day)}" style="margin-right:auto">삭제</button>`:''}<button type="button" class="btn ghost" data-close>취소</button><button type="submit" class="btn primary">저장</button></div>
    </form>`;
    openDlg(dlg);
  }
  let moodPeriod='month', moodAnchor=null;
  function moodPeriodBounds(){
    const t=today(), a=moodAnchor&&moodAnchor<=t?moodAnchor:t;
    const start=moodPeriod==='week'?weekStart(a):monthKey(a)+'-01';
    const d=parseYmd(start);
    const end=moodPeriod==='week'?addDays(start,6):ymd(new Date(d.getFullYear(),d.getMonth()+1,0));
    return {start,end};
  }
  function shiftMoodPeriod(n){
    const {start}=moodPeriodBounds(),d=parseYmd(start);
    const next=moodPeriod==='week'?addDays(start,n*7):ymd(new Date(d.getFullYear(),d.getMonth()+n,1));
    if(next>today())return;
    moodAnchor=next;render();
  }
  function renderMood(){
    const {start,end}=moodPeriodBounds(), t=today(), days=[];
    for(let day=start;day<=end&&day<=t;day=addDays(day,1))days.push(day);
    const records=days.filter(d=>state.operations.mood[d]);
    const avg=records.length?(records.reduce((sum,d)=>sum+state.operations.mood[d].score,0)/records.length).toFixed(1):'–';
    const label=moodPeriod==='week'?`${start.slice(0,4)}년 ${shortDate(start)} ~ ${end.slice(0,4)!==start.slice(0,4)?end.slice(0,4)+'년 ':''}${shortDate(end)}`:`${start.slice(0,4)}년 ${Number(start.slice(5,7))}월`;
    return `<div class="stack"><section class="card mood-card" id="mood-stats"><div class="card-head"><h2>⭐ 기분 기록·통계</h2><button class="btn sm ghost" data-act="go" data-to="today">오늘로</button></div>
      <div class="mood-period" role="group" aria-label="통계 기간">${[['week','주간'],['month','월간']].map(([k,l])=>`<button class="btn sm" data-act="mood-period" data-period="${k}" aria-pressed="${moodPeriod===k}">${l}</button>`).join('')}</div>
      <div class="row between mood-nav"><button class="btn sm ghost" data-act="mood-shift" data-n="-1" aria-label="이전 기간">‹</button><strong>${label}</strong><button class="btn sm ghost" data-act="mood-shift" data-n="1" aria-label="다음 기간" ${end>=t?'disabled':''}>›</button></div>
      <div class="grid2"><div class="stat"><b>${avg}</b><span>기록한 날의 평균 / 5</span></div><div class="stat"><b>${records.length}일</b><span>기분 기록</span></div></div>
      ${days.length?`<div class="mood-chart" role="group" aria-label="날짜별 기분 추이">${days.map(day=>{const r=state.operations.mood[day];return `<button type="button" class="mood-day ${r?'has-score':''}" data-act="mood-edit" data-d="${day}" aria-label="${shortDate(day)} ${r?r.score+'점':'기록 없음'}"><span>${Number(day.slice(8))}</span><strong>${r?r.score:'–'}</strong><i aria-hidden="true" style="--level:${r?r.score:0}"></i></button>`;}).join('')}</div><p class="hint">– 기록 없음. 날짜를 눌러 수정하거나 기록해요. 미기록은 평균에서 제외해요.</p>`:'<p class="hint">아직 이 기간의 기록이 없어요.</p>'}

    </section>
    ${records.length?`<section class="card"><div class="card-head"><h2>기분과 이유</h2></div>${[...records].reverse().map(day=>{const r=state.operations.mood[day];return `<button class="mood-history" data-act="mood-edit" data-d="${day}"><span class="muted small">${shortDate(day)}</span><b>${'★'.repeat(r.score)}${'☆'.repeat(5-r.score)} <span class="muted small">${MOOD_LABELS[r.score-1]}</span></b>${r.note?`<span class="mood-note">${esc(r.note)}</span>`:''}</button>`;}).join('')}</section>`:''}</div>`;
  }
  /* ---------- 내 일상의 통계: 이미 기록한 내용만 기기에서 집계 ---------- */
  let statsPeriod='week', statsAnchor=null, statsLikesOpen=false;
  function statsBounds(){
    const t=today(), a=statsAnchor&&statsAnchor<=t?statsAnchor:t;
    const start=statsPeriod==='week'?weekStart(a):monthKey(a)+'-01';
    const d=parseYmd(start);
    const end=statsPeriod==='week'?addDays(start,6):ymd(new Date(d.getFullYear(),d.getMonth()+1,0));
    return {start,end,through:end<t?end:t};
  }
  function shiftStats(n){
    const {start}=statsBounds(),d=parseYmd(start);
    const next=statsPeriod==='week'?addDays(start,n*7):ymd(new Date(d.getFullYear(),d.getMonth()+n,1));
    if(next>today())return;
    statsAnchor=next;render();
  }
  function statsGroup(items,key){
    const counts=new Map();
    for(const item of items){const k=key(item);counts.set(k,(counts.get(k)||0)+1);}
    return [...counts].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0],'ko'));
  }
  const statsDuration=m=>m>=60?`${Math.floor(m/60)}시간${m%60?' '+m%60+'분':''}`:`${m}분`;
  function statsBarchart(days,moods){
    if(!moods.length)return '<p class="muted small stats-empty">아직 기분 기록이 없어요.</p>';
    return `<div class="stats-spark" role="img" aria-label="기록한 날짜별 기분: ${esc(moods.map(([d,r])=>shortDate(d)+' '+r.score+'점').join(', '))}">
      ${days.map(day=>{const r=state.operations.mood[day];return `<div class="stats-spark-col" title="${esc(shortDate(day)+' '+(r?r.score+'점':'미기록'))}">${r?`<i style="--score:${r.score}"><b>${r.score}</b></i>`:'<i class="blank"></i>'}</div>`;}).join('')}
    </div><div class="stats-axis"><span>${shortDate(days[0])}</span><span>${shortDate(days[days.length-1])}</span></div>`;
  }
  function renderStats(){
    const {start,end,through}=statsBounds(),t=today(),days=[];
    for(let d=start;d<=through;d=addDays(d,1))days.push(d);
    const inPeriod=d=>validJourneyDate(d)&&d>=start&&d<=through;
    const moods=days.filter(d=>state.operations.mood[d]).map(d=>[d,state.operations.mood[d]]);
    const avg=moods.length?(moods.reduce((n,[,r])=>n+r.score,0)/moods.length).toFixed(1):'—';
    const recoveryDays=days.filter(d=>Array.isArray(state.operations.recovery[d])&&HEALTH_ITEMS.some(([k])=>state.operations.recovery[d].includes(k)));
    const recover=HEALTH_ITEMS.map(([key,label])=>[key,label,recoveryDays.filter(d=>state.operations.recovery[d].includes(key)).length]);
    const likes=journeyList().filter(r=>inPeriod(r.date));
    const likeTime=likes.filter(r=>Number.isInteger(r.minutes)&&r.minutes>0);
    const likeMinutes=likeTime.reduce((n,r)=>n+r.minutes,0);
    const activities=statsGroup(likes,r=>r.action.trim()).slice(0,3);
    const finished=state.tasks.filter(x=>x.done&&inPeriod(x.doneDate));
    const focusDays=days.filter(d=>focusIds(d).some(Boolean));
    const projects=statsGroup(finished,x=>catOf(x.cat)?.label||'기타');
    const spending=moneyWarning?[]:money.entries.filter(e=>inPeriod(e.date)&&EXPENSE_TYPES.has(e.type));
    const total=spending.reduce((n,x)=>n+x.amount,0);
    const spendRows=MONEY_TYPES.filter(([k])=>EXPENSE_TYPES.has(k)).map(([k,l])=>[k,l,spending.filter(x=>x.type===k).reduce((n,x)=>n+x.amount,0)]);
    const label=statsPeriod==='week'?`${start.slice(0,4)}년 ${shortDate(start)} ~ ${end.slice(0,4)!==start.slice(0,4)?end.slice(0,4)+'년 ':''}${shortDate(end)}`:`${start.slice(0,4)}년 ${Number(start.slice(5,7))}월`;
    if(localLoadError)return '<section class="card"><h2>📊 일상 통계</h2><p class="hint">기존 기록을 복구하면 통계를 확인할 수 있어요.</p></section>';
    return `<div class="stack life-stats" id="life-stats">
      <section class="card stats-header"><div class="card-head"><h2>📊 일상 통계</h2><button class="btn sm ghost" data-act="go" data-to="today">오늘로</button></div>
        <p class="muted small">일이 아닌 삶의 흐름을 돌아봐요. 이미 남긴 기록만 보여줘요.</p>
        <div class="mood-period" role="group" aria-label="일상 통계 기간">${[['week','주간'],['month','월간']].map(([k,l])=>`<button class="btn sm" data-act="stats-period" data-period="${k}" aria-pressed="${statsPeriod===k}">${l}</button>`).join('')}</div>
        <div class="row between mood-nav"><button class="btn sm ghost" data-act="stats-shift" data-n="-1" aria-label="이전 기간">‹</button><strong>${label}</strong><button class="btn sm ghost" data-act="stats-shift" data-n="1" aria-label="다음 기간" ${end>=t?'disabled':''}>›</button></div>
        <p class="hint">선택 기간 중 오늘까지 ${days.length}일 · 미기록은 실패나 실제 0으로 보지 않아요.</p>
      </section>
      <section class="card stats-card stats-mood"><div class="card-head"><h2>⭐ 마음의 흐름</h2><button class="btn sm ghost" data-act="stats-mood">기분·메모 보기 ›</button></div>
        <div class="stats-highlight"><strong data-stat="mood-average">${avg}<small> / 5</small></strong><span data-stat="mood-days">${moods.length}일 기록</span></div>
        ${statsBarchart(days,moods)}
        ${moods.length?'<p class="hint">기록한 날의 평균 · 빈 칸은 미기록</p>':''}
      </section>
      <section class="card stats-card stats-recovery"><div class="card-head"><h2>🌿 건강과 회복</h2><span class="muted small">${recoveryDays.length}일 기록</span></div>
        ${recover.map(([k,l,n])=>`<div class="stats-health-row"><span>${l}</span><div class="stats-track" aria-hidden="true"><i style="width:${days.length?100*n/days.length:0}%"></i></div><b data-stat="recovery-${k}">${n}일</b></div>`).join('')}
        <p class="hint">회복 시간을 확보했다고 체크한 날만 표시해요. 실제 수면 시간이나 운동량은 추정하지 않아요.</p>
      </section>
      <section class="card stats-card stats-likes"><div class="card-head"><h2>🌱 I Like · 나만의 시간</h2><button class="btn sm ghost" data-act="stats-likes" aria-expanded="${statsLikesOpen}" aria-controls="stats-like-history">${statsLikesOpen?'접기':'기록 보기 ›'}</button></div>
        <div class="grid2"><div class="stat"><b data-stat="like-count">${likes.length}번</b><span>기록한 순간</span></div><div class="stat"><b data-stat="like-time">${likeTime.length?statsDuration(likeMinutes):'—'}</b><span>시간을 적은 ${likeTime.length}건</span></div></div>
        ${activities.length?`<div class="stats-list">${activities.map(([action,n])=>`<div><span>${journeyIcon(action)} ${esc(action)}</span><b>${n}번</b></div>`).join('')}</div>`:'<p class="muted small stats-empty">아직 기록한 순간이 없어요. 기록하지 않은 나만의 시간도 소중해요.</p>'}
        ${statsLikesOpen?`<div id="stats-like-history" class="stats-like-history"><h3>선택 기간의 기록</h3>${likes.length?journeyTimeline(likes):'<p class="muted small">이 기간에는 기록이 없어요.</p>'}</div>`:''}
      </section>
      <section class="card stats-card stats-work"><div class="card-head"><h2>🧭 내 일의 흐름</h2><button class="btn sm ghost" data-act="stats-review">주간 리뷰 ›</button></div>
        <div class="grid2"><div class="stat"><b data-stat="work-done">${finished.length}개</b><span>끝낸 할 일</span></div><div class="stat"><b data-stat="focus-days">${focusDays.length}일</b><span>집중을 선택한 날</span></div></div>
        ${projects.length?`<div class="stats-list">${projects.map(([project,n])=>`<div><span>${esc(project)}</span><b>${n}개</b></div>`).join('')}</div>`:'<p class="muted small stats-empty">이 기간에 완료로 표시한 할 일이 없어요.</p>'}
        <p class="hint">일한 시간이나 성과의 가치를 나타내는 지표는 아니에요.</p>
      </section>
      <section class="card stats-card stats-money"><div class="card-head"><h2>💰 지출 흐름</h2><button class="btn sm ghost" data-act="stats-money">돈 관리 ›</button></div>
        ${moneyWarning?'<p class="hint">돈 기록을 읽지 못했어요. 돈 관리에서 복구를 확인해 주세요.</p>':spending.length?`<div class="stats-highlight"><strong data-stat="spend-total">${won(total)}</strong><span>${spending.length}건 기록</span></div><div class="stats-list">${spendRows.map(([k,l,value])=>`<div><span>${l}</span><b data-stat="spend-${k}">${won(value)}</b></div>`).join('')}</div>`:'<p class="muted small stats-empty" data-stat="spend-empty">기록된 지출이 없어요.</p>'}
        <p class="hint">고정비·생활비·기타·이자만 집계해요. 상환 원금·저축·투자·수입은 제외하고 이 기기 기록만 보여줘요.</p>
      </section>
      <p class="hint">통계는 새로운 기록이나 점수표를 만들지 않고 이 기기의 기존 기록에서 계산해요.</p>
    </div>`;
  }
  /* ---------- 나를 알아가는 여정: 의무나 완료 점수 없이 남기는 실제 경험 ---------- */
  const journeyList = () => state.operations.journey.slice().reverse().sort((a,b)=>b.date.localeCompare(a.date));
  const journeyFind = id => state.operations.journey.find(r=>r.id===id);
  const journeyRow = r => `<button type="button" class="journey-row" data-act="journey-edit" data-id="${esc(r.id)}"><span class="journey-date">${r.date.slice(0,4)}년 ${esc(shortDate(r.date))}${r.minutes?' · '+r.minutes+'분':''}</span><strong>${esc(r.action)}</strong>${r.feeling?`<span class="journey-feeling">${esc(r.feeling)}</span>`:''}<span class="muted small">기록 열기 ›</span></button>`;
  const journeyIcon = action => {
    if (/헬스|운동|요가|필라테스|스트레칭/.test(action)) return '🏋️';
    if (/산책|걷기/.test(action)) return '🌿';
    if (/독서|책 읽/.test(action)) return '📖';
    if (/음악/.test(action)) return '🎵';
    if (/커피|카페|차 마시/.test(action)) return '☕';
    if (/음식|맛집/.test(action)) return '🍴';
    return '♡';
  };
  function journeyTimeline(records) {
    const groups = new Map();
    for (const r of records) {
      if (!groups.has(r.date)) groups.set(r.date, []);
      groups.get(r.date).push(r);
    }
    return `<div class="journey-timeline">${[...groups].map(([date,items])=>{
      const d=parseYmd(date), year=d.getFullYear()===parseYmd(today()).getFullYear()?'':d.getFullYear()+'년 ';
      return `<div class="journey-group"><time class="journey-day-label" datetime="${esc(date)}">${year}${d.getMonth()+1}월 ${d.getDate()}일 ${DAYS[d.getDay()]}요일</time>
        ${items.map(r=>`<button type="button" class="journey-row journey-memory" data-act="journey-edit" data-id="${esc(r.id)}" aria-label="${esc(r.action)} 기록 열기"><span class="journey-memory-head"><strong><span aria-hidden="true">${journeyIcon(r.action)}</span> ${esc(r.action)}</strong>${r.minutes?`<span class="journey-duration">${r.minutes}분</span>`:''}<span class="journey-chevron" aria-hidden="true">›</span></span>${r.feeling?`<span class="journey-feeling">${esc(r.feeling)}</span>`:''}</button>`).join('')}
      </div>`;
    }).join('')}</div>`;
  }
  function journeyCard() {
    const t=today();
    const upcoming=eventsInRange(t,t).filter(e=>e.personal===true).sort((a,b)=>a.start.localeCompare(b.start)||evSort(a,b));
    const records=journeyList().filter(r=>r.date===t);
    return `<section class="card journey-card" id="journey"><div class="card-head"><h2>🌱 I Like</h2><details class="journey-info"><summary aria-label="기록 저장 및 백업 안내" title="기록 저장 및 백업 안내">ⓘ</summary><p class="journey-info-panel">기록은 기존 기기 기록과 백업에 포함돼요. 비서 동기화를 켠 경우 비공개 저장소에도 포함되니 민감한 내용은 생략해도 돼요.</p></details></div>
      <p class="hint">성과나 돈과 상관없이, 오직 나를 위한 시간. 하고 싶은 게 없으면 쉬어도 괜찮아요.</p>
      ${upcoming.length?upcoming.slice(0,3).map(e=>`<p class="journey-upcoming">♡ ${esc(shortDate(e.start))}${e.time?' '+esc(e.time):''} · ${esc(e.title)}</p>`).join(''):'<p class="muted small">오늘 나만의 일정이 없어요. 마음이 끌릴 때 추가해도 돼요.</p>'}
      <div class="row journey-actions"><button class="btn sm" data-act="journey-plan" data-d="${t}">♡ 나만의 시간 잡기</button><button class="btn sm primary" data-act="journey-add" data-d="${t}">+ 경험 기록</button></div>
      <div class="journey-moments-head"><h3>오늘의 순간</h3><button type="button" class="journey-history-toggle" data-act="journey-open-stats">이전 기록 ›</button></div>
      ${records.length?`<div id="journey-moments-list">${journeyTimeline(records)}</div>`:'<p class="hint">산책, 책, 새로운 음식, 아무것도 하지 않은 시간도 천천히 쌓아가요.</p>'}

    </section>`;
  }
  const JOURNEY_QUICK = ['산책','독서','음악 듣기','맛있는 음식','새로운 경험','아무것도 하지 않기'];
  function openJourney(id,d,showFull=false) {
    const r=id?journeyFind(id):{date:d||today(),action:'',minutes:null,feeling:''};
    if(!r||localLoadError)return;
    const dlg=$('#dlg');
    const recent=[...new Set(journeyList().map(x=>x.action))].filter(x=>x.length<=28&&!JOURNEY_QUICK.includes(x)).slice(0,3);
    const quick=[...recent,...JOURNEY_QUICK];
    dlg.innerHTML=`<form class="dlg journey-dlg" data-form="journey" data-id="${esc(id||'')}">
      <h2>🌱 I Like${id?' · 기록 수정':''}</h2>
      <p class="muted small" data-journey-date>${esc(shortDate(r.date))}${r.date===today()?' · 오늘':''}</p>
      ${id?'':`<p class="hint">한 번 누르면 바로 저장돼요.</p>
      <div class="journey-quick">${quick.map(action=>`<button type="button" class="btn sm" data-act="journey-quick" data-value="${esc(action)}">${esc(action)}</button>`).join('')}</div>`}
      <label class="field"><span>${id?'나를 위해 한 것':'또는 직접 한 줄'}</span><input name="action" value="${esc(r.action)}" maxlength="160" placeholder="예: 햇볕 쬐기" required autocomplete="off"></label>
      <details class="journey-extra" ${showFull?'open':''}><summary>날짜·시간·느낌 (선택)</summary>
        <label class="field"><span>날짜</span><input name="date" type="date" value="${esc(r.date)}" max="${today()}" required></label>
        <label class="field"><span>내가 보낸 시간 (분)</span><input name="minutes" type="number" inputmode="numeric" min="1" max="1440" step="1" value="${r.minutes??''}" placeholder="모르면 비워도 돼요"></label>
        <label class="field"><span>어떤 느낌이었어?</span><textarea name="feeling" maxlength="500" placeholder="한 줄이면 충분해요.">${esc(r.feeling)}</textarea></label>
        <p class="hint">기존 비공개 백업에 함께 저장돼요.</p>
      </details>
      <div class="row end">${id?`<button type="button" class="btn ghost danger" data-act="journey-delete" data-id="${esc(id)}" style="margin-right:auto">삭제</button>`:''}<button type="button" class="btn ghost" data-close>취소</button><button type="submit" class="btn primary">저장</button></div>
    </form>`;
    openDlg(dlg);
  }
  function assistantWorkCard(d,p,locked) {
    const w=p?.work, review=w?workReview(d,w.revision):null;
    const cancelled=d.control?.status==='cancel_requested', executing=hasExecutionRequest(d,w);
    const label=w?.status==='cancelled'?'중단 확인':cancelled?'중단 요청 · 비서 확인 대기':w?.status==='blocked'?(d.control?.status==='retry_requested'&&d.control.revision===w.revision?'재시도 요청 · 비서 확인 대기':'작업 보류 · 확인 필요'):executing?'다음 준비 요청 · 비서 확인 대기':w?.status==='completed'?(w.phase==='execution'?'실행 결과 완료':'검토 완료'):w?.status==='in_progress'?'비서 작업 중':w?.status==='review_ready'?(review?REVIEW_LABELS[review.status]:'검토 대기'):'수락 · 비서 확인 대기';
    const canReview=!cancelled&&w?.status==='review_ready'&&(!review||review.status==='deferred');
    const attrs=`data-id="${esc(d.id)}" data-revision="${esc(w?.revision||'')}" ${locked?'disabled':''}`;
    const recommendation=w?.recommendation?WORK_RECOMMEND[w.recommendation]:'';
    const source=safeLink(w?.sourceUrl||p?.sourceUrl||d.sourceUrl);
    return `<article class="ops-proposal ops-work" data-work-id="${esc(d.id)}">
      <div class="row between"><span class="tag">${esc(opsSystem(d.system)?.[2]||'비서 업무')}</span><span class="ops-work-status ${w?.status==='review_ready'&&!review?'review-needed':''}">${esc(label)}</span></div>
      <strong>${esc(d.title)}</strong>
      ${w?.summary?`<p class="ops-work-summary">${esc(w.summary)}</p>`:''}
      ${recommendation?`<p class="ops-work-recommend"><b>비서 추천: ${esc(recommendation)}</b> · ${esc(w.recommendationReason)}</p>`:''}
      ${w?.resultUrl?`<p><a href="${esc(w.resultUrl)}" target="_blank" rel="noopener noreferrer">결과물 열기 ↗</a></p>`:''}
      ${w&&(w.evidence||w.uncertainties||source||w.status==='review_ready')?`<details class="ops-work-detail"><summary>근거·남은 불확실성</summary>
        <p><b>확인한 근거</b><br>${esc(w.evidence||'아직 기록된 근거가 없어요.')}</p>
        <p><b>남은 불확실성</b><br>${esc(w.uncertainties||'별도 확인 사항이 기록되지 않았어요.')}</p>
        ${source?`<a href="${esc(source)}" target="_blank" rel="noopener noreferrer">근거 자료 열기 ↗</a>`:''}</details>`:''}
      ${w?.nextAction?`<p class="hint">다음 준비: ${esc(w.nextAction)}</p>`:''}
      ${w?.outcome?`<p class="hint"><b>실제 확인 결과:</b> ${esc(w.outcome)}</p>`:''}
      ${Array.isArray(d.outcomes)&&d.outcomes.find(x=>x.revision===w?.revision)?`<p class="hint">내 기록: ${esc(d.outcomes.find(x=>x.revision===w?.revision).note)}</p>`:''}
      ${review?.note&&review.status==='revision_requested'?`<p class="hint">수정 요청: ${esc(review.note)}</p>`:''}
      ${canReview?`<div class="ops-actions ops-review-actions">
        <button class="btn sm primary" data-act="work-approve" ${attrs}>결과 승인</button>
        <button class="btn sm" data-act="work-revise" ${attrs}>수정 요청</button>
        ${review?.status==='deferred'?'':`<button class="btn sm ghost" data-act="work-defer" ${attrs}>보류</button>`}
      </div><p class="hint">결과 검토만 기록해요. 공개·결제·신청 등 외부 실행은 별도로 확인해요.</p>`:''}
      ${canRequestExecution(d,w)?`<button class="btn sm primary" data-act="work-execute" ${attrs}>다음 준비 맡기기</button>`:''}
      ${w?.status==='completed'&&w.phase==='execution'?`<button class="btn sm ghost" data-act="work-outcome" ${attrs}>실제 성과 기록 (선택)</button>`:''}
      ${!cancelled&&w?.status==='blocked'&&!(d.control?.status==='retry_requested'&&d.control.revision===w.revision)?`<button class="btn sm ghost" data-act="work-retry" ${attrs}>재시도 요청</button>`:''}
      ${!cancelled&&(!['completed','cancelled'].includes(w?.status)||executing)?`<button class="btn sm ghost ops-work-stop" data-act="work-stop" ${attrs}>업무 중단</button>`:''}
    </article>`;
  }
  function assistantInboxCard() {
    const t=today();
    const proposals = inbox.repo === sync.repo && syncReady() ? inbox.items : [];
    let pending=proposals.filter(x=>!(x.expires&&x.expires<t)&&!inboxDecision(x.id));
    let deferred=proposals.filter(x=>!(x.expires&&x.expires<t)&&inboxDecision(x.id)?.status==='deferred');
    const accepted=state.operations.decisions.filter(x=>x.status==='accepted').map(d=>({d,p:proposals.find(p=>p.id===d.id)})).filter(({d,p})=>d.owner==='assistant'||p?.work).reverse();
    const reviewWaiting=accepted.filter(({d,p})=>d.control?.status!=='cancel_requested'&&p?.work?.status==='review_ready'&&!workReview(d,p.work.revision));
    const actionable=({d,p})=>canRequestExecution(d,p?.work)||hasExecutionRequest(d,p?.work);
    const finished=accepted.filter(x=>['completed','cancelled'].includes(x.p?.work?.status)&&!actionable(x));
    const waiting=accepted.filter(({d,p})=>d.control?.status!=='cancel_requested'&&p?.work?.status==='review_ready'&&workReview(d,p.work.revision)?.status==='deferred');
    const inFlight=accepted.filter(x=>!finished.includes(x)&&!waiting.includes(x)&&!reviewWaiting.includes(x));
    const locked=localLoadError||inbox.loading||inbox.status!=='확인 완료';
    const cards=rows=>rows.map(({d,p})=>assistantWorkCard(d,p,locked)).join('');
    const item=p=>`<article class="ops-proposal"><div class="row between"><span class="tag">${esc(opsSystem(p.system)[2])} · ${p.owner==='assistant'?'비서에게 맡기기':'내가 실행'}</span>${p.due?`<span class="muted small">제안 마감 ${esc(shortDate(p.due))}</span>`:''}</div><strong>${esc(p.title)}</strong>${p.reason?`<p>${esc(p.reason)}</p>`:''}${p.success?`<p class="hint">완료 기준: ${esc(p.success)}</p>`:''}${p.sourceUrl?`<a href="${esc(p.sourceUrl)}" target="_blank" rel="noopener noreferrer">근거 자료 열기 ↗</a>`:''}<div class="row ops-actions"><button class="btn sm primary" data-act="inbox-accept" data-id="${esc(p.id)}" ${locked?'disabled':''}>수락</button><button class="btn sm" data-act="inbox-defer" data-id="${esc(p.id)}" ${locked?'disabled':''}>보류</button><button class="btn sm ghost" data-act="inbox-reject" data-id="${esc(p.id)}" ${locked?'disabled':''}>거절</button></div></article>`;
    return `<section class="card ops-card" id="assistant-inbox"><div class="card-head"><h2>🤖 비서 제안함</h2><button class="btn sm ghost" data-act="inbox-refresh" ${inbox.loading?'disabled':''}>${inbox.loading?'확인 중…':'새로고침'}</button></div>
      <p class="hint">${esc(inbox.status)}${inbox.updated?' · '+esc(inbox.updated.slice(0,10)):''}</p>
      ${!syncReady()?'<button class="btn sm" data-act="go-assistant">비서 연결 설정</button>':''}
      ${state.operations.decisions.length?`<div class="ops-delivery row between"><span class="hint" id="ops-delivery-status" role="status">${esc(decisionDelivery())}</span><button id="ops-delivery-send" class="btn sm ghost" data-act="ops-delivery-send" ${syncBusy||sync.conflict||localLoadError||!syncReady()?'disabled':''} ${sync.lastOk&&sync.lastHash===syncHash(JSON.stringify(state))&&!sync.lastErr?'hidden':''}>지금 전달</button></div>`:''}
      ${locked&&proposals.length?'<p class="hint">이전 제안은 확인만 할 수 있어요. 최신 제안을 새로고침해 주세요.</p>':''}
      ${reviewWaiting.length?`<h3 class="ops-work-heading">검토 대기 ${reviewWaiting.length}개</h3>${cards(reviewWaiting.slice(0,1))}${reviewWaiting.length>1?`<details class="ops-details"><summary>다른 검토 ${reviewWaiting.length-1}개</summary>${cards(reviewWaiting.slice(1))}</details>`:''}`:''}
      ${pending.length?item(pending[0]):'<p class="muted small">새 제안 없음</p>'}${pending.length>1?`<details class="ops-details"><summary>다른 제안 ${pending.length-1}개</summary>${pending.slice(1).map(item).join('')}</details>`:''}
      ${deferred.length?`<details class="ops-details"><summary>보류한 제안 ${deferred.length}개</summary>${deferred.map(item).join('')}</details>`:''}
      ${inFlight.length?`<h3 class="ops-work-heading">비서 업무 ${inFlight.length}개</h3>${cards(inFlight.slice(0,1))}${inFlight.length>1?`<details class="ops-details"><summary>다른 업무 ${inFlight.length-1}개</summary>${cards(inFlight.slice(1))}</details>`:''}`:''}
      ${waiting.length?`<details class="ops-details"><summary>검토 보류 ${waiting.length}개</summary>${cards(waiting)}</details>`:''}
      ${finished.length?`<details class="ops-details"><summary>완료한 비서 업무 ${finished.length}개</summary>${cards(finished)}</details>`:''}
      <p class="hint">내가 실행하는 제안만 할 일에 반영돼요. 비서 업무는 수락 후 결과를 확인하고 결정해요. 결정은 이 기기에 저장되며 연결된 자동 백업으로 전달돼요.</p>
    </section>`;
  }
  function renderToday() {
    const t = today();
    const now = new Date();
    const v = state.vision;
    if (!catList().some((c) => c.id === newCat)) newCat = catList()[0].id;
    const goals = v.goals.filter((g) => !g.done);
    const weekItems = v.week.items.filter(Boolean);

    const steps = [
      { ok: state.experiments.length > 0, text: '첫 실험 하나 시작하기', to: 'grow' },
      { ok: v.goals.length > 0, text: '1년 목표 하나 적기', to: 'vision' },
    ];
    const showOnboard = !state.onboardDismissed && steps.some((s) => !s.ok);

    return `<div class="stack">
      ${operationsTodayCard()}
      ${moodCard()}
      ${journeyCard()}
      ${showOnboard ? `<section class="card accent">
        <div class="card-head"><h2>👋 처음 시작하기</h2><button class="icon-btn" data-act="dismiss-onboard" aria-label="닫기">✕</button></div>
        <p class="muted">두 가지만 하면 준비 끝이에요. 5분이면 돼요.</p>
        <ol class="steps">${steps.map((s, i) => `<li class="${s.ok ? 'ok' : ''}"><span class="dot">${s.ok ? '✓' : i + 1}</span><span class="grow">${s.text}</span>${s.ok ? '' : `<button class="btn sm" data-act="go" data-to="${s.to}">하기</button>`}</li>`).join('')}</ol>
      </section>` : ''}

      ${isStandalone() && isEmptyState() ? `<section class="card accent"><h2>사파리에서 쓰던 기록이 안 보이나요?</h2>
        <p class="muted" style="margin-top:4px">아이폰은 홈 화면 앱과 사파리가 기록을 따로 저장해요. 지워진 게 아니에요. 사파리에서 <b>설정 → 📋 기록 복사하기</b>를 누른 뒤, 여기서 붙여넣으면 옮겨져요.</p>
        <button class="btn primary sm" style="margin-top:8px" data-act="go-transfer">옮기는 방법 보기</button></section>` : ''}
      ${checkMonth() && !checkinFor(checkMonth()) && allPeaks().length ? `<section class="card accent"><div class="row between"><div><h2>📈 ${Number(checkMonth().slice(5))}월 점검할 때예요</h2><p class="muted">한 달 동안 산을 얼마나 올랐는지 1분만.</p></div><button class="btn primary sm" data-act="go-checkin">점검하기</button></div></section>` : ''}
      ${now.getDay() === 0 ? `<section class="card accent"><div class="row between"><div><h2>📝 오늘은 주간 리뷰 날</h2><p class="muted">5분만 써도 다음 주가 달라져요.</p></div><button class="btn primary sm" data-act="go" data-to="review">리뷰하기</button></div></section>` : ''}

      ${assistantInboxCard()}
      <details class="card ops-details" data-keep="legacy" ${legacyOpen?'open':''}><summary>상세 관리 · 비전, 규칙, 연재, 실험</summary>
      ${(goals.length || weekItems.length || climbingAll().length || v.month.text) ? `<section class="card compass">
        <div class="card-head"><h2>🧭 나침반</h2><button class="btn sm ghost" data-act="go" data-to="vision">비전 보기</button></div>
        ${goals.length ? `<p class="muted small">1년 목표</p><ul>${goals.map((g) => `<li class="compass-goal">${esc(g.text)}</li>`).join('')}</ul>` : ''}
        ${climbingAll().length ? `<p class="muted small" style="margin-top:8px">⛰️ 지금 오르는 산</p><ul>${climbingAll().map(({ pk, label }) => `<li class="compass-goal"><span class="tag" style="margin:0 6px 0 0">${label}</span>${esc(pk.text)}${curStep(pk) ? ` <span class="muted small">→ ${esc(curStep(pk).text)}</span>` : ''}</li>`).join('')}</ul>` : ''}
        ${v.month.text ? `<p class="muted small" style="margin-top:8px">📅 ${Number(t.slice(5, 7))}월 목표</p><ul><li class="compass-goal" style="white-space:pre-wrap">${esc(v.month.text)}</li></ul>` : ''}
        ${weekItems.length ? `<p class="muted small" style="margin-top:8px">이번 주 핵심</p><ul>${weekItems.map((w) => `<li>${esc(w)}</li>`).join('')}</ul>` : ''}
      </section>` : ''}

      ${rulesCard()}

      ${serialCard()}

      ${expTodayCard()}
      ${parkedCard()}
      </details>
    </div>`;
  }

  /* ---------- 📅 오늘의 규칙 ---------- */
  const rulesOf = (d) => state.rules[d] || [];
  // 규칙을 지켰는지: 직접 체크했거나, 연재 보드에서 그날 그 일을 했으면 자동으로 지킨 것
  function ruleDone(r, date) {
    if ((state.ruleLog[date] || []).includes(r.id)) return true;
    if (r.kind === 'reserve') return state.serials.some((w) => w.eps.some((e) => e.res === date));
    if (r.kind === 'out') return state.serials.some((w) => (!r.work || w.id === r.work) && w.eps.some((e) => e.out === date));
    return false;
  }
  const weekDays = (ws = weekStart()) => Array.from({ length: 7 }, (_, i) => addDays(ws, i));
  const dayScore = (date) => { const l = rulesOf(parseYmd(date).getDay()); return { done: l.filter((r) => ruleDone(r, date)).length, total: l.length }; };

  let ruleDay = null; // 규칙 카드에서 보고 있는 날 (null = 오늘)
  function rulesCard() {
    const today_ = today();
    if (ruleDay && (ruleDay > today_ || ruleDay < weekStart())) ruleDay = null;
    const t = ruleDay || today_;
    const isToday = t === today_;
    const dow = parseYmd(t).getDay();
    const list = rulesOf(dow);
    const sc = dayScore(t);
    const weekday = dow >= 1 && dow <= 5;
    const ws = weekStart();
    return `<section class="card rules ${isToday ? '' : 'past-day'}">
      <div class="card-head"><h2>📅 ${isToday ? `오늘의 규칙 · ${DAYS[dow]}요일` : `${shortDate(t)} 규칙`}</h2>${list.length ? `<span class="muted">${sc.done}/${sc.total}</span>` : ''}</div>
      ${isToday ? '' : `<div class="past-note">지난 날 기록을 보고 있어요. 체크를 고칠 수도 있어요. <button class="btn sm" data-act="rule-day" data-d="">오늘로 ↩︎</button></div>`}
      ${list.map((r) => { const d = ruleDone(r, t); const auto = d && !(state.ruleLog[t] || []).includes(r.id); return `<div class="task ${d ? 'done' : ''}">
        <input type="checkbox" data-act="rule-tick" data-id="${r.id}" data-d="${t}" ${d ? 'checked' : ''} ${auto ? 'disabled' : ''} aria-label="지켰어요">
        <span class="t">${esc(r.text)}${auto ? '<span class="tag">연재 보드에서 자동</span>' : ''}</span>
      </div>`; }).join('')}
      ${!list.length ? `<p class="muted small">${isToday ? '오늘은' : '이날은'} 정해 둔 규칙이 없어요.</p>` : ''}
      ${dow === 0 && isToday ? '<p class="hint">🛋️ 일요일은 회복 시간을 먼저 확보해요.</p>' : ''}
      <div class="rule-week">${weekDays(ws).map((d) => { const k = dayScore(d); const full = k.total && k.done === k.total; return `<button type="button" class="${d === today_ ? 'today' : ''} ${d === t ? 'sel' : ''} ${full ? 'full' : k.done ? 'part' : ''} ${d > today_ ? 'future' : ''}" data-act="rule-day" data-d="${d}" ${d > today_ ? 'disabled' : ''} aria-label="${shortDate(d)} 규칙 보기"><b>${DAYS[parseYmd(d).getDay()]}</b><i>${d > today_ ? '' : full ? '✓' : k.total ? `${k.done}/${k.total}` : '-'}</i></button>`; }).join('')}</div>
      <p class="hint" style="margin-top:6px">요일을 누르면 그날 지켰는지 볼 수 있어요.</p>
      <button class="btn sm ghost" style="margin-top:8px" data-act="go-rules">✎ 요일별 규칙 고치기</button>
    </section>`;
  }

  /* ---------- 📚 연재 보드 ---------- */
  const findWork = (id) => state.serials.find((w) => w.id === id);
  const epsBy = (w, st) => w.eps.filter((e) => e.st === st).sort((a, b) => a.n - b.n);

  function serialCard() {
    if (!state.serials.length) return '';
    const dow = new Date().getDay();
    return `<section class="card serial">
      <div class="card-head"><h2>📚 연재</h2></div>
      <p class="muted small" style="margin:-4px 0 6px">일요일 출력 → 평일 검수 → 다음 일요일 예약</p>
      <div class="sr-legend"><span><i class="ep-sw out"></i>출력 완료 · 누르면 검수 완료</span><span><i class="ep-sw checked"></i>검수 완료</span></div>
      ${state.serials.map((w) => {
        const out = epsBy(w, 'out'), chk = epsBy(w, 'checked'), res = epsBy(w, 'reserved');
        const lastRes = res.length ? res[res.length - 1].n : null;
        const from = w.next, to = w.next + w.batch - 1;
        return `<div class="sr-work">
          <div class="row between"><b>${esc(w.name)}</b><span class="muted small">검수 대기 <b>${out.length}</b> · 검수 완료 <b>${chk.length}</b></span></div>
          ${out.length || chk.length ? `<div class="sr-eps">${[...out, ...chk].sort((a, b) => a.n - b.n).map((e) => `<button class="ep ${e.st}" data-act="ep-tick" data-w="${w.id}" data-n="${e.n}" aria-label="${e.n}화 ${e.st === 'out' ? '검수 완료로' : '검수 대기로 되돌리기'}">${e.st === 'checked' ? '✓ ' : ''}${e.n}화</button>`).join('')}</div>` : '<p class="muted small" style="margin-top:6px">검수할 화가 없어요.</p>'}
          <div class="sr-actions">
            <button class="btn sm ${dow === 0 ? 'primary' : ''}" data-act="sr-out" data-w="${w.id}">📤 ${from}~${to}화 출력</button>
            <button class="btn sm ${dow === 0 && chk.length ? 'good' : ''}" data-act="sr-reserve" data-w="${w.id}" ${chk.length ? '' : 'disabled'}>📅 검수분 예약${chk.length ? ` (${chk.length}화)` : ''}</button>
          </div>
          ${lastRes ? `<p class="hint">예약 완료: ${lastRes}화까지 · 누적 ${res.length}화</p>` : ''}
        </div>`;
      }).join('')}
    </section>`;
  }

  /* ---------- 🅿️ 보류함 ---------- */
  let parkEditing = false;
  let parkOpen = false; // 보류함을 펼쳐 둔 상태 (다시 그려도 유지)
  document.addEventListener('toggle', (e) => { if (e.target.dataset?.keep === 'parked') parkOpen = e.target.open; }, true);
  function parkedCard() {
    const list = state.parked;
    return `<section class="card parked" id="parked">
      <details ${parkOpen ? 'open' : ''} data-keep="parked">
        <summary><h2 style="display:inline">🅿️ 보류함</h2> <span class="muted">${list.length ? `${list.length}개` : '비어 있어요'}</span></summary>
        <p class="muted small" style="margin-top:6px">하고 싶지만 지금 틀에는 안 넣는 것들이에요. 버리지 않고 여기 모아 두고, 틀이 여유로워지면 꺼내요.</p>
        ${list.map((x) => `<div class="pk-item">
          ${parkEditing
            ? `<input data-parked="${x.id}" data-field="text" value="${esc(x.text)}" aria-label="보류한 일">
               <input data-parked="${x.id}" data-field="note" value="${esc(x.note || '')}" placeholder="메모 (예: 드라마 끝나면)" aria-label="메모" class="pk-note-in">`
            : `<div class="pk-text"><b>${esc(x.text)}</b>${x.note ? `<span class="muted small">${esc(x.note)}</span>` : ''}<span class="muted small">${shortDate(x.created)} 보류</span></div>`}
          <div class="pk-acts">
            <button class="btn sm ghost" data-act="park-out" data-id="${x.id}">↩︎ 할 일로</button>
            <button class="icon-btn" data-act="park-del" data-id="${x.id}" aria-label="삭제">✕</button>
          </div>
        </div>`).join('')}
        <form class="set-add" data-form="park" style="margin-top:10px"><input name="park" placeholder="보류할 일 (예: 디지털 템플릿 만들기)" autocomplete="off"><button class="btn sm">보류</button></form>
        ${list.length ? `<button class="btn sm ghost" style="margin-top:8px" data-act="park-edit">${parkEditing ? '✓ 고치기 끝' : '✎ 고치기'}</button>` : ''}
      </details>
    </section>`;
  }

  /* ---------- 🧭 올해의 큰 구조 ---------- */
  let structEditing = false;
  function structureCard() {
    const S = state.structure;
    if (!structEditing) {
      return `<section class="card structure">
        <div class="card-head"><h2>🗺️ 올해의 큰 구조</h2><button class="btn sm ghost" data-act="struct-edit">✎ 고치기 · 순서</button></div>
        ${S.title ? `<p class="st-title">${esc(S.title)}</p>` : ''}
        <div class="st-areas">${S.areas.map((a) => `<div class="st-area"><div class="row between"><b>${esc(a.name)}</b><span class="st-cad">${esc(a.cadence)}</span></div>${a.role ? `<span class="muted small">${esc(a.role)}</span>` : ''}</div>`).join('')}</div>
        ${S.dropped.length ? `<details class="st-drop"><summary class="muted small">일정에서 뺀 것 ${S.dropped.length}개</summary>
          <ul>${S.dropped.map((d) => `<li><b>${esc(d.text)}</b>${d.note ? ` → <span class="muted">${esc(d.note)}</span>` : ''}</li>`).join('')}</ul></details>` : ''}
        ${S.principle ? `<p class="st-principle">📌 ${esc(S.principle)}</p>` : ''}
      </section>`;
    }
    const row = (kind, x, i, len, fields) => `<div class="st-edit-row">
      <div class="st-edit-fields">${fields}</div>
      <span class="mv-pair"><button class="mv" data-act="struct-move" data-kind="${kind}" data-id="${x.id}" data-n="-1" ${i === 0 ? 'disabled' : ''} aria-label="위로">▲</button><button class="mv" data-act="struct-move" data-kind="${kind}" data-id="${x.id}" data-n="1" ${i === len - 1 ? 'disabled' : ''} aria-label="아래로">▼</button></span>
      <button class="icon-btn" data-act="struct-del" data-kind="${kind}" data-id="${x.id}" aria-label="삭제">✕</button>
    </div>`;
    return `<section class="card structure editing">
      <div class="card-head"><h2>🗺️ 올해의 큰 구조</h2><button class="btn sm primary" data-act="struct-edit">✓ 고치기 끝</button></div>
      <label class="why"><span>한 줄 요약</span><textarea class="grow-text st-long" rows="1" data-struct="title">${esc(S.title)}</textarea></label>
      <h3 style="margin-top:14px">영역 · 역할 · 운영</h3>
      ${S.areas.map((a, i) => row('areas', a, i, S.areas.length, `
        <div class="row"><input data-struct="areas" data-id="${a.id}" data-field="name" value="${esc(a.name)}" placeholder="영역" style="flex:1;min-width:0"><input data-struct="areas" data-id="${a.id}" data-field="cadence" value="${esc(a.cadence)}" placeholder="운영 (예: 주 2회)" style="flex:1;min-width:0"></div>
        <input data-struct="areas" data-id="${a.id}" data-field="role" value="${esc(a.role)}" placeholder="역할" style="margin-top:4px">`)).join('')}
      <button class="btn sm" data-act="struct-add" data-kind="areas" style="margin-top:8px">+ 영역 더하기</button>
      <h3 style="margin-top:16px">일정에서 뺀 것</h3>
      ${S.dropped.map((d, i) => row('dropped', d, i, S.dropped.length, `
        <input data-struct="dropped" data-id="${d.id}" data-field="text" value="${esc(d.text)}" placeholder="뺀 것 (예: AI 공부)">
        <input data-struct="dropped" data-id="${d.id}" data-field="note" value="${esc(d.note)}" placeholder="대신 어떻게 (예: 일하면서 익히기)" style="margin-top:4px">`)).join('')}
      <button class="btn sm" data-act="struct-add" data-kind="dropped" style="margin-top:8px">+ 뺀 것 더하기</button>
      <label class="why" style="margin-top:14px"><span>지킬 원칙</span><textarea class="grow-text st-long" rows="1" data-struct="principle">${esc(S.principle)}</textarea></label>
      <button class="btn sm ghost" data-act="struct-reset" style="margin-top:12px">처음 내용으로 되돌리기</button>
    </section>`;
  }

  /* ---------- 마감 ---------- */
  let newDue = ''; // 새 할 일에 붙일 마감 (YYYY-MM-DD)
  const daysBetween = (a, b) => Math.round((parseYmd(b) - parseYmd(a)) / 864e5);
  // "치과 예약 10/7까지", "서류 10월 7일까지", "~10/7" → 마감 날짜를 읽고 글에서는 뺌
  function dueFromText(text) {
    const m = text.match(/(?:~\s*)?(\d{1,2})\s*(?:\/|월\s*)(\d{1,2})\s*일?\s*(?:까지)?/);
    if (!m || !(/까지|~/.test(m[0]))) return null;
    const mo = Number(m[1]), da = Number(m[2]);
    if (mo < 1 || mo > 12 || da < 1 || da > 31) return null;
    const t = today();
    let y = Number(t.slice(0, 4));
    let d = `${y}-${pad(mo)}-${pad(da)}`;
    if(!validDate(d))return null;
    if (daysBetween(t, d) < -30) d = `${y + 1}-${pad(mo)}-${pad(da)}`; // 한참 지난 날짜면 내년
    if(!validDate(d))return null;
    const rest = text.replace(m[0], ' ').replace(/\s{2,}/g, ' ').trim();
    return { due: d, text: rest || text };
  }
  // 📅 앱 안 달력 (폰 기본 날짜 선택기는 아이폰에서 저절로 닫히는 문제가 있어 직접 그림)
  let cal = null; // { target: 'new' | 할 일 id, month: 'YYYY-MM', cur: 'YYYY-MM-DD' }
  function setDue(target, v) {
    if (target === 'new') {
      newDue = v;
      const keep = $('#task-input')?.value || '';
      render(); const inp = $('#task-input'); if (inp) inp.value = keep;
      return;
    }
    const x = state.tasks.find((t) => t.id === target);
    if (!x) return;
    x.due = v;
    save(); render();
    toast(v ? `📅 마감 ${shortDate(v)}` : '마감 없음으로 바꿨어요');
  }
  function openCal(target) {
    const cur = target === 'new' ? newDue : (state.tasks.find((t) => t.id === target) || {}).due || '';
    cal = { target, cur, month: (cur || today()).slice(0, 7) };
    drawCal();
    openDlg($('#dlg'));
  }
  function drawCal() {
    const [y, m] = cal.month.split('-').map(Number);
    const startDow = new Date(y, m - 1, 1).getDay();
    const last = new Date(y, m, 0).getDate();
    const t = today();
    const cells = [];
    for (let i = 0; i < startDow; i++) cells.push('<span></span>');
    for (let d = 1; d <= last; d++) {
      const v = `${y}-${pad(m)}-${pad(d)}`;
      const dow = (startDow + d - 1) % 7;
      cells.push(`<button type="button" class="cal-day ${v === t ? 'today' : ''} ${v === cal.cur ? 'sel' : ''} ${v < t ? 'past' : ''} ${dow === 0 ? 'sun' : dow === 6 ? 'sat' : ''}" data-act="cal-pick" data-v="${v}">${d}</button>`);
    }
    $('#dlg').innerHTML = `<div class="dlg cal">
      <h2>📅 마감 날짜</h2>
      <div class="cal-quick">
        <button type="button" class="chip" data-act="cal-pick" data-v="${t}">오늘</button>
        <button type="button" class="chip" data-act="cal-pick" data-v="${addDays(t, 1)}">내일</button>
        <button type="button" class="chip" data-act="cal-pick" data-v="${addDays(t, 7)}">일주일 뒤</button>
        <button type="button" class="chip ${cal.cur ? '' : 'on'}" data-act="cal-pick" data-v="">마감 없음</button>
      </div>
      <div class="cal-head">
        <button type="button" class="btn sm ghost" data-act="cal-nav" data-n="-1" aria-label="이전 달">◀</button>
        <b>${y}년 ${m}월</b>
        <button type="button" class="btn sm ghost" data-act="cal-nav" data-n="1" aria-label="다음 달">▶</button>
      </div>
      <div class="cal-grid">${DAYS.map((d, i) => `<span class="cal-dow ${i === 0 ? 'sun' : i === 6 ? 'sat' : ''}">${d}</span>`).join('')}${cells.join('')}</div>
      <div class="row end" style="margin-top:12px"><button type="button" class="btn ghost" data-close>닫기</button></div>
    </div>`;
  }

  function dueTag(x) {
    const t = today();
    const n = daysBetween(t, x.due);
    const cls = x.done ? '' : n < 0 ? 'over' : n === 0 ? 'today' : n === 1 ? 'soon' : '';
    const left = x.done ? '' : n < 0 ? ` · ${-n}일 지남` : n === 0 ? ' · 오늘까지!' : n === 1 ? ' · 내일까지' : n <= 99 ? ` · D-${n}` : '';
    // 다른 해의 날짜는 연도까지 보여 줌 (예: 2027.1.1(금))
    const label = x.due.slice(0, 4) === t.slice(0, 4) ? shortDate(x.due) : `${x.due.slice(0, 4)}.${shortDate(x.due)}`;
    return `<span class="due-tag ${cls}">📅 ${label}${left}</span>`;
  }

  // extra: 지우기 버튼 앞에 붙일 버튼 (할 일 탭의 '오늘로'·'빼기')
  function taskRow(x, extra = '', compact = false) {
    const t = today();
    const g = x.goalId && goalName(x.goalId);
    const pk = x.peakId && findPeak(x.peakId);
    const cat = catOf(x.cat);
    const urgent = !x.done && x.due ? (x.due === t ? 'due-today' : x.due < t ? 'due-over' : '') : '';
    return `<div class="task ${compact ? 'task-compact' : ''} ${x.done ? 'done' : ''} ${urgent}">
      <input type="checkbox" data-act="toggle-task" data-id="${x.id}" ${x.done ? 'checked' : ''} aria-label="완료">
      <span class="t"><textarea class="task-text grow-text" rows="1" data-task-text="${x.id}" aria-label="할 일 내용">${esc(x.text)}</textarea><span class="tag task-category">${esc(cat?.label || '기타')}</span>${linkedStage(x)?'<span class="tag deadline-task-tag">마감 단계</span>':''}${!compact && g ? `<span class="tag">🎯 ${esc(g)}</span>` : ''}${!compact && pk ? `<span class="tag">⛰️ ${esc(pk.text)}${findStep(pk, x.stepId) ? ` › ${esc(findStep(pk, x.stepId).text)}` : ''}</span>` : ''}${!compact && x.due ? `<span class="due-line">${x.done ? dueTag(x) : `<button type="button" class="due-pick" data-act="open-cal" data-id="${x.id}" aria-label="마감 날짜 바꾸기">${dueTag(x)}</button>`}</span>` : ''}${!compact && !x.done && x.day === t && !extra ? '<span class="tag today-tag">☀️ 오늘 할 일</span>' : ''}</span>
      ${!compact && !x.due && !x.done ? `<button type="button" class="due-pick" data-act="open-cal" data-id="${x.id}" aria-label="마감 날짜 넣기"><span class="due-add">📅</span></button>` : ''}
      ${extra}
      <button class="icon-btn" data-act="del-task" data-id="${x.id}" aria-label="삭제">✕</button>
    </div>`;
  }

  /* ---------- 📅 일정 (달력 + 그날 할 일) ---------- */
  const EV_COLORS = ['노랑', '올리브', '파랑', '청록', '빨강', '보라', '초록'];
  // 공휴일 (대체공휴일 포함). 2026~2027년만 들어 있어요. 그 뒤 해는 직접 일정으로 넣어 주세요.
  const HOLIDAYS = {
    '2026-01-01': '신정', '2026-02-16': '설날 연휴', '2026-02-17': '설날', '2026-02-18': '설날 연휴', '2026-03-01': '삼일절', '2026-03-02': '대체공휴일',
    '2026-05-01': '노동절', '2026-05-05': '어린이날', '2026-05-24': '부처님오신날', '2026-05-25': '대체공휴일', '2026-06-03': '지방선거', '2026-06-06': '현충일',
    '2026-07-17': '제헌절', '2026-08-15': '광복절', '2026-08-17': '대체공휴일', '2026-09-24': '추석 연휴', '2026-09-25': '추석', '2026-09-26': '추석 연휴',
    '2026-10-03': '개천절', '2026-10-05': '대체공휴일', '2026-10-09': '한글날', '2026-12-25': '성탄절',
    '2027-01-01': '신정', '2027-02-06': '설날 연휴', '2027-02-07': '설날', '2027-02-08': '설날 연휴', '2027-02-09': '대체공휴일', '2027-03-01': '삼일절',
    '2027-05-01': '노동절', '2027-05-03': '대체공휴일', '2027-05-05': '어린이날', '2027-05-13': '부처님오신날', '2027-06-06': '현충일',
    '2027-07-17': '제헌절', '2027-07-19': '대체공휴일', '2027-08-15': '광복절', '2027-08-16': '대체공휴일', '2027-09-14': '추석 연휴', '2027-09-15': '추석', '2027-09-16': '추석 연휴',
    '2027-10-03': '개천절', '2027-10-04': '대체공휴일', '2027-10-09': '한글날', '2027-10-11': '대체공휴일', '2027-12-25': '성탄절', '2027-12-27': '대체공휴일',
  };
  let calMonth = null;       // 보고 있는 달 'YYYY-MM'
  let calTaskView = 'tasks'; // 달력의 할 일 / 진행 상황 전환
  let calSel = null;         // 고른 날 'YYYY-MM-DD'
  let calFilterOpen = false; // '표시' 설정을 펼친 상태
  let pullOpen = false;      // '다른 할 일에서 가져오기'를 펼친 상태 (다시 그려도 유지)
  document.addEventListener('toggle', (e) => { if (e.target.dataset?.keep === 'pull') pullOpen = e.target.open; }, true);
  function repeatsOn(e,d){
    const r=e.repeat;
    if(!r||d<e.start||(r.until&&d>r.until)||r.except.includes(d))return false;
    const n=daysBetween(e.start,d);
    if(r.freq==='daily')return true;
    if(r.freq==='weekly'||r.freq==='fortnightly')return n%(r.freq==='weekly'?7:14)===0;
    if(r.freq==='monthly')return e.start.slice(8)===d.slice(8);
    if(r.freq==='yearly')return e.start.slice(5)===d.slice(5);
    return false;
  }
  const repeatOccurrence=(e,d)=>({...e,id:'occ-'+e.id+'-'+d,start:d,end:'',seriesId:e.id,occurrenceDate:d});
  function eventsInRange(from,to){
    const out=[];
    for(const e of state.events){
      if(!e.repeat){if(e.start<=to&&evEnd(e)>=from)out.push(e);continue;}
      for(let d=from>e.start?from:e.start;d<=to&&(!e.repeat.until||d<=e.repeat.until);d=addDays(d,1)){
        if(repeatsOn(e,d))out.push(repeatOccurrence(e,d));
      }
    }
    return out;
  }
  function findEv(id){
    const stored=state.events.find(x=>x.id===id);if(stored)return stored;
    const m=/^occ-(.+)-(\d{4}-\d{2}-\d{2})$/.exec(id||'');
    if(!m||!validJourneyDate(m[2]))return undefined;
    const series=state.events.find(x=>x.id===m[1]&&x.repeat);
    return series&&repeatsOn(series,m[2])?repeatOccurrence(series,m[2]):undefined;
  }
  const skipOccurrence=(events,occ)=>events.map(x=>x.id===occ.seriesId?{...x,repeat:{...x.repeat,except:[...new Set([...x.repeat.except,occ.occurrenceDate])]}}:x);
  const isDeadline = e=>e?.deadline?.active===true;
  const evEnd = (e) => isDeadline(e)?e.start:(e.end && e.end > e.start ? e.end : e.start);
  const evc = (e) => Math.min(EV_COLORS.length - 1, Math.max(0, Number(e.color) || 0));
  const evSort = (a, b) => (a.time || '').localeCompare(b.time || '') || a.start.localeCompare(b.start);
  // 달력에 보일 것 고르기
  const colorName = (i) => String(state.calView.colorNames[i] || '').trim();
  const colorHidden = (i) => state.calView.hiddenColors.includes(i);
  const evVisible = (e) => !colorHidden(evc(e));
  const holOf = (d) => (state.calView.holidays ? HOLIDAYS[d] || '' : '');

  // 한 주(월~일)를 한 줄로: 날짜 칸 위에 하루짜리 일정 칸, 그 아래에 여러 날 일정(화살표 또는 칸)을 겹쳐 그림
  function calWeek(ws, mk, t) {
    const days = weekDays(ws), we = days[6];
    const evs = eventsInRange(ws,we).filter(evVisible);
    // 하루짜리 칸과 여러 날 일정을 한 줄(레인)에 위에서부터 빈틈없이 채움: 여러 날 칸 → 하루짜리 → 화살표 순으로 자리를 잡음
    const span = (e) => [Math.max(0, daysBetween(ws, e.start)), Math.min(6, daysBetween(ws, evEnd(e)))];
    const byLen = (a, b) => a.start.localeCompare(b.start) || evEnd(b).localeCompare(evEnd(a));
    const multi = (e) => evEnd(e) > e.start;
    const order = [
      ...evs.filter((e) => multi(e) && e.shape === 'fill').sort(byLen).map((e) => [e, 'fill']),
      ...evs.filter((e) => !multi(e)).sort(evSort).map((e) => [e, 'chip']),
      ...evs.filter((e) => multi(e) && e.shape !== 'fill').sort(byLen).map((e) => [e, 'arrow']),
    ];
    const MAXL = 3; // 한 주에 보여 줄 줄 수. 넘치는 건 날짜마다 +N으로
    const occ = [];
    const placed = [];
    const hidden = Array(7).fill(0);
    order.forEach(([e, kind]) => {
      const [c0, c1] = span(e);
      let L = 0;
      while (occ[L] && occ[L].slice(c0, c1 + 1).some(Boolean)) L++;
      occ[L] = occ[L] || Array(7).fill(false);
      for (let c = c0; c <= c1; c++) occ[L][c] = true;
      if (L >= MAXL) { for (let c = c0; c <= c1; c++) hidden[c]++; return; }
      placed.push({ e, kind, c0, c1, L });
    });
    const laneCount = placed.length ? Math.max(...placed.map((q) => q.L)) + 1 : 0;
    const heights = Array.from({ length: laneCount }, (_, L) => (placed.some((q) => q.L === L && q.kind === 'arrow') ? 25 : 18));
    const moreRow = hidden.some(Boolean);
    const rows = [`${days.some((d) => holOf(d)) ? 36 : 24}px`, ...heights.map((h) => `${h}px`), ...(moreRow ? ['17px'] : []), 'minmax(4px, 1fr)'].join(' ');
    const dayBtns = days.map((d, i) => {
      const h = holOf(d);
      const due = state.calView.due ? state.tasks.filter((x) => !x.done && x.due === d).length : 0; // 마감이 이 날인 안 끝낸 할 일
      const cls = ['cd', d.slice(0, 7) !== mk && 'out', (i === 6 || h) && 'red', d === t && 'today', d === calSel && 'sel'].filter(Boolean).join(' ');
      return `<button type="button" class="${cls}" data-act="cal-day" data-d="${d}" style="grid-column:${i + 1};grid-row:1/-1" aria-label="${shortDate(d)}${h ? ' ' + esc(h) : ''}${due ? ` 마감 할 일 ${due}개` : ''}"><span class="cd-n">${Number(d.slice(8))}</span>${h ? `<span class="cd-h">${esc(h)}</span>` : ''}${due ? `<i class="cd-dot ${d < t ? 'late' : ''}"></i>` : ''}</button>`;
    }).join('');
    const items = placed.map(({ e, kind, c0, c1, L }) => (kind === 'chip'
      ? `<span class="cchip c${evc(e)} ${isDeadline(e)?'deadline-chip':''}" ${isDeadline(e)?'data-deadline-chip="'+esc(e.id)+'"':''} style="grid-column:${c0 + 1};grid-row:${2 + L}">${isDeadline(e)?'⚑ ':e.personal===true?'♡ ':''}${esc(e.title)}</span>`
      : `<div class="cbar c${evc(e)} ${kind === 'fill' ? 'fill' : ''} ${e.start < ws ? 'ol' : ''} ${evEnd(e) > we ? 'or' : ''}" style="grid-column:${c0 + 1}/${c1 + 2};grid-row:${2 + L}"><span class="cb-line"></span><span class="cb-t">${e.personal===true?'♡ ':''}${esc(e.title)}</span></div>`)).join('');
    const mores = hidden.map((n, i) => (n ? `<span class="cmore" style="grid-column:${i + 1};grid-row:${2 + MAXL}">+${n}</span>` : '')).join('');
    return `<div class="cweek" style="grid-template-rows:${rows}">${dayBtns}${items}${mores}</div>`;
  }

  const deadlineInfo = e=>{
    const steps=e.deadline?.steps||[], checked=steps.filter(x=>x.done).length;
    return {steps,checked,done:steps.length>0?checked===steps.length:e.deadline?.done===true};
  };
  function deadlineLabel(e) {
    if(deadlineInfo(e).done)return '완료';
    const n=daysBetween(today(),e.start);
    return n===0?'D-day':n>0?'D-'+n:'D+'+Math.abs(n);
  }
  const activeDeadlines=()=>state.events.filter(e=>isDeadline(e)&&!deadlineInfo(e).done).sort((a,b)=>a.start.localeCompare(b.start));
  const linkedTasks=(eventId,stepId)=>state.tasks.filter(t=>t.deadlineRef?.eventId===eventId&&t.deadlineRef?.stepId===stepId);
  function linkedStage(task){
    const ref=task?.deadlineRef;if(!ref)return null;
    const ev=findEv(ref.eventId),step=ev?.deadline?.steps?.find(x=>x.id===ref.stepId);
    return ev&&step?{ev,step}:null;
  }
  function deadlineStageAction(e,step){
    if(!step)return '';
    const linked=linkedTasks(e.id,step.id).find(t=>!t.done&&t.day===today());
    return linked?'<span class="deadline-linked-status">오늘 할 일에 연결됨</span>':
      `<button class="btn sm ghost deadline-plan" data-act="deadline-plan-step" data-id="${esc(e.id)}" data-step="${esc(step.id)}">오늘 할 일로</button>`;
  }
  function deadlineTodayCard(){
    const all=activeDeadlines(),e=all[0];if(!e)return '';
    const {steps,checked}=deadlineInfo(e),next=steps.find(x=>!x.done),pct=steps.length?Math.round(100*checked/steps.length):null;
    return `<div class="deadline-today"><div class="card-head"><h3>가장 가까운 마감</h3><button class="btn sm ghost" data-act="go-deadlines">전체 ${all.length}개 ›</button></div>
      <div class="deadline-mini-title"><b>${esc(e.title)}</b><span class="deadline-badge ${e.start<=today()?'urgent':''}">${deadlineLabel(e)}</span></div>
      <div class="deadline-progress row between"><span>${esc(shortDate(e.start))} · ${steps.length?checked+'/'+steps.length+' 단계':'단계 미설정'}</span><b>${pct===null?'—':pct+'%'}</b></div>
      ${pct===null?'':`<progress class="deadline-bar" max="100" value="${pct}" aria-label="마감 진행률"></progress>`}
      ${next?`<div class="deadline-next"><span><small>다음 단계</small><strong>${esc(next.text)}</strong></span>${deadlineStageAction(e,next)}</div>`:''}
    </div>`;
  }
  function setDeadlineStage(eventId,stepId,done){
    const ev=findEv(eventId),step=ev?.deadline?.steps?.find(x=>x.id===stepId);
    if(localLoadError||!step)return false;
    const oldEvents=state.events,oldTasks=state.tasks;
    state.events=oldEvents.map(x=>x.id===ev.id?{...x,deadline:{...x.deadline,done:false,steps:x.deadline.steps.map(st=>st.id===stepId?{...st,done}:st)}}:x);
    state.tasks=oldTasks.map(x=>x.deadlineRef?.eventId===ev.id&&x.deadlineRef?.stepId===stepId&&!!x.done!==done?{...x,done,doneDate:done?today():null}:x);
    if(!save()){state.events=oldEvents;state.tasks=oldTasks;return false;}
    return true;
  }
  function planDeadlineStep(eventId,stepId){
    const ev=findEv(eventId),step=ev?.deadline?.steps?.find(x=>x.id===stepId);
    if(localLoadError||!isDeadline(ev)||!step||step.done)return;
    const old=state.tasks,linked=linkedTasks(eventId,stepId).find(t=>!t.done)||linkedTasks(eventId,stepId)[0];
    if(linked&&linked.day===today()&&!linked.done){toast('이미 오늘 할 일에 연결돼 있어요.');return;}
    const name=colorName(evc(ev)).toLowerCase();
    const cat=catList().find(x=>name&&(x.label.toLowerCase()===name||x.id.toLowerCase()===name))?.id||'etc';
    state.tasks=linked?old.map(t=>t.id===linked.id?{...t,day:today(),done:false,doneDate:null}:t):old.concat({
      id:uid(),text:ev.title+' · '+step.text,cat,goalId:null,peakId:null,stepId:null,done:false,created:today(),doneDate:null,due:'',day:today(),deadlineRef:{eventId,stepId}
    });
    if(!save()){state.tasks=old;return;}
    render();toast('오늘 할 일에 연결했어요. 완료하면 마감 진행률도 바뀌어요.');
  }
  function detachMissingDeadlineRefs(tasks,eventId,steps){
    const valid=new Set(steps.map(s=>s.id));
    return tasks.map(t=>{
      if(t.deadlineRef?.eventId!==eventId||valid.has(t.deadlineRef.stepId))return t;
      const {deadlineRef,...rest}=t;return rest;
    });
  }
  function renderDeadlines(){
    const all=state.events.filter(isDeadline).sort((a,b)=>Number(deadlineInfo(a).done)-Number(deadlineInfo(b).done)||a.start.localeCompare(b.start));
    const active=all.filter(e=>!deadlineInfo(e).done), completed=all.filter(e=>deadlineInfo(e).done);
    const card=e=>{
      const {steps,checked,done}=deadlineInfo(e), next=steps.find(x=>!x.done), pct=steps.length?Math.round(checked/steps.length*100):done?100:0;
      return `<article class="deadline-card" data-deadline-id="${esc(e.id)}"><div class="row between"><span class="deadline-badge ${done?'done':e.start<=today()?'urgent':''}">${deadlineLabel(e)}</span><span class="small muted">${esc(shortDate(e.start))} 마감</span></div>
        <div class="deadline-title"><b>${esc(e.title)}</b><button class="btn sm ghost" data-act="ev-edit" data-id="${esc(e.id)}">편집</button></div>
        <div class="deadline-progress row between"><span>${steps.length?checked+'/'+steps.length+' 단계':done?'완료':'단계 미설정'}</span><b>${steps.length||done?pct+'%':'—'}</b></div>
        ${steps.length||done?`<progress class="deadline-bar" max="100" value="${pct}" aria-label="실제 완료 단계"></progress>`:''}
        ${next?`<div class="deadline-next"><span><small>다음 단계</small><strong>${esc(next.text)}</strong></span>${deadlineStageAction(e,next)}</div>`:''}
        ${steps.length?`<div class="deadline-steps">${steps.map((step,i)=>`<button type="button" class="deadline-step ${step.done?'done':''}" aria-pressed="${step.done}" data-act="deadline-step" data-id="${esc(e.id)}" data-step="${esc(step.id)}"><span class="deadline-check">${step.done?'✓':i+1}</span><span>${esc(step.text)}</span></button>`).join('')}</div>`:`<button class="btn sm ${done?'ghost':'primary'}" data-act="deadline-complete" data-id="${esc(e.id)}">${done?'완료 취소':'완료하기'}</button>`}
      </article>`;
    };
    return `<div class="deadline-list"><div class="card-head"><h3>진행 중인 마감</h3><span class="muted">${active.length}개</span></div>
      ${active.length?active.map(card).join(''):'<p class="empty">진행 중인 마감일이 없어요.<br>달력에서 마감 날짜를 선택해 일정을 추가하세요.</p>'}
      ${completed.length?`<details class="deadline-finished"><summary>완료한 마감 ${completed.length}개</summary>${completed.map(card).join('')}</details>`:''}</div>`;
  }
  function updateDeadlineFields(form){
    const on=form.elements.isDeadline.checked;
    form.querySelector('[data-deadline-fields]').hidden=!on;
    form.querySelector('[data-event-end]').hidden=on;
    form.querySelector('[data-event-tip]').hidden=on;
    form.querySelector('[data-event-shape]').hidden=on;
    form.querySelector('[data-event-start-label]').textContent=on?'마감일':'시작';
    form.querySelector('.ev-dates').classList.toggle('single',on);
    updateRepeatFields(form);
  }
  function updateRepeatFields(form){
    const single=!form.elements.end.value||form.elements.end.value===form.elements.start.value;
    const show=!form.elements.isDeadline.checked&&single&&!form.dataset.occurrence;
    form.querySelector('[data-repeat-fields]').hidden=!show;
    form.querySelector('[data-repeat-until]').hidden=!show||!form.elements.repeatFreq.value;
    form.elements.repeatUntil.disabled=!show||!form.elements.repeatFreq.value;
    form.elements.repeatUntil.min=form.elements.start.value;
    if(!show)form.elements.repeatFreq.value='';
  }
  const evMeta = (e) => isDeadline(e)?`${deadlineLabel(e)} · ${deadlineInfo(e).steps.length?deadlineInfo(e).checked+'/'+deadlineInfo(e).steps.length+' 단계':deadlineInfo(e).done?'완료':'마감일'}`: (evEnd(e) > e.start ? `${shortDate(e.start)} ~ ${shortDate(evEnd(e))} · ${daysBetween(e.start, evEnd(e)) + 1}일` : (e.time || '하루 종일'));
  const evRow = (e) => `<button type="button" class="ev-row" data-act="ev-edit" data-id="${esc(e.id)}"><i class="ev-dot c${evc(e)}"></i><span class="grow"><b>${e.personal===true?'♡ ':''}${esc(e.title)}</b><small class="muted">${evMeta(e)}${e.repeat?' · ↻ '+REPEAT_LABELS[e.repeat.freq]:''}${e.personal===true?' · 나만의 시간':''}${colorName(evc(e)) ? ` · ${esc(colorName(evc(e)))}` : ''}</small></span><span class="muted">›</span></button>`;

  /* ---------- 사용자 확인 후 비공개 일정 배치 추가 (기존 기록과 병합) ---------- */
  const CALENDAR_IMPORT_FILE='data/calendar-import.json';
  let calendarImportRequest=0,calendarImportPending=null;
  function parseCalendarImport(doc){
    const idOk=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,60}$/.test(x);
    if(!plainRecord(doc)||doc.schema!==1||!Array.isArray(doc.batches)||doc.batches.length>30)throw Error('일정 가져오기 형식을 확인해 주세요.');
    const ids=new Set();
    return doc.batches.map(b=>{
      if(!plainRecord(b)||!idOk(b.id)||ids.has(b.id)||typeof b.label!=='string'||!b.label.trim()||b.label.length>120||!Array.isArray(b.events)||!b.events.length||b.events.length>100)throw Error('일정 묶음 정보가 올바르지 않아요.');
      ids.add(b.id);const rowIds=new Set();
      const events=b.events.map(e=>{
        if(!plainRecord(e)||typeof e.id!=='string'||!/^[-A-Za-z0-9_]{1,40}$/.test(e.id)||rowIds.has(e.id)||typeof e.title!=='string'||!e.title.trim()||e.title.length>160||!validJourneyDate(e.start)||typeof e.time!=='string'||(e.time&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(e.time))||!Number.isInteger(e.color)||e.color<0||e.color>=EV_COLORS.length||typeof e.deadline!=='boolean')throw Error('잘못된 일정이 있어요. 기존 기록은 바꾸지 않았어요.');
        rowIds.add(e.id);
        return {id:'ci-'+b.id+'-'+e.id,title:e.title.trim(),start:e.start,end:'',time:e.time,color:e.color,shape:'arrow',reminder:-1,created:today(),...(e.deadline?{deadline:{active:true,done:false,steps:[]}}:{})};
      });
      return {id:b.id,label:b.label.trim(),events};
    });
  }
  const normEventTitle=t=>String(t||'').normalize('NFKC').replace(/\s+/g,'').toLowerCase();
  function calendarImportPlan(batch){
    const known=state.events.slice(),rows=[];
    for(const e of batch.events){
      const duplicate=known.some(x=>x.id===e.id||((x.repeat?repeatsOn(x,e.start):x.start===e.start)&&normEventTitle(x.title)===normEventTitle(e.title)&&(!x.time||!e.time||x.time===e.time)));
      rows.push({e,duplicate});if(!duplicate)known.push(e);
    }
    return rows;
  }
  function calendarImportMessage(d,msg){
    d.innerHTML=`<div class="dlg calendar-import-dialog"><h2>일정 가져오기</h2><p class="hint">${esc(msg)}</p><div class="row end"><button type="button" class="btn ghost" data-close>닫기</button></div></div>`;
  }
  function showCalendarImport(d,batch){
    const rows=calendarImportPlan(batch),count=rows.filter(x=>!x.duplicate).length;
    d.innerHTML=`<div class="dlg calendar-import-dialog"><h2>일정 가져오기</h2><p class="muted small">${esc(batch.label)}</p>
       <div class="grid2"><div class="stat"><b data-import-new>${count}건</b><span>새 일정</span></div><div class="stat"><b data-import-duplicate>${rows.length-count}건</b><span>중복 제외</span></div></div>
       <div class="import-event-list">${rows.map(({e,duplicate})=>`<div class="import-event-row ${duplicate?'duplicate':''}"><time>${esc(e.start)}</time><div><b>${esc(e.title)}</b><small>${e.time?esc(e.time):'하루 종일'}${isDeadline(e)?' · D-day':''}${duplicate?' · 기존 일정 유지':''}</small></div>${duplicate?'<span class="muted small">제외</span>':''}</div>`).join('')}</div>
       <p class="hint">이 기기에 있는 기존 일정은 삭제하거나 수정하지 않아요. 추가 알림도 만들지 않아요. 가져온 뒤 달력에서 제목을 수정할 수 있어요.</p>
       <div class="row end"><button type="button" class="btn ghost" data-close>취소</button><button class="btn primary" data-act="calendar-import-apply">${count?count+'건 추가':'중복 확인 완료'}</button></div></div>`;
  }
  async function openCalendarImport(){
    const d=$('#dlg');calendarImportPending=null;
    const request=++calendarImportRequest;
    if(localLoadError||!syncReady()){
      calendarImportMessage(d,localLoadError?'기기 기록을 먼저 복구해야 해요.':'설정에서 비공개 비서 연결을 먼저 확인해 주세요.');openDlg(d);return;
    }
    const conn={repo:sync.repo,token:sync.token};
    d.innerHTML=`<div class="dlg" data-import-request="${request}"><h2>일정 가져오기</h2><p class="hint">비공개 일정 목록을 확인 중이에요.</p><button type="button" class="btn ghost" data-close>닫기</button></div>`;openDlg(d);
    const current=()=>request===calendarImportRequest&&currentConnection(conn)&&d.hasAttribute('open')&&!!d.querySelector('[data-import-request]');
    try{
      await verifyPrivateRepo(conn);if(!current())return;
      const r=await ghFetch(CALENDAR_IMPORT_FILE,{cache:'no-store'},conn);if(!current())return;
      if(r.status===404){calendarImportMessage(d,'가져올 일정 목록이 없어요.');return;}
      if(!r.ok)throw Error(syncWhy(r.status));
      const file=await r.json();if(!current())return;
      if(file.encoding!=='base64'||typeof file.content!=='string')throw Error('일정 목록을 읽지 못했어요.');
      const bytes=Uint8Array.from(atob(file.content.replace(/\s/g,'')),c=>c.charCodeAt(0));
      const batches=parseCalendarImport(JSON.parse(new TextDecoder().decode(bytes)));
      const batch=batches.find(b=>!state.calendarImportReceipts.includes(b.id));
      if(!batch){calendarImportMessage(d,'새로 가져올 일정이 없어요. 이미 추가한 목록은 다시 등록되지 않아요.');return;}
      calendarImportPending={batch,conn,request};showCalendarImport(d,batch);
    }catch(e){if(current())calendarImportMessage(d,e instanceof TypeError?'연결을 확인해 주세요.':e.message);}
  }
  function applyCalendarImport(){
    const pending=calendarImportPending;
    if(localLoadError||!pending||pending.request!==calendarImportRequest||!currentConnection(pending.conn)||state.calendarImportReceipts.includes(pending.batch.id))return;
    const {batch}=pending,plan=calendarImportPlan(batch),adds=plan.filter(x=>!x.duplicate).map(x=>x.e);
    const old=state.events,receipts=state.calendarImportReceipts;
    state.events=old.concat(adds);state.calendarImportReceipts=receipts.concat(batch.id);
    if(!save()){state.events=old;state.calendarImportReceipts=receipts;return;}
    calendarImportPending=null;
    closeDlg();render();toast(`${adds.length}건 추가 · 중복 ${plan.length-adds.length}건 제외`);
  }
  function renderCal() {
    const t = today();
    if (!calMonth) calMonth = monthKey(t);
    if (!calSel) calSel = t;
    if (!catList().some((c) => c.id === newCat)) newCat = catList()[0].id;
    const cv = state.calView;
    const [y, m] = calMonth.split('-').map(Number);
    const last = ymd(new Date(y, m, 0));
    const weeks = [];
    for (let ws = weekStart(`${calMonth}-01`); ws <= last; ws = addDays(ws, 7)) weeks.push(ws);
    const day = eventsInRange(calSel,calSel).filter(evVisible).sort(evSort);
    const hol = holOf(calSel);
    // 고른 날의 할 일 = 그날로 넣은 일 + 마감이 그날인 일 + 그날 끝낸 일
    const inDay = (x) => x.day === calSel || x.due === calSel || focusIds(calSel).includes(x.id);
    const byDue = (a, b) => (a.due || '9999').localeCompare(b.due || '9999');
    const dayTasks = state.tasks.filter((x) => inDay(x) || (x.done && x.doneDate === calSel)).sort((a, b) => a.done - b.done || byDue(a, b));
    const openLeft = dayTasks.filter((x) => !x.done).length;
    // 오늘을 보고 있을 때만: 지난 날로 넣었거나 마감이 지났는데 못 한 일
    const late = calSel === t ? state.tasks.filter((x) => !x.done && !inDay(x) && ((x.day && x.day < t) || (x.due && x.due < t))).sort(byDue) : [];
    const rest = state.tasks.filter((x) => !x.done && !inDay(x) && !late.includes(x)).sort(byDue);
    const who = calSel === t ? '오늘' : '이 날';
    const toDay = (x) => `<button type="button" class="btn sm" data-act="task-day" data-id="${x.id}">☀️ ${who}로</button>`;
    const filtered = !cv.holidays || !cv.due || cv.hiddenColors.length > 0;
    return `<div class="stack">
      ${isStandalone() && isEmptyState() ? `<section class="card accent"><h2>사파리에서 쓰던 기록이 안 보이나요?</h2>
        <p class="muted" style="margin-top:4px">아이폰은 홈 화면 앱과 사파리가 기록을 따로 저장해요. 지워진 게 아니에요. 사파리에서 <b>설정 → 📋 기록 복사하기</b>를 누른 뒤, 여기서 붙여넣으면 옮겨져요.</p>
        <button class="btn primary sm" style="margin-top:8px" data-act="go-transfer">옮기는 방법 보기</button></section>` : ''}
      <div class="cal-head">
        <button class="btn sm ghost" data-act="cal-prev" aria-label="이전 달">‹</button>
        <h2>${y}년 ${m}월</h2>
        <button class="btn sm ghost" data-act="cal-next" aria-label="다음 달">›</button>
        <button class="btn sm" data-act="cal-today">오늘</button>
        <button class="btn sm ${calFilterOpen ? 'primary' : ''}" data-act="cal-filter" aria-expanded="${calFilterOpen}">표시${filtered ? ' •' : ''}</button>
      </div>
      ${calFilterOpen ? `<section class="card cal-filter">
        <label class="fl"><input type="checkbox" data-cal="holidays" ${cv.holidays ? 'checked' : ''}><span>🎉 공휴일</span></label>
        <label class="fl"><input type="checkbox" data-cal="due" ${cv.due ? 'checked' : ''}><span>📌 할 일 마감 (날짜 옆 빨간 점)</span></label>
        <p class="fl-h">일정 · 색깔별 (이름을 붙이면 종류처럼 쓸 수 있어요)</p>
        ${EV_COLORS.map((n, i) => `<div class="fl fl-color"><input type="checkbox" data-cal-color="${i}" ${colorHidden(i) ? '' : 'checked'} aria-label="${n} 일정 보기"><i class="ev-dot c${i}"></i><input class="fl-name" data-cal-name="${i}" value="${esc(colorName(i))}" placeholder="${n}" maxlength="12" autocomplete="off" aria-label="${n} 이름"></div>`).join('')}
      </section>` : ''}
      <div class="cal">
        <div class="cal-dow">${['월', '화', '수', '목', '금', '토', '일'].map((n, i) => `<span class="${i === 6 ? 'red' : ''}">${n}</span>`).join('')}</div>
        ${weeks.map((ws) => calWeek(ws, calMonth, t)).join('')}
      </div>
      <section class="card">
        <div class="card-head"><h2>${shortDate(calSel)}${calSel === t ? ' · 오늘' : ''}</h2><div class="cal-event-actions"><button class="btn sm ghost" data-act="calendar-import-open">가져오기</button><button class="btn sm primary" data-act="ev-add" data-d="${calSel}">+ 일정 추가</button></div></div>
        ${hol ? `<p class="cal-hol">🎉 ${esc(hol)}</p>` : ''}
        ${day.length ? day.map(evRow).join('') : '<p class="muted small day-none">일정이 없어요</p>'}
        <div class="day-tasks" id="calendar-task-list">
          <div class="cal-task-tabs" role="group" aria-label="할 일 목록 보기">
            <button class="btn sm ${calTaskView==='tasks'?'primary':'ghost'}" aria-pressed="${calTaskView==='tasks'}" data-act="cal-task-view" data-v="tasks">할 일</button>
            <button class="btn sm ${calTaskView==='progress'?'primary':'ghost'}" aria-pressed="${calTaskView==='progress'}" data-act="cal-task-view" data-v="progress">진행 상황</button>
          </div>
          ${calTaskView==='progress'?renderDeadlines():`<div class="card-head"><h3>✅ ${who} 할 일</h3><span class="muted">${openLeft ? `${openLeft}개 남음` : ''}</span></div>
          ${pendingPeak && findPeak(pendingPeak) ? `<div class="peak-link">⛰️ <b>${esc(findPeak(pendingPeak).text)}</b>${pendingStep && findStep(findPeak(pendingPeak), pendingStep) ? ` › ${esc(findStep(findPeak(pendingPeak), pendingStep).text)}` : ''}을(를) 위한 일로 넣어요. 끝내면 작은 목표도 함께 체크돼요. 종류를 고르고 <b>추가</b>를 누르세요. <button class="btn sm ghost" data-act="peak-unlink">연결 빼기</button></div>` : ''}
          <form class="add-task" data-form="task" data-day="${calSel}">
            <input name="task" placeholder="${who} 할 일 (예: 은행 서류 내기)" autocomplete="off" id="task-input">
            <button class="btn primary">추가</button>
          </form>
          <div class="chips" style="margin-top:8px" role="radiogroup" aria-label="종류">
            ${catList().map((c) => `<label class="chip-radio"><input type="radio" name="cat" value="${esc(c.id)}" data-act="pick-cat" ${newCat === c.id ? 'checked' : ''}><span>${esc(c.icon)} ${esc(c.label)}</span></label>`).join('')}
          </div>
          <div style="margin-top:10px">${dayTasks.length ? dayTasks.map((x) => taskRow(x, '', true)).join('') : `<p class="empty">${who} 할 일이 아직 없어요.<br>위에 적거나, 아래 다른 할 일에서 가져와요.</p>`}</div>`}
        </div>
      </section>

      ${calTaskView==='tasks'&&late.length ? `<section class="card late-card">
        <div class="card-head"><h2>⏰ 지난 날 못 한 일</h2><span class="muted">${late.length}개</span></div>
        <p class="muted small" style="margin-bottom:6px">오늘 할 거면 ☀️ 오늘로 옮겨요.</p>
        ${late.map((x) => taskRow(x, toDay(x))).join('')}
      </section>` : ''}

      ${calTaskView==='tasks'&&rest.length ? `<section class="card">
        <details ${pullOpen ? 'open' : ''} data-keep="pull" class="pull">
          <summary><b>📥 다른 할 일에서 가져오기</b><span class="muted small">${rest.length}개</span></summary>
          <div style="margin-top:8px">${rest.map((x) => taskRow(x, toDay(x))).join('')}</div>
        </details>
      </section>` : ''}
    </div>`;
  }

  // 일정 추가·고치기 창
  function openEvent(id, d, personal=false) {
    const e = (id && findEv(id)) || { title: '', start: d, end: '', time: '', color: personal?5:0, shape: 'arrow', personal, ...(personal?{reminder:-1}:{}) };
    if(id&&!findEv(id))return;
    const dlg = $('#dlg');
    const occ=!!e.seriesId,series=!!e.repeat&&!occ;
    dlg.innerHTML = `<form class="dlg" data-form="event" data-id="${esc(id || '')}" data-occurrence="${occ?'1':''}">
      <h2>${occ?'이 일정만 고치기':series?'반복 일정 전체 고치기':id?'일정 고치기':personal?'♡ 나만의 시간 잡기':'📅 일정 추가'}</h2>
      ${occ?`<button type="button" data-act="ev-edit" data-id="${esc(e.seriesId)}" class="btn sm">↻ 반복 일정 전체 수정</button>`:series?'<p class="hint">전체 반복 일정에 적용돼요. 이미 따로 수정하거나 삭제한 날짜는 유지해요.</p>':''}
      <label class="field"><span>제목</span><input name="title" value="${esc(e.title)}" placeholder="${personal?'예: 좋아하는 카페에서 책 읽기':'예: 대본 수정'}" autocomplete="off" required></label>
      <label class="fl"><input type="checkbox" name="personal" ${e.personal===true?'checked':''}><span>♡ 나만을 위한 시간 (업무 할 일과 별개)</span></label>
      <label class="fl"><input type="checkbox" name="isDeadline" ${isDeadline(e)?'checked':''}><span>D-day · 마감일로 등록</span></label>
      <div class="grid2 ev-dates ${isDeadline(e)?'single':''}">
        <label class="field"><span data-event-start-label>${isDeadline(e)?'마감일':'시작'}</span><input type="date" name="start" value="${esc(e.start)}" required></label>
        <label class="field" data-event-end ${isDeadline(e)?'hidden':''}><span>끝나는 날</span><input type="date" name="end" value="${esc(e.end || '')}"></label>
      </div>
      <p class="hint" data-event-tip ${isDeadline(e)?'hidden':''}>끝나는 날은 여러 날일 때만 넣어요. 비워 두면 하루짜리예요.</p>
      <div data-deadline-fields ${isDeadline(e)?'':'hidden'}>
        <label class="field"><span>진행 단계 (선택 · 한 줄에 하나)</span><textarea name="deadlineSteps" rows="3" maxlength="1300" placeholder="예: 초고 작성&#10;수정&#10;최종 확인">${esc((e.deadline?.steps||[]).map(x=>x.text).join('\n'))}</textarea></label>
        <p class="hint">달력에는 이 마감일만 표시되고, 단계는 할 일 → 진행 상황에서 체크해요. 기존 단계의 이름을 바꾸면 그 단계는 다시 확인해야 해요.</p>
      </div>
      <div class="field ev-time">
        <label class="fl"><input type="checkbox" name="hasTime" ${e.time ? 'checked' : ''}><span>시간 정하기 <small class="muted">(하루짜리만)</small></span></label>
        <input type="time" name="time" value="${esc(e.time || '09:00')}" ${e.time ? '' : 'hidden'} aria-label="시간">
      </div>
      <div data-repeat-fields ${occ||isDeadline(e)||evEnd(e)>e.start?'hidden':''}>
        <label class="field"><span>반복</span><select name="repeatFreq"><option value="">없음</option>${Object.entries(REPEAT_LABELS).map(([k,l])=>`<option value="${k}" ${series&&e.repeat.freq===k?'selected':''}>${l}</option>`).join('')}</select></label>
        <label class="field" data-repeat-until ${series?'':'hidden'}><span>반복 종료일 (선택)</span><input type="date" name="repeatUntil" min="${esc(e.start)}" value="${esc(series?e.repeat.until:'')}"><small class="muted">비워 두면 계속 반복 · 매월/매년은 해당 날짜가 있는 달에만 표시</small></label>
      </div>
      ${id?`<button type="button" data-act="event-ics" data-id="${esc(id)}" class="btn sm">📅 저장된 일정 캘린더 파일 받기</button>`:''}
      <div class="field"><span>색</span><div class="swatches">${EV_COLORS.map((n, i) => `<label class="sw"><input type="radio" name="color" value="${i}" ${evc(e) === i ? 'checked' : ''}><span class="c${i}" title="${esc(colorName(i) || n)}"></span></label>`).join('')}</div></div>
      <div class="field" data-event-shape ${isDeadline(e)?'hidden':''}><span>여러 날일 때 모양</span><div class="chips">${[['arrow', '↔ 화살표'], ['fill', '▬ 칸']].map(([v, l]) => `<label class="chip-radio"><input type="radio" name="shape" value="${v}" ${(e.shape === 'fill' ? 'fill' : 'arrow') === v ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div></div>
      <div class="row end">
        ${id ? `<button type="button" class="btn ghost danger" data-act="ev-del" data-id="${esc(id)}" style="margin-right:auto">${occ?'이 일정만 삭제':series?'반복 전체 삭제':'삭제'}</button>` : ''}
        <button type="button" class="btn ghost" data-close>취소</button><button class="btn primary">저장</button>
      </div>
    </form>`;
    updateRepeatFields(dlg.querySelector('form'));
    openDlg(dlg);
    if (!id) dlg.querySelector('[name=title]').focus(); // 누른 순간에 커서를 넣어야 아이폰에서 키보드가 뜸
  }

  /* ---------- 🌱 성장 루틴: 생각 → 시험 → 결과 → 배움 → 수정 → 다시 생각 ---------- */
  const LOOP = [['think', '💡', '생각', 'think'], ['test', '📋', '시험', 'test'], ['fail', '❌', '결과', 'fail'], ['learn', '📖', '배움', 'learn'], ['change', '⚙️', '수정', 'change']];
  const RESULTS = { good: ['✓', '잘 됨'], meh: ['△', '애매'], bad: ['✕', '안 됨'] };
  const runningExps = () => state.experiments.filter((x) => x.status !== 'done');
  const pastExps = () => state.experiments.filter((x) => x.status === 'done').sort((a, b) => (b.doneDate || '').localeCompare(a.doneDate || ''));
  const findExp = (id) => id && state.experiments.find((x) => x.id === id);
  const newExp = (think, from = null) => ({ id: uid(), think, test: '', start: today(), end: addDays(today(), 13), status: 'run', result: '', what: '', learn: '', change: '', from, doneDate: '' });
  // 몇 번째로 이어진 실험인지 (1차, 2차 …)
  const expGen = (x) => { let n = 1; for (let p = findExp(x.from); p && n < 99; p = findExp(p.from)) n++; return n; };
  const expWriting = new Set(); // '결과 적기'를 누른 실험
  const expShowResult = (x) => expWriting.has(x.id) || !!(x.result || x.what || x.learn || x.change);
  function expStage(x) {
    if (!x.test) return 'think';
    if (!expShowResult(x)) return 'test';
    if (!x.result && !x.what) return 'fail';
    if (!x.learn) return 'learn';
    return 'change';
  }
  const expOver = (x) => !!x.end && x.end < today();
  const expDue = (x) => {
    if (!x.end) return '';
    const n = daysBetween(today(), x.end);
    return n > 0 ? `D-${n}` : n === 0 ? 'D-day' : '기간 끝';
  };

  // 사진처럼 다섯 칸을 둥글게 잇는 고리. 진행 중인 실험이 있는 단계에 불이 들어옴
  function loopCard() {
    const run = runningExps();
    const at = (k) => run.filter((x) => expStage(x) === k).length;
    const pt = (deg, r = 38) => { const a = deg * Math.PI / 180; return [50 + r * Math.cos(a), 50 + r * Math.sin(a)]; };
    const arcs = LOOP.map((_, i) => {
      const [x1, y1] = pt(-90 + i * 72 + 21), [x2, y2] = pt(-90 + (i + 1) * 72 - 21);
      return `<path d="M${x1.toFixed(1)} ${y1.toFixed(1)} A38 38 0 0 1 ${x2.toFixed(1)} ${y2.toFixed(1)}" marker-end="url(#lp-arrow)"/>`;
    }).join('');
    const first = run[0] && LOOP.find(([k]) => k === expStage(run[0]));
    return `<section class="card loop-card">
      <div class="card-head"><h2>🔄 성장 루프</h2>${run.length ? `<span class="muted">실험 ${run.length}개 진행 중</span>` : ''}</div>
      <div class="loop">
        <svg viewBox="0 0 100 100" aria-hidden="true">
          <defs><marker id="lp-arrow" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M1 1 L8 5 L1 9"/></marker></defs>
          ${arcs}
        </svg>
        ${LOOP.map(([k, ic, label, en], i) => { const [x, y] = pt(-90 + i * 72); const n = at(k); return `<div class="lp-node ${n ? 'on' : ''}" style="left:${x.toFixed(1)}%;top:${y.toFixed(1)}%"><span class="lp-ic">${ic}${n > 1 ? `<i>${n}</i>` : ''}</span><b>${label}</b><small>${en}</small></div>`; }).join('')}
        <p class="lp-center">${first ? `지금은<br><b>${first[2]}</b> 단계` : '실패도<br>한 칸이에요'}</p>
      </div>
      <p class="hint" style="text-align:center">해 보고, 실패해도 배우고, 바꿔서 다시</p>
    </section>`;
  }

  function expCard(x) {
    const idx = LOOP.findIndex(([k]) => k === expStage(x));
    const parent = findExp(x.from);
    const gen = expGen(x);
    const over = expOver(x);
    const ta = (field, ph) => `<textarea class="exp-text" rows="2" data-exp="${x.id}" data-field="${field}" placeholder="${ph}">${esc(x[field])}</textarea>`;
    return `<section class="card exp">
      <div class="card-head"><h2>🧪 현재 실험${gen > 1 ? ` <span class="tag">${gen}차</span>` : ''}</h2>${x.end ? `<span class="muted ${over ? 'exp-over' : ''}">${expDue(x)}</span>` : ''}</div>
      ${parent ? `<p class="exp-from">↪︎ "${esc(parent.think)}"의 수정 방향에서 이어졌어요</p>` : ''}
      <div class="exp-steps">${LOOP.map(([, ic, label], i) => `<span class="${i < idx ? 'done' : i === idx ? 'on' : ''}">${ic} ${label}</span>`).join('')}</div>
      <label class="field"><span>💡 생각 · 가설</span>${ta('think', '예: 출근 전 30분 쓰면 주 5화를 지킬 수 있다')}</label>
      <label class="field"><span>📋 어떻게 시험할까</span>${ta('test', '예: 2주 동안 평일 7:00~7:30엔 원고만 쓰기')}</label>
      <div class="field"><span>기간</span>
        <div class="exp-dates"><input type="date" data-exp="${x.id}" data-field="start" value="${esc(x.start)}" aria-label="시작하는 날"><span class="muted">~</span><input type="date" data-exp="${x.id}" data-field="end" value="${esc(x.end)}" min="${esc(x.start)}" aria-label="끝나는 날"></div>
        <div class="chips" style="margin-top:6px">${[[7, '1주'], [14, '2주'], [28, '4주']].map(([n, l]) => `<button type="button" class="chip ${x.start && x.end === addDays(x.start, n - 1) ? 'on' : ''}" data-act="exp-len" data-id="${x.id}" data-n="${n}">${l}</button>`).join('')}</div>
      </div>
      ${expShowResult(x) ? `<div class="exp-result">
        <h3>📊 실험 결과</h3>
        <div class="chips" role="radiogroup" aria-label="결과">${Object.entries(RESULTS).map(([k, [ic, l]]) => `<button type="button" class="chip ${x.result === k ? 'on' : ''}" role="radio" aria-checked="${x.result === k}" data-act="exp-result" data-id="${x.id}" data-v="${k}">${ic} ${l}</button>`).join('')}</div>
        <label class="field"><span>어떻게 됐나요</span>${ta('what', '예: 첫 주는 지켰는데, 야근한 다음 날은 두 번 빠짐')}</label>
        <label class="field"><span>📖 배운 점</span>${ta('learn', '예: 야근한 다음 날 아침엔 의지로 안 된다')}</label>
        <label class="field"><span>⚙️ 수정 방향</span>${ta('change', '예: 야근 다음 날은 출퇴근길 검수로 바꾸기')}</label>
        <button class="btn primary block" style="margin-top:14px" data-act="exp-next" data-id="${x.id}">⚙️ 이 방향으로 다음 실험 시작</button>
        <p class="hint">수정 방향이 다음 실험의 '생각'이 돼요. 고리가 한 바퀴 돌아요.</p>
      </div>` : `${over ? '<p class="exp-nudge">⏰ 기간이 끝났어요. 어떻게 됐는지 적어 볼까요?</p>' : ''}
      <button class="btn ${over ? 'primary' : ''} block" style="margin-top:12px" data-act="exp-write" data-id="${x.id}">📊 결과 적기</button>`}
      <div class="row end" style="margin-top:8px">
        ${expShowResult(x) ? `<button class="btn sm ghost" data-act="exp-end" data-id="${x.id}">여기서 끝내기</button>` : ''}
        <button class="btn sm ghost danger" data-act="exp-del" data-id="${x.id}">지우기</button>
      </div>
    </section>`;
  }

  function pastExpCard() {
    const list = pastExps();
    if (!list.length) return '';
    const part = (label, v) => (v ? `<p class="exp-part"><b>${label}</b>${esc(v)}</p>` : '');
    return `<section class="card">
      <div class="card-head"><h2>🗂️ 지난 실험</h2><span class="muted">${list.length}개</span></div>
      ${list.map((x) => {
        const r = RESULTS[x.result];
        const gen = expGen(x);
        const next = state.experiments.find((y) => y.from === x.id);
        return `<details class="exp-past">
          <summary><span class="exp-badge ${esc(x.result)}">${r ? r[0] : '·'}</span><span class="grow">${esc(x.think) || '(생각 없음)'}${gen > 1 ? ` <span class="tag">${gen}차</span>` : ''}</span><span class="muted small">${x.doneDate ? shortDate(x.doneDate) : ''}</span></summary>
          <div class="exp-body">
            <p class="muted small">${x.start ? shortDate(x.start) : ''} ~ ${x.doneDate ? shortDate(x.doneDate) : ''}</p>
            ${part('📋 시험', x.test)}
            ${r || x.what ? `<p class="exp-part"><b>📊 결과${r ? ` · ${r[0]} ${r[1]}` : ''}</b>${esc(x.what)}</p>` : ''}
            ${part('📖 배운 점', x.learn)}
            ${part('⚙️ 수정 방향', x.change)}
            ${next ? `<p class="exp-from">→ 다음 실험: ${esc(next.think)}</p>` : ''}
            <div class="row end" style="margin-top:8px">
              <button class="btn sm ghost" data-act="exp-reopen" data-id="${x.id}">↩︎ 다시 진행 중으로</button>
              <button class="btn sm ghost danger" data-act="exp-del" data-id="${x.id}">지우기</button>
            </div>
          </div>
        </details>`;
      }).join('')}
    </section>`;
  }

  function renderGrow() {
    const run = runningExps();
    return `<div class="stack">
      ${loopCard()}
      ${run.map(expCard).join('')}
      <form class="card" data-form="exp">
        <div class="card-head"><h2>${run.length ? '➕ 실험 하나 더' : '🧪 현재 실험'}</h2></div>
        ${run.length ? '' : '<p class="muted small" style="margin-bottom:8px">지금 하는 실험이 없어요. 작게 하나 시작해 볼까요? 실패해도 배운 게 남으면 한 바퀴 돈 거예요.</p>'}
        <div class="add-task"><input name="think" placeholder="💡 해 볼 생각 (예: 퇴근길에 검수 2화씩)" autocomplete="off"><button class="btn primary">시작</button></div>
        <p class="hint">시작하면 오늘부터 2주로 잡혀요. 기간은 언제든 바꿀 수 있어요.</p>
      </form>
      ${pastExpCard()}
    </div>`;
  }

  // 오늘 탭에 보이는 짧은 카드
  function expTodayCard() {
    const run = runningExps();
    return `<section class="card">
      <div class="card-head"><h2>🧪 현재 실험</h2><button class="btn sm ghost" data-act="go" data-to="grow">${run.length ? '성장 보기' : '시작하기'}</button></div>
      ${run.length ? run.map((x) => {
        const st = LOOP.find(([k]) => k === expStage(x));
        const late = expOver(x) && !expShowResult(x);
        return `<div class="exp-mini"><span class="exp-mini-ic" title="${st[2]} 단계">${st[1]}</span><span class="grow">${esc(x.think)}</span><span class="muted small ${expOver(x) ? 'exp-over' : ''}">${late ? '결과 적을 때' : expDue(x)}</span></div>`;
      }).join('') : '<p class="muted small">지금 하는 실험이 없어요. 생각 → 시험 → 결과 → 배움 → 수정, 작게 한 바퀴 돌려 봐요.</p>'}
    </section>`;
  }

  /* ---------- 비전 ---------- */
  function renderVision() {
    const v = state.vision;
    const t = today();
    const q = Number(quarterKey().slice(-1));
    const m = Number(t.slice(5, 7));
    const doneCount = (id) => state.tasks.filter((x) => x.goalId === id && x.done).length;
    const WHY_PH = { y10: '예: 내 글로 사람들을 돕는 사람이 되고 싶어서', y5: '예: 생계 걱정 없이 쓰는 일에 집중하려고', y3: '예: 내 작품이 꾸준히 돈이 되는 구조를 만들려고', y1: '예: 빚을 끝내고 숨 돌릴 여유를 만들려고' };
    const horizon = (key, cls, label, ph) => `<section class="card horizon ${cls}">
      <span class="label">${label}</span>
      <label class="why"><span>🎯 목적 · 왜 이걸 원하나요?</span><input data-bind="vision.why.${key}" value="${esc(v.why[key])}" placeholder="${WHY_PH[key]}" autocomplete="off"></label>
      <label class="why"><span>🌄 이루고 싶은 모습</span></label>
      <textarea data-bind="vision.${key}" placeholder="${ph}">${esc(v[key])}</textarea>
      ${peaksBlock(key)}
    </section>`;
    const conquered = allPeaks().filter((pk) => pk.done).sort((a, b) => (b.doneDate || '').localeCompare(a.doneDate || ''));
    const climbing = climbingAll().map(({ pk, label }) => [label, pk]);

    return `<div class="stack">
      ${structureCard()}

      <p class="muted">멀리서부터 적고, 가까운 것부터 실행해요. 적는 즉시 저장돼요.</p>

      <section class="card summit">
        <div class="card-head"><h2>🏆 내가 넘은 산</h2><span class="muted">${conquered.length}개</span></div>
        ${climbing.length ? `<p class="muted small">지금 오르는 산</p><ul class="climb">${climbing.map(([label, pk]) => `<li><span class="tag">${label}</span> ${esc(pk.text)}</li>`).join('')}</ul>` : ''}
        ${conquered.length ? `<details ${conquered.length <= 3 ? 'open' : ''}><summary class="muted small" style="margin-top:8px">넘은 산 모두 보기</summary>
          <ul class="list">${conquered.map((pk) => `<li><span class="when">${ym(pk.doneDate)}</span><span class="grow">✓ ${esc(pk.text)}</span><span class="tag">${pk.hLabel}</span></li>`).join('')}</ul></details>`
          : '<p class="muted small" style="margin-top:6px">아래 10년·5년·3년·1년 칸에 작은 산을 적고, 넘을 때마다 체크하세요. 넘은 산이 여기에 쌓여요.</p>'}
      </section>

      ${checkinCard()}

      ${horizon('y10', 'h10', '10년 후 · ' + (Number(t.slice(0, 4)) + 10), '어디에 살고, 무슨 일을 하고, 누구와 하루를 보내나요? 이루고 싶은 모습을 편하게 적어 보세요.')}
      <div class="down">↓ 그러려면 5년 뒤엔</div>
      ${horizon('y5', 'h5', '5년 후 · ' + (Number(t.slice(0, 4)) + 5), '어떤 사업·작품·수입 구조가 자리 잡혀 있어야 할까요?')}
      <div class="down">↓ 그러려면 3년 뒤엔</div>
      ${horizon('y3', 'h3', '3년 후 · ' + (Number(t.slice(0, 4)) + 3), '작품·수입·일하는 방식이 어디까지 와 있어야 할까요?')}
      <div class="down">↓ 그러려면 1년 뒤엔</div>
      ${horizon('y1', 'h1', '1년 후 · ' + (Number(t.slice(0, 4)) + 1), '1년 뒤의 나는 어떤 모습인가요?')}

      <section class="card">
        <div class="card-head"><h2>🎯 1년 목표</h2><span class="muted">숫자로, 3~5개</span></div>
        ${v.goals.length ? v.goals.map((g, i) => `<div class="goal ${g.done ? 'done' : ''}">
          <input type="checkbox" data-act="toggle-goal" data-id="${g.id}" ${g.done ? 'checked' : ''} aria-label="달성">
          <span class="t">${esc(g.text)}</span>
          <span class="meta">${doneCount(g.id) ? `연결된 일 ${doneCount(g.id)}개 완료` : ''}</span>
          <span class="mv-pair"><button class="mv" data-act="goal-move" data-id="${g.id}" data-n="-1" ${i === 0 ? 'disabled' : ''} aria-label="위로">▲</button><button class="mv" data-act="goal-move" data-id="${g.id}" data-n="1" ${i === v.goals.length - 1 ? 'disabled' : ''} aria-label="아래로">▼</button></span>
          <button class="icon-btn" data-act="del-goal" data-id="${g.id}" aria-label="삭제">✕</button>
        </div>`).join('') : '<p class="muted small">예: 빚 0원 만들기 · 월수입 300만원 · 워크숍 3회 열기 · 전자책 1권 출간</p>'}
        <form class="add-task" data-form="goal" style="margin-top:10px">
          <input name="goal" placeholder="목표를 적고 Enter" autocomplete="off">
          <button class="btn primary">추가</button>
        </form>
        <p class="hint">여기 적은 목표는 '오늘 할 일'을 추가할 때 연결할 수 있어요.</p>
      </section>

      <div class="down">↓ 거꾸로 쪼개기</div>

      <section class="card">
        <div class="card-head"><h2>🗓️ 이번 분기</h2><span class="muted">${t.slice(0, 4)}년 ${q}분기 · ${q * 3 - 2}~${q * 3}월</span></div>
        <textarea data-bind="vision.quarter.text" placeholder="3개월 안에 끝낼 큰 덩어리 1~3개">${esc(v.quarter.text)}</textarea>
        ${v.quarter.prev ? `<p class="prev">지난 분기: ${esc(v.quarter.prev)}</p>` : ''}
      </section>
      <section class="card">
        <div class="card-head"><h2>📅 이번 달</h2><span class="muted">${m}월</span></div>
        <textarea data-bind="vision.month.text" placeholder="이번 분기 목표를 위해 이번 달에 할 것">${esc(v.month.text)}</textarea>
        ${v.month.prev ? `<p class="prev">지난달: ${esc(v.month.prev)}</p>` : ''}
      </section>
      <section class="card week3">
        <div class="card-head"><h2>📍 이번 주 핵심 3개</h2><span class="muted">${shortDate(weekStart())}~</span></div>
        ${[0, 1, 2].map((i) => `<input data-bind="vision.week.items.${i}" value="${esc(v.week.items[i] || '')}" placeholder="${i + 1}." autocomplete="off">`).join('')}
        <p class="hint">일요일 주간 리뷰에서 다음 주 핵심 3개를 정하면 여기에 자동으로 들어와요.</p>
      </section>
    </div>`;
  }

  /* ---------- 주간 리뷰 ---------- */
  let reviewWeek = null;
  let statOpen = null; // 주간 리뷰에서 펼친 칸 ('done' | 'linked' | 'peaks' | 'steps' | 'exps')
  // 누르면 아래에 내용이 펼쳐지는 숫자 칸 (내용이 없으면 누를 수 없음)
  const statBtn = (key, big, label, n) => `<button type="button" class="stat stat-btn ${statOpen === key ? 'open' : ''}" data-act="stat-open" data-k="${key}" ${n ? '' : 'disabled'} aria-expanded="${statOpen === key}"><b>${big}</b><span>${label}</span></button>`;
  function statDetail(key, ws) {
    const we = addDays(ws, 6);
    const inWeek = (d) => d && d >= ws && d <= we;
    const empty = '<p class="muted small" style="padding:10px 0">이번 주에는 없어요.</p>';
    const wrap = (title, body) => `<div class="done-list"><p class="detail-title">${title}</p>${body || empty}</div>`;
    const tagsOf = (x) => { const g = x.goalId && goalName(x.goalId); const pk = x.peakId && findPeak(x.peakId); return `${g ? `<span class="tag">🎯 ${esc(g)}</span>` : ''}${pk ? `<span class="tag">⛰️ ${esc(pk.text)}</span>` : ''}`; };
    if (key === 'done') return wrap('✅ 끝낸 일', doneList(ws));
    if (key === 'exps') {
      const list = state.experiments.filter((x) => x.status === 'done' && inWeek(x.doneDate));
      return wrap('🔄 끝낸 실험', list.map((x) => `<div class="done-item"><span>${RESULTS[x.result]?.[0] || '·'} ${esc(x.think)}${x.learn ? `<br><span class="muted small">📖 ${esc(x.learn)}</span>` : ''}</span><span class="muted small">${shortDate(x.doneDate)}</span></div>`).join(''));
    }
    if (key === 'linked') {
      const list = state.tasks.filter((x) => x.done && inWeek(x.doneDate) && (x.goalId || x.peakId)).sort((a, b) => b.doneDate.localeCompare(a.doneDate));
      return wrap('🎯 목표와 연결된 일', list.map((x) => `<div class="done-item"><span>✓ ${esc(x.text)} ${tagsOf(x)}</span><span class="muted small">${shortDate(x.doneDate)}</span></div>`).join(''));
    }
    if (key === 'peaks') {
      const list = allPeaks().filter((pk) => pk.done && inWeek(pk.doneDate));
      return wrap('⛰️ 넘은 작은 산', list.map((pk) => `<div class="done-item"><span>🚩 ${esc(pk.text)} <span class="tag">${pk.hLabel}</span></span><span class="muted small">${shortDate(pk.doneDate)}</span></div>`).join(''));
    }
    if (key === 'steps') {
      const list = allPeaks().flatMap((pk) => (pk.steps || []).filter((x) => x.done && inWeek(x.doneDate)).map((x) => ({ x, pk })));
      return wrap('🪜 이룬 작은 목표', list.map(({ x, pk }) => `<div class="done-item"><span>✓ ${esc(x.text)} <span class="tag">⛰️ ${esc(pk.text)}</span></span><span class="muted small">${shortDate(x.doneDate)}</span></div>`).join(''));
    }
    return '';
  }
  function doneList(ws) {
    const we = addDays(ws, 6);
    const done = state.tasks.filter((x) => x.done && x.doneDate && x.doneDate >= ws && x.doneDate <= we).sort((a, b) => b.doneDate.localeCompare(a.doneDate));
    const days = [...new Set(done.map((x) => x.doneDate))];
    return `${days.map((d) => `<div class="done-day"><b>${shortDate(d)}</b>
      ${done.filter((x) => x.doneDate === d).map((x) => `<div class="done-item"><span>✓ ${esc(x.text)} <span class="muted small">${esc(catOf(x.cat).icon)}</span></span><button class="btn sm ghost" data-act="undo-done" data-id="${x.id}">↩︎ 되돌리기</button></div>`).join('')}
    </div>`).join('')}`;
  }

  function lifeReviewCard(ws) {
    const answers=state.operations.lifeReview[ws]||{};
    return `<section class="life-review" id="life-review">
      <h3>🌿 삶의 점검</h3>
      <p class="hint">한 번씩 누르면 저장돼요. 답하지 않아도 괜찮아요.</p>
      ${LIFE_QUESTIONS.map(([id,label])=>`<div class="life-question" role="group" aria-label="${esc(label)}">
        <p>${esc(label)}</p>
        <div class="life-answer-grid">${LIFE_ANSWERS.map(([value,name])=>`<button type="button" class="btn sm life-answer" data-act="life-review-answer" data-id="${id}" data-answer="${value}" data-week="${ws}" aria-pressed="${answers[id]===value}">${name}</button>`).join('')}</div>
      </div>`).join('')}
      <p class="hint">점수나 목표 달성률에는 넣지 않아요. 같은 답을 다시 누르면 지워져요.</p>
    </section>`;
  }
  function chooseLifeReview(week,id,value){
    if(localLoadError||week!==reviewWeek||!validJourneyDate(week)||weekStart(week)!==week||week>weekStart()||!LIFE_QUESTIONS.some(q=>q[0]===id)||!LIFE_ANSWERS.some(a=>a[0]===value))return;
    const previous=state.operations.lifeReview;
    const next={...(previous[week]||{})};
    if(next[id]===value)delete next[id];else next[id]=value;
    state.operations.lifeReview={...previous};
    if(Object.keys(next).length)state.operations.lifeReview[week]=next;else delete state.operations.lifeReview[week];
    if(!save()){state.operations.lifeReview=previous;return;}
    // Do not re-render unsaved free-text fields elsewhere on the weekly review.
    document.querySelectorAll('#life-review [data-act=life-review-answer]').forEach(btn=>btn.setAttribute('aria-pressed',String(next[btn.dataset.id]===btn.dataset.answer)));
  }
  function renderReview() {
    const cur = weekStart();
    // 월요일에 여는 경우엔 지난주를 리뷰하는 게 자연스러움
    if (!reviewWeek) reviewWeek = new Date().getDay() === 1 && !state.reviews.some((r) => r.week === addDays(cur, -7)) ? addDays(cur, -7) : cur;
    const ws = reviewWeek;
    const st = weekStats(ws);
    const r = state.reviews.find((x) => x.week === ws) || { wins: '', lesson: '', next: ['', '', ''] };
    const past = [...state.reviews].filter((x) => x.week !== ws).sort((a, b) => b.week.localeCompare(a.week));

    return `<div class="stack">
      <section class="card">
        <div class="card-head">
          <h2>📊 ${shortDate(ws)} ~ ${shortDate(addDays(ws, 6))}</h2>
          <span class="row" style="flex-wrap:nowrap;flex:none">
            <button class="btn sm ghost" data-act="week-shift" data-n="-7" aria-label="이전 주">←</button>
            <button class="btn sm ghost" data-act="week-shift" data-n="7" aria-label="다음 주" ${ws >= cur ? 'disabled' : ''}>→</button>
          </span>
        </div>
        ${lifeReviewCard(ws)}
        <div class="grid2">
          <div class="stat"><b>${st.expRun}개</b><span>🧪 이번 주 실험</span></div>
          ${statBtn('exps', `${st.expDone}개`, '🔄 끝낸 실험', st.expDone)}
          <div class="stat"><b>${st.rules}</b><span>📅 지킨 규칙</span></div>
          <div class="stat"><b>${st.checked}화 · ${st.reserved}화</b><span>📚 검수 · 예약</span></div>
          ${statBtn('done', `${st.done}개`, '✅ 끝낸 일 전체', st.done)}
          ${statBtn('linked', `${st.done ? Math.round((st.linked / st.done) * 100) : 0}%`, '🎯 목표와 연결된 일', st.linked)}
          ${statBtn('peaks', `${st.peaks}개`, '⛰️ 넘은 작은 산', st.peaks)}
          ${statBtn('steps', `${st.steps ?? 0}개`, '🪜 이룬 작은 목표', st.steps)}
        </div>
        ${statOpen ? statDetail(statOpen, ws) : ''}
      </section>

      ${latePeaks().length ? `<section class="card late-card">
        <div class="card-head"><h2>⏰ 늦어진 작은 산</h2><span class="muted">${latePeaks().length}개</span></div>
        <p class="muted small">목표 달이 지났어요. 괜찮아요, 날짜를 다시 잡거나 넘었으면 체크해요.</p>
        ${latePeaks().map((pk) => `<div class="late-item">
          <div><b>${esc(pk.text)}</b> <span class="tag">${pk.hLabel}</span><div class="muted small">목표였던 달 ${ym(pk.due)}</div></div>
          <div class="row" style="margin-top:6px">
            <button class="btn sm" data-act="peak-push" data-id="${pk.id}" data-n="1">+1달</button>
            <button class="btn sm" data-act="peak-push" data-id="${pk.id}" data-n="3">+3달</button>
            <input type="month" data-peak="${pk.id}" data-field="due" value="${esc(pk.due)}" aria-label="새 목표 달" style="width:auto;min-height:36px;padding:4px 8px">
            <button class="btn sm" data-act="peak-toggle" data-id="${pk.id}">✓ 넘었어요</button>
          </div>
        </div>`).join('')}
      </section>` : ''}

      <section class="card ops-card"><div class="card-head"><h2>🌿 이번 주 운영 기록</h2></div>
        ${weekDays(ws).filter(d=>focusIds(d).some(Boolean)||state.operations.recovery[d]?.length).map(d=>{
          const f=focusIds(d).map((id,rank)=>({task:state.tasks.find(x=>x.id===id),rank})).filter(x=>x.task);
          const h=Array.isArray(state.operations.recovery[d])?state.operations.recovery[d]:[];
          return `<p class="ops-line"><b>${shortDate(d)}</b> ${f.length?f.map(({task,rank})=>(rank+1)+'. '+esc(task.text)+(task.done?' ✓':'')).join(' · '):'핵심 미선택'}<br><span class="muted small">확보한 회복 시간: ${h.map(id=>HEALTH_ITEMS.find(x=>x[0]===id)?.[1]).filter(Boolean).join(' · ')||'기록 없음'}</span></p>`;
        }).join('')||'<p class="muted small">운영판에 기록하면 여기에 모여요.</p>'}
        <p class="hint">기록이 없는 날은 실패가 아니에요.</p>
      </section>
      <section class="card journey-card"><div class="card-head"><h2>🌱 I Like · 이번 주 나만의 순간</h2><button class="btn sm ghost" data-act="review-likes">통계 ›</button></div>
        <p class="hint">이번 주 기록 ${journeyList().filter(r=>r.date>=ws&&r.date<=addDays(ws,6)&&r.date<=today()).length}번. 자세한 기록은 일상 통계에서 돌아봐요.</p>
      </section>
      <form class="card" data-form="review">
        <div class="card-head"><h2>📝 5분 리뷰</h2></div>
        <label class="field"><span>이번 주 잘한 것 (작은 것도 OK)</span><textarea name="wins" placeholder="예: 외주 1건 따냄, 3일 동안 2~5시 지킴">${esc(r.wins)}</textarea></label>
        <label class="field"><span>아쉬운 점 · 배운 것</span><textarea name="lesson" placeholder="예: 오후에 SNS 보다가 1시간 날림 → 휴대폰을 다른 방에">${esc(r.lesson)}</textarea></label>
        <div class="field"><span>다음 주 핵심 3개</span>
          <div class="week3">${[0, 1, 2].map((i) => `<input name="next${i}" value="${esc(r.next[i] || '')}" placeholder="${i + 1}." autocomplete="off">`).join('')}</div>
        </div>
        <button class="btn primary block" style="margin-top:14px">${state.reviews.some((x) => x.week === ws) ? '고쳐서 저장' : '리뷰 저장하기'}</button>
        <p class="hint">저장하면 '다음 주 핵심 3개'가 비전 탭의 이번 주 칸으로 넘어가요.</p>
      </form>

      ${past.length ? `<section class="card">
        <div class="card-head"><h2>🗂️ 지난 리뷰</h2></div>
        ${past.map((p) => `<details class="review"><summary>${shortDate(p.week)} 주 · ${p.stats?.rules ? `📅 규칙 ${p.stats.rules}` : `🔥 ${p.stats?.fire || 0}개`}</summary>
          <div class="body">${p.wins ? `잘한 것\n${esc(p.wins)}\n\n` : ''}${p.lesson ? `배운 것\n${esc(p.lesson)}\n\n` : ''}${p.next.filter(Boolean).length ? `다음 주 핵심\n${p.next.filter(Boolean).map((n) => '· ' + esc(n)).join('\n')}` : ''}</div>
        </details>`).join('')}
      </section>` : ''}
    </div>`;
  }

  /* ---------- 설정 ---------- */
  function renderSettings() {
    return `<div class="stack">
      <section class="card guide">
        <div class="card-head"><h2>📖 사용법</h2></div>
        <ol>
          <li><b>처음 한 번</b>: 비전 탭에서 1년 목표를 적고, 🌱 성장 탭에서 첫 실험을 하나 시작해요. 요일별 규칙과 할 일 종류는 이 화면 아래에서 바꿀 수 있어요.</li>
          <li><b>매일</b>: 오늘 운영판에서 회복 시간과 집중할 일 하나를 선택해요. 비서 제안함은 필요한 제안만 수락하세요.</li>
          <li><b>일요일</b>: 회복 시간을 먼저 확보하고 주간 리뷰에서 다음 주 핵심 결과를 정해요.</li>
          <li><b>실험할 때</b>: 🌱 성장 탭에서 생각 → 시험 → 결과 → 배움 → 수정 순서로 적어요. 수정 방향은 다음 실험의 생각으로 이어져요.</li>
          <li><b>주말</b>: 주간 리뷰 5분. 지킨 규칙과 연재 화수가 자동으로 모여요.</li>
          <li><b>한 달에 한 번</b>: 비전 탭을 다시 읽고 이번 달 목표를 적어요.</li>
        </ol>
      </section>

      <section class="card" id="rules-set">
        <div class="card-head"><h2>📅 요일별 규칙</h2></div>
        <p class="muted small">오늘 탭의 '오늘의 규칙'에 요일마다 나오는 목록이에요. 고정된 회사 일정은 가정하지 않아요.</p>
        ${[1, 2, 3, 4, 5, 6, 0].map((d) => `<div class="set-day">
          <b class="set-day-name ${d === 0 || d === 6 ? 'we' : ''}">${DAYS[d]}</b>
          <div class="set-day-list">
            ${rulesOf(d).map((r, i, l) => `<div class="set-row">
              <input data-rule-day="${d}" data-rule="${r.id}" value="${esc(r.text)}" aria-label="${DAYS[d]}요일 규칙">
              ${r.kind ? '<span class="link-ic" title="연재 보드와 연결">🔗</span>' : ''}
              <span class="mv-pair"><button class="mv" data-act="rule-move" data-day="${d}" data-id="${r.id}" data-n="-1" ${i === 0 ? 'disabled' : ''} aria-label="위로">▲</button><button class="mv" data-act="rule-move" data-day="${d}" data-id="${r.id}" data-n="1" ${i === l.length - 1 ? 'disabled' : ''} aria-label="아래로">▼</button></span>
              <button class="icon-btn" data-act="rule-del" data-day="${d}" data-id="${r.id}" aria-label="삭제">✕</button>
            </div>`).join('')}
            <form class="set-add" data-form="rule" data-day="${d}"><input name="rule" placeholder="+ 규칙 더하기" autocomplete="off"><button class="btn sm">추가</button></form>
          </div>
        </div>`).join('')}
        <p class="hint">▲▼로 순서를 바꾸면 오늘 탭에도 그 순서대로 나와요. 🔗 표시는 연재 보드와 연결된 규칙이에요. 그날 예약·출력을 하면 저절로 체크돼요.</p>
      </section>

      <section class="card" id="cats-set">
        <div class="card-head"><h2>🏷️ 할 일 종류</h2></div>
        <p class="muted small">오늘 할 일을 나누는 칸이에요. 지운 종류의 일은 📦 기타로 옮겨져요.</p>
        ${catList().map((c, i) => `<div class="set-row">
          <input class="set-icon" data-cat="${esc(c.id)}" data-field="icon" value="${esc(c.icon)}" aria-label="아이콘" maxlength="4">
          <input data-cat="${esc(c.id)}" data-field="label" value="${esc(c.label)}" aria-label="이름">
          <span class="mv-pair"><button class="mv" data-act="cat-move" data-id="${esc(c.id)}" data-n="-1" ${i === 0 ? 'disabled' : ''} aria-label="위로">▲</button><button class="mv" data-act="cat-move" data-id="${esc(c.id)}" data-n="1" ${i === catList().length - 1 ? 'disabled' : ''} aria-label="아래로">▼</button></span>
          ${c.id === 'etc' ? '<span class="icon-btn" aria-hidden="true"></span>' : `<button class="icon-btn" data-act="cat-del" data-id="${esc(c.id)}" aria-label="삭제">✕</button>`}
        </div>`).join('')}
        <form class="set-add" data-form="cat"><input class="set-icon" name="icon" placeholder="🏷️" maxlength="4" aria-label="아이콘"><input name="label" placeholder="새 종류 (예: 영어)" autocomplete="off"><button class="btn sm">추가</button></form>
      </section>

      <section class="card" id="serials-set">
        <div class="card-head"><h2>📚 연재 작품</h2></div>
        <p class="muted small">'다음 출력'은 다음에 출력할 화 번호예요. 처음 쓸 때 지금 연재 중인 화 번호로 맞춰 주세요.</p>
        ${state.serials.map((w) => `<div class="set-work">
          <div class="set-row"><input data-work="${w.id}" data-field="name" value="${esc(w.name)}" aria-label="작품 이름"><button class="icon-btn" data-act="work-del" data-id="${w.id}" aria-label="삭제">✕</button></div>
          <div class="row" style="margin-top:6px">
            <label class="small">다음 출력 <input data-work="${w.id}" data-field="next" value="${w.next}" inputmode="numeric" style="width:70px;min-height:36px;padding:4px 8px">화</label>
            <label class="small">한 번에 <select data-work="${w.id}" data-field="batch" style="width:auto;min-height:36px;padding:2px 8px">${[1, 2, 3, 4, 5, 6, 7, 10].map((n) => `<option value="${n}" ${w.batch === n ? 'selected' : ''}>${n}화</option>`).join('')}</select></label>
          </div>
        </div>`).join('')}
        <form class="set-add" data-form="work" style="margin-top:10px"><input name="work" placeholder="+ 작품 더하기" autocomplete="off"><button class="btn sm">추가</button></form>
      </section>

      <section class="card" id="assist-set">
        <div class="card-head"><h2>🤖 비서 연결</h2></div>
        <p class="muted small">일정과 할 일을 <b>나만 보는 비공개 GitHub 저장소</b>에 올려요. 비서 제안은 별도 파일에서 읽고, 수락한 건만 로컬 할 일에 반영해요. 토큰은 <b>이 폰에만</b> 저장되고, 백업이나 기록 복사에는 들어가지 않아요.</p>
        <button class="btn sm ghost" data-act="ops-add-categories">5개 운영 분야 추가 (기존 종류 유지)</button>
        <label class="field"><span>비공개 저장소 (예: 내아이디/life-dashboard-data)</span><input id="sync-repo" data-sync="repo" value="${esc(sync.repo)}" placeholder="아이디/저장소이름" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false"></label>
        <label class="field"><span>토큰</span><input id="sync-token" class="mask" data-sync="token" value="" placeholder="${sync.token ? '저장됨 ●●●● (바꾸려면 새로 붙여넣기)' : 'github_pat_…'}" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false"></label>
        <label class="fl" style="margin-top:6px"><input id="sync-on" type="checkbox" data-sync-on ${sync.on ? 'checked' : ''}><span>고칠 때마다 자동으로 올리기<small class="muted" id="sync-on-hint" ${sync.on || sync.lastOk ? 'hidden' : ''}><br>[지금 올리기]가 성공하면 저절로 켜져요.</small></span></label>
        <div class="row" style="margin-top:6px">
          <button class="btn primary" data-act="sync-now">지금 올리기 · 연결 확인</button>
          <button class="btn ghost danger" id="sync-clear" data-act="sync-clear" ${sync.token || sync.repo ? '' : 'hidden'}>연결 끊기</button>
        </div>
        <p class="hint" id="sync-status" role="status">${esc(syncStatus())}</p>
        <div id="sync-recovery" class="sync-recovery" ${sync.conflict?'':'hidden'}>
          <p><b>두 기록을 먼저 백업해 주세요.</b> 충돌 중에는 자동으로 올리지 않아요.</p>
          <div class="row"><button class="btn sm" data-act="export">내 기기 기록 백업</button><button class="btn sm" data-act="sync-remote-download">원격 백업 받기</button></div>
          <div class="row" style="margin-top:8px"><button class="btn sm" data-act="sync-remote-restore">원격 기록 가져오기</button><button class="btn sm" data-act="sync-local-select">이 기기 기록을 백업으로 선택</button></div>
        </div>
        <details class="ops-details"><summary>백업 복구 도구</summary><div class="row"><button class="btn sm" data-act="sync-remote-download">원격 백업 받기</button><button class="btn sm" data-act="sync-remote-restore">원격 기록 가져오기</button></div>
        ${readRescue(SYNC_RESCUE_LOCAL)?'<button class="btn sm ghost" data-act="sync-rescue-local">복구 전 기기 기록 받기</button>':''}
        ${readRescue(SYNC_RESCUE_REMOTE)?'<button class="btn sm ghost" data-act="sync-rescue-remote">이전 원격 기록 받기</button>':''}
        </details>
        <details style="margin-top:8px"><summary class="muted small">저장소와 토큰 만드는 법</summary>
          <ol class="guide-steps">
            <li>GitHub에서 새 저장소를 만들어요. <b>Private</b>로 하고 <b>Add a README</b>를 체크해요. (이름 예: life-dashboard-data)</li>
            <li>GitHub → 내 프로필 → <b>Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token</b></li>
            <li><b>Repository access</b>는 <b>Only select repositories</b>로 방금 만든 저장소 하나만 고르고, <b>Permissions → Repository permissions → Contents</b>를 <b>Read and write</b>로 해요. 만료는 1년쯤으로 해요.</li>
            <li>만들어진 <b>github_pat_…</b> 글자를 위 토큰 칸에 붙여넣고, 저장소 이름을 적은 뒤 <b>지금 올리기</b>를 눌러요.</li>
          </ol>
          <p class="hint">기록은 <b>data/state.json</b>으로 올리고 비서 제안은 <b>data/assistant-inbox.json</b>에서 읽어요. 토큰은 대화에 붙여 넣지 마세요.</p>
        </details>
      </section>

      <section class="card" id="transfer">
        <div class="card-head"><h2>📱 사파리 ↔ 홈 화면 앱 기록 옮기기</h2></div>
        <p class="muted small">아이폰은 <b>사파리</b>와 <b>홈 화면에 추가한 앱</b>이 기록을 따로 저장해요. 한쪽에 쓴 기록이 다른 쪽에서 안 보이면 이렇게 옮기세요.</p>
        <ol class="guide-steps">
          <li>기록이 <b>있는 쪽</b>(예: 사파리)에서 이 화면의 <b>📋 기록 복사하기</b>를 눌러요.</li>
          <li>기록이 <b>없는 쪽</b>(예: 홈 화면 앱)을 열고 설정 → <b>📥 복사한 기록 가져오기</b> → 뜨는 <b>붙여넣기</b>를 눌러요.</li>
        </ol>
        <button class="btn block" data-act="copy-state" style="margin-top:10px">📋 기록 복사하기</button>
        <button class="btn primary block" data-act="clip-import" style="margin-top:8px">📥 복사한 기록 가져오기</button>
        <p class="hint">누르면 위에 <b>붙여넣기</b> 말풍선이 떠요. 그걸 한 번 더 누르면 돼요.</p>
        <details style="margin-top:8px"><summary class="muted small">버튼이 안 되면: 직접 붙여넣기</summary>
          <textarea id="paste-state" placeholder="여기를 한 번 누르고, 한 번 더 누르면 뜨는 '붙여넣기'를 누르세요" style="margin-top:8px;min-height:90px"></textarea>
          <button class="btn block" data-act="paste-import" style="margin-top:8px">📥 붙여넣은 기록 가져오기</button>
        </details>
      </section>

      <section class="card">
        <div class="card-head"><h2>💾 백업</h2></div>
        <p class="muted small">버전 ${APP_VERSION}</p>
        <p class="muted small">기록은 이 브라우저에만 저장돼요. 폰과 컴퓨터를 옮기거나 브라우저 기록을 지우기 전에 꼭 내보내 두세요.</p>
        <div class="row" style="margin-top:12px">
          <button class="btn" data-act="export">⬇️ 내보내기</button>
          <label class="btn" style="display:inline-flex;align-items:center">⬆️ 가져오기<input type="file" accept="application/json,.json" data-act="import" hidden></label>
        </div>
      </section>

      <section class="card">
        <div class="card-head"><h2>🧹 초기화</h2></div>
        <p class="muted small">모든 기록을 지우고 처음부터 시작해요. 되돌릴 수 없어요.</p>
        <button class="btn danger" data-act="reset" style="margin-top:10px">이 기기 운영 기록 초기화 (돈 제외)</button>
      </section>
    </div>`;
  }

  /* ---------- 렌더 ---------- */
  const TABS = { today: renderToday, cal: renderCal, money: renderMoney, more: renderMore, grow: renderGrow, vision: renderVision, review: renderReview, mood: renderMood, stats: renderStats, settings: renderSettings };
  const hashRoute=()=>location.hash==='#progress'?'cal':location.hash==='#inbox'?'today':TABS[location.hash.slice(1)]?location.hash.slice(1):'cal';
  const hashScroll=()=>{ if(location.hash==='#progress')$('#calendar-task-list')?.scrollIntoView({block:'start'});if(location.hash==='#inbox')$('#assistant-inbox')?.scrollIntoView({block:'start'}); };
  let tab=hashRoute();
  if(location.hash==='#progress')calTaskView='progress';

  // 화면을 그리는 도중 입력칸이 사라지며 생기는 blur/change로 다시 그리기가 겹치지 않게 함
  let rendering = false, renderAgain = false;
  function render(focusSel) {
    if (rendering) { renderAgain = true; return; }
    rendering = true;
    try { drawScreen(focusSel); } finally { rendering = false; }
    if (renderAgain) { renderAgain = false; setTimeout(() => render(), 0); }
  }

  function drawScreen(focusSel) {
    rollPeriods();
    const d = new Date();
    $('#today-label').textContent = `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일 ${DAYS[d.getDay()]}요일`;
    const warning=localLoadError?`<section class="card sync-recovery" role="alert"><h2>기존 기록 보호 중</h2><p>이 기기에 저장된 기록을 읽지 못했어요. 원본이 덮어쓰이지 않도록 저장과 동기화를 중단했어요. 먼저 원본을 백업하거나 정상 백업을 복구해 주세요.</p><div class="row"><button class="btn sm" data-act="export">기존 원본 백업</button><button class="btn sm" data-act="go" data-to="settings">복구 설정</button></div></section>`:'';
    $('#app').innerHTML = warning+TABS[tab]();
    document.querySelectorAll('.tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab || (tab==='stats'&&b.dataset.tab==='more')));
    if (focusSel) { const el = $(focusSel); if (el) { for(let p=el.parentElement;p;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true; el.focus(); } }
    document.querySelectorAll('.grow-text, .exp-text').forEach(autoGrow);
    setTimeout(syncTyping, 0);
  }

  function go(t) {
    tab = t;
    if (t === 'review') reviewWeek = null;
    // 탭을 바꿀 때 주소(#)를 남겨서, 폰의 '뒤로' 버튼으로 이전 탭에 돌아가게 함
    if (location.hash !== '#' + t) { history.pushState(null, '', '#' + t); }
    render();
    window.scrollTo(0, 0);
  }

  // '뒤로' 버튼이나 주소 변경으로 탭이 바뀌면 그 탭을 보여 줌
  function syncFromHash() {
    const t=hashRoute(),special=['#progress','#inbox'].includes(location.hash);
    if(t===tab&&!special)return;
    if(location.hash==='#progress')calTaskView='progress';
    tab = t;
    if (t === 'review') reviewWeek = null;
    render();
    window.scrollTo(0, 0);hashScroll();
  }
  window.addEventListener('popstate', syncFromHash);
  window.addEventListener('hashchange', syncFromHash);

  let toastTimer;
  function toast(msg) {
    const el = $('#toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2400);
  }

  function setPath(path, value) {
    const keys = path.split('.');
    let o = state;
    for (let i = 0; i < keys.length - 1; i++) o = o[keys[i]];
    o[keys[keys.length - 1]] = value;
  }

  // 숫자만 쳤을 때만 쉼표를 넣고, 커서 위치는 그대로 둠. "50만"처럼 한글을 쓰는 중이면 건드리지 않음
  const formatMoneyInput = (el, composing) => {
    const v = el.value;
    if (composing || /[^\d,\s]/.test(v)) return;
    const digits = v.replace(/\D/g, '');
    if (!digits) { el.value = ''; return; }
    const caret = el.selectionStart ?? v.length;
    const before = v.slice(0, caret).replace(/\D/g, '').length;
    const out = Number(digits).toLocaleString('ko-KR');
    if (out === v) return;
    el.value = out;
    let pos = 0, seen = 0;
    while (pos < out.length && seen < before) { if (/\d/.test(out[pos])) seen++; pos++; }
    try { el.setSelectionRange(pos, pos); } catch (e) { /* 일부 입력칸은 커서 지정 불가 */ }
  };

  // 옛 아이폰 등 <dialog>를 지원하지 않는 브라우저 대비
  const openDlg = (d) => { if (typeof d.showModal === 'function') d.showModal(); else { d.classList.add('fallback'); d.setAttribute('open', ''); } };
  const closeDlg = () => { const d = $('#dlg'); if (typeof d.close === 'function') d.close(); else d.removeAttribute('open'); };

  /* ---------- 앱 안 확인창 ---------- */
  // 폰 기본 확인창(confirm)은 아이폰에서 '대화상자 차단'을 한 번 누르면 이후 늘 '취소'로 처리돼 삭제가 안 됨 → 직접 그림
  let askResolve = null;
  function ask(msg) {
    return new Promise((resolve) => {
      if (askResolve) askResolve(false);
      askResolve = resolve;
      const del = /지울|지워|되돌릴|바꿀까요/.test(msg);
      const dlg = $('#dlg');
      dlg.innerHTML = `<div class="dlg ask"><p class="ask-msg">${esc(msg)}</p>
        <div class="row end"><button type="button" class="btn ghost" data-ask="0">취소</button><button type="button" class="btn ${del ? 'danger' : 'primary'}" data-ask="1">${/지울|지워/.test(msg) ? '지우기' : '확인'}</button></div></div>`;
      openDlg(dlg);
      setTimeout(() => dlg.querySelector('[data-ask="1"]')?.focus(), 0);
    });
  }
  // 바깥을 누르거나 뒤로 가기·Esc로 닫으면 '취소'
  $('#dlg').addEventListener('close', () => { if (askResolve) { const r = askResolve; askResolve = null; r(false); } });

  /* ---------- 이벤트 ---------- */
  document.addEventListener('click', async (e) => {
    // 앱 안 확인창의 [취소]/[확인]
    const askBtn = e.target.closest('[data-ask]');
    if (askBtn) { const r = askResolve; askResolve = null; closeDlg(); if (r) r(askBtn.dataset.ask === '1'); return; }
    const tabBtn = e.target.closest('.tabs button');
    if (tabBtn) return go(tabBtn.dataset.tab);

    if (e.target.closest('[data-close]')) return closeDlg();

    const el = e.target.closest('[data-act]');
    if (!el) return;
    const id = el.dataset.id;
    switch (el.dataset.act) {
      case 'go': if(el.dataset.to==='stats'){statsPeriod='week';statsAnchor=null;statsLikesOpen=false;}return go(el.dataset.to);
      case 'go-calendar-today': calSel=today();calMonth=monthKey(calSel);return go('cal');
      case 'open-legacy': legacyOpen=true; go('today'); document.querySelector('[data-keep=legacy]')?.scrollIntoView({block:'start'}); return;
      case 'event-ics': exportEventReminder(findEv(id)); return;
      case 'money-month': {const [y,m]=moneyMonth.split('-').map(Number);moneyMonth=ymd(new Date(y,m-1+Number(el.dataset.n),1)).slice(0,7);moneyEditId='';render();return;}
      case 'money-quick-type': {
        const f=el.closest('form[data-form=money-entry]');
        if(!f||!['living','other'].includes(el.dataset.v))return;
        f.elements.type.value=el.dataset.v;
        f.elements.type.dispatchEvent(new Event('change',{bubbles:true}));
        return;
      }
      case 'money-edit': moneyEditId=id; render(); $('#money-entry')?.scrollIntoView({block:'start'}); return;
      case 'money-edit-cancel': moneyEditId='';render();return;
      case 'money-delete': {
        if(!money.entries.some(x=>x.id===id)||!await ask('이 돈 기록을 지울까요?'))return;
        if(moneySave({...money,entries:money.entries.filter(x=>x.id!==id)})){moneyEditId='';moneyHistoryOpen=true;render();toast('기록을 지웠어요');} return;
      }
      case 'money-export': {
        let data=money; if(moneyWarning){try{const raw=localStorage.getItem(MONEY_KEY); if(raw){downloadBlob(raw,'돈관리-복구-'+today()+'.json','application/json');return}}catch{} toast('기존 기록을 읽을 수 없어요');return;}
        downloadBlob(JSON.stringify(data,null,2),'돈관리-백업-'+today()+'.json','application/json');return;
      }
      case 'money-share': {
        if(!syncReady()||!sync.on||sync.conflict||moneyWarning||(!moneyCount(moneyMonth)&&!Object.keys(money.plans[moneyMonth]||{}).length))return;
        if(!await ask('선택한 달의 수입·고정비·생활비·기타·이자·상환·저축·투자 합계와 예산 목표만 비공개 비서 저장소에 올릴까요? 거래별 메모와 잔액은 제외하며 GitHub 이전 기록이 남을 수 있어요.'))return;
        const m=moneyMonth;state.operations.moneySummary={month:m,actual:moneyActual(m),plan:{...(money.plans[m]||{})},updated:new Date().toISOString()};
        save();toast('합계를 공유 대기 중이에요. 비서 연결 상태에서 업로드를 확인하세요.');render();return;
      }
      case 'money-unshare': {
        if(!await ask('앞으로 비서용 합계를 포함하지 않을까요? 기존 GitHub 커밋은 남을 수 있어요.'))return;
        state.operations.moneySummary=null;save();render();toast('앞으로 합계를 공유하지 않아요. 원격 합계는 다음 정상 동기화 전까지 남을 수 있어요.');return;
      }
      case 'cal-prev': case 'cal-next': {
        const [cy, cm] = calMonth.split('-').map(Number);
        newDue='';calMonth = ymd(new Date(cy, cm - 1 + (el.dataset.act === 'cal-next' ? 1 : -1), 1)).slice(0, 7);
        calSel = calMonth === monthKey(today()) ? today() : `${calMonth}-01`;
        render(); return;
      }
      case 'cal-filter': calFilterOpen = !calFilterOpen; render(); return;
      case 'cal-today': newDue='';calMonth = monthKey(today()); calSel = today(); render(); return;
      case 'cal-day': newDue='';calSel = el.dataset.d; render(); return;
      case 'stats-open': statsPeriod='week';statsAnchor=null;statsLikesOpen=false;go('stats');return;
      case 'stats-period': if(['week','month'].includes(el.dataset.period)){statsPeriod=el.dataset.period;render();}return;
      case 'stats-shift': if(['-1','1'].includes(el.dataset.n))shiftStats(Number(el.dataset.n));return;
      case 'stats-mood': moodPeriod=statsPeriod;moodAnchor=statsAnchor;go('mood');return;
      case 'stats-likes': statsLikesOpen=!statsLikesOpen;render();document.querySelector('[data-act=stats-likes]')?.focus({preventScroll:true});return;
      case 'journey-open-stats': statsPeriod='week';statsAnchor=null;statsLikesOpen=true;go('stats');$('.stats-likes')?.scrollIntoView({block:'start'});return;
      case 'review-likes': statsPeriod='week';statsAnchor=reviewWeek;statsLikesOpen=true;go('stats');$('.stats-likes')?.scrollIntoView({block:'start'});return;
      case 'stats-money': moneyMonth=monthKey(statsBounds().through);moneyEditId='';go('money');return;
      case 'stats-review': go('review');reviewWeek=weekStart(statsBounds().through);render();return;
      case 'mood-rate': {
        const day=el.dataset.d,score=Number(el.dataset.score);
        if(setMood(day,score,state.operations.mood[day]?.note||'')){
          render();document.querySelector('#mood-card [data-score="'+score+'"]')?.focus({preventScroll:true});
        }return;
      }
      case 'mood-edit': openMoodEdit(el.dataset.d);return;
      case 'mood-edit-score': {
        const f=el.closest('form[data-form=mood]'),score=Number(el.dataset.score);
        if(!f||!Number.isInteger(score)||score<1||score>5)return;
        f.elements.score.value=score;
        f.querySelector('[data-mood-label]').textContent=MOOD_LABELS[score-1];
        f.querySelectorAll('.mood-star').forEach(b=>{const n=Number(b.dataset.score);b.classList.toggle('filled',n<=score);b.textContent=n<=score?'★':'☆';b.setAttribute('aria-pressed',String(n===score));});
        return;
      }
      case 'mood-open': moodAnchor=el.dataset.d;moodPeriod='month';go('mood');return;
      case 'mood-period': if(['week','month'].includes(el.dataset.period)){moodPeriod=el.dataset.period;render();}return;
      case 'mood-shift': if(['-1','1'].includes(el.dataset.n))shiftMoodPeriod(Number(el.dataset.n));return;
      case 'mood-delete': {
        const day=el.dataset.d;
        if(!moodDateOkay(day)||!state.operations.mood[day])return;
        if(el.dataset.armed!=='1'){el.dataset.armed='1';el.textContent='한 번 더 누르면 삭제';return;}
        const previous=state.operations.mood;
        state.operations.mood={...previous};delete state.operations.mood[day];
        if(!save()){state.operations.mood=previous;return;}
        closeDlg();render();return;
      }
      case 'journey-plan': openEvent(null,el.dataset.d||today(),true); return;
      case 'journey-add': openJourney(null,el.dataset.d||today()); return;
      case 'journey-edit': openJourney(id,undefined,!!el.closest('.journey-timeline')); return;
      case 'journey-quick': {
        const f=el.closest('form[data-form=journey]');
        if(!f||f.dataset.id||!el.dataset.value||localLoadError)return;
        f.elements.action.value=el.dataset.value;
        if(typeof f.requestSubmit==='function')f.requestSubmit();
        else f.querySelector('button[type=submit]').click();
        return;
      }
      case 'journey-delete': {
        if(el.dataset.armed!=='1'){el.dataset.armed='1';el.textContent='한 번 더 누르면 지워져요';return;}
        const old=state.operations.journey;
        state.operations.journey=old.filter(r=>r.id!==id);
        if(!save()){state.operations.journey=old;return;}
        closeDlg();render();return;
      }
      case 'cal-task-view': {
        if(!['tasks','progress'].includes(el.dataset.v))return;
        calTaskView=el.dataset.v;render();$('#calendar-task-list')?.scrollIntoView({block:'nearest'});return;
      }
      case 'go-deadlines': calTaskView='progress';go('cal');$('#calendar-task-list')?.scrollIntoView({block:'start'});return;
      case 'deadline-plan-step': planDeadlineStep(id,el.dataset.step);return;
      case 'deadline-step': {
        const ev=findEv(id),step=ev?.deadline?.steps?.find(x=>x.id===el.dataset.step);
        if(isDeadline(ev)&&step&&setDeadlineStage(id,step.id,!step.done))render();
        return;
      }
      case 'deadline-complete': {
        const ev=findEv(id);if(localLoadError||!isDeadline(ev))return;
        const prev=ev.deadline;let next={...prev,steps:prev.steps.map(x=>({...x}))};
        if(next.steps.length)return;next.done=!next.done;
        ev.deadline=next;if(!save()){ev.deadline=prev;return;}render();return;
      }
      case 'calendar-import-open': await openCalendarImport();return;
      case 'calendar-import-apply': applyCalendarImport();return;
      case 'ev-add': openEvent(null, el.dataset.d || calSel); return;
      case 'ev-edit': openEvent(id); return;
      case 'ev-del': {
        // 창이 하나뿐이라 확인창 대신 버튼을 한 번 더 누르게 함
        if (el.dataset.armed !== '1') { el.dataset.armed = '1'; el.textContent = '한 번 더 누르면 지워져요'; return; }
        const oe=state.events,ot=state.tasks;
        const ev=findEv(id);if(!ev)return;
        state.events=ev.seriesId?skipOccurrence(oe,ev):oe.filter(x=>x.id!==id);state.tasks=detachMissingDeadlineRefs(ot,id,[]);
        if(!save()){state.events=oe;state.tasks=ot;return;}
        closeDlg();render();return;
      }
      case 'dismiss-onboard': state.onboardDismissed = true; break;
      case 'ops-health': {
        if (!HEALTH_ITEMS.some(x=>x[0]===id)) return;
        const t=today(), list=Array.isArray(state.operations.recovery[t])?state.operations.recovery[t]:[];
        state.operations.recovery[t] = list.includes(id)?list.filter(x=>x!==id):list.concat(id);
        break;
      }
      case 'ops-add-categories': addOpsCategories(); toast('기존 종류를 유지하고 5개 운영 분야를 추가했어요'); break;
      case 'go-assistant': go('settings'); $('#assist-set')?.scrollIntoView({block:'start'}); return;
      case 'inbox-refresh': await pullAssistantInbox(true); return;
      case 'inbox-accept': decideInbox(id,'accepted'); return;
      case 'inbox-defer': decideInbox(id,'deferred'); return;
      case 'inbox-reject': decideInbox(id,'rejected'); return;
      case 'work-approve': decideWorkReview(id,el.dataset.revision,'approved'); return;
      case 'work-defer': decideWorkReview(id,el.dataset.revision,'deferred'); return;
      case 'work-revise': openWorkRevision(id,el.dataset.revision); return;
      case 'work-stop': await requestWorkControl(id,el.dataset.revision,'cancel_requested'); return;
      case 'work-retry': await requestWorkControl(id,el.dataset.revision,'retry_requested'); return;
      case 'work-execute': requestExecution(id,el.dataset.revision); return;
      case 'work-outcome': openWorkOutcome(id,el.dataset.revision); return;
      case 'toggle-task': {
        const x = state.tasks.find((t) => t.id === id);
        if (!x) return;
        const linked=linkedStage(x);
        if(linked){const ok=setDeadlineStage(linked.ev.id,linked.step.id,!x.done);render();if(ok&&!x.done)toast('할 일과 마감 단계가 함께 완료됐어요.');return;}
        x.done = !x.done;
        x.doneDate = x.done ? today() : null;
        if (x.done) toast('✅ 끝! 주간 리뷰의 끝낸 일로 옮겼어요');
        // 작은 목표에 연결된 일을 끝내면 그 작은 목표도 체크
        const pk = x.peakId && findPeak(x.peakId), st = findStep(pk, x.stepId);
        if (x.done && st && !st.done) { st.done = true; st.doneDate = today(); if (!pk.done) toast(`🪜 작은 목표 "${st.text}" 이뤘어요`); syncPeakDone(pk); }
        break;
      }
      case 'del-task': state.tasks = state.tasks.filter((t) => t.id !== id); break;
      case 'task-day': { const x = state.tasks.find((t) => t.id === id); if (!x) return; x.day = calSel || today(); toast(x.day === today() ? '☀️ 오늘 할 일로 넣었어요' : `📅 ${shortDate(x.day)} 할 일로 넣었어요`); break; }
      case 'task-unday': { const x = state.tasks.find((t) => t.id === id); if (!x) return; x.day = ''; toast('할 일에서 뺐어요'); break; }
      case 'peak-climb': {
        const pk = findPeak(id);
        if (!pk || pk.done) return;
        pk.climbing = !pk.climbing;
        toast(pk.climbing ? `🚶 '${pk.text}' 오르기 시작` : '지금 오르는 산에서 뺐어요');
        break;
      }
      case 'peak-toggle': {
        const pk = findPeak(id);
        if (!pk) return;
        pk.done = !pk.done;
        pk.doneDate = pk.done ? today() : '';
        if (pk.done) toast('🎉 작은 산 하나 넘었어요! 여기까지 왔어요');
        break;
      }
      case 'peak-del': {
        if (!await ask('이 작은 산을 지울까요?')) return;
        HORIZONS.forEach(([h]) => { state.vision.peaks[h] = (state.vision.peaks[h] || []).filter((x) => x.id !== id); });
        state.tasks.forEach((t) => { if (t.peakId === id) t.peakId = null; });
        break;
      }
      case 'peak-today': {
        const pk = findPeak(id);
        if (!pk) return;
        const st = findStep(pk, el.dataset.sid) || curStep(pk);
        pendingPeak = id;
        pendingStep = st ? st.id : null;
        calSel=today();calMonth=monthKey(calSel);go('cal');
        const input = $('#task-input');
        if (input) { input.value = st ? st.text : pk.text; input.focus(); input.scrollIntoView({ block: 'center' }); }
        return;
      }
      case 'peak-unlink': pendingPeak = null; pendingStep = null; render('#task-input'); return;
      case 'peak-move': {
        const list = peakListOf(id);
        if (!list || !moveIn(list, id, Number(el.dataset.n))) return;
        save(); render();
        document.querySelector(`[data-act=peak-move][data-id="${id}"]:not([disabled])`)?.focus({ preventScroll: true });
        document.querySelector(`.peak-text[data-peak="${id}"]`)?.closest('.peak')?.scrollIntoView({ block: 'nearest' });
        return;
      }
      case 'step-toggle': {
        const pk = findPeak(id), st = findStep(pk, el.dataset.sid);
        if (!st) return;
        st.done = !st.done;
        st.doneDate = st.done ? today() : '';
        const wasDone = pk.done;
        syncPeakDone(pk, !st.done);
        if (st.done && !pk.done && !wasDone) toast('🪜 한 걸음 올랐어요');
        break;
      }
      case 'step-move': {
        const pk = findPeak(id);
        if (!pk || !moveIn(pk.steps, el.dataset.sid, Number(el.dataset.n))) return;
        save(); render();
        document.querySelector(`.step-text[data-step="${el.dataset.sid}"]`)?.closest('.step')?.scrollIntoView({ block: 'nearest' });
        return;
      }
      case 'step-del': {
        const pk = findPeak(id);
        if (!pk || !await ask('이 작은 목표를 지울까요?')) return;
        pk.steps = pk.steps.filter((x) => x.id !== el.dataset.sid);
        state.tasks.forEach((t) => { if (t.stepId === el.dataset.sid) t.stepId = null; });
        syncPeakDone(pk);
        break;
      }
      case 'peak-push': {
        const pk = findPeak(id);
        if (!pk) return;
        pk.due = addMonths(today().slice(0, 7) > pk.due ? today().slice(0, 7) : pk.due, Number(el.dataset.n));
        toast(`목표를 ${ym(pk.due)}로 다시 잡았어요`);
        break;
      }
      case 'open-cal': openCal(id); return;
      case 'cal-nav': cal.month = addMonths(cal.month, Number(el.dataset.n)); drawCal(); return;
      case 'cal-pick': { const target = cal.target; closeDlg(); cal = null; setDue(target, el.dataset.v); return; }
      case 'pick-due': {
        newDue = el.dataset.v;
        const keep = $('#task-input')?.value || '';
        render(); const inp = $('#task-input'); if (inp) inp.value = keep;
        return;
      }
      case 'park-input': {
        const input = $('#task-input');
        const text = (input?.value || '').trim();
        if (!text) { toast('보류할 일을 위 칸에 먼저 적어 주세요'); input?.focus(); return; }
        state.parked.unshift({ id: uid(), text, note: '', created: today() });
        input.value = '';
        toast('🅿️ 보류함에 넣었어요. 틀은 그대로!');
        break;
      }
      case 'park-out': {
        const x = state.parked.find((p) => p.id === id);
        if (!x || !await ask(`'${x.text}'을(를) 오늘 할 일로 꺼낼까요? 틀에 새 일을 더하는 거예요.`)) return;
        state.tasks.push({ id: uid(), text: x.text, cat: 'etc', goalId: null, peakId: null, stepId: null, done: false, created: today(), doneDate: null });
        state.parked = state.parked.filter((p) => p.id !== id);
        toast('↩︎ 할 일(기타)로 옮겼어요');
        break;
      }
      case 'park-del': if (!await ask('보류함에서 지울까요?')) return; state.parked = state.parked.filter((p) => p.id !== id); break;
      case 'park-edit': parkEditing = !parkEditing; parkOpen = true; render(); return;
      case 'struct-edit':
        structEditing = !structEditing;
        if (!structEditing) { // 비워 둔 줄은 정리
          state.structure.areas = state.structure.areas.filter((a) => a.name.trim() || a.role.trim() || a.cadence.trim());
          state.structure.dropped = state.structure.dropped.filter((d) => d.text.trim() || d.note.trim());
          save();
        }
        render(); if (structEditing) document.querySelector('.structure')?.scrollIntoView({ block: 'start' }); return;
      case 'struct-add': {
        const k = el.dataset.kind;
        const item = k === 'areas' ? { id: uid(), name: '', role: '', cadence: '' } : { id: uid(), text: '', note: '' };
        state.structure[k].push(item);
        save(); render();
        document.querySelector(`[data-struct="${k}"][data-id="${item.id}"]`)?.focus();
        return;
      }
      case 'struct-move': if (!moveIn(state.structure[el.dataset.kind], id, Number(el.dataset.n))) return; break;
      case 'struct-del': {
        const k = el.dataset.kind;
        const x = state.structure[k].find((y) => y.id === id);
        if (x && (x.name || x.text) && !await ask(`'${x.name || x.text}'을(를) 지울까요?`)) return;
        state.structure[k] = state.structure[k].filter((y) => y.id !== id);
        break;
      }
      case 'struct-reset': if (!await ask('올해의 큰 구조를 처음 내용으로 되돌릴까요? 고친 내용은 사라져요.')) return; state.structure = DEFAULT_STRUCTURE(); break;
      case 'rule-day': ruleDay = el.dataset.d || null; render(); $('.rules')?.scrollIntoView({ block: 'nearest' }); return;
      case 'rule-tick': {
        const t = el.dataset.d || today();
        const log = state.ruleLog[t] || [];
        state.ruleLog[t] = log.includes(id) ? log.filter((x) => x !== id) : [...log, id];
        // 오래된 기록은 반년 치만 보관
        const cut = addDays(t, -183);
        Object.keys(state.ruleLog).forEach((d) => { if (d < cut) delete state.ruleLog[d]; });
        const sc = dayScore(t);
        if (t === today() && !log.includes(id) && sc.total && sc.done === sc.total) toast(new Date().getDay() === 0 ? '🛋️ 오늘 규칙 끝! 이제 쉬어요' : '📅 오늘 규칙 다 지켰어요!');
        break;
      }
      case 'go-rules': go('settings'); $('#rules-set')?.scrollIntoView({ block: 'start' }); return;
      case 'go-cats': go('settings'); $('#cats-set')?.scrollIntoView({ block: 'start' }); return;
      case 'ep-tick': {
        const w = findWork(el.dataset.w);
        const e = w && w.eps.find((x) => x.n === Number(el.dataset.n));
        if (!e) return;
        if (e.st === 'out') { e.st = 'checked'; e.chk = today(); } else if (e.st === 'checked') { e.st = 'out'; e.chk = ''; }
        break;
      }
      case 'sr-out': {
        const w = findWork(el.dataset.w);
        if (!w) return;
        const from = w.next, to = w.next + w.batch - 1;
        if (!await ask(`${w.name} ${from}~${to}화를 출력했나요?`)) return;
        for (let n = from; n <= to; n++) if (!w.eps.some((x) => x.n === n)) w.eps.push({ n, st: 'out', out: today(), chk: '', res: '' });
        w.next = to + 1;
        toast(`📤 ${w.name} ${from}~${to}화 출력 완료 · 평일에 검수해요`);
        break;
      }
      case 'sr-reserve': {
        const w = findWork(el.dataset.w);
        const chk = w ? epsBy(w, 'checked') : [];
        if (!chk.length || !await ask(`${w.name} 검수 완료 ${chk.length}화(${chk[0].n}~${chk[chk.length - 1].n}화)를 예약했나요?`)) return;
        chk.forEach((e) => { e.st = 'reserved'; e.res = today(); });
        // 예약 끝난 화는 최근 50화만 보관
        const res = epsBy(w, 'reserved');
        if (res.length > 50) { const keep = new Set(res.slice(-50)); w.eps = w.eps.filter((e) => e.st !== 'reserved' || keep.has(e)); }
        toast(`📅 ${w.name} ${chk.length}화 예약 완료`);
        break;
      }
      case 'rule-del': {
        const d = el.dataset.day;
        if (!await ask('이 규칙을 지울까요?')) return;
        state.rules[d] = rulesOf(d).filter((r) => r.id !== id);
        break;
      }
      case 'rule-move': if (!moveIn(rulesOf(el.dataset.day), id, Number(el.dataset.n))) return; break;
      case 'cat-move': if (!moveIn(state.cats, id, Number(el.dataset.n))) return; break;
      case 'cat-del': {
        const c = state.cats.find((x) => x.id === id);
        if (!c || id === 'etc') return;
        const n = state.tasks.filter((t) => t.cat === id && !t.done).length;
        if (!await ask(`'${c.label}' 종류를 지울까요?${n ? ` 남은 할 일 ${n}개는 기타로 옮겨져요.` : ''}`)) return;
        state.tasks.forEach((t) => { if (t.cat === id) t.cat = 'etc'; });
        state.cats = state.cats.filter((x) => x.id !== id);
        break;
      }
      case 'work-del': {
        const w = findWork(id);
        if (!w || !await ask(`'${w.name}' 작품을 지울까요? 이 작품의 화별 기록도 지워져요.`)) return;
        state.serials = state.serials.filter((x) => x.id !== id);
        break;
      }
      case 'go-transfer': go('settings'); $('#transfer')?.scrollIntoView({ block: 'start' }); return;
      case 'sync-remote-download': await openRemoteRecovery('download'); return;
      case 'sync-remote-restore': await openRemoteRecovery('restore'); return;
      case 'sync-local-select': await openRemoteRecovery('local'); return;
      case 'sync-rescue-local': case 'sync-rescue-remote': {
        const r=readRescue(el.dataset.act==='sync-rescue-local'?SYNC_RESCUE_LOCAL:SYNC_RESCUE_REMOTE);
        if(typeof r?.raw==='string')downloadBlob(r.raw,'나의운영실-원본복구백업-'+today()+'.json','application/json');
        else if(r?.state)downloadBlob(JSON.stringify(r.state,null,2),'나의운영실-복구백업-'+today()+'.json','application/json');
        else toast('저장된 복구 백업이 없어요.');
        return;
      }
      case 'ops-delivery-send': {
        if(!syncReady()||sync.conflict||localLoadError||syncBusy)return;
        el.disabled=true;
        const pending=pushSync(true);refreshDecisionDelivery();
        const r=await pending;refreshDecisionDelivery();
        toast(r.ok?'비서 저장소에 전달했어요.':r.msg);
        return;
      }
      case 'sync-now': {
        syncApplyInputs();
        if (!syncReady()) { refreshSyncUi(); toast('저장소와 토큰을 먼저 넣어 주세요'); return; }
        el.disabled = true; el.textContent = '올리는 중…';
        const r = await pushSync(true);
        if (r.ok && !sync.on) { sync.on = true; saveSync(); }
        if(r.ok&&syncHash(JSON.stringify(state))!==sync.lastHash)queueSync();
        toast(r.ok ? '✅ 비서 저장소에 올렸어요' : `⚠️ ${r.msg}`);
        render();
        if (r.ok) pullAssistantInbox();
        return;
      }
      case 'sync-clear': {
        if (!await ask('연결을 끊을까요? 이 폰에 저장된 토큰이 지워져요. (저장소의 파일은 그대로 남아요)')) return;
        clearTimeout(syncTimer); syncTimer = null;
        sync = { on: false, repo: '', token: '', conflict:false };
        inboxRequest++; inbox = {items:[],updated:'',loading:false,status:'연결이 끊겨 있어요.',repo:''};
        try { localStorage.removeItem(SYNC_KEY); } catch (e) { /* 무시 */ }
        toast('연결을 끊었어요');
        render();
        return;
      }
      case 'copy-state': {
        const text = TRANSFER_TAG + JSON.stringify(state);
        const done = () => toast('📋 복사했어요. 다른 쪽 설정 화면에 붙여넣으세요');
        const fallback = () => {
          const ta = $('#paste-state');
          ta.closest('details').open = true;
          ta.value = text;
          ta.scrollIntoView({ block: 'center' });
          toast('아래 칸의 글을 꾹 눌러 전체 선택 → 복사해 주세요');
        };
        if (navigator.clipboard?.writeText) navigator.clipboard.writeText(text).then(done, fallback); else fallback();
        return;
      }
      case 'clip-import': {
        // 코드로 칸에 커서를 넣으면 아이폰은 키보드 없이 커서만 생겨서, 칸만 펼쳐 두고 직접 누르게 함
        const manual = () => { const ta = $('#paste-state'); ta.closest('details').open = true; ta.scrollIntoView({ block: 'center' }); toast('아래 칸을 눌러 직접 붙여넣어 주세요'); };
        if (!navigator.clipboard?.readText) { manual(); return; }
        navigator.clipboard.readText().then((raw) => {
          if (!raw || !raw.trim()) { toast('복사한 기록이 없어요. 먼저 📋 기록 복사하기를 눌러 주세요'); return; }
          importText(raw.trim());
        }, manual);
        return;
      }
      case 'paste-import': {
        const raw = ($('#paste-state')?.value || '').trim();
        if (!raw) { toast('먼저 복사한 기록을 붙여넣어 주세요'); return; }
        importText(raw);
        return;
      }
      case 'go-checkin':
        ckDraft = { score: null, note: '' };
        go('vision');
        $('#checkin')?.scrollIntoView({ block: 'start' });
        return;
      case 'ck-edit': {
        const c = checkinFor(checkMonth() || monthKey());
        ckDraft = { score: c ? c.score : null, note: c ? c.note : '' };
        render(); $('#checkin')?.scrollIntoView({ block: 'start' });
        return;
      }
      case 'ck-cancel': ckDraft = null; render(); return;
      case 'ck-score': ckDraft.note = $('#ck-note')?.value || ckDraft.note; ckDraft.score = Number(el.dataset.v); render(); $('#checkin')?.scrollIntoView({ block: 'start' }); return;
      case 'ck-save': {
        const month = checkMonth() || monthKey();
        const rec = { month, score: ckDraft.score, note: ($('#ck-note')?.value || '').trim(), y1: peakPct('y1'), y3: peakPct('y3'), y5: peakPct('y5'), y10: peakPct('y10'), at: today() };
        state.vision.checkins = (state.vision.checkins || []).filter((c) => c.month !== month).concat(rec);
        ckDraft = null; ckPick = null;
        toast('📈 점검을 기록했어요');
        break;
      }
      case 'ck-pick': ckPick = Number(el.dataset.i); render(); $('#checkin')?.scrollIntoView({ block: 'nearest' }); return;
      case 'exp-write': expWriting.add(id); render(`[data-exp="${id}"][data-field="what"]`); return;
      case 'exp-result': { const x = findExp(id); if (!x) return; x.result = x.result === el.dataset.v ? '' : el.dataset.v; break; }
      case 'exp-len': { const x = findExp(id); if (!x) return; x.start = x.start || today(); x.end = addDays(x.start, Number(el.dataset.n) - 1); break; }
      case 'exp-next': {
        const x = findExp(id);
        if (!x) return;
        if (!x.change.trim()) { toast('⚙️ 수정 방향을 먼저 적어 주세요'); $(`[data-exp="${id}"][data-field="change"]`)?.focus(); return; }
        x.status = 'done'; x.doneDate = today(); expWriting.delete(id);
        const n = newExp(x.change.trim(), x.id);
        state.experiments.splice(state.experiments.indexOf(x) + 1, 0, n);
        save();
        render(`[data-exp="${n.id}"][data-field="test"]`);
        toast('🔄 다음 실험 시작! 어떻게 시험할지 적어 주세요');
        return;
      }
      case 'exp-end': {
        const x = findExp(id);
        if (!x) return;
        if (!x.result && !x.what && !x.learn && !await ask('결과를 안 적고 끝낼까요?')) return;
        x.status = 'done'; x.doneDate = today(); expWriting.delete(id);
        toast('🗂️ 지난 실험으로 옮겼어요');
        break;
      }
      case 'exp-reopen': { const x = findExp(id); if (!x) return; x.status = 'run'; x.doneDate = ''; break; }
      case 'exp-del': if (!await ask('이 실험을 지울까요?')) return; state.experiments = state.experiments.filter((x) => x.id !== id); expWriting.delete(id); break;
      case 'stat-open': statOpen = statOpen === el.dataset.k ? null : el.dataset.k; render(); return;
      case 'undo-done': {
        const x = state.tasks.find((y) => y.id === id);
        if (!x) return;
        const linked=linkedStage(x);
        if(linked){if(setDeadlineStage(linked.ev.id,linked.step.id,false)){render();toast('할 일과 마감 단계를 함께 되돌렸어요.');}return;}
        x.done = false; x.doneDate = null;
        toast('↩︎ 오늘 할 일로 되돌렸어요');
        break;
      }
      case 'goal-move': if (!moveIn(state.vision.goals, id, Number(el.dataset.n))) return; break;
      case 'toggle-goal': {
        const g = state.vision.goals.find((x) => x.id === id);
        if (g) { g.done = !g.done; if (g.done) toast('🎯 1년 목표 달성! 대단해요'); }
        break;
      }
      case 'del-goal': if (!await ask('이 목표를 지울까요?')) return; state.vision.goals = state.vision.goals.filter((g) => g.id !== id); break;
      case 'life-review-answer': chooseLifeReview(el.dataset.week,id,el.dataset.answer); return;
      case 'week-shift': statOpen = null; reviewWeek = addDays(reviewWeek, num(el.dataset.n)); render(); return;
      case 'export': return exportData();
      case 'reset':
        if (!await ask('이 기기의 일정·할 일·목표 등 운영 기록을 지울까요? 돈 기록과 원격 백업은 그대로 둡니다. 복구용 사본을 이 기기에 남기고 자동 올리기를 중지합니다.')) return;
        if(!rescueCurrentRecord())return;
        if(syncReady()){markConflict('이 기기 운영 기록을 초기화했어요. 원격 백업을 가져오거나 이 기기 기록을 명시적으로 선택하세요.');saveSync();}
        state=defaultState();localLoadError=false;localRawRecovery='';saveWarned=false;
        toast('이 기기 운영 기록을 초기화했어요. 돈 기록과 원격 백업은 유지돼요.');
        break;
      default: return;
    }
    save();
    render();
  });

  document.addEventListener('change', (e) => {
    const el = e.target;
    if((el.name==='date'||el.name==='type')&&el.closest('form[data-form=money-entry]')){
      const f=el.closest('form'),d=f.elements.date.value,type=moneyType(f.elements.type.value);
      if(validDate(d)&&type)f.querySelector('[data-money-entry-context]').textContent=(d===today()?'오늘':shortDate(d))+' · '+type[1];
      f.querySelectorAll('[data-act="money-quick-type"]').forEach(b=>{
        const selected=b.dataset.v===f.elements.type.value;
        b.classList.toggle('on',selected);
        b.setAttribute('aria-pressed',String(selected));
      });
    }
    if(el.name==='date'&&el.closest('form[data-form=journey]')&&validJourneyDate(el.value)){
      const label=el.closest('form').querySelector('[data-journey-date]');
      if(label)label.textContent=shortDate(el.value)+(el.value===today()?' · 오늘':'');
    }
    if (el.hasAttribute('data-money-import')) {
      const file=el.files?.[0];if(!file)return;
      (async()=>{try{const restored=parseMoney(JSON.parse(await file.text()));if(!await ask('백업 파일의 돈 기록으로 지금 기록을 바꿀까요? 먼저 현재 백업을 내려받았는지 확인하세요.'))return;const warn=moneyWarning;moneyWarning='';if(!moneySave(restored)){moneyWarning=warn;return;}moneyEditId='';render();toast('돈 기록을 가져왔어요.');}catch{toast('읽을 수 없는 돈 기록 백업이에요.');}finally{el.value='';}})();return;
    }
    if (el.hasAttribute('data-ops-focus')) {
      setFocus(today(),Number(el.dataset.opsFocus),el.value);
      save(); render(); return;
    }
    if (el.dataset.act === 'pick-cat') { newCat = el.value; return; }
    if (el.dataset.cal) { state.calView[el.dataset.cal] = el.checked; save(); render(); return; }
    if (el.dataset.sync) {
      const had = el.value.trim();
      syncApplyInputs(); refreshSyncUi(true);
      if (had) toast('저장했어요');
      return;
    }
    if (el.dataset.syncOn !== undefined) {
      syncApplyInputs();
      if (el.checked && (!syncReady()||sync.conflict)) { el.checked = false; refreshSyncUi(true); toast(sync.conflict?'백업 충돌을 먼저 해결해 주세요.':'저장소와 토큰을 먼저 넣어 주세요'); return; }
      sync.on = el.checked; if(!sync.on){clearTimeout(syncTimer);syncTimer=null;} saveSync(); refreshSyncUi(true);
      if (sync.on) queueSync();
      return;
    }
    if (el.name==='isDeadline'&&el.form?.dataset.form==='event'){updateDeadlineFields(el.form);return;}
    if (['repeatFreq','start','end'].includes(el.name)&&el.form?.dataset.form==='event'){updateRepeatFields(el.form);return;}
    if (el.name === 'hasTime') { const ti = el.form.elements.time; ti.hidden = !el.checked; if (el.checked && !ti.value) ti.value = '09:00'; return; }
    if (el.dataset.calColor !== undefined) {
      const i = Number(el.dataset.calColor);
      state.calView.hiddenColors = state.calView.hiddenColors.filter((x) => x !== i);
      if (!el.checked) state.calView.hiddenColors.push(i);
      save(); render(); return;
    }
    if (el.dataset.act === 'pick-goal') { newGoal = el.value; return; }
    if (el.dataset.peak && el.dataset.field === 'due') {
      const pk = findPeak(el.dataset.peak);
      if (pk) { pk.due = el.value; save(); renderAfterPicker(el); }
      return;
    }
    if (el.dataset.exp && (el.dataset.field === 'start' || el.dataset.field === 'end')) {
      const x = findExp(el.dataset.exp);
      if (x && el.value) { x[el.dataset.field] = el.value; if (x.end && x.end < x.start) x.end = x.start; save(); renderAfterPicker(el); }
      return;
    }
    if (el.dataset.work && el.dataset.field === 'batch') {
      const w = findWork(el.dataset.work);
      if (w) { w.batch = num(el.value) || 5; save(); }
      return;
    }
    if (el.dataset.cat && el.dataset.field === 'label' && !el.value.trim()) {
      const c = state.cats.find((x) => x.id === el.dataset.cat);
      if (c) { c.label = '이름 없음'; save(); render(); }
      toast('이름을 비워 둘 수 없어요');
      return;
    }
    if (el.dataset.act === 'import') return importData(el.files[0]);
    if (el.dataset.bind && el.hasAttribute('data-rerender')) {
      setPath(el.dataset.bind, el.value);
      save();
      renderAfterPicker(el);
    }
  });
  // 날짜·달 선택기가 열려 있는 동안 화면을 다시 그리면 아이폰에서 선택기가 저절로 닫힘 → 선택을 마친 뒤(칸을 떠날 때) 다시 그림
  function renderAfterPicker(el) {
    if (document.activeElement !== el) { render(); return; }
    el.addEventListener('blur', () => setTimeout(render, 0), { once: true });
  }

  // 휴대폰 키보드가 실제로 떠 있는 동안에만 아래 메뉴를 숨김.
  // (예전엔 입력칸에 커서만 남아 있어도 숨겨서, 키보드를 내린 뒤에도 메뉴가 사라진 채로 남았음)
  const isTyping = (el) => el && el.matches && el.matches('input:not([type=checkbox]):not([type=radio]):not([type=file]):not([type=month]):not([type=date]), textarea');
  const vv = window.visualViewport;
  let fullH = 0;
  const viewH = () => (vv ? vv.height : window.innerHeight);
  // 입력 중이 아닐 때의 화면 높이를 기준으로 삼고, 입력 중에 그보다 눈에 띄게 줄면 키보드가 올라온 것
  function syncTyping() {
    const h = viewH();
    const typing = isTyping(document.activeElement);
    if (!typing || h > fullH) fullH = h;
    const on = typing && matchMedia('(pointer: coarse)').matches && h < fullH * 0.78;
    document.body.classList.toggle('typing', on);
  }
  // 손으로 누르지 않고 코드로 커서가 들어간 칸 (아이폰에서는 키보드가 안 뜰 수 있음)
  let lastTouch = 0;
  const noKb = new WeakSet();
  document.addEventListener('focusin', (e) => {
    if (!isTyping(e.target)) return;
    if (Date.now() - lastTouch > 1000 && !document.body.classList.contains('typing')) noKb.add(e.target); else noKb.delete(e.target);
    if (viewH() > fullH) fullH = viewH();
    setTimeout(syncTyping, 350);
    setTimeout(() => { try { e.target.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (err) { /* 무시 */ } }, 300);
  });
  document.addEventListener('focusout', () => setTimeout(syncTyping, 100));
  if (vv) vv.addEventListener('resize', syncTyping);
  window.addEventListener('resize', syncTyping);
  window.addEventListener('orientationchange', () => { fullH = 0; setTimeout(() => { fullH = 0; syncTyping(); }, 400); });
  // 혹시라도 메뉴가 숨겨진 채 남아 있으면, 화면을 만지거나 스크롤할 때 다시 확인
  document.addEventListener('touchstart', (e) => {
    // 커서는 있는데 키보드가 안 뜬 칸을 누르면, 커서를 뺐다가 다시 넣어 키보드가 뜨게 함
    const t = e.target;
    if (t === document.activeElement && noKb.has(t)) { noKb.delete(t); t.blur(); }
    lastTouch = Date.now();
    if (document.body.classList.contains('typing')) setTimeout(syncTyping, 50);
  }, { passive: true });
  document.addEventListener('scroll', () => { if (document.body.classList.contains('typing')) syncTyping(); }, { passive: true });
  document.addEventListener('visibilitychange', syncTyping);
  // 아이폰은 확대 금지 설정을 무시해서, 두 손가락 확대를 직접 막음
  ['gesturestart', 'gesturechange'].forEach((ev) => document.addEventListener(ev, (e) => e.preventDefault(), { passive: false }));

  // 긴 제목도 잘리지 않게 글 길이만큼 칸 높이를 늘림
  function autoGrow(el) { el.style.height = 'auto'; el.style.height = el.scrollHeight + 2 + 'px'; }
  // 제목 칸에서 Enter는 줄바꿈 대신 입력 끝내기
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.isComposing && e.target.classList?.contains('grow-text')) { e.preventDefault(); e.target.blur(); }
  });

  let bindTimer;
  document.addEventListener('input', (e) => {
    const el = e.target;
    // 한글 조합 중에 칸 내용을 건드리면 아이폰에서 글자가 안 써지므로, 줄바꿈이 들어온 경우에만 고침
    if (el.classList.contains('grow-text')) { if (!e.isComposing && el.value.includes('\n')) el.value = el.value.replace(/\n/g, ' '); autoGrow(el); }
    if (el.dataset.sync) { syncApplyInputs(); const st = $('#sync-status'); if (st) st.textContent = syncStatus(); return; } // 적는 대로 바로 저장
    if (el.dataset.calName !== undefined) { state.calView.colorNames[el.dataset.calName] = el.value; clearTimeout(bindTimer); bindTimer = setTimeout(save, 300); return; }
    if (el.dataset.exp) {
      const x = findExp(el.dataset.exp);
      if (x && el.classList.contains('exp-text')) { x[el.dataset.field] = el.value; autoGrow(el); clearTimeout(bindTimer); bindTimer = setTimeout(save, 300); }
      return;
    }
    if (el.dataset.step) {
      const st = findStep(findPeak(el.dataset.peak), el.dataset.step);
      if (st) { st.text = el.value; clearTimeout(bindTimer); bindTimer = setTimeout(save, 300); }
      return;
    }
    if (el.dataset.taskText) {
      const x = state.tasks.find((y) => y.id === el.dataset.taskText);
      if (x) { x.text = el.value; clearTimeout(bindTimer); bindTimer = setTimeout(save, 300); }
      return;
    }
    if (el.dataset.struct) {
      const S = state.structure, k = el.dataset.struct;
      if (el.dataset.id) { const x = S[k].find((y) => y.id === el.dataset.id); if (x) x[el.dataset.field] = el.value; } else S[k] = el.value;
      clearTimeout(bindTimer); bindTimer = setTimeout(save, 300);
      return;
    }
    if (el.dataset.parked) {
      const x = state.parked.find((y) => y.id === el.dataset.parked);
      if (x) { x[el.dataset.field] = el.value; clearTimeout(bindTimer); bindTimer = setTimeout(save, 300); }
      return;
    }
    if (el.dataset.rule) {
      const r = rulesOf(el.dataset.ruleDay).find((x) => x.id === el.dataset.rule);
      if (r) { r.text = el.value; clearTimeout(bindTimer); bindTimer = setTimeout(save, 300); }
      return;
    }
    if (el.dataset.cat) {
      const c = state.cats.find((x) => x.id === el.dataset.cat);
      if (c) { c[el.dataset.field] = el.value; clearTimeout(bindTimer); bindTimer = setTimeout(save, 300); }
      return;
    }
    if (el.dataset.work && el.dataset.field !== 'batch') {
      const w = findWork(el.dataset.work);
      if (w) {
        if (el.dataset.field === 'next') { const n = Math.floor(num(el.value)); if (n >= 1) w.next = n; } else w.name = el.value;
        clearTimeout(bindTimer); bindTimer = setTimeout(save, 300);
      }
      return;
    }
    if (el.dataset.peak && el.dataset.field !== 'due') {
      const pk = findPeak(el.dataset.peak);
      if (pk) { pk[el.dataset.field] = el.value; clearTimeout(bindTimer); bindTimer = setTimeout(save, 300); }
      return;
    }
    if (el.dataset.bind && !el.hasAttribute('data-rerender')) {
      setPath(el.dataset.bind, el.dataset.type === 'num' ? num(el.value) : el.value);
      clearTimeout(bindTimer);
      bindTimer = setTimeout(save, 300);
    }
  });

  document.addEventListener('submit', (e) => {
    const f = e.target;
    const kind = f.dataset.form;
    if (!kind) return;
    e.preventDefault();
    const val = (n) => (f.elements[n]?.value || '').trim();

    if(kind==='inbox-revision'){decideWorkReview(f.dataset.id,f.dataset.revision,'revision_requested',val('note'));return;}
    if(kind==='work-outcome'){saveWorkOutcome(f.dataset.id,f.dataset.revision,val('note'));return;}
    if(kind==='mood'){
      if(!val('score')){toast('별점을 먼저 선택해 주세요.');return;}
      if(setMood(f.dataset.d,Number(val('score')),val('note'))){closeDlg();render();toast('기분을 기록했어요.');}return;
    }
    if(kind==='money-entry'){
      const date=val('date'),type=val('type'),amount=Number(val('amount'));
      if(!validDate(date)||!moneyType(type)||!val('amount')||!moneyNumber(amount)||amount<=0){toast('날짜, 종류와 0보다 큰 금액을 확인해 주세요.');return;}
      const e={id:moneyEditId||uid(),date,type,amount,note:cleanText(val('note'),120)};
      const next={...money,entries:money.entries.filter(x=>x.id!==e.id).concat(e)};
      if(moneySave(next)){moneyMonth=date.slice(0,7);moneyEditId='';render();toast('돈 기록을 저장했어요.');}return;
    }
    if(kind==='money-plan'){
      const plan={}, balances={};
      for(const [k] of PLAN_FIELDS){const v=val(k);if(v){const n=Number(v);if(!moneyNumber(n)){toast('금액을 확인해 주세요.');return;}plan[k]=n;}}
      for(const k of ['debt','emergency','investment']){const v=val(k);if(v){const n=Number(v);if(!moneyNumber(n)){toast('잔액을 확인해 주세요.');return;}balances[k]=n;}}
      if(moneySave({...money,plans:{...money.plans,[moneyMonth]:plan},balances:{...money.balances,[moneyMonth]:balances}})){moneyPlanOpen=true;render();toast('월 계획을 저장했어요.');}return;
    }
    if (kind === 'task') {
      let text = val('task');
      if (!text) return;
      let due = f.dataset.day ? '' : newDue; // 달력 입력은 고른 날짜의 할 일
      const parsed = f.dataset.day ? null : dueFromText(text);
      if (parsed) { text = parsed.text; due = due || parsed.due; }
      state.tasks.push({ id: uid(), text, cat: newCat, goalId: f.dataset.day ? null : (newGoal || null), peakId: pendingPeak || null, stepId: (pendingPeak && pendingStep) || null, done: false, created: today(), doneDate: null, due: due || '', day: f.dataset.day || today() });
      if (f.dataset.day) toast(f.dataset.day===today()?'오늘 할 일 · 집중 후보에 추가했어요':f.dataset.day<today()?'지난 날짜 할 일 · 미완료 집중 후보에 추가했어요':`📅 ${shortDate(f.dataset.day)} 할 일 · 집중 목록에 연결했어요`);
      else if (due) toast(`📅 ${shortDate(due)}까지로 넣었어요`);
      newDue = '';
      pendingPeak = null;
      pendingStep = null;
      save();
      render('#task-input');
      return;
    }
    if (kind === 'peak') {
      const text = val('peak');
      if (!text) return;
      const h = f.dataset.h;
      state.vision.peaks[h] = [...(state.vision.peaks[h] || []), { id: uid(), text, due: '', steps: [], done: false, doneDate: '', climbing: !climbingIn(h).length }];
      save();
      render();
      $(`form[data-form=peak][data-h=${h}] input`)?.focus();
      return;
    }
    if (kind === 'step') {
      const text = val('step');
      const pk = findPeak(f.dataset.id);
      if (!text || !pk) return;
      pk.steps = [...(pk.steps || []), { id: uid(), text, done: false, doneDate: '' }];
      if (pk.done) { pk.done = false; pk.doneDate = ''; }
      save();
      render();
      $(`form[data-form=step][data-id="${pk.id}"] input`)?.focus();
      return;
    }
    if (kind === 'park') {
      const text = val('park');
      if (!text) return;
      state.parked.unshift({ id: uid(), text, note: '', created: today() });
      parkOpen = true;
      save(); render('#parked [name=park]');
      toast('🅿️ 보류함에 넣었어요');
      return;
    }
    if (kind === 'rule') {
      const text = val('rule');
      if (!text) return;
      const d = f.dataset.day;
      state.rules[d] = [...rulesOf(d), { id: uid(), text }];
      save(); render(); $(`form[data-form=rule][data-day="${d}"] input`)?.focus();
      return;
    }
    if (kind === 'cat') {
      const label = val('label');
      if (!label) return;
      state.cats.push({ id: uid(), icon: val('icon') || '🏷️', label });
      save(); render('#cats-set [name=label]');
      return;
    }
    if (kind === 'work') {
      const name = val('work');
      if (!name) return;
      state.serials.push({ id: uid(), name, batch: 5, next: 1, eps: [] });
      save(); render('#serials-set [name=work]');
      return;
    }
    if (kind === 'goal') {
      const text = val('goal');
      if (!text) return;
      state.vision.goals.push({ id: uid(), text, done: false });
      save();
      render('[name=goal]');
      return;
    }
    if(kind==='journey') {
      if(localLoadError)return;
      const date=val('date'),action=val('action'),feeling=val('feeling'),minutes=val('minutes')?Number(val('minutes')):null;
      const rec={id:f.dataset.id||uid(),date,action,feeling,minutes};
      if(!validJourneyRecord(rec)||date>today()){toast('날짜, 행동, 시간을 확인해 주세요.');return;}
      const old=state.operations.journey;
      state.operations.journey=f.dataset.id?old.map(r=>r.id===rec.id?rec:r):old.concat(rec);
      if(!save()){state.operations.journey=old;return;}
      closeDlg();render();toast('🌱 나만의 순간을 남겼어요.');return;
    }
    if (kind === 'event') {
      if(localLoadError)return;
      const title = val('title'), start = val('start'), on=!!f.elements.isDeadline?.checked;
      let end = on?'':val('end');
      if (!title || !validJourneyDate(start)) { toast('제목과 날짜를 적어 주세요'); return; }
      if (end && (!validJourneyDate(end)||end < start)) { toast('끝나는 날을 확인해 주세요'); return; }
      if (end === start) end = '';
      const previous=f.dataset.id?findEv(f.dataset.id):null;
      let deadline=previous?.deadline;
      if(on){
        const titles=val('deadlineSteps').split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
        if(titles.length>12||titles.some(x=>x.length>100)||new Set(titles).size!==titles.length){toast('단계는 서로 다른 이름으로 최대 12개, 한 줄에 100자까지 적어 주세요.');return;}
        const old=deadline?.steps||[];
        const steps=titles.map(text=>old.find(x=>x.text===text)||{id:uid(),text,done:false});
        deadline={active:true,steps,done:!steps.length&&!old.length&&deadline?.done===true};
      }else if(deadline)deadline={...deadline,active:false};
      const freq=on||end||previous?.seriesId?'':val('repeatFreq'),until=val('repeatUntil');
      const repeat=freq?{freq,until,except:previous?.repeat?.except||[]}:null;
      if(repeat&&!validRepeat(repeat,start)){toast('반복 종료일을 확인해 주세요.');return;}
      const rec = { title, start, end, time: end || !f.elements.hasTime?.checked ? '' : val('time'), color: Number(val('color')) || 0, personal: !!f.elements.personal?.checked, reminder:-1, shape: val('shape') === 'fill' ? 'fill' : 'arrow',...(deadline?{deadline}:{}) };
      if(repeat||previous?.repeat&&!previous.seriesId)rec.repeat=repeat;
      const oldEvents=state.events,oldColors=state.calView.hiddenColors,oldTasks=state.tasks;
      if(previous&&deadline)state.tasks=detachMissingDeadlineRefs(oldTasks,previous.id,deadline.steps);
      state.events=previous?.seriesId?skipOccurrence(oldEvents,previous).concat({id:uid(),...rec,created:today()}):
        previous?oldEvents.map(x=>x.id===previous.id?{...x,...rec}:x):oldEvents.concat({id:uid(),...rec,created:today()});
      state.calView.hiddenColors = oldColors.filter(x=>x!==rec.color);
      if(!save()){state.events=oldEvents;state.calView.hiddenColors=oldColors;state.tasks=oldTasks;return;}
      calMonth = monthKey(start); calSel = start;
      closeDlg(); render();
      return;
    }
    if (kind === 'exp') {
      const think = val('think');
      if (!think) return;
      const x = newExp(think);
      state.experiments.push(x);
      save();
      render(`[data-exp="${x.id}"][data-field="test"]`);
      return;
    }
    if (kind === 'review') {
      const next = [0, 1, 2].map((i) => val('next' + i));
      const rec = { week: reviewWeek, wins: val('wins'), lesson: val('lesson'), next, stats: weekStats(reviewWeek), savedAt: today() };
      state.reviews = state.reviews.filter((r) => r.week !== reviewWeek).concat(rec);
      // 다음 주 핵심 → 비전 탭 '이번 주'
      const target = addDays(reviewWeek, 7);
      const w = state.vision.week;
      if(target===weekStart()){w.key=target;w.items=next;}
      else if(target>weekStart()){
        if(next.some(Boolean))w.pending={key:target,items:next};
        else if(w.pending?.key===target)delete w.pending;
      }
      toast('📝 리뷰 저장! 다음 주 핵심이 비전 탭으로 넘어가요');
    }
    save();
    render();
  });

  // 일요일에 쓴 '다음 주 핵심'을 월요일이 되면 이번 주 칸에 넣기
  function applyPendingWeek() {
    const w = state.vision.week;
    if (w.pending && w.pending.key <= weekStart()) {
      if (w.pending.key === weekStart()) { if (w.key && w.key !== w.pending.key) w.prev = w.items.filter(Boolean); w.key = w.pending.key; w.items = w.pending.items; }
      delete w.pending;
      save();
    }
  }

  // 복사해 온 기록(글)을 읽어서 지금 기록과 바꿈
  async function importText(raw) {
    // 메모 앱을 거치며 앞뒤에 붙은 글자나 줄바꿈이 있어도 { … } 부분만 읽음
    const body = raw.includes(TRANSFER_TAG) ? raw.slice(raw.indexOf(TRANSFER_TAG) + TRANSFER_TAG.length) : raw;
    let data;
    try {
      data = JSON.parse(body.slice(body.indexOf('{'), body.lastIndexOf('}') + 1));
      if(!validateMainRecord(data))throw Error('bad');
    } catch (err) { toast('기록을 읽을 수 없어요. 📋 기록 복사하기로 복사한 글 전체인지 확인해 주세요'); return; }
    await replaceLocalFromBackup(data,'복사해 온 기록');
  }

  async function replaceLocalFromBackup(data,label) {
    if(!validateMainRecord(data)){toast('기록 형식을 확인할 수 없어요. 원본을 유지했어요.');return;}
    let next;
    try{next=merge(defaultState(),data);}catch{toast('기록 형식을 확인할 수 없어요. 원본을 유지했어요.');return;}
    if(!await ask(label+' 내용으로 이 기기 기록을 바꿀까요? 기존 기록은 복구 사본으로 남기고, 돈 기록과 원격 백업은 변경하지 않아요.'))return;
    if(!rescueCurrentRecord())return;
    if(syncReady()){markConflict('백업으로 이 기기 기록을 바꿨어요. 자동 올리기 전에 원격 백업과 비교해 주세요.');saveSync();}
    localLoadError=false;localRawRecovery='';saveWarned=false;state=next;save();render();toast('기록을 가져왔어요. 이전 기기 기록도 복구 백업으로 남겼어요.');
  }

  /* ---------- 백업 ---------- */
  function exportData() {
    if(localLoadError){
      if(localRawRecovery){downloadBlob(localRawRecovery,'나의운영실-원본복구-'+today()+'.json','application/json');toast('기존 원본을 백업했어요.');}
      else toast('이 기기 원본을 읽을 수 없어요. 원격 백업을 확인해 주세요.');
      return;
    }
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `나의운영실-백업-${today()}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    toast('⬇️ 백업 파일을 받았어요');
  }

  function importData(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const data = JSON.parse(reader.result);
        if(!validateMainRecord(data))throw Error('bad');
        await replaceLocalFromBackup(data,'백업 파일');
      } catch (err) {
        toast('이 파일은 읽을 수 없어요');
      }
    };
    reader.readAsText(file);
  }

  /* ---------- 새 버전 확인 ---------- */
  // 홈 화면 앱은 예전 파일을 오래 붙잡고 있어서, 열 때마다 새 버전이 있는지 직접 확인하고 있으면 다시 불러옴
  async function checkUpdate() {
    try {
      const r = await fetch('version.json?t=' + Date.now(), { cache: 'no-store' });
      if (!r.ok) return;
      const { v } = await r.json();
      if (!v || v === APP_VERSION) return;
      const tried = sessionStorage.getItem('ld-update');
      if (tried === v) return; // 같은 버전으로 한 번만 시도 (무한 새로고침 방지)
      if ($('#dlg').hasAttribute('open') || document.activeElement?.matches('input, textarea, select')) return; // 입력 중이면 다음에
      sessionStorage.setItem('ld-update', v);
      location.replace(location.pathname + '?v=' + encodeURIComponent(v) + location.hash);
    } catch (e) { /* 인터넷이 없으면 그냥 지금 버전으로 */ }
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { checkUpdate(); if(syncReady() && !inbox.loading) pullAssistantInbox(); } });

  /* ---------- 시작 ---------- */
  applyPendingWeek();
  rollPeriods();
  save();
  render();
  hashScroll();
  checkUpdate();
  if (syncReady()) pullAssistantInbox();

  // 탭을 켜둔 채 날짜·시간이 바뀌면 화면 갱신 (2~5시 알림 포함)
  let lastDay=today(), lastStamp = lastDay + new Date().getHours();
  setInterval(() => {
    const stamp = today() + new Date().getHours();
    if (stamp !== lastStamp && !$('#dlg').hasAttribute('open') && !document.activeElement?.matches('input, textarea, select')) {
      const nowDay=today();
      if(lastDay!==nowDay&&calSel===lastDay){calSel=nowDay;calMonth=monthKey(nowDay);}
      lastDay=nowDay;lastStamp=stamp;
      applyPendingWeek();
      render();
    }
  }, 60000);
})();
