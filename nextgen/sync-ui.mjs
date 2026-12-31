import {emptyLedger} from './ledger.mjs';
import {readLedger,commitLedger,saveSyncBackup} from './repository.mjs';
import {createSnapshotSync,pendingDeviceChanges,syncDirection} from './sync-snapshot.mjs';
import {indexedDBCheckpoints} from './sync-shared.mjs';
import {loadFirebase,writesEnabled} from './sync-firebase.mjs';
import {workspaceSkeleton} from './workspace-skeleton.mjs';

const preference='workie-sync-auto';
const sessionPreference='workie-sync-session';
const localStorageAdapter=indexedDBCheckpoints();
const localRepository={read:async()=>await readLedger()??emptyLedger(),commit:commitLedger,backup:saveSyncBackup};
const statusNames={
  local:['Saved on this device','已儲存在本機'],busy:['Synchronizing…','正在同步…'],
  checking:['Comparing this device and the cloud…','正在比較本機與雲端…'],
  pending:['Changes awaiting sync','變更等待同步'],reconnecting:['Reconnecting…','正在重新連線…'],
  online:['Connection restored','網絡連線已恢復'],
  synced:['Up to date','已同步'],offline:['Offline · changes stay on this device','離線 · 變更保留在本機'],
  conflict:['Choices needed before syncing','同步前需要選擇版本'],error:['Sync needs attention','同步需要處理'],
};
const readWithin=(promise,ms=20000)=>{
  let timer;
  return Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Connection timed out')),ms);})])
    .finally(()=>clearTimeout(timer));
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

export function mountSync({h,button,dialog,adopt,blocked,draftOpen,lang,load=loadFirebase,storage=localStorageAdapter,repository=localRepository}) {
  let sdk,loading,user,transport,engine,checkpoint,unsubscribe,unobserve,busy,review,initializing,preparing;
  const hosts=new Set();
  let generation=0,timer,status='local',message='',dirty=false,auto=false,remoteDirty=false,reconnectedAt=0;
  let comparisonAt=null,comparedState=null,remoteChanged=false,localPending=null,localRead=0;
  let compareAfterSignIn=false,signInAttempt=0,signInDeadline;
  const onLanding=()=>[...hosts].some(host=>host.isConnected&&host.dataset.syncSurface==='landing');
  const landingRecovery=()=>{if(onLanding()&&user&&engine&&!busy&&!review&&!draftOpen())void sync(true,{recover:true});};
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
    if(/unauthorized-domain/.test(detail))return t('Google sign-in is not enabled for this website address. Open the official Workie address or use a backup.','此網址未獲 Google 登入授權。請開啟正式 Workie 網址，或使用備份。');
    if(/network-request-failed|timeout|timed out|web-storage-unsupported|operation-not-supported-in-this-environment/i.test(detail))return t('Google sign-in could not finish. Try again in Chrome or Safari with a working connection. Your records are unchanged.','Google 登入未能完成。請在 Chrome 或 Safari 確認連線後重試。紀錄不受影響。');
    if(/popup-blocked/.test(detail))return t('Allow pop-ups for Workie and try signing in again.','請允許 Workie 開啟彈出式視窗，再試登入。');
    if(/another Workie account|account changed/.test(detail))return t('Use the Google account linked to this browser, or open a separate browser profile.',
      '請使用已連結此瀏覽器的 Google 帳戶，或開啟另一個瀏覽器設定檔。');
    if(/700 KiB/.test(detail))return t('This workspace is too large to sync. Use a complete backup to move it.',
      '此工作區超出同步容量。請使用完整備份移轉。');
    if(/advanced beyond|acknowledgement|differs from this device/.test(detail))return t('Workie could not safely resume the last sync. Keep both copies and export a backup before retrying.',
      'Workie 無法安全繼續上次同步。請保留兩份資料並匯出備份，再試一次。');
    if(/changed.*review/i.test(detail))return t('Records changed during review. Sync again to compare the latest copies.',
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
    if(!current){try{localStorage.removeItem(sessionPreference);}catch{}auto=false;set('local');return;}
    clearTimeout(signInDeadline);loading=false;
    const token=generation;
    try {
      localStorage.setItem(sessionPreference,'true');
      transport=sdk.transport(current.uid);
      engine=createSnapshotSync(transport,storage,repository);
      const saved=await readWithin(engine.state());
      if(token!==generation)return;
      checkpoint=saved;
      try{comparisonAt=localStorage.getItem(comparisonKey());}catch{}
      auto=!onLanding()&&localStorage.getItem(preference)===transport.owner&&Boolean(saved?.rows);
      set(navigator.onLine?'local':'offline');
      void checkLocal();listen();
      if(onLanding()){
        compareAfterSignIn=false;landingRecovery();
      }else if(compareAfterSignIn){
        compareAfterSignIn=false;
        if(!draftOpen())void sync(true);
      }else schedule();
    } catch(error) {if(token===generation)set('error',friendly(error));}
  }
  function initialize() {
    if(sdk)return Promise.resolve(sdk);
    if(initializing)return initializing;
    let timer;
    const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Sign-in timed out')),12000);});
    return initializing=Promise.race([Promise.resolve().then(load),deadline]).then(value=>{
      sdk=value;
      unobserve??=sdk.observe(current=>void account(current));
      return sdk;
    }).finally(()=>{clearTimeout(timer);initializing=null;});
  }
  function prepareSignIn() {
    if(sdk||preparing||blocked()||!navigator.onLine)return;
    preparing=true;draw();
    void initialize().then(()=>{if(status==='error')set('local');})
      .catch(error=>set('error',friendly(error))).finally(()=>{preparing=false;draw();});
  }
  async function connect() {
    if(loading||preparing)return;
    if(blocked())return set('error',t('Review local migration before connecting.','請先檢視本機遷移。'));
    if(!navigator.onLine)return set('offline');
    if(!sdk){prepareSignIn();return;}
    loading=true;compareAfterSignIn=true;
    const attempt=++signInAttempt;
    clearTimeout(signInDeadline);
    // A cancelled/invisible mobile popup must not leave the app permanently disabled.
    signInDeadline=setTimeout(()=>{
      if(attempt!==signInAttempt||!loading)return;
      loading=false;
      set('error',t('Google sign-in has not completed. Close the sign-in window and retry. Your records are unchanged.','Google 登入尚未完成。請關閉登入視窗再重試。紀錄不受影響。'));
    },25000);
    try {
      // Invoke the ready provider directly in the tap event, before any await.
      // Asynchronous SDK download before signIn loses mobile popup activation.
      const completion=sdk.signIn();
      draw();await completion;
    } catch(error) {if(attempt===signInAttempt&&!user){compareAfterSignIn=false;set('error',friendly(error));}}
    finally {if(attempt===signInAttempt){clearTimeout(signInDeadline);loading=false;draw();}}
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
    if(!writesEnabled||!auto||!engine||busy||review?.needsVersionChoice)return;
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
    const result=await engine.apply(plan,{consent:true,active:()=>active()&&!draftOpen()&&!blocked()});
    if(!active())return;
    checkpoint=result;
    if(plan.first){auto=true;localStorage.setItem(preference,transport.owner);listen();}
    review=null;dirty=false;
    if(plan.hasChanges||plan.uploads&&(plan.first||plan.reviewed))await adopt();
    if(!active())return;
    rememberComparison({conflicts:[],deviceLedger:plan.next},result.syncedAt);
    const count=plan.automaticallyMerged;
    set('synced',count?t(count+' records merged automatically',count+' 筆紀錄已自動合併'):t('Both copies are up to date','兩份資料已更新'));
  }
  async function sync(manual,{recover=false}={}) {
    if(!engine||blocked()||draftOpen())return;
    if(!navigator.onLine)return set('offline');
    await locked(async active=>{
      set('checking');
      const plan=await readWithin(engine.preview());
      if(!active()||draftOpen()||blocked())return;
      rememberComparison(plan);
      review=plan;
      if(plan.empty){set('local',t('No records to sync','沒有可同步的紀錄'));return;}
      if(recover||plan.needsVersionChoice||plan.first) {
        set(plan.needsVersionChoice?'conflict':'local');
        if(manual)show(plan);
      } else if(!plan.hasChanges&&!plan.uploads&&checkpoint?.revision===plan.cloudRevision&&!checkpoint?.pending) {
        dirty=false;set('synced',t('Both copies are up to date','兩份資料已更新'));
      } else await applied(plan,active);
    });
  }
  const time=value=>value&&Number.isFinite(Date.parse(value))?
    h('time',{datetime:value},new Intl.DateTimeFormat(lang()==='zh-Hant'?'zh-HK':'en-HK',
      {dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Hong_Kong'}).format(new Date(value))):
    t('Unknown','未有紀錄');
  function show(plan,{dataChanged=false}={}){
    const token=generation;
    const title=plan.needsVersionChoice?t('Choose a workspace version','選擇工作區版本'):t('Set up sync','設定同步');
    dialog(title,(sheet,close)=>{
      const body=h('section',{class:'ng-sync-whole-version'});
      const footer=h('footer',{class:'ng-scoped-apply'});
      sheet.classList.add('ng-task-surface','ng-version-match');
      sheet.setAttribute('aria-label',title);
      sheet.append(body,footer);
      const dateNote=t('Last data modification · Hong Kong time','資料最後修改時間 · 香港時間');
      async function proceed(side){
        if(token!==generation||!user)return;
        await close();
        await locked(async active=>{
          try{
            if(!side){await applied(plan,active);return;}
            if(!writesEnabled||draftOpen()||blocked())throw Error('This device changed. Review sync again.');
            set('busy',t('Backing up and replacing the selected version…','正在備份並替換所選版本…'));
            checkpoint=await engine.replace(plan,side,{consent:true,active:()=>active()&&!draftOpen()&&!blocked()});
            if(!active())return;
            if(side==='cloud')await adopt();
            review=null;dirty=false;remoteChanged=false;comparedState='same';comparisonAt=checkpoint.syncedAt;
            if(plan.first){auto=true;localStorage.setItem(preference,transport.owner);listen();}
            await checkLocal();
            set('synced',side==='cloud'?t('Cloud data restored','已還原雲端資料'):t('Cloud data replaced','已覆寫雲端資料'));
          }catch(error){
            if(!active()||!/changed.*review/i.test(error.message))throw error;
            const fresh=await engine.preview();
            if(!active())return;
            rememberComparison(fresh);review=fresh;
            set(fresh.needsVersionChoice?'conflict':'local');
            show(fresh,{dataChanged:true});
          }
        });
      }
      const cancel=()=>button(t('Cancel','取消'),()=>void close());
      function compare(){
        const device=Date.parse(plan.deviceModifiedAt),cloud=Date.parse(plan.cloudModifiedAt);
        const newer=Number.isFinite(device)&&Number.isFinite(cloud)&&device!==cloud?(device>cloud?'device':'cloud'):null;
        const version=(side,label,at,count)=>h('article',{class:'ng-version-card','data-version-side':side},
          h('h3',{},label),h('p',{class:'ng-version-modified'},time(at)),
          newer===side?h('strong',{},t('Newer version','較新版本')):null,
          h('p',{class:'ng-caption'},String(count)+' '+t(count===1?'record':'records','筆紀錄')));
        showContent(body,dataChanged?h('p',{role:'alert'},t('The versions changed. Compare them again.','版本已有變更，請再比較一次。')):null,
          plan.needsVersionChoice?h('p',{},t('Choose which version to keep. Workie backs up the version you replace.',
            '請選擇要保留的版本。Workie 會先備份即將被替換的版本。')):null,
          h('p',{class:'ng-caption'},dateNote),
          h('div',{class:'ng-version-cards'},version('device',t('This device','本機'),plan.deviceModifiedAt,plan.localCount),
            version('cloud',t('Cloud','雲端'),plan.cloudModifiedAt,plan.cloudCount)),
          plan.needsVersionChoice&&!newer?h('p',{class:'ng-caption'},t('The timestamps do not establish a newer version.','時間紀錄未能判斷哪個版本較新。')):null);
        if(!plan.needsVersionChoice){
          const confirm=button(t('Confirm and sync','確認並同步'),()=>void proceed(null),'primary');
          confirm.disabled=!writesEnabled||!plan.next;
          showContent(footer,confirm,cancel());return;
        }
        const restore=button(t('Restore cloud data','還原雲端資料'),()=>confirmReplacement('cloud'));
        const overwrite=button(t('Overwrite cloud data','覆寫雲端資料'),()=>confirmReplacement('device'));
        restore.disabled=overwrite.disabled=!writesEnabled;
        showContent(footer,restore,overwrite,cancel());
      }
      function confirmReplacement(side){
        const cloud=side==='cloud';
        const title=cloud?t('Restore cloud data','還原雲端資料'):t('Overwrite cloud data','覆寫雲端資料');
        const consent=h('input',{type:'checkbox',onchange:()=>{confirm.disabled=!consent.checked;}});
        const confirm=button(title,()=>{if(consent.checked)void proceed(side);},'primary');
        confirm.disabled=true;
        showContent(body,h('h3',{},title),h('p',{},cloud?
          t('Replace all synced data on this device with the cloud version. Local attachments stay on this device.',
            '以雲端版本替換本機的全部同步資料。附件會保留在本機。'):
          t('Replace all synced cloud data with this device’s version. The previous cloud version will be saved in local restore points.',
            '以本機版本替換全部雲端同步資料。原有雲端版本會備份到本機的還原點。')),
          h('label',{class:'ng-check'},consent,t('I confirm this replacement','我確認替換資料')));
        showContent(footer,button(t('Back','返回'),compare),confirm,cancel());
      }
      compare();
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
    const syncNow=button(checkpoint?.rows?t('Sync now','立即同步'):t('Set up sync','設定同步'),()=>void sync(true,{recover:surface==='landing'}));
    syncNow.disabled=busy||!user||!engine||!navigator.onLine||blocked();
    syncNow.dataset.syncControl='now';
    const signIn=button(preparing?t('Loading Google sign-in…','正在載入 Google 登入…'):
      loading?t('Signing in…','正在登入…'):
      !sdk&&status==='error'?t('Retry Google sign-in','重試 Google 登入'):
      surface==='landing'?t('Continue with Google','使用 Google 繼續'):
      t('Sign in with Google','使用 Google 登入'),()=>void connect(),surface==='landing'?'primary':undefined);
    signIn.disabled=loading||preparing||!navigator.onLine||blocked();
    signIn.dataset.syncControl='sign-in';
    const disconnectButton=button(t('Disconnect','中斷連線'),()=>void disconnect());
    disconnectButton.dataset.syncControl='disconnect';
    const conflicts=button(t('Compare versions','比較版本'),()=>void sync(true,{recover:surface==='landing'}));
    conflicts.dataset.syncControl='conflicts';
    const syncAction=review?.needsVersionChoice?conflicts:syncNow;
    const statusNode=host.querySelector('[data-sync-status]')??h('p',{class:'ng-caption',role:'status','data-sync-status':'',tabindex:'-1'});
    const text=statusLabel(current)+(message&&current===status?' · '+message:'');
    if(statusNode.textContent!==text)statusNode.textContent=text;
    statusNode.dataset.syncState=current;
    const pending=current==='checking'&&!comparisonAt?workspaceSkeleton(h,'recovery',statusLabel('checking')):null;
    if(surface==='landing'||surface==='account'){
      showContent(host,user?h('p',{class:'ng-caption'},user.email??t('Google account','Google 帳戶')):signIn,
        user?h('div',{class:'ng-actions'},syncAction,disconnectButton):null,
        user||current==='error'||current==='offline'||loading||preparing?statusNode:null,pending);
      if(previousFocus)(host.querySelector('[data-sync-control="'+previousFocus+'"]:not(:disabled)')??statusNode)
        .focus({preventScroll:true});
      return;
    }
    showContent(host,statusNode,pending,
      !writesEnabled?h('p',{class:'ng-caption'},t('Cloud writes are disabled pending Security Rules verification.','驗證安全規則前，雲端寫入已停用。')):null,
      user?h('p',{},user.email??t('Google account','Google 帳戶')):signIn,
      user?h('label',{class:'ng-check'},toggle,h('span',{},t('Auto Sync','自動同步'))):null,
      user?h('dl',{class:'ng-sync-timestamps'},
        h('div',{},h('dt',{},t('Last successful sync','上次成功同步')),h('dd',{},time(checkpoint?.syncedAt))),
        h('div',{},h('dt',{},t('Last cloud comparison','上次雲端比較')),h('dd',{},time(comparisonAt)))):null,
      user&&(localPending||checkpoint?.pending)?h('p',{class:'ng-caption'},t('Local changes are pending review or sync.','本機變更等待檢視或同步。')):null,
      user&&!checkpoint?.rows?h('p',{class:'ng-caption'},t('This device has not completed its first sync.','此裝置尚未完成首次同步。')):null,
      user&&comparedState!=='conflict'?h('p',{class:'ng-caption'},remoteChanged?t('New cloud changes are available.','有新的雲端變更。'):
        comparedState==='same'?t('Both copies matched at the last comparison.','上次比較時兩份資料一致。'):
        comparedState==='empty'?t('No records were available at the last comparison.','上次比較時沒有可用紀錄。'):
        comparedState?t(...directions[comparedState].slice(0,2)):
        t('Current cloud status is unknown. Use Sync now to compare.','目前無法得知雲端狀態。請檢視同步以比較。')):null,
      user?h('div',{class:'ng-actions'},syncAction,disconnectButton):null,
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
    draw();resume();if([...hosts].some(host=>host.isConnected))prepareSignIn();schedule();
    setTimeout(()=>{if(reconnectedAt===reconnected){reconnectedAt=0;draw();}},700);
  });
  addEventListener('offline',draw);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden){resume();schedule();}});
  resume();
  return {attach(node){hosts.add(node);draw();prepareSignIn();if(node.dataset.syncSurface==='landing'&&user){auto=false;clearTimeout(timer);unsubscribe?.();unsubscribe=null;landingRecovery();}}};
}
