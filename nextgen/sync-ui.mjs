import {emptyLedger,today} from './ledger.mjs';
import {readLedger,commitLedger} from './repository.mjs';
import {createSnapshotSync,pendingDeviceChanges,syncDirection} from './sync-snapshot.mjs';
import {indexedDBCheckpoints} from './sync-shared.mjs';
import {loadFirebase,writesEnabled} from './sync-firebase.mjs';
import {weeklyFormula,sundayHistory} from './weekly-settlement.mjs';
import {planningModel,planPosition} from './product-finance.mjs';
import {valuationLedger} from './rates.mjs';
import {equal} from './sync-shared.mjs';
import {move} from './interaction.mjs';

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
  const hosts=new Set(),decisions=new Map();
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
    checkpoint=null;engine=null;transport=null;review=null;dirty=false;remoteDirty=false;decisions.clear();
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
    const result=await engine.apply(plan,{consent:true,active:()=>active()&&!draftOpen()&&!blocked()});
    if(!active())return;
    checkpoint=result;
    review=null;dirty=false;decisions.clear();
    if(plan.hasChanges||plan.uploads&&(plan.first||plan.reviewed))await adopt();
    if(!active())return;
    rememberComparison({conflicts:[],deviceLedger:plan.next},result.syncedAt);
    const count=plan.automaticallyMerged;
    set('synced',count?t(count+' records merged automatically',count+' 筆紀錄已自動合併'):t('Both copies are up to date','兩份資料已更新'));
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
      if(plan.empty){set('local',t('No records to sync','沒有可同步的紀錄'));return;}
      if(plan.conflicts.length||plan.first) {
        set(plan.conflicts.length?'conflict':'local');
        if(manual)show(plan);
      } else if(!plan.hasChanges&&!plan.uploads&&checkpoint?.revision===plan.cloudRevision&&!checkpoint?.pending) {
        dirty=false;set('synced',t('Both copies are up to date','兩份資料已更新'));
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
  const matches=(decision,conflict)=>decision&&equal(decision.device,conflict.device)&&equal(decision.cloud,conflict.cloud);
  function retainedDecisions(conflicts){
    for(const [key,decision] of decisions){
      const conflict=conflicts.find(item=>item.key===key);
      if(!conflict||!matches(decision,conflict))decisions.delete(key);
    }
  }
  function differenceCard(conflict,side,onPick,ledger){
    const row=conflict[side],other=conflict[side==='device'?'cloud':'device'];
    const label=side==='device'?t('This device','本機'):t('Cloud','雲端');
    const entity=row?.entity??other?.entity,data=row?.data;
    const differences=data?Object.keys({...data,...other?.data})
      .filter(key=>key!=='description'&&!equal(data[key],other?.data?.[key])):[];
    const details=data?Object.keys(data).filter(key=>key!=='description'&&!differences.includes(key)):[];
    const list=keys=>h('dl',{},...keys.map(key=>h('div',{},h('dt',{},fieldName(key,entity)),
      h('dd',{},formatField(entity,data,key)??'—'))));
    const heading=data?.description??conflictTitle(conflict);
    const context=data?[data.currency&&!differences.includes('currency')?data.currency:null,
      ...['date','status','due_date','booking_status'].filter(key=>data[key]&&!differences.includes(key))
        .map(key=>formatField(entity,data,key))].filter(Boolean).join(' · '):'';
    const savedAt=side==='device'&&row?.id?ledger.audit.findLast(entry=>entry.changes?.some(change=>
      change.record_id===row.id&&equal(change.after,data)))?.at:null;
    const savedDate=savedAt&&Number.isFinite(Date.parse(savedAt))?new Intl.DateTimeFormat(lang()==='zh-Hant'?'zh-HK':'en-HK',{
      dateStyle:'medium',timeStyle:'short',
    }).format(new Date(savedAt)):null;
    const card=h('article',{class:'ng-version-card','data-version-side':side},
      h('span',{class:'ng-version-source'},label),h('h3',{},heading),
      context?h('p',{class:'ng-version-context'},context):null,
      savedDate?h('p',{class:'ng-version-context'},t('Saved on this device','儲存在本機')+' · '+savedDate):null,
      row==null?h('p',{class:'ng-version-value'},t('Record absent in this copy','此版本沒有此紀錄')):
        differences.length?list(differences):data?h('p',{class:'ng-version-value'},t('Saved record','已儲存紀錄')):
          h('p',{class:'ng-version-value'},describe(row,conflict.key)),
      details.length?h('details',{},h('summary',{},t('View details','查看詳情')),list(details)):null);
    const choose=button(side==='device'?t('Keep this device','保留本機'):t('Keep cloud version','保留雲端'),
      ()=>onPick(side),side==='device'?'primary':undefined);
    choose.setAttribute('aria-label',choose.textContent+' · '+heading);
    card.append(choose);
    return card;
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
  function show(initial,{dataChanged=false}={}) {
    const token=generation;
    let plan=initial,conflicts=initial.conflicts,position=0,transitioning=false,changed=dataChanged;
    retainedDecisions(conflicts);
    const pickPending=()=>conflicts.findIndex(item=>!decisions.has(item.key));
    position=Math.max(0,pickPending());
    const versionMatch=Boolean(conflicts.length);
    dialog(versionMatch?t('Version Match','版本配對'):t('Sync this device','同步此裝置'),(sheet,close)=>{
      const body=h('div',{class:'ng-sync-review'});
      if(versionMatch)sheet.classList.add('ng-version-match');
      const footer=h('footer',{class:'ng-scoped-apply ng-sync-footer'});
      const status=h('p',{role:'alert'});
      const selectChoice=choice=>{
        if(transitioning||token!==generation)return;
        const conflict=conflicts[position];
        decisions.set(conflict.key,{choice,device:conflict.device,cloud:conflict.cloud});
        transitioning=true;
        const cards=[...body.querySelectorAll('.ng-version-card')];
        for(const control of body.querySelectorAll('button'))control.disabled=true;
        const chosen=cards.find(card=>card.dataset.versionSide===choice);
        if(chosen)chosen.dataset.chosen='';
        const leaving=chosen&&cards.find(card=>card!==chosen);
        const direction=leaving?.dataset.versionSide==='device'?-1:1;
        const exit=leaving&&move(leaving,'exit',[
          {transform:'translateX(0) rotate(0)',opacity:1},
          {transform:'translateX('+direction*90+'%) rotate('+direction*15+'deg)',opacity:0},
        ],{duration:320});
        if(chosen)move(chosen,'press',[{scale:1},{scale:.96},{scale:1}],{duration:200});
        const advance=()=>{
          transitioning=false;
          if(!sheet.isConnected||!sheet.open||token!==generation)return;
          const pending=conflicts.findIndex((item,index)=>index>position&&!decisions.has(item.key));
          const next=pending<0?pickPending():pending;
          if(next<0)void previewChoices();else {position=next;renderCard(true);}
        };
        if(exit)exit.finished.then(advance,advance);else advance();
      };
      const bar=h('progress',{class:'ng-version-progress',max:conflicts.length||1,value:decisions.size,
        'aria-label':t('Comparisons reviewed','已檢視的比較')});
      const progress=h('div',{class:'ng-version-progress-row'},h('span',{class:'ng-version-step'}),bar);
      function renderCard(animate=false){
        const conflict=conflicts[position];
        const step=progress.querySelector('.ng-version-step');
        step.textContent=(position+1)+' / '+conflicts.length;
        const previousValue=bar.value;bar.max=conflicts.length;bar.value=decisions.size;
        if(animate&&previousValue!==bar.value)move(bar,'progress',[{opacity:.65,scale:'0.97 1'},{opacity:1,scale:1}],{duration:260});
        const focus=h('h3',{class:'ng-version-question',tabindex:'-1'},t('Which version should Workie keep?','Workie 應保留哪個版本？'));
        const cards=h('div',{class:'ng-version-cards'},...['device','cloud'].map(side=>differenceCard(conflict,side,selectChoice,plan.deviceLedger)));
        const prior=decisions.get(conflict.key)?.choice;
        if(prior&&prior!=='defer')cards.querySelector('[data-version-side="'+prior+'"]')?.setAttribute('data-chosen','');
        const previous=button(t('Previous comparison','上一個比較'),()=>{position--;renderCard();});
        previous.disabled=position===0;
        const later=button(t('Not sure · Review later','稍後檢視'),()=>selectChoice('defer'));
        showContent(body,progress,focus,changed?h('p',{class:'ng-caption'},t('Data changed. Your matching decisions are still saved for review.','資料已變更；仍適用的選擇已保留。')):null,cards,
          conflict.keepBoth?button(t('Keep both','兩者皆保留'),()=>selectChoice('both')):null);
        showContent(footer,status,h('div',{class:'ng-actions'},previous,later,button(t('Cancel','取消'),()=>void close())));
        status.textContent='';
        if(animate)move(cards,'navigate',[{translate:'0 35px',scale:.96,opacity:0},{translate:'none',scale:1,opacity:1}],{duration:340});
        if(sheet.open)focus.focus({preventScroll:true});
      }
      function summaryCounts(){
        const deferred=conflicts.filter(row=>decisions.get(row.key)?.choice==='defer').length;
        return h('p',{class:'ng-version-summary'},[
          (plan.automaticallyMerged??0)+' '+t('automatically merged','筆自動合併'),
          (decisions.size-deferred)+' '+t('resolved','項已選擇'),
          deferred+' '+t('deferred','項延後'),
        ].join(' · '));
      }
      async function previewChoices(){
        if(transitioning)return;
        transitioning=true;
        try{
          const fresh=await engine.preview();
          if(token!==generation||!sheet.isConnected)return;
          changed=changed||fresh.revision!==plan.revision||fresh.cloudRevision!==plan.cloudRevision||fresh.cloudHash!==plan.cloudHash;
          plan=fresh;conflicts=fresh.conflicts;retainedDecisions(conflicts);
          const missing=pickPending();
          if(missing>=0){position=missing;renderCard();return;}
          if([...decisions.values()].some(decision=>decision.choice==='defer')){
            showContent(body,h('h3',{},t('Merge review','合併檢視')),summaryCounts(),
              h('p',{},t('Review the deferred versions before applying the merge.','套用合併前，請檢視延後的版本。')));
            showContent(footer,status,h('div',{class:'ng-actions'},
              button(t('Review deferred','檢視延後項目'),()=>{
                position=conflicts.findIndex(row=>decisions.get(row.key)?.choice==='defer');renderCard();
              }),button(t('Close','關閉'),()=>void close())));
            return;
          }
          if(decisions.size){
            const resolved=await engine.preview(new Map([...decisions].map(([key,value])=>[key,value.choice])));
            if(token!==generation||!sheet.isConnected)return;
            if(resolved.revision!==fresh.revision||resolved.cloudRevision!==fresh.cloudRevision||resolved.cloudHash!==fresh.cloudHash){
              transitioning=false;return void previewChoices();
            }
            if(resolved.conflicts.length){
              position=conflicts.findIndex(row=>row.key===resolved.conflicts[0].key);
              if(position<0)throw Error('The proposed combination needs another review.');
              renderCard();status.textContent=t('These choices still conflict. Choose another version.','這些選擇仍有衝突，請選擇另一個版本。');
              return;
            }
            plan=resolved;
          }
          showPlan();
        }catch(error){
          if(conflicts.length){position=Math.max(0,Math.min(position,conflicts.length-1));renderCard();}
          status.textContent=friendly(error);
        }finally{transitioning=false;}
      }
      const showPlan=()=>{
        const continuation=sheet.contains(body)&&body.hasChildNodes();
        const weekly=plan.weekly.map(end=>weeklyImpact(plan,end));
        const operation=syncDirection(plan);
        const closeOnly=plan.empty||operation==='same'&&!plan.first&&!plan.hasChanges;
        const impact=(label,values)=>h('section',{class:'ng-sync-impact','aria-label':label},
          h('h3',{},label),h('dl',{},...[['Additions','新增',values.added],['Updates','更新',values.updated],
            ['Deletions','刪除',values.removed],['Settings and history changes','設定及歷史變更',values.other]].map(([en,zh,count])=>
            h('div',{},h('dt',{},t(en,zh)),h('dd',{},String(count))))));
        showContent(body,
          h('div',{class:'ng-sync-direction',tabindex:'-1','data-sync-direction':operation},
            h('strong',{},versionMatch?t('Merge review','合併檢視'):t('Connect this device to your workspace','連接此裝置至工作區'))),
          versionMatch?summaryCounts():null,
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
        const next=button(closeOnly?t('Done','完成'):plan.first?t('Confirm and sync','確認並同步'):
          t('Apply merge','套用合併'),async()=>{
          if(token!==generation||!user||closeOnly)return void close();
          next.disabled=true;
          await close();
          await locked(async active=>{
            try{await applied(plan,active);}
            catch(error){
              if(!active()||!/changed.*review/i.test(error.message))throw error;
              const fresh=await engine.preview();
              if(!active())return;
              rememberComparison(fresh);review=fresh;retainedDecisions(fresh.conflicts);
              set(fresh.conflicts.length?'conflict':'local',t('Data changed. Review the updated merge.','資料已變更，請檢視更新後的合併。'));
              show(fresh,{dataChanged:true});
            }
          });
        },'primary');
        next.disabled=!closeOnly&&!writesEnabled;
        next.dataset.syncConfirm='';
        showContent(footer,status,h('div',{class:'ng-actions'},
          versionMatch&&conflicts.length?button(t('Previous comparison','上一個比較'),()=>{
            position=conflicts.length-1;renderCard();
          }):null,next,closeOnly?null:button(t('Cancel','取消'),()=>void close())));
        if(continuation)body.querySelector('.ng-sync-direction').focus();
      };
      sheet.dataset.workieSyncReview='';
      sheet.append(body,footer);if(versionMatch)renderCard();else showPlan();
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
    const syncNow=button(checkpoint?.rows?t('Sync now','立即同步'):t('Set up sync','設定同步'),()=>void sync(true));
    syncNow.disabled=busy||!user||!navigator.onLine||blocked();
    syncNow.dataset.syncControl='now';
    const signIn=button(surface==='landing'?t('Continue with Google','使用 Google 繼續'):
      t('Sign in with Google','使用 Google 登入'),()=>void connect(),surface==='landing'?'primary':undefined);
    signIn.disabled=loading||!navigator.onLine||blocked();
    signIn.dataset.syncControl='sign-in';
    const disconnectButton=button(t('Disconnect','中斷連線'),()=>void disconnect());
    disconnectButton.dataset.syncControl='disconnect';
    const conflicts=button(t('Open Version Match','開啟版本配對'),()=>void sync(true));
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
        t('Current cloud status is unknown. Use Sync now to compare.','目前無法得知雲端狀態。請檢視同步以比較。')):null,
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
