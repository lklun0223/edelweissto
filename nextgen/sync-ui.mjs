import {emptyLedger,today} from './ledger.mjs';
import {readLedger,commitLedger} from './repository.mjs';
import {createSnapshotSync,pendingDeviceChanges,syncDirection} from './sync-snapshot.mjs';
import {indexedDBCheckpoints} from './sync-shared.mjs';
import {loadFirebase,writesEnabled} from './sync-firebase.mjs';
import {weeklyFormula,sundayHistory} from './weekly-settlement.mjs';
import {planningModel,planPosition} from './product-finance.mjs';
import {valuationLedger} from './rates.mjs';
import {equal} from './sync-shared.mjs';

const preference='workie-sync-auto';
const sessionPreference='workie-sync-session';
const storage=indexedDBCheckpoints();
const repository={read:async()=>await readLedger()??emptyLedger(),commit:commitLedger};
const statusNames={
  local:['Saved on this device','已儲存在本機'],busy:['Synchronizing…','正在同步…'],
  checking:['Comparing this device and the cloud…','正在比較本機與雲端…'],
  pending:['Changes awaiting sync','變更等待同步'],reconnecting:['Reconnecting…','正在重新連線…'],
  online:['Connection restored','網絡連線已恢復'],
  synced:['Up to date','已同步'],offline:['Offline · changes stay on this device','離線 · 變更保留在本機'],
  conflict:['Choices needed before syncing','同步前需要選擇版本'],error:['Sync needs attention','同步需要處理'],
};
const showContent=(node,...parts)=>node.replaceChildren(...parts.filter(value=>value!=null&&value!==false));
const directions={
  upload:['Upload local changes','上載本機變更','→','Upload changes','上載變更'],
  download:['Download cloud changes','下載雲端變更','←','Download changes','下載變更'],
  merge:['Merge compatible changes','合併相容的變更','↔','Apply merge','套用合併'],
  conflict:['Resolve conflicts','解決衝突',null,'Preview choices','預覽選擇'],
  same:['Both copies already match.','兩份資料已一致。',null,'Done','完成'],
  empty:['No records to sync','沒有可同步的紀錄',null,'Done','完成'],
};

export function mountSync({h,button,dialog,adopt,blocked,draftOpen,lang,fieldName,formatField,currencyAmount}) {
  let sdk,loading,user,transport,engine,checkpoint,unsubscribe,unobserve,busy,review,initializing;
  const hosts=new Set();
  let generation=0,timer,status='local',message='',dirty=false,auto=false,remoteDirty=false,reconnectedAt=0;
  let comparisonAt=null,comparedState=null,remoteChanged=false,localPending=null,localRead=0;
  const t=(en,zh)=>lang()==='zh-Hant'?zh:en;
  const comparisonKey=()=>preference+'-compared:'+transport.owner;
  const rememberComparison=(plan,time=new Date().toISOString())=>{
    comparisonAt=time;comparedState=syncDirection(plan);remoteChanged=false;
    localPending=pendingDeviceChanges(plan.deviceLedger,checkpoint);
    try{localStorage.setItem(comparisonKey(),time);}catch{}
  };
  async function checkLocal() {
    const token=generation,request=++localRead;
    try {
      const value=await repository.read();
      if(token!==generation||request!==localRead)return;
      localPending=pendingDeviceChanges(value,checkpoint);
      draw();
    }catch{}
  }
  const statusLabel=key=>t(...statusNames[key]);
  const friendly=error=>{
    const detail=error?.code??error?.message??'';
    if(/popup-closed|cancelled-popup/.test(detail))return t('Sign-in was cancelled.','登入已取消。');
    if(/popup-blocked/.test(detail))return t('Allow pop-ups for Workie and try signing in again.','請允許 Workie 開啟彈出式視窗，再試登入。');
    if(/another Workie account|account changed/.test(detail))return t('Use the Google account linked to this browser, or open a separate browser profile.',
      '請使用已連結此瀏覽器的 Google 帳戶，或開啟另一個瀏覽器設定檔。');
    if(/700 KiB/.test(detail))return t('This workspace is too large to sync. Use a complete backup to move it.',
      '此工作區超出同步容量。請使用完整備份移轉。');
    if(/advanced beyond|acknowledgement|differs from this device/.test(detail))return t('Workie could not safely resume the last sync. Keep both copies and export a backup before retrying.',
      'Workie 無法安全繼續上次同步。請保留兩份資料並匯出備份，再試一次。');
    if(/changed.*review/i.test(detail))return t('Records changed during review. Open Review sync to compare the latest copies.',
      '檢視期間資料有變。請選擇「檢視同步」比較最新版本。');
    if(/permission.denied|unauthorized/.test(detail))return t('This account could not access cloud records. Check the signed-in account.',
      '此帳戶無法存取雲端紀錄。請檢查登入帳戶。');
    return t('Workie could not complete sync. Your local records are available. Try again when connected.',
      'Workie 未能完成同步。本機紀錄仍可使用。請在連線後重試。');
  };
  const set=(state,detail='')=>{status=state;message=detail;draw();};
  const stop=()=>{
    generation++;
    unsubscribe?.();unsubscribe=null;
    clearTimeout(timer);
    checkpoint=null;engine=null;transport=null;review=null;dirty=false;remoteDirty=false;
    comparisonAt=null;comparedState=null;remoteChanged=false;localPending=null;
  };
  async function account(current) {
    stop();user=current;
    if(!current){localStorage.removeItem(sessionPreference);auto=false;set('local');return;}
    localStorage.setItem(sessionPreference,'true');
    transport=sdk.transport(current.uid);
    engine=createSnapshotSync(transport,storage,repository);
    const token=generation;
    try {
      const saved=await engine.state();
      if(token!==generation)return;
      checkpoint=saved;
      try{comparisonAt=localStorage.getItem(comparisonKey());}catch{}
      auto=localStorage.getItem(preference)===transport.owner&&Boolean(saved?.rows);
      set(navigator.onLine?'local':'offline');
      void checkLocal();listen();schedule();
    } catch(error) {if(token===generation)set('error',friendly(error));}
  }
  function initialize() {
    if(sdk)return Promise.resolve(sdk);
    return initializing??=loadFirebase().then(value=>{
      sdk=value;
      unobserve??=sdk.observe(current=>void account(current));
      return sdk;
    }).finally(()=>{initializing=null;});
  }
  async function connect() {
    if(loading)return;
    if(blocked())return set('error',t('Review local migration before connecting.','請先檢視本機遷移。'));
    if(!navigator.onLine)return set('offline');
    loading=true;draw();
    try {
      const client=await initialize();
      await client.signIn();
    } catch(error) {set('error',friendly(error));}
    finally {loading=false;draw();}
  }
  async function disconnect() {
    localStorage.removeItem(preference);
    localStorage.removeItem(sessionPreference);
    auto=false;
    stop();user=null;set('local');
    try {await sdk.signOut();}catch(error){set('error',friendly(error));}
  }
  function listen() {
    unsubscribe?.();unsubscribe=null;
    if(!writesEnabled||!auto||!transport||!checkpoint?.rows)return;
    const token=generation;
    unsubscribe=transport.listen(revision=>{
      if(token===generation&&revision!==checkpoint?.revision){
        dirty=true;remoteChanged=true;comparedState=null;draw();
        if(busy)remoteDirty=true;else schedule();
      }
    },error=>{if(token===generation)set('error',friendly(error));});
  }
  function schedule() {
    if(!writesEnabled||!auto||!engine||busy||review?.conflicts.length)return;
    clearTimeout(timer);
    timer=setTimeout(()=>{if(!draftOpen()&&!blocked())void sync(false);},950);
  }
  async function locked(action) {
    if(busy)return;
    if(!navigator.locks)return set('error',t('This browser cannot coordinate safe sync between tabs.','此瀏覽器無法安全協調分頁同步。'));
    busy=true;draw();
    const token=generation;
    const active=()=>token===generation&&Boolean(user);
    try {
      await navigator.locks.request('workie-sync-workspace',{ifAvailable:true},async lock=>{
        if(!lock||!active())return;
        await action(active);
      });
    } catch(error) {
      if(active()){review=null;set(navigator.onLine?'error':'offline',friendly(error));}
    } finally {
      busy=false;draw();
      if(remoteDirty){remoteDirty=false;schedule();}
    }
  }
  async function applied(plan,active) {
    if(!writesEnabled)throw Error('Security Rules verification is required before cloud sync can be applied.');
    if(draftOpen()||blocked())throw Error('This device changed. Review sync again.');
    set('busy',t('Applying the approved changes…','正在套用已確認的變更…'));
    const result=await engine.apply(plan,{consent:true,active});
    if(!active())return;
    checkpoint=result;
    review=null;dirty=false;
    if(plan.hasChanges||plan.first&&plan.uploads)await adopt();
    if(!active())return;
    rememberComparison({conflicts:[],deviceLedger:plan.next},result.syncedAt);
    set('synced');
  }
  async function sync(manual) {
    if(!engine||blocked()||draftOpen())return;
    if(!navigator.onLine)return set('offline');
    await locked(async active=>{
      set('checking');
      const plan=await engine.preview();
      if(!active()||draftOpen()||blocked())return;
      rememberComparison(plan);
      review=plan;
      if(plan.conflicts.length||plan.first||manual||plan.empty) {
        set(plan.conflicts.length?'conflict':'local');
        if(manual)show(plan);
      } else if(!plan.hasChanges&&!plan.uploads&&checkpoint?.revision===plan.cloudRevision&&!checkpoint?.pending) {
        dirty=false;set('synced');
      } else await applied(plan,active);
    });
  }
  function describe(value,key) {
    if(value==null)return t('No value in this copy','此版本沒有數值');
    if(Array.isArray(value)&&value.at(-1)?.amount!==undefined)return currencyAmount(value.at(-1).amount,'HKD');
    if(key.startsWith('weekly_')&&typeof (value.amount??value)==='number')return currencyAmount(value.amount??value,'HKD');
    if(typeof value==='boolean')return t(value?'Yes':'No',value?'是':'否');
    if(typeof value==='object')return Object.entries(value).filter(([,part])=>part!=null)
      .map(([field,part])=>fieldName(field)+' · '+describe(part,field)).join(' · ')||'—';
    return String(value);
  }
  function conflictTitle(conflict) {
    const description=conflict.device?.data?.description??conflict.cloud?.data?.description;
    if(description)return description;
    const [group,item]=conflict.key.split('/');
    const titles={sunday_savings:t('Sunday balance','星期日結餘'),weekly_formula_incomes:t('Weekly income','每週收入'),
      weekly_formula_expenses:t('Weekly expense','每週支出'),weekly_observations:t('Weekly observation','每週觀察值'),
      weekly_openings:t('Weekly opening balance','每週期初結餘'),weekly_settlements:t('Weekly settlement','每週結算'),
      weekly_observation_history:t('Weekly history','每週紀錄')};
    if(titles[group])return titles[group]+' · '+item;
    if(group==='setting')return t('Workspace setting','工作區設定')+' · '+fieldName(item);
    if(group==='batch')return t('Transfer history','移轉紀錄');
    return t('Record versions','紀錄版本');
  }
  function comparison(conflict) {
    const {device,cloud,key}=conflict;
    const a=device?.data??device,b=cloud?.data??cloud;
    const fields=device?.data||cloud?.data?[...new Set([...Object.keys(a??{}),...Object.keys(b??{})])]
      .filter(k=>!equal(a?.[k],b?.[k])):[];
    const entity=device?.entity??cloud?.entity;
    const values=fields.length?fields.map(field=>[fieldName(field,entity),a?formatField(entity,a,field):'—',b?formatField(entity,b,field):'—']):
      [[t('Value','數值'),describe(a,key),describe(b,key)]];
    return h('div',{class:'ng-sync-compare'},...values.map(([field,local,remote])=>
      h('div',{},h('strong',{},field),h('span',{},local),h('span',{},remote))));
  }
  const weeklyImpact=(plan,end)=>{
    const states=[plan.deviceLedger,plan.cloudLedger,plan.next].filter(Boolean);
    const weeks=states.map(state=>weeklyFormula(state,end));
    const columns=[t('This device','本機'),...(plan.cloudLedger?[t('Cloud','雲端')]:[]),...(plan.next?[t('After sync','同步後')]:[])];
    const fields=[['opening','Opening','期初結餘'],['income','Income','收入'],['expense','Expense','支出'],
      ['observed','Sunday balance','星期日結餘']];
    const money=value=>value==null?'—':currencyAmount(value,'HKD');
    const summaries=weeks.map((week,index)=>{
      const rows=fields.map(([key,en,zh])=>h('div',{},h('dt',{},t(en,zh)),h('dd',{},money(week[key]))));
      return h('div',{},h('h4',{},columns[index]),h('dl',{},...rows));
    });
    return h('details',{class:'ng-sync-week'},h('summary',{},t('Week ending','週結日')+' · '+end),...summaries);
  };
  function show(initial) {
    const token=generation;
    let plan=initial;
    const choices=new Map();
    dialog(t('Review sync','檢視同步'),(sheet,close)=>{
      const body=h('div',{class:'ng-sync-review'});
      const showPlan=()=>{
        const continuation=sheet.contains(body)&&body.hasChildNodes();
        const weekly=plan.weekly.map(end=>weeklyImpact(plan,end));
        const operation=syncDirection(plan),[en,zh,arrow,actionEn,actionZh]=directions[operation];
        const closeOnly=plan.empty||operation==='same'&&!plan.first&&!plan.hasChanges;
        const impact=(label,values)=>h('section',{class:'ng-sync-impact','aria-label':label},
          h('h3',{},label),h('dl',{},...[['Additions','新增',values.added],['Updates','更新',values.updated],
            ['Deletions','刪除',values.removed],['Settings and history changes','設定及歷史變更',values.other]].map(([en,zh,count])=>
            h('div',{},h('dt',{},t(en,zh)),h('dd',{},String(count))))));
        showContent(body,
          h('div',{class:'ng-sync-direction',tabindex:'-1','data-sync-direction':operation},
            h('strong',{},t(en,zh)),arrow?h('span',{class:'ng-sync-route'},t('This device','本機'),
              h('b',{'aria-hidden':'true'},arrow),t('Cloud','雲端')):null),
          plan.conflicts.length?h('p',{class:'ng-caption'},plan.conflicts.length+' '+t(
            plan.conflicts.length===1?'conflicting change. Choose which value to keep.':'conflicting changes. Choose which values to keep.',
            '項衝突變更。請選擇保留的數值。')):null,
          plan.cloudRevision===0?h('p',{class:'ng-caption'},t('There is no saved cloud copy for this account yet.','此帳戶尚未有雲端副本。')):null,
          h('p',{class:'ng-caption'},t('This device','本機')+' · '+plan.localCount+' '+t('records','筆紀錄')+
            ' / '+t('Cloud','雲端')+' · '+plan.cloudCount+' '+t('records','筆紀錄')),
          plan.next&&operation!=='same'?h('div',{class:'ng-sync-effects'},
            plan.impact.deviceChanged?impact(t('Changes on this device','本機變更'),plan.impact.device):null,
            plan.uploads?impact(t('Changes in the cloud','雲端變更'),plan.impact.cloud):null,
            h('p',{class:'ng-caption'},t('Records after sync','同步後的紀錄')+' · '+
              (plan.localCount+plan.impact.device.added-plan.impact.device.removed)+' '+t('on this device','於本機')+' / '+
              (plan.cloudCount+plan.impact.cloud.added-plan.impact.cloud.removed)+' '+t('in the cloud','於雲端'))):null,
          plan.empty?h('p',{},t('There are no financial or work records to sync.','沒有可同步的財務或工作紀錄。')):null,
          ...plan.conflicts.map(conflict=>{
            const select=h('select',{onchange:event=>choices.set(conflict.key,event.target.value)},
              h('option',{value:''},t('Choose a version','選擇版本')),
              h('option',{value:'device'},t('Keep this device','保留本機')),
              h('option',{value:'cloud'},t('Keep cloud version','保留雲端')),
              conflict.keepBoth?h('option',{value:'both'},t('Keep both','兩者皆保留')):null);
            return h('section',{},h('h3',{},conflictTitle(conflict)),
              h('div',{class:'ng-sync-compare'},h('div',{},h('span',{}),h('strong',{},t('This device','本機')),h('strong',{},t('Cloud','雲端')))),
              comparison(conflict),h('label',{class:'ng-field'},h('span',{},t('Resolution','處理方式')),select));
          }),
          ...weekly,
          plan.next?h('p',{},t('Planned outlays after sync','同步後計劃開支')+' · '+(()=>{
            const total=planPosition(planningModel(plan.next,sundayHistory(plan.next.settings).at(-1),today(),valuationLedger(plan.next))).total;
            return total===null?t('Unavailable','未能計算'):currencyAmount(total,'HKD');
          })()):null,
          plan.next&&plan.first?h('p',{},t('Confirming links this browser ledger to this Google account. Workie keeps a local restore point before the first upload.',
            '確認後會將本機帳簿連結至此 Google 帳戶。首次上載前會建立還原點。')):null,
          plan.cloudRevision?h('details',{class:'ng-sync-technical'},h('summary',{},t('Sync details','同步詳情')),
            h('p',{},t('Cloud revision','雲端版本')+' '+plan.cloudRevision)):null,
          !writesEnabled?h('p',{},t('Cloud writes are disabled until Security Rules are verified.','驗證安全規則前，雲端寫入已停用。')):null);
        const notice=h('p',{role:'alert'});
        const next=button(!closeOnly&&operation==='same'?t(plan.first?'Link this device':'Confirm sync',plan.first?'連結此裝置':'確認同步'):
          t(actionEn,actionZh),async()=>{
          if(token!==generation||!user)return void close();
          if(closeOnly)return void close();
          next.disabled=true;
          if(plan.conflicts.length) {
            try {
              if(plan.conflicts.some(row=>!choices.get(row.key)))throw Error(t('Choose a version for every conflict.','請選擇每項衝突的版本。'));
              const fresh=await engine.preview();
              if(token!==generation)return;
              rememberComparison(fresh);
              if(fresh.revision!==plan.revision||fresh.cloudRevision!==plan.cloudRevision||fresh.cloudHash!==plan.cloudHash){
                plan=fresh;choices.clear();showPlan();return;
              }
              const resolved=await engine.preview(choices);
              if(token!==generation)return;
              if(resolved.revision!==plan.revision||resolved.cloudRevision!==plan.cloudRevision||resolved.cloudHash!==plan.cloudHash){
                plan=await engine.preview();choices.clear();
              } else plan=resolved;
              showPlan();
            } catch(error) {notice.textContent=/Choose a version|請選擇/.test(error.message)?error.message:friendly(error);next.disabled=false;}
          } else {
            await close();
            await locked(async active=>{
              try {await applied(plan,active);}
              catch(error) {
                if(!active()||!/changed.*review/i.test(error.message))throw error;
                const fresh=await engine.preview();
                if(!active())return;
                rememberComparison(fresh);
                review=fresh;
                set(fresh.conflicts.length?'conflict':'local',t('Data changed. Review the refreshed comparison.',
                  '資料已變更。請檢視更新後的比較。'));
                show(fresh);
              }
            });
          }
        },'primary');
        next.disabled=!closeOnly&&!plan.conflicts.length&&!writesEnabled;
        next.dataset.syncConfirm='';
        const footer=sheet.querySelector('.ng-sync-footer')??h('footer',{class:'ng-scoped-apply ng-sync-footer'});
        showContent(footer,notice,h('div',{class:'ng-actions'},next,closeOnly?null:button(t('Cancel','取消'),()=>void close())));
        if(!footer.isConnected&&!sheet.contains(footer))sheet.append(footer);
        if(continuation)body.querySelector('.ng-sync-direction').focus();
      };
      sheet.dataset.workieSyncReview='';
      sheet.append(body);showPlan();
    },{quick:true});
  }
  function draw() {
    for(const host of hosts){
      if(host.isConnected)drawHost(host);
      else hosts.delete(host);
    }
  }
  function drawHost(host) {
    const surface=host.dataset.syncSurface;
    const current=!navigator.onLine?'offline':status==='conflict'||status==='error'?status:
      busy?(status==='checking'?'checking':'busy'):reconnectedAt?(user&&auto&&engine?'reconnecting':'online'):dirty&&user?'pending':status;
    const badge=host.closest('details')?.querySelector('.ng-section-value');
    if(badge)badge.textContent=statusLabel(current);
    const previousFocus=host.contains(document.activeElement)?document.activeElement.dataset.syncControl:null;
    const toggle=h('input',{type:'checkbox',disabled:!writesEnabled||!checkpoint?.rows||!user||busy,onchange:event=>{
      auto=event.target.checked;
      if(auto)localStorage.setItem(preference,transport.owner);
      else localStorage.removeItem(preference);
      listen();schedule();draw();
    }});
    toggle.checked=auto;
    toggle.dataset.syncControl='auto';
    const syncNow=button(t('Review sync','檢視同步'),()=>void sync(true));
    syncNow.disabled=busy||!user||!navigator.onLine||blocked();
    syncNow.dataset.syncControl='now';
    const signIn=button(surface==='landing'?t('Continue with Google','使用 Google 繼續'):
      t('Sign in with Google','使用 Google 登入'),()=>void connect(),surface==='landing'?'primary':undefined);
    signIn.disabled=loading||!navigator.onLine||blocked();
    signIn.dataset.syncControl='sign-in';
    const disconnectButton=button(t('Disconnect','中斷連線'),()=>void disconnect());
    disconnectButton.dataset.syncControl='disconnect';
    const conflicts=button(t('Review conflicts','檢視衝突'),()=>show(review));
    conflicts.dataset.syncControl='conflicts';
    const statusNode=host.querySelector('[data-sync-status]')??h('p',{class:'ng-caption',role:'status','data-sync-status':'',tabindex:'-1'});
    const text=statusLabel(current)+(message&&current===status?' · '+message:'');
    if(statusNode.textContent!==text)statusNode.textContent=text;
    statusNode.dataset.syncState=current;
    if(surface==='landing'||surface==='account'){
      showContent(host,user?h('p',{class:'ng-caption'},user.email??t('Google account','Google 帳戶')):signIn,
        user?h('div',{class:'ng-actions'},syncNow,review?.conflicts.length?conflicts:null,disconnectButton):null,
        user||current==='error'||current==='offline'||loading?statusNode:null);
      if(previousFocus)(host.querySelector('[data-sync-control="'+previousFocus+'"]:not(:disabled)')??statusNode)
        .focus({preventScroll:true});
      return;
    }
    const time=value=>value&&Number.isFinite(Date.parse(value))?
      h('time',{datetime:value},new Date(value).toLocaleString(lang()==='zh-Hant'?'zh-HK':'en-HK')):'—';
    showContent(host,statusNode,
      !writesEnabled?h('p',{class:'ng-caption'},t('Cloud writes are disabled pending Security Rules verification.','驗證安全規則前，雲端寫入已停用。')):null,
      user?h('p',{},user.email??t('Google account','Google 帳戶')):signIn,
      user?h('label',{class:'ng-check'},toggle,h('span',{},t('Auto Sync','自動同步'))):null,
      user?h('dl',{class:'ng-sync-timestamps'},
        h('div',{},h('dt',{},t('Last successful sync','上次成功同步')),h('dd',{},time(checkpoint?.syncedAt))),
        h('div',{},h('dt',{},t('Last cloud comparison','上次雲端比較')),h('dd',{},time(comparisonAt)))):null,
      user&&(localPending||checkpoint?.pending)?h('p',{class:'ng-caption'},t('Local changes are pending review or sync.','本機變更等待檢視或同步。')):null,
      user&&!checkpoint?.rows?h('p',{class:'ng-caption'},t('This device has not completed its first sync.','此裝置尚未完成首次同步。')):null,
      user? h('p',{class:'ng-caption'},remoteChanged?t('New cloud changes are available.','有新的雲端變更。'):
        comparedState==='same'?t('Both copies matched at the last comparison.','上次比較時兩份資料一致。'):
        comparedState==='empty'?t('No records were available at the last comparison.','上次比較時沒有可用紀錄。'):
        comparedState?t(...directions[comparedState].slice(0,2)):
        t('Current cloud status is unknown. Review sync to compare.','目前無法得知雲端狀態。請檢視同步以比較。')):null,
      user?h('div',{class:'ng-actions'},syncNow,
        review?.conflicts.length?conflicts:null,disconnectButton):null,
      h('p',{class:'ng-caption'},t('Attachments and original backup archives stay on this device. Use complete backup to move them.',
        '附件及原始備份檔保留於本機。請使用完整備份移轉。')),
      h('p',{class:'ng-caption'},t('Synced legacy records include the source needed to verify them.','同步舊版紀錄時會包括其驗證來源。')));
    if(previousFocus)(host.querySelector('[data-sync-control="'+previousFocus+'"]:not(:disabled)')??statusNode)
      .focus({preventScroll:true});
  }
  addEventListener('workie-ledger-change',()=>{if(user){dirty=true;comparedState=null;void checkLocal();draw();schedule();}});
  function resume() {
    if(sdk||loading||initializing||blocked()||!navigator.onLine)return;
    if(!localStorage.getItem(preference)&&!localStorage.getItem(sessionPreference))return;
    void initialize().catch(error=>set('error',friendly(error)));
  }
  addEventListener('online',()=>{
    if(status==='offline')status='local';
    const reconnected=reconnectedAt=Date.now();
    draw();resume();schedule();
    setTimeout(()=>{if(reconnectedAt===reconnected){reconnectedAt=0;draw();}},700);
  });
  addEventListener('offline',draw);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden){resume();schedule();}});
  resume();
  return {attach(node){hosts.add(node);draw();}};
}
