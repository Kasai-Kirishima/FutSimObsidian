(() => {
  const D=window.FO_DATA,E=window.FO_ENGINE;
  const STORE='futsim_obsidian_091_save';
  // The title screen must stay lightweight: no autosave, world database or roster is read here.
  let world=null;
  let currentPage='simulation',playerPage=0,playersPageSize=32,clubVisibleCount=80,playerFilterCache=[],transferFilterCache=[];
  const SLOT_META_KEY='futsim_obsidian_save_slots_v1';
  let slotMeta={},slotMetaLoaded=false;
  function loadSlotMeta(){
    if(slotMetaLoaded)return slotMeta;
    try{slotMeta=JSON.parse(localStorage.getItem(SLOT_META_KEY)||'{}')||{};}catch(e){slotMeta={};}
    slotMetaLoaded=true;return slotMeta;
  }
  let slotDbPromise=null;
  const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
  const money=E.valueLabel;
  const safe=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const byId=id=>world.players.find(p=>p.id===id);
  const countRealPlayers=()=>{
    if(!world)return 0;
    const seen=new Set();
    for(const p of world.players){
      if(!p||p.isRetired)continue;
      const source=String(p.source||'').toLowerCase();
      const isReal=['curated-2018','fifa19'].includes(source)||source.includes('transfermarkt')||!!p.transfermarktId||!!p.fifaId||String(p.historicalStats?.source||'').toLowerCase().includes('transfermarkt');
      if(!isReal)continue;
      const name=normName(p.name||'');
      const dob=String(p.dateOfBirth||p.date_of_birth||'');
      const nationality=normName(p.nationality||'');
      const key=p.transfermarktId?`tm:${p.transfermarktId}`:p.fifaId?`fifa:${p.fifaId}`:`name:${name}|${dob}|${nationality}`;
      seen.add(key);
    }
    return seen.size;
  };
  const clubById=id=>world.clubs.find(c=>c.id===id);
  const leagueById=id=>D.leagues.find(l=>l.id===id);
  const clubShort=n=>String(n||'—').replace('Manchester ','Man. ').replace('Borussia ','B. ').replace('Paris Saint-Germain','PSG');
  function recentMatchRow(r){
    const extra=r.substitutions?.length?`<small class="match-sub-count">${r.substitutions.length} замен</small>`:'';
    return `<button type="button" class="recent-match recent-match-button" data-match-detail="${safe(r.id)}"><span>${safe(clubShort(r.home))}</span><b class="score-pill">${r.homeGoals} : ${r.awayGoals}</b><span>${safe(clubShort(r.away))}</span>${extra}</button>`;
  }
  function showMatchDetails(matchId){
    const m=world.results.find(r=>r.id===matchId);if(!m)return;
    const events=(m.events||[]).slice().sort((a,b)=>(a.minute||0)-(b.minute||0));
    const list=events.length?events.map(ev=>`<div class="match-event-row ${safe(ev.type||'event')}"><b>${Number.isFinite(ev.minute)?`${ev.minute}'`:'—'}</b><span>${safe(ev.text||ev.type||'Событие')}</span></div>`).join(''):'<div class="empty-state">Подробный журнал событий для этого матча не сохранён.</div>';
    const best=m.bestPlayer&&m.bestPlayer!=='—'?m.bestPlayer:'Не определён',subs=(m.substitutions||[]).length;
    const body=`<div class="match-report-score"><div><small>ХОЗЯЕВА</small><b>${safe(m.home)}</b></div><strong>${m.homeGoals} : ${m.awayGoals}</strong><div><small>ГОСТИ</small><b>${safe(m.away)}</b></div></div><div class="match-report-meta"><span>${safe(m.leagueName||m.tournamentName||'Матч')}</span><span>${safe(m.date||m.season||'')}</span><span>${safe(m.weather||'')}</span><span>Тренеры: ${safe(m.homeManager||'—')} / ${safe(m.awayManager||'—')}</span><span>Схемы: ${safe(m.homeFormation||'—')} / ${safe(m.awayFormation||'—')}</span><span>До ${Number(m.substitutionLimit||3)} замен · заявка ${Number(m.matchdayBenchSize||7)}</span></div><div class="player-stat-grid"><div class="player-stat"><b>${safe(best)}</b><small>ЛУЧШИЙ ИГРОК МАТЧА</small></div><div class="player-stat"><b>${subs}</b><small>ЗАМЕНЫ</small></div><div class="player-stat"><b>${events.filter(x=>x.type==='goal').length}</b><small>ГОЛЫ В ЖУРНАЛЕ</small></div><div class="player-stat"><b>${events.filter(x=>x.type==='yellow'||x.type==='red').length}</b><small>КАРТОЧКИ</small></div></div><div class="form-section-title">ХОД МАТЧА</div>${list}`;
    openModal('Отчёт матча',body,`<button class="btn btn-primary" id="matchReportClose">Закрыть</button>`);$('#matchReportClose').onclick=closeModal;
  }
  let autoSaveQueue=Promise.resolve();
  function save(){
    if(!world)return;
    let snapshot;
    try{snapshot=JSON.stringify(world);}catch(e){const state=$('#saveState');if(state)state.textContent='Ошибка подготовки сохранения';return;}
    const state=$('#saveState');if(state)state.textContent='Сохранение…';
    autoSaveQueue=autoSaveQueue.then(async()=>{
      const db=await openSlotDB();
      await new Promise((resolve,reject)=>{const tx=db.transaction('slots','readwrite');tx.objectStore('slots').put(snapshot,'autosave');tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error||new Error('Autosave failed'));});
      const node=$('#saveState');if(node)node.textContent='Автосохранение включено';
    }).catch(err=>{
      // Legacy fallback is only written when IndexedDB is unavailable; never read on boot.
      try{localStorage.setItem(STORE,snapshot);const node=$('#saveState');if(node)node.textContent='Резервное сохранение в браузере';}
      catch(_){const node=$('#saveState');if(node)node.textContent='Ошибка сохранения · экспортируй JSON';}
      console.warn('Autosave failed',err);
    });
  }
  async function restoreAutoSaveFromDB(){
    let snapshot=null;
    try{
      const db=await openSlotDB();
      snapshot=await new Promise((resolve,reject)=>{const req=db.transaction('slots','readonly').objectStore('slots').get('autosave');req.onsuccess=()=>resolve(req.result||null);req.onerror=()=>reject(req.error);});
    }catch(err){console.warn('IndexedDB autosave unavailable',err);}
    if(!snapshot){try{snapshot=localStorage.getItem(STORE)||null;}catch(_){} }
    if(typeof snapshot!=='string'||!snapshot)return false;
    try{const parsed=JSON.parse(snapshot);if(!Array.isArray(parsed.players)||!Array.isArray(parsed.clubs))return false;world=E.migrateWorld(parsed);return true;}
    catch(err){console.warn('Autosave is not readable',err);return false;}
  }
  function prepareWorldUI(){
    if(!world)return;
    world=E.migrateWorld(world);
    // Normalize legacy English nationality values in older saves as well as newly imported CSV rows.
    world.players.forEach(p=>{if(p&&p.nationality)p.nationality=localizedNationality(p.nationality);});
    fillLeagueSelects();
    const season=$('#seasonLabel');if(season)season.textContent=world.season;
    const playersCount=$('#navPlayersCount');if(playersCount)playersCount.textContent=world.players.length.toLocaleString('ru-RU');
    renderMenuWorldMeta();
  }
  async function continueSavedWorld(){
    const menu=$('#mainMenu');menu.classList.add('loading');
    const loaded=await restoreAutoSaveFromDB();
    menu.classList.remove('loading');
    if(!loaded){toast('Автосохранение не найдено. Начни новую игру или загрузи слот.');showMenuView('modes');return;}
    prepareWorldUI();world.activeMode=world.activeMode||'simulation';save();hideMainMenu();setPage('simulation');
  }
  function toast(msg){const old=$('.toast');if(old)old.remove();const t=document.createElement('div');t.className='toast';t.textContent=msg;document.body.appendChild(t);setTimeout(()=>t.remove(),2700);}
  function openModal(title,body,footer='',small=false){const root=$('#modalRoot');root.innerHTML=`<div class="modal-backdrop" id="modalBackdrop"><div class="modal ${small?'small':''}"><div class="modal-head"><div><div class="eyebrow">FUTSIM OBSIDIAN</div><h2>${title}</h2></div><button class="modal-close" id="modalClose">×</button></div><div class="modal-body">${body}</div>${footer?`<div class="modal-footer">${footer}</div>`:''}</div></div>`;$('#modalClose').onclick=closeModal;$('#modalBackdrop').addEventListener('click',e=>{if(e.target.id==='modalBackdrop')closeModal();});}
  function closeModal(){$('#modalRoot').innerHTML='';}
  function setPage(page){if(!world){showMenuView('modes');return;}if(page==='dashboard')page='simulation';currentPage=page;$$('.page').forEach(p=>p.classList.toggle('active',p.id===`page-${page}`));$$('.nav-item[data-page]').forEach(b=>b.classList.toggle('active',b.dataset.page===page));const titles={dashboard:'ОБЗОР МИРА',simulation:'ЦЕНТР СИМУЛЯЦИИ',players:'БАЗА ФУТБОЛИСТОВ',clubs:'КЛУБЫ И ЛИГИ',transfers:'ТРАНСФЕРНЫЙ РЫНОК',tables:'ТУРНИРНЫЙ ЦЕНТР',awards:'ТРОФЕИ И НАГРАДЫ',news:'МЕДИА И СОЦСЕТИ',watchlist:'SCOUTING NETWORK',settings:'НАСТРОЙКИ И ДАННЫЕ'};$('#crumbTitle').textContent=titles[page]||'FUTSIM';renderPage(page);window.scrollTo({top:0,behavior:'smooth'});}
  function renderPage(page){({dashboard:renderDashboard,simulation:renderSimulation,players:renderPlayers,clubs:renderClubs,transfers:renderTransfers,tables:renderTables,awards:renderAwards,news:renderNews,watchlist:renderWatchlist,settings:()=>{}})[page]?.();}
  function showMenuView(view='home'){
    const menu=$('#mainMenu');menu.classList.remove('hidden');
    $$('.menu-view').forEach(x=>x.classList.toggle('active',x.id===`menu${view[0].toUpperCase()}${view.slice(1)}`));
    if(view==='saves'){loadSlotMeta();renderMenuSaveSlots();}
    renderMenuWorldMeta();
  }
  function hideMainMenu(){$('#mainMenu').classList.add('hidden');}
  function renderMenuWorldMeta(){
    const node=$('#menuWorldMeta');if(!node)return;
    if(!world){node.textContent='Мир не загружен · данные и сохранения откроются только после твоего выбора';return;}
    const real=countRealPlayers();world.realPlayerCount=real;world.realPlayerTargetMet=real>=501;
    node.textContent=`${D.leagues.length} лиг · ${world.clubs.length.toLocaleString('ru-RU')} клубов · ${world.players.length.toLocaleString('ru-RU')} футболистов · реальных источников: ${real.toLocaleString('ru-RU')} / 501 · сезон ${world.season}`;
  }
  function openSlotDB(){
    if(!('indexedDB' in window))return Promise.reject(new Error('IndexedDB unavailable'));
    if(slotDbPromise)return slotDbPromise;
    slotDbPromise=new Promise((resolve,reject)=>{
      const request=indexedDB.open('FutSimObsidianSaveSlots',1);
      request.onupgradeneeded=()=>{if(!request.result.objectStoreNames.contains('slots'))request.result.createObjectStore('slots');};
      request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error||new Error('IndexedDB error'));
    });
    return slotDbPromise;
  }
  async function putSlot(index,record){
    try{const db=await openSlotDB();await new Promise((resolve,reject)=>{const tx=db.transaction('slots','readwrite');tx.objectStore('slots').put(record,String(index));tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);});}
    catch(err){localStorage.setItem(`futsim_obsidian_slot_${index}`,JSON.stringify(record));}
  }
  async function getSlot(index){
    try{const db=await openSlotDB();const record=await new Promise((resolve,reject)=>{const req=db.transaction('slots','readonly').objectStore('slots').get(String(index));req.onsuccess=()=>resolve(req.result||null);req.onerror=()=>reject(req.error);});if(record)return record;}
    catch(err){}
    try{return JSON.parse(localStorage.getItem(`futsim_obsidian_slot_${index}`)||'null');}catch(err){return null;}
  }
  async function removeSlot(index){
    try{const db=await openSlotDB();await new Promise((resolve,reject)=>{const tx=db.transaction('slots','readwrite');tx.objectStore('slots').delete(String(index));tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);});}catch(err){}
    localStorage.removeItem(`futsim_obsidian_slot_${index}`);delete slotMeta[index];localStorage.setItem(SLOT_META_KEY,JSON.stringify(slotMeta));
  }
  function renderMenuSaveSlots(){
    loadSlotMeta();
    const root=$('#menuSaveSlots');if(!root)return;
    root.innerHTML=Array.from({length:5},(_,i)=>{
      const id=String(i+1),m=slotMeta[id],filled=!!m;
      const date=filled&&m.savedAt?new Date(m.savedAt).toLocaleString('ru-RU',{dateStyle:'medium',timeStyle:'short'}):'Пустой слот';
      const title=filled?safe(m.name||`Сохранение ${id}`):`Слот ${id}`;
      const desc=filled?`Сезон ${safe(m.season||'—')} · ${Number(m.clubs||0).toLocaleString('ru-RU')} клубов · ${Number(m.players||0).toLocaleString('ru-RU')} игроков · ${date}`:'Пустой слот для отдельной копии мира.';
      const saveAction=world?`<button class="save-now" data-slot-save="${id}">${filled?'Перезаписать':'Сохранить сюда'}</button>`:'';
      return `<div class="menu-save-slot"><div><b>${title}</b><small>${desc}</small></div><div class="menu-save-actions">${saveAction}${filled?`<button data-slot-load="${id}">Загрузить</button><button class="delete-save" data-slot-delete="${id}">Удалить</button>`:''}</div></div>`;
    }).join('');
    if(!world){root.insertAdjacentHTML('beforeend','<p class="menu-autosave-note">Слоты не читаются при входе на сайт. Выбери «Загрузить» только у того сохранения, которое хочешь открыть.</p>');}
  }
  async function saveWorldToSlot(index){
    if(!world){toast('Сначала начни новую игру или загрузи сохранение.');return;}
    loadSlotMeta();
    const id=String(index),old=slotMeta[id],name=prompt('Название сохранения',old?.name||`Мой мир ${id}`);if(name===null)return;
    const clean=name.trim()||`Мой мир ${id}`;
    try{
      const record={name:clean,savedAt:Date.now(),season:world.season,players:world.players.length,clubs:world.clubs.length,world:JSON.parse(JSON.stringify(world))};
      await putSlot(id,record);slotMeta[id]={name:clean,savedAt:record.savedAt,season:record.season,players:record.players,clubs:record.clubs};localStorage.setItem(SLOT_META_KEY,JSON.stringify(slotMeta));renderMenuSaveSlots();toast(`Мир сохранён в слот ${id}`);
    }catch(err){toast('Не удалось сохранить слот. Освободи место в браузере или экспортируй мир в JSON.');}
  }
  async function loadWorldFromSlot(index){
    const record=await getSlot(index);if(!record?.world){toast('Сохранение не найдено');return;}
    if(!confirm(`Загрузить «${record.name||`Слот ${index}`}»? Текущий мир останется в автосохранении, но будет заменён в активной сессии.`))return;
    world=E.migrateWorld(record.world);prepareWorldUI();world.activeMode=world.activeMode||'simulation';save();hideMainMenu();setPage('simulation');toast(`Загружено: ${record.name||`Слот ${index}`}`);
  }
  async function enterGameMode(mode){
    const menu=$('#mainMenu');
    if(!world){
      menu.classList.add('loading');
      const meta=$('#menuWorldMeta');if(meta)meta.textContent='Создаю полный клубный состав и готовлю сезон 2018/19…';
      try{
        world=E.buildInitialWorld();
        prepareWorldUI();
        if(meta)meta.textContent='Подгружаю исторические составы Transfermarkt-derived для европейских лиг…';
        const imported=await loadTransfermarktSquads({silent:true});
        let realBefore=countRealPlayers();
        if(realBefore<501){if(meta)meta.textContent=`Исторические ростеры Transfermarkt: ${realBefore} · подключаю глобальную базу профилей и матчей 2018/19…`;await loadTransfermarktFullDatabase({silent:true});realBefore=countRealPlayers();}
        if(realBefore<501){if(meta)meta.textContent=`Transfermarkt загрузил ${realBefore} реальных записей · подключаю резервную базу FIFA 19…`;await loadFifa19Dataset({silent:true});}
        E.ensureWorldSquads(world);
        world.realPlayerCount=countRealPlayers();world.realPlayerTargetMet=world.realPlayerCount>=501;
        prepareWorldUI();
        if(!world.realPlayerTargetMet){const warning=`Подключённые источники дали ${world.realPlayerCount} реальных футболистов. Для 500+ записей нужен интернет-доступ к Transfermarkt/FIFA 19 CSV; игра не засчитывает генерации как реальные.`;if(meta)meta.textContent=warning;setTimeout(()=>toast(warning),800);}else if(meta)meta.textContent=`База готова: ${world.realPlayerCount.toLocaleString('ru-RU')} реальных футболистов из Transfermarkt/FIFA 19.`;
      }catch(err){console.error(err);if(!world)world=E.buildInitialWorld();prepareWorldUI();}
      finally{menu.classList.remove('loading');}
    }else prepareWorldUI();
    world.activeMode='simulation';save();hideMainMenu();setPage('simulation');
  }
  function statsCard(label,value,note,icon){return `<div class="stat-card"><span class="stat-icon">${icon}</span><div class="stat-label">${label}</div><div class="stat-value">${value}</div><div class="stat-note">${note}</div></div>`;}
  function getNewsDefaults(){
    if(world.news.length)return;
    E.addNews(world,'club','Добро пожаловать в сезон 2018/19','Трансферное окно закрыто, клубы готовятся к старту нового сезона. Составы можно дополнять и редактировать в любой момент.');
    E.addNews(world,'player','Молодые таланты ждут своего шанса','Академии по всей Европе продолжают готовить новое поколение футболистов. Следи за развитием перспективных игроков.');
    E.addNews(world,'social','Футбольная лента открыта','Здесь будут появляться игровые новости, реакции фанатов и публикации о событиях симуляционного мира.');
  }
  function renderDashboard(){
    getNewsDefaults();
    const watched=world.players.filter(p=>p.watching).length, clubs=world.clubs.length, count=world.players.length;
    const matches=world.results.length, active=world.players.filter(p=>p.stats.apps>0).length;
    $('#overviewStats').innerHTML=statsCard('ФУТБОЛИСТЫ',count.toLocaleString('ru-RU'),'Все континенты и академии','♟')+statsCard('КЛУБЫ',clubs,`${D.leagues.length} лиг и дивизионов`,'▦')+statsCard('СЫГРАННЫЕ МАТЧИ',matches.toLocaleString('ru-RU'),'Во всех симулированных турнирах','◉')+statsCard('ПОД НАБЛЮДЕНИЕМ',watched,'Избранные футболисты','☆');
    $('#dashboardNews').innerHTML=world.news.slice(0,4).map(n=>`<div class="compact-news"><div class="news-marker"></div><div><b>${safe(n.title)}</b><small>${safe(n.time)} · ${safe(n.category.toUpperCase())}</small></div></div>`).join('');
    $('#navPlayersCount').textContent=count.toLocaleString('ru-RU');$('#navWatchCount').textContent=watched;
  }
  function fillLeagueSelects(){
    const options=D.leagues.map(l=>`<option value="${l.id}">${safe(l.name)} · ${safe(l.country)}</option>`).join('');
    ['simLeague','playerLeagueFilter','clubLeagueFilter','tableLeagueSelect'].forEach(id=>{const el=$(`#${id}`);if(!el)return;const old=el.value;const prefix=id==='simLeague'?`<option value="world">🌐 Весь мир · ${D.leagues.length} лиг и дивизионов</option>`:(id==='playerLeagueFilter'||id==='clubLeagueFilter'?'<option value="all">Все лиги</option>':'');el.innerHTML=prefix+options;if([...el.options].some(o=>o.value===old))el.value=old;else if(id==='simLeague')el.value='world';});
  }
  function renderSimulation(){
    fillLeagueSelects();const leagueId=$('#simLeague').value||'world';const isWorld=leagueId==='world';const league=leagueById(leagueId);const clubs=isWorld?world.clubs:world.clubs.filter(c=>c.leagueId===leagueId);const round=world.rounds[leagueId];
    if(isWorld){
      const completed=D.leagues.filter(l=>world.rounds[l.id]?.played>=world.rounds[l.id]?.total).length;
      const totalRounds=D.leagues.reduce((n,l)=>n+(world.rounds[l.id]?.total||(()=>{const n=world.clubs.filter(c=>c.leagueId===l.id).length;return n%2===0?Math.max(0,(n-1)*2):Math.max(0,n*2);})()),0);
      const playedRounds=D.leagues.reduce((n,l)=>n+(world.rounds[l.id]?.played||0),0);
      $('#simLeagueInfo').innerHTML=`<div class="context-row"><span>Охват</span><b>Весь футбольный мир</b></div><div class="context-row"><span>Континенты</span><b>6 регионов</b></div><div class="context-row"><span>Лиги / дивизионы</span><b>${D.leagues.length}</b></div><div class="context-row"><span>Клубы</span><b>${clubs.length.toLocaleString('ru-RU')}</b></div><div class="context-row"><span>Сыграно туров</span><b>${playedRounds} / ${totalRounds}</b></div><div class="context-row"><span>Завершено лиг</span><b>${completed} / ${D.leagues.length}</b></div><div class="context-summary">Один шаг мирового календаря продвигает каждую лигу на один тур. Клубы разных континентов играют параллельно, после окончания всех чемпионатов формируются награды и трансферные предложения.</div>`;
      const results=world.results.filter(r=>(!r.season||r.season===world.season)).slice(0,5);$('#recentResults').innerHTML=results.length?results.map(recentMatchRow).join(''):'<div class="empty-state">Пока нет результатов. Запусти мировую симуляцию.</div>';
    }else{
      $('#simLeagueInfo').innerHTML=`<div class="context-row"><span>Страна</span><b>${safe(league?.country||'—')}</b></div><div class="context-row"><span>Регион</span><b>${safe(league?.region||'Европа')}</b></div><div class="context-row"><span>Участники</span><b>${clubs.length} клубов</b></div><div class="context-row"><span>Формат</span><b>Два круга · ${Math.max(0,clubs.length%2===0?(clubs.length-1)*2:clubs.length*2)} туров</b></div><div class="context-row"><span>Сыграно</span><b>${round?.played||0} / ${round?.total||Math.max(0,clubs.length%2===0?(clubs.length-1)*2:clubs.length*2)}</b></div><div class="context-summary">Результат учитывает силу состава, форму команды, мораль, усталость, тактический стиль, домашнее поле и погодные условия.</div>`;
      const results=world.results.filter(r=>r.leagueId===leagueId&&(!r.season||r.season===world.season)).slice(0,5);$('#recentResults').innerHTML=results.length?results.map(recentMatchRow).join(''):'<div class="empty-state">Пока нет результатов. Запусти первый тур.</div>';
    }
    updateNextSeasonButton();
  }
  function updateNextSeasonButton(){const b=$('#nextSeasonBtn');if(!b)return;const done=E.worldSeasonComplete(world);b.classList.toggle('hidden',!done);}
  function fillPlayerFilterOptions(){
    const select=$('#playerNationalityFilter');if(!select)return;const old=select.value;const nations=[...new Set(world.players.map(p=>p.nationality).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'ru'));
    select.innerHTML='<option value="all">Все страны</option>'+nations.map(n=>`<option value="${safe(n)}">${safe(n)}</option>`).join('');if(nations.includes(old))select.value=old;else select.value='all';
  }
  function renderPlayers(){
    fillLeagueSelects();fillPlayerFilterOptions();const realCount=world.players.filter(p=>['curated-2018','fifa19'].includes(p.source)||String(p.source||'').includes('transfermarkt')||!!p.transfermarktId).length;$('#playersHeadingCount').textContent=`${world.players.length.toLocaleString('ru-RU')} · реальных ${realCount.toLocaleString('ru-RU')}`;
    const search=($('#playerSearch')?.value||'').trim().toLowerCase(),league=$('#playerLeagueFilter')?.value||'all',position=$('#playerPositionFilter')?.value||'all',sort=$('#playerSort')?.value||'rating';
    const nation=$('#playerNationalityFilter')?.value||'all',ageMinRaw=$('#playerAgeMin')?.value,ageMaxRaw=$('#playerAgeMax')?.value,ageMin=Math.max(14,ageMinRaw===''?14:Number(ageMinRaw)||14),ageMax=Math.min(42,ageMaxRaw===''?42:Number(ageMaxRaw)||42),status=$('#playerStatusFilter')?.value||'all',source=$('#playerSourceFilter')?.value||'all',ratingMin=Number($('#playerRatingMin')?.value)||0,foot=$('#playerFootFilter')?.value||'all';
    let list=world.players.filter(p=>{
      const generated=String(p.source||'').startsWith('generated'),real=!generated&&(p.source==='curated-2018'||String(p.source||'').includes('transfermarkt')||!!p.transfermarktId||!!p.historicalStats);
      return (!search||`${p.name} ${p.clubName} ${p.nationality}`.toLowerCase().includes(search))&&(league==='all'||p.leagueId===league)&&(position==='all'||p.position===position)&&(nation==='all'||p.nationality===nation)&&p.age>=Math.min(ageMin,ageMax)&&p.age<=Math.max(ageMin,ageMax)&&(status==='all'||(status==='youth'&&!p.isRetired&&p.age<21)||(status==='senior'&&!p.isRetired&&p.age>=21)||(status==='retired'&&p.isRetired))&&(source==='all'||(source==='generated'&&generated)||(source==='real'&&real)||(source==='custom'&&p.source==='custom'))&&p.rating>=ratingMin&&(foot==='all'||p.foot===foot);
    });
    const sorters={rating:(a,b)=>b.rating-a.rating,value:(a,b)=>b.value-a.value,age:(a,b)=>a.age-b.age,name:(a,b)=>a.name.localeCompare(b.name),potential:(a,b)=>b.potential-a.potential};list.sort(sorters[sort]||sorters.rating);playerFilterCache=list;
    const pages=Math.max(1,Math.ceil(list.length/playersPageSize));playerPage=Math.max(0,Math.min(playerPage,pages-1));const current=list.slice(playerPage*playersPageSize,(playerPage+1)*playersPageSize);
    $('#playersTableBody').innerHTML=current.map(p=>{const mark=p.isRetired?'<small class="source-flag retired-flag">RET</small>':p.source?.startsWith('generated')?'<small class="source-flag">GEN</small>':(p.transfermarktId||p.source?.startsWith('transfermarkt'))?'<small class="source-flag tm-flag">TM</small>':p.source==='fifa19'?'<small class="source-flag fifa-flag">FIFA19</small>':p.source==='curated-2018'?'<small class="source-flag">BASE</small>':'';return `<tr><td><div class="player-cell"><div class="player-avatar">${p.avatar?`<img src="${p.avatar}" alt="">`:safe(E.initials(p.name))}</div><div><b>${safe(p.name)} ${mark}</b><small>${safe(p.nationality)} · ${p.isRetired?'Завершил карьеру':safe(p.squadRole|| (p.isYouth?'Молодёжь':'Резерв'))}</small></div></div></td><td>${safe(p.clubName||'Без клуба')}</td><td>${p.age}</td><td>${safe(p.position)}</td><td><span class="rating-pill">${p.rating}</span></td><td class="money">${money(p.value||0)}</td><td>${p.stats.apps}</td><td>${p.stats.goals} · ${p.stats.assists}</td><td><div class="inline-actions"><button class="mini-action ${p.watching?'following':''}" data-follow="${p.id}" title="Наблюдать">☆</button><button class="mini-action" data-profile="${p.id}" title="Профиль">↗</button></div></td></tr>`;}).join('')||'<tr><td colspan="9" class="no-results">Ничего не найдено.</td></tr>';
    $('#playerListSummary').textContent=`ФУТБОЛИСТЫ · ${list.length.toLocaleString('ru-RU')}`;$('#playerFilterCount').textContent=`Найдено ${list.length.toLocaleString('ru-RU')} игроков`;
    $('#playerPaginationLabel').textContent=`Показано ${list.length?playerPage*playersPageSize+1:0}–${Math.min((playerPage+1)*playersPageSize,list.length)} из ${list.length}`;$('#playersPrev').disabled=playerPage===0;$('#playersNext').disabled=playerPage>=pages-1;$('#navPlayersCount').textContent=world.players.length.toLocaleString('ru-RU');
  }
  function clubBadge(name){return safe(String(name).split(/\s+/).map(x=>x[0]||'').join('').slice(0,3).toUpperCase());}
  function renderClubs(){
    fillLeagueSelects();const search=($('#clubSearch')?.value||'').toLowerCase(),filter=$('#clubLeagueFilter')?.value||'all',sort=$('#clubSort')?.value||'power';let clubs=world.clubs.filter(c=>(filter==='all'||c.leagueId===filter)&&(!search||`${c.name} ${c.league} ${c.country}`.toLowerCase().includes(search)));clubs.sort(sort==='name'?(a,b)=>a.name.localeCompare(b.name):(a,b)=>b.power-a.power);
    $('#clubGrid').innerHTML=clubs.slice(0,clubVisibleCount).map(c=>`<div class="club-card" data-club="${c.id}"><div class="club-card-top"><div class="club-badge">${clubBadge(c.name)}</div><button type="button" class="club-follow-star" data-follow-club="${c.id}" title="Следить за клубом">${c.watching?'★':'☆'}</button><div class="club-league-tag">${safe(c.league.toUpperCase())}</div></div><h3>${safe(c.name)}</h3><div class="club-country">${safe(c.country)} · ${safe(c.formation)}</div><div class="club-card-foot"><span>${safe(c.coach)}</span><b>${c.power} OVR</b></div></div>`).join('');
    $('#clubGridMore').innerHTML=clubs.length>clubVisibleCount?`<div class="club-grid-more-note">Показано ${Math.min(clubVisibleCount,clubs.length)} из ${clubs.length.toLocaleString('ru-RU')} клубов</div><button id="clubShowMore" class="btn btn-ghost">Показать ещё 80 клубов ↓</button>`:`<div class="club-grid-more-note">Показано клубов: ${clubs.length.toLocaleString('ru-RU')}</div>`;
    if($('#clubShowMore'))$('#clubShowMore').onclick=()=>{clubVisibleCount+=80;renderClubs();};
    $('#internationalTournaments').innerHTML=D.international.concat(D.cups).map((t,i)=>`<button class="tournament-item" data-tournament="${i}"><span>${t[1]==='Сборные'?'♜':'◈'}</span><b>${safe(t[0])}</b><small>${safe(t[2])} · ${safe(t[3])} · Нажми, чтобы симулировать</small></button>`).join('');
    const coeff=E.coefficientTable(world);$('#coefficientTable').innerHTML=coeff.map((x,i)=>`<tr><td>${i+1}</td><td class="team-name-cell">${safe(x.country)}</td><td>${safe(x.region)}</td><td><b>${x.coefficient.toFixed(3)}</b></td><td>${world.clubs.filter(c=>c.country===x.country).length}</td></tr>`).join('');
  }
  function renderTransfers(){
    const s=($('#transferSearch')?.value||'').toLowerCase(),cat=$('#transferCategory')?.value||'all',status=$('#transferStatus')?.value||'all';let list=world.transfers.filter(t=>(status==='all'||(status==='offer'&&t.status==='offer')||(status==='completed'&&['completed','closed'].includes(t.status)))&&(cat!=='offers'||t.status==='offer')&&(!s||`${t.playerName} ${t.fromClub} ${t.toClub}`.toLowerCase().includes(s)));
    if(cat==='rating')list.sort((a,b)=>b.rating-a.rating);else if(cat==='value')list.sort((a,b)=>b.fee-a.fee);else list.sort((a,b)=>b.id.localeCompare(a.id));transferFilterCache=list;
    const offers=world.transfers.filter(t=>t.status==='offer').length,done=world.transfers.filter(t=>t.status==='completed').length;
    $('#transferStats').innerHTML=statsCard('ВСЕ ПРЕДЛОЖЕНИЯ',offers+done,'Включая завершённые сделки','⇄')+statsCard('ЗАВЕРШЕНО',done,'Принятые контракты','✓')+statsCard('ОТКРЫТО',offers,'Ждут решения','◷')+statsCard('СЛЕДУЮЩЕЕ ОКНО','ЛЕТО','После завершения сезона','▣');
    $('#transferSummary').textContent=`ТРАНСФЕРЫ И ПРЕДЛОЖЕНИЯ · ${list.length}`;
    $('#transferList').innerHTML=list.slice(0,150).map(t=>`<div class="transfer-item"><div class="transfer-player-avatar">${safe(E.initials(t.playerName))}</div><div class="transfer-player"><button class="transfer-player-link" data-transfer-options="${t.id}">${safe(t.playerName)}</button><small>OVR ${t.rating||'—'} · ${t.age||'—'} лет</small></div><div class="transfer-club"><b>${safe(t.fromClub||'Без клуба')}</b><small>Текущий клуб / отправитель</small></div><div class="transfer-club"><b>${safe(t.toClub)}</b><small>${safe(t.reason||'Предложение клуба')}</small></div><div class="transfer-arrow">→</div><div class="transfer-fee"><b>${money(t.fee)}</b><small>Сумма предложения · ${t.years||2} лет</small><small>Рын. стоимость: ${money(t.marketValue||0)}</small></div>${t.status==='offer'?`<button class="btn btn-primary" data-accept="${t.id}">Принять</button>`:`<span class="status-tag">${t.status==='closed'?'Закрыто':'Завершён'}</span>`}</div>`).join('')||'<div class="empty-state"><strong>Пока нет сделок</strong><p>После симуляции сезона игроки начнут получать предложения. Можно также сгенерировать тестовый рынок вручную.</p></div>';
  }
  function renderTables(){
    fillLeagueSelects();const id=$('#tableLeagueSelect').value||'epl',view=$('#tableViewSelect').value||'standings',league=leagueById(id);$('#tableSubtitle').textContent=`${league?.name||''} · ${world.season}`;
    if(view==='tournaments'){const comps=(world.competitions||[]).filter(c=>!c.season||c.season===world.season);$('#tableTitle').textContent='Календарь турниров';$('#tableHead').innerHTML='<tr><th>ТУРНИР</th><th>ТИП</th><th>ЭТАП</th><th>УЧАСТНИКИ</th><th>СЛЕД. ЭТАП</th><th>СТАТУС</th></tr>';$('#tableBody').innerHTML=comps.map(c=>`<tr><td class="team-name-cell">${safe(c.name)}</td><td>${safe(c.kind||'Клубный')}</td><td>${safe(c.stage||'Групповой этап')}</td><td>${(c.teamIds||[]).length}</td><td>${c.nextWeek?`Неделя ${c.nextWeek}`:'—'}</td><td>${safe(c.status||'Запланирован')}</td></tr>`).join('')||'<tr><td colspan="6" class="no-results">Турниры появятся после инициализации мирового календаря.</td></tr>';
    }else if(view==='standings'){
      $('#tableTitle').textContent='Турнирная таблица';$('#tableHead').innerHTML='<tr><th>#</th><th>КОМАНДА</th><th>И</th><th>В</th><th>Н</th><th>П</th><th>ЗМ</th><th>ПМ</th><th>РМ</th><th>ОЧКИ</th></tr>';
      const isUpper=E.PROMOTION_PAIRS.some(x=>x[0]===id),isLower=E.PROMOTION_PAIRS.some(x=>x[1]===id);const tableRows=E.standings(world,id);
      $('#tableBody').innerHTML=tableRows.map((c,i)=>{const tags=[];if(isLower&&i<3)tags.push('<small class="movement-tag up">↑ Повышение</small>');if(isUpper&&i>=Math.max(0,tableRows.length-3))tags.push('<small class="movement-tag down">↓ Вылет</small>');return `<tr><td class="rank-num">${i+1}</td><td class="team-name-cell">${safe(c.name)} ${tags.join(' ')}</td><td>${c.played}</td><td>${c.wins}</td><td>${c.draws}</td><td>${c.losses}</td><td>${c.gf}</td><td>${c.ga}</td><td class="${c.gf-c.ga>=0?'positive':'negative'}">${c.gf-c.ga>0?'+':''}${c.gf-c.ga}</td><td><b>${c.points}</b></td></tr>`;}).join('');
    }else{
      const metric={scorers:'scorers',assists:'assists',ratings:'ratings',keepers:'keepers'}[view],list=E.playerLeaders(world,id,metric);
      const head= view==='scorers'?['#','ИГРОК','КЛУБ','МАТЧИ','ГОЛЫ','АССИСТЫ']:view==='assists'?['#','ИГРОК','КЛУБ','МАТЧИ','АССИСТЫ','ГОЛЫ']:view==='ratings'?['#','ИГРОК','КЛУБ','МАТЧИ','СР. ОЦЕНКА','РЕЙТИНГ']:['#','ВРАТАРЬ / ЗАЩИТНИК','КЛУБ','МАТЧИ','СУХИЕ МАТЧИ','СР. ОЦЕНКА'];
      $('#tableTitle').textContent=({scorers:'Бомбардиры',assists:'Ассистенты',ratings:'Средние оценки игроков',keepers:'Сухие матчи'})[view];$('#tableHead').innerHTML=`<tr>${head.map(h=>`<th>${h}</th>`).join('')}</tr>`;
      $('#tableBody').innerHTML=list.map((p,i)=>`<tr><td>${i+1}</td><td class="team-name-cell">${safe(p.name)}</td><td>${safe(p.clubName)}</td><td>${p.stats.apps}</td><td>${view==='scorers'?p.stats.goals:view==='assists'?p.stats.assists:view==='ratings'?(p.stats.avgRating||0).toFixed(2):p.stats.cleanSheets}</td><td>${view==='ratings'?p.rating:view==='keepers'?(p.stats.avgRating||0).toFixed(2):view==='scorers'?p.stats.assists:p.stats.goals}</td></tr>`).join('')||'<tr><td colspan="6" class="no-results">Статистика появится после симуляции матчей.</td></tr>';
    }
    const results=world.results.filter(r=>r.leagueId===id&&(!r.season||r.season===world.season)).slice(0,12);$('#matchResultsList').innerHTML=results.map(recentMatchRow).join('')||'<div class="empty-state">Пока нет сыгранных матчей.</div>';
  }
  function renderAwards(){
    const seasons=[...new Set(world.awards.map(a=>a.season||world.season))].sort().reverse(),types=[...new Set(world.awards.map(a=>a.type).filter(Boolean))].sort(),comps=[...new Set(world.awards.map(a=>a.leagueId?leagueById(a.leagueId)?.name:'Международные / мировые').filter(Boolean))].sort();
    [['awardSeasonFilter',seasons,'Все сезоны'],['awardTypeFilter',types,'Все награды'],['awardCompetitionFilter',comps,'Все соревнования']].forEach(([id,items,label])=>{const el=$(`#${id}`);if(el){const old=el.value;el.innerHTML=`<option value="all">${label}</option>`+items.map(x=>`<option value="${safe(x)}">${safe(x)}</option>`).join('');if(items.includes(old))el.value=old;}});
    const sf=$('#awardSeasonFilter')?.value||'all',tf=$('#awardTypeFilter')?.value||'all',cf=$('#awardCompetitionFilter')?.value||'all';
    const current=world.awards.filter(a=>(sf==='all'||String(a.season||world.season)===sf)&&(tf==='all'||a.type===tf)&&(cf==='all'||(a.leagueId?leagueById(a.leagueId)?.name:'Международные / мировые')===cf)).slice(0,100),icons={'Чемпион лиги':'♜','Лучший бомбардир':'⚽','Лучший ассистент':'✦','Игрок сезона':'★','Команда сезона':'♛','Континентальный чемпион':'🏆','Лучший игрок турнира':'✧','Победитель турнира':'🏆','Игрок матча':'★'};
    $('#awardsSeasonText').textContent=current.length?`Вручено ${current.length} наград. Архив включает результаты сезона ${current[0]?.season||world.season}; предыдущие сезоны сохраняются отдельно.`:'Награды появятся после завершения первого чемпионата. В мировом режиме дополнительно разыгрываются континентальные кубки.';
    $('#awardGrid').innerHTML=current.length?current.map((a,i)=>`<div class="award-card award-premium ${i<3?'award-featured':''}"><div class="award-card-top"><span class="award-medal">${icons[a.type]||'✧'}</span><small>${safe(a.season||world.season)} · ${safe(a.leagueId?leagueById(a.leagueId)?.name||'ЛИГА':'WORLD AWARD')}</small></div><div class="award-type">${safe(a.type)}</div><b>${safe(a.winner)}</b><p>${safe(a.detail||'Официальная награда сезона')}</p></div>`).join(''):'<div class="award-card award-premium"><div class="award-medal">🏆</div><small>SEASON HONOURS</small><b>Награды ещё не вручены</b><p>Симулируй полный сезон, чтобы определить чемпионов, лучших футболистов и символическую команду сезона.</p></div>';
    const trophyRows=world.trophies.slice(0,30);$('#trophyHistory').innerHTML=trophyRows.map(t=>`<div class="trophy-chip trophy-chip-premium"><span>🏆</span><div><b>${safe(t.name)}</b><small>${safe(t.winner)} · ${safe(t.season)}</small></div></div>`).join('')||'<div class="empty-state">Трофеи появятся после завершения лиг и международных турниров.</div>';
    const nationalHistory=world.nationalTournamentHistory||[];if(nationalHistory.length)$('#trophyHistory').insertAdjacentHTML('beforeend',`<div class="retired-hof"><h4>Международные турниры сборных</h4>${nationalHistory.slice(0,4).flatMap(x=>x.outcomes||[]).map(x=>`<div class="detail-row"><span>${safe(x.name)}</span><b>${safe(x.winner)}</b></div>`).join('')}</div>`);
    const retired=(world.retiredPlayers||[]).slice(0,10);if(retired.length)$('#trophyHistory').insertAdjacentHTML('beforeend',`<div class="retired-hof"><h4>Зал славы · завершившие карьеру</h4>${retired.map(p=>`<div class="detail-row"><span>${safe(p.name)} · ${safe(p.formerClub||'—')}</span><b>${p.age} лет · ${p.careerGoals??p.goals} голов за карьеру</b></div>`).join('')}</div>`);
  }
  function renderNews(){
    getNewsDefaults();const filter=$('#newsFilter')?.value||'all';const list=world.news.filter(n=>filter==='all'||n.category===filter);$('#newsFeed').innerHTML=list.map(n=>`<div class="news-item"><div class="news-kind">${n.category==='transfer'?'⇄':n.category==='player'?'♟':n.category==='national'?'♜':n.category==='social'?'◎':'▦'}</div><div><div class="news-meta">${safe(n.time)} · ${safe(n.category.toUpperCase())} · OBSIDIAN NETWORK</div><h4>${safe(n.title)}</h4><p>${safe(n.text)}</p><div class="news-reaction"><span>♡ ${n.likes||0}</span><span>◌ ${n.comments||0} комментариев</span><span>↗ Поделиться</span></div></div></div>`).join('')||'<div class="empty-state">Нет публикаций в этой категории.</div>';
    const topics=['#Season2018_19','#DeadlineDay','#NextGeneration','#ChampionsLeague','#TransferWatch'];$('#trendingTopics').innerHTML=topics.map((x,i)=>`<div class="trend-row"><b>${x}</b><small>${(220-i*31).toLocaleString('ru-RU')} обсуждений · в игровом мире</small></div>`).join('');renderFollowedMini();
  }
  function renderFollowedMini(){const list=world.players.filter(p=>p.watching).slice(0,6);$('#followedMini').innerHTML=list.length?list.map(p=>`<div class="followed-mini"><div class="player-avatar">${safe(E.initials(p.name))}</div><div><b>${safe(p.name)}</b><small>${safe(p.clubName)} · OVR ${p.rating}</small></div></div>`).join(''):'<div class="empty-state">Добавь игрока в список наблюдения.</div>';}
  function showPlayerTransferHistory(playerId){
    const p=byId(playerId);if(!p)return;
    const history=[...(p.historicalTransfers||[]).map(t=>({...t,_origin:'Transfermarkt'})),...(p.transferHistory||[]).map(t=>({...t,_origin:'Симуляция'}))].sort((a,b)=>String(b.date||b.season||'').localeCompare(String(a.date||a.season||'')));
    const rows=history.map(t=>{const fee=t.feeEur===0?'Свободный переход':t.feeEur!=null?money(Number(t.feeEur)/1000000):t.fee!=null?money(t.fee):'Сумма неизвестна';return `<div class="detail-row"><span>${safe(t.date||t.season||'Дата неизвестна')} · ${safe(t.from||'—')} → ${safe(t.to||'—')}<small class="transfer-history-source">${safe(t._origin||t.source||'Источник')}</small></span><b>${fee}</b></div>`;}).join('');
    openModal(`История трансферов · ${safe(p.name)}`,`<div class="player-modal-top"><div class="player-modal-avatar">${safe(E.initials(p.name))}</div><div><h2>${safe(p.name)}</h2><p>${safe(p.clubName||'Без клуба')} · ${p.age} лет · ${safe(p.nationality)}</p></div><span class="rating-pill">${p.rating}</span></div><div class="detail-box">${rows||'<div class="empty-state">В доступных источниках пока нет истории переходов этого футболиста.</div>'}</div>`,`<button class="btn btn-primary" id="historyProfileBtn">Профиль игрока</button><button class="btn btn-ghost" id="historyCloseBtn">Закрыть</button>`);
    $('#historyCloseBtn').onclick=closeModal;$('#historyProfileBtn').onclick=()=>{closeModal();showPlayerProfile(p.id);};
  }
  function renderWatchlist(){const list=world.players.filter(p=>p.watching),clubs=world.clubs.filter(c=>c.watching);$('#watchlistContent').innerHTML=(list.length||clubs.length)?`<div class="watch-cards">${list.map(p=>`<div class="watch-card"><div class="watch-card-top"><div class="player-avatar">${p.avatar?`<img src="${p.avatar}" alt="">`:safe(E.initials(p.name))}</div><span class="rating-pill">${p.rating}</span></div><h3>${safe(p.name)}</h3><small>${safe(p.clubName)} · ${p.age} лет · ${p.position}</small><div class="watch-metrics"><div><b>${p.stats.goals}</b><span>ГОЛЫ</span></div><div><b>${p.stats.assists}</b><span>АССИСТЫ</span></div><div><b>${(p.stats.avgRating||0).toFixed(1)}</b><span>СР. ОЦЕНКА</span></div></div><div class="profile-actions"><button class="mini-action" data-profile="${p.id}">Профиль ↗</button><button class="mini-action" data-player-history="${p.id}">Трансферы ↗</button><button class="mini-action" data-follow="${p.id}">Убрать ☆</button></div></div>`).join('')}</div>`:'<div class="panel empty-state"><strong>Список наблюдения пуст</strong><p>Нажимай на звёздочку в базе игроков, чтобы следить за выбранными футболистами.</p><button class="btn btn-primary" data-go="players">Открыть базу игроков</button></div>' ; if(clubs.length)$('#watchlistContent').insertAdjacentHTML('beforeend',`<div class="panel followed-clubs"><div class="panel-head"><h3>Клубы под наблюдением · ${clubs.length}</h3></div><div class="watch-cards">${clubs.map(c=>`<div class="watch-card"><div class="club-badge">${clubBadge(c.name)}</div><h3>${safe(c.name)}</h3><small>${safe(c.league)} · ${safe(c.country)}</small><div class="profile-actions"><button class="mini-action" data-club="${c.id}">Профиль ↗</button><button class="mini-action" data-follow-club="${c.id}">Убрать ☆</button></div></div>`).join('')}</div></div>`);}
  function simulateTournament(index){
    const catalogue=D.international.concat(D.cups),item=catalogue[index];if(!item)return;
    const [name,kind,region,format]=item;let teams=[];
    const external={
      'Южная Америка':[['River Plate',89],['Boca Juniors',88],['Palmeiras',89],['Flamengo',86],['Gremio',85],['Atletico Mineiro',84],['Independiente',82],['Racing Club',83]],
      'Северная Америка':[['Monterrey',82],['Tigres UANL',83],['Club America',82],['Guadalajara',78],['Toronto FC',77],['New York Red Bulls',78],['Atlanta United',79],['Cruz Azul',80]],
      'Африка':[['Esperance Tunis',79],['Al Ahly',83],['Wydad Casablanca',80],['Mamelodi Sundowns',79],['TP Mazembe',78],['Raja Casablanca',78],['Zamalek',80],['CS Constantine',75]],
      'Азия':[['Kashima Antlers',81],['Al Hilal',84],['Urawa Red Diamonds',80],['Persepolis',80],['Al Sadd',82],['Jeonbuk Hyundai',81],['Shanghai SIPG',81],['Suwon Samsung Bluewings',78]],
      'Океания':[['Auckland City',73],['Team Wellington',69],['Hienghene Sport',67],['Tefana',64],['AS Magenta',65],['Tupapa Maraerenga',61],['Lautoka FC',63],['Ba FC',62]]
    };
    if(kind==='Сборные'){
      let allowed=null;
      if(region==='Европа')allowed=['Англия','Испания','Франция','Германия','Италия','Португалия','Нидерланды','Бельгия','Россия','Украина','Сербия','Хорватия','Швеция','Уэльс','Шотландия','Ирландия','Дания','Норвегия','Турция','Греция','Швейцария','Австрия','Польша','Чехия','Словакия','Словения','Босния и Герцеговина','Болгария','Румыния','Исландия'];
      else if(region==='Африка')allowed=['Сенегал','Нигерия','Марокко','Кот-д Ивуар','Египет','Камерун','Гана','Алжир','Тунис','Мали','ДР Конго','ЮАР','Буркина-Фасо','Кения','Замбия','Габон'];
      else if(region==='Южная Америка')allowed=['Аргентина','Бразилия','Уругвай','Колумбия','Чили','Перу','Эквадор','Парагвай'];
      else if(region==='Азия')allowed=['Япония','Южная Корея','Иран','Австралия','Саудовская Аравия','Китай','Катар','Ирак','ОАЭ','Таиланд','Вьетнам'];
      else if(region==='Северная Америка')allowed=['США','Мексика','Канада','Коста-Рика','Панама','Гондурас','Ямайка','Гаити','Тринидад и Тобаго'];
      const grouped=new Map();world.players.forEach(p=>{const n=p.nationality;if(allowed&&!allowed.includes(n))return;if(!grouped.has(n))grouped.set(n,[]);grouped.get(n).push(p);});
      teams=[...grouped.entries()].map(([nation,members])=>({name:nation,power:members.slice().sort((a,b)=>b.rating-a.rating).slice(0,18).reduce((s,p)=>s+p.rating,0)/Math.min(18,members.length),members:members.slice().sort((a,b)=>b.rating-a.rating)})).filter(t=>t.members.length>=4).sort((a,b)=>b.power-a.power).slice(0,16);
    }else if(name==='UEFA Champions League'||name==='UEFA Europa League'||name==='UEFA Super Cup'){
      const pool=world.clubs.filter(c=>!['championship','seg2','bund2','serieb','ligue2','eerste'].includes(c.leagueId)).slice().sort((a,b)=>b.power-a.power);
      if(name==='UEFA Champions League')teams=pool.slice(0,16).map(c=>({name:c.name,power:c.power,clubId:c.id,members:world.players.filter(p=>p.clubId===c.id).sort((a,b)=>b.rating-a.rating)}));
      else if(name==='UEFA Europa League')teams=pool.slice(16,32).map(c=>({name:c.name,power:c.power,clubId:c.id,members:world.players.filter(p=>p.clubId===c.id).sort((a,b)=>b.rating-a.rating)}));
      else teams=pool.slice(0,2).map(c=>({name:c.name,power:c.power,clubId:c.id,members:world.players.filter(p=>p.clubId===c.id).sort((a,b)=>b.rating-a.rating)}));
    }else if(name==='FIFA Club World Cup'){
      const europe=world.clubs.filter(c=>!['championship','seg2','bund2','serieb','ligue2','eerste'].includes(c.leagueId)).sort((a,b)=>b.power-a.power).slice(0,3).map(c=>({name:c.name,power:c.power,clubId:c.id,members:world.players.filter(p=>p.clubId===c.id)}));
      teams=europe.concat(['Южная Америка','Северная Америка','Африка','Азия','Океания'].flatMap(r=>(external[r]||[]).slice(0,3).map(([n,p])=>({name:n,power:p,members:[]}))));
    }else if(['FA Cup','EFL Cup','Copa del Rey','DFB-Pokal','Coppa Italia','Coupe de France','KNVB Cup','Taça de Portugal','Russian Cup'].includes(name)){
      const country=item[1],eligible=world.clubs.filter(c=>c.country===country||(country==='Англия'&&c.leagueId==='championship')).sort((a,b)=>b.power-a.power).slice(0,16);
      teams=eligible.map(c=>({name:c.name,power:c.power,clubId:c.id,members:world.players.filter(p=>p.clubId===c.id).sort((a,b)=>b.rating-a.rating)}));
    }else{
      const arr=external[region]||[];teams=arr.map(([n,p])=>({name:n,power:p,members:[]}));
    }
    if(teams.length<8&&name!=='UEFA Super Cup'){const fallback=world.clubs.filter(c=>c.leagueId!=='championship').sort((a,b)=>b.power-a.power).slice(0,16).map(c=>({name:c.name,power:c.power,clubId:c.id,members:world.players.filter(p=>p.clubId===c.id)}));teams=teams.concat(fallback.filter(x=>!teams.some(t=>t.name===x.name)));}
    teams=teams.slice(0,16);if(teams.length<2){toast('Недостаточно участников для этого турнира');return;}
    const tournamentParticipants=teams.slice();
    const bracket=[],randomGoals=power=>E.clamp(Math.round(1+power/42+Math.random()*2-1.4),0,5);let round=1;
    while(teams.length>1){const next=[];const stage=teams.length===16?'1/8 финала':teams.length===8?'1/4 финала':teams.length===4?'1/2 финала':'Финал';const pairs=[];for(let i=0;i<teams.length;i+=2){const a=teams[i],b=teams[i+1];if(!b){next.push(a);continue;}let ag=randomGoals(a.power),bg=randomGoals(b.power);let winner;if(ag===bg){winner=Math.random()<(a.power/(a.power+b.power))?a:b;}else winner=ag>bg?a:b;const bestPool=(winner.members||[]).length?winner.members:(a.members||[]).concat(b.members||[]);const best=bestPool.length?E.pick(bestPool).name:'Игрок матча';const row={id:E.uid('cupm'),season:world.season,leagueId:`tournament_${D.slug(name)}`,leagueName:name,tournamentName:name,stage,home:a.name,away:b.name,homeGoals:ag,awayGoals:bg,bestPlayer:best,penalties:ag===bg?`${ag+2}:${bg+1}`:null};world.results.unshift(row);pairs.push(row);next.push(winner);}bracket.push({stage,matches:pairs});teams=next;round++;}
    const winner=teams[0],allMembers=tournamentParticipants.flatMap(t=>t.members||[]),bestPlayer=allMembers.sort((a,b)=>b.rating-a.rating)[0];
    world.trophies.unshift({id:E.uid('trophy'),name,winner:winner.name,season:world.season,type:'international'});
    world.awards.unshift({id:E.uid('award'),type:'Победитель турнира',winner:winner.name,detail:name,season:world.season});if(bestPlayer)world.awards.unshift({id:E.uid('award'),type:'Лучший игрок турнира',winner:bestPlayer.name,detail:`${name} · OVR ${bestPlayer.rating}`,season:world.season});
    E.addNews(world,'national',`${winner.name} выигрывает ${name}`,`В финальной части турнира ${name} команда ${winner.name} завоевала трофей сезона ${world.season}. Лучший игрок по OVR участников: ${bestPlayer?.name||'не определён'}.`);
    save();renderAwards();renderNews();renderDashboard();
    const body=`<div class="trophy-hero"><div class="trophy-big">♜</div><div><div class="eyebrow">TOURNAMENT CHAMPION · ${safe(world.season)}</div><h2>${safe(winner.name)}</h2><p>Победитель турнира ${safe(name)}. ${bestPlayer?`Лучший игрок по OVR участников — ${safe(bestPlayer.name)}.`:''}</p></div></div><div class="form-section-title">ТУРНИРНАЯ СЕТКА</div>${bracket.map(r=>`<div class="form-section-title">${safe(r.stage)}</div>${r.matches.map(m=>`<div class="recent-match"><span>${safe(m.home)}</span><b class="score-pill">${m.homeGoals} : ${m.awayGoals}${m.penalties?` · пен. ${m.penalties}`:''}</b><span>${safe(m.away)}</span></div>`).join('')}`).join('')}<p class="sim-warning">Сетка и результаты созданы игровым симулятором. Для турниров без импортированных составов используются расчётные силы команд.</p>`;
    openModal('Итоги турнира',body,`<button class="btn btn-primary" id="tournamentClose">Готово</button>`);$('#tournamentClose').onclick=closeModal;toast(`${winner.name} — победитель ${name}`);
  }

  // Navigation and quick controls
  $('#mainNav').addEventListener('click',e=>{const b=e.target.closest('[data-page]');if(b)setPage(b.dataset.page);});
  document.body.addEventListener('click',e=>{
    const slotSave=e.target.closest('[data-slot-save]');if(slotSave){saveWorldToSlot(slotSave.dataset.slotSave);return;}
    const slotLoad=e.target.closest('[data-slot-load]');if(slotLoad){loadWorldFromSlot(slotLoad.dataset.slotLoad);return;}
    const slotDelete=e.target.closest('[data-slot-delete]');if(slotDelete){const id=slotDelete.dataset.slotDelete;if(confirm(`Удалить сохранение в слоте ${id}?`)){removeSlot(id).then(()=>{renderMenuSaveSlots();toast('Слот удалён');});}return;}
    const go=e.target.closest('[data-go]');if(go){hideMainMenu();setPage(go.dataset.go);return;}
    const folClub=e.target.closest('[data-follow-club]');if(folClub){e.stopPropagation();const c=clubById(folClub.dataset.followClub);if(c){c.watching=!c.watching;save();renderPage(currentPage);toast(c.watching?'Клуб добавлен в наблюдение':'Клуб убран из наблюдения');}return;}
    const fol=e.target.closest('[data-follow]');if(fol){const p=byId(fol.dataset.follow);if(p){p.watching=!p.watching;save();renderPage(currentPage);toast(p.watching?'Игрок добавлен в наблюдение':'Игрок убран из наблюдения');}return;}
    const matchDetail=e.target.closest('[data-match-detail]');if(matchDetail){showMatchDetails(matchDetail.dataset.matchDetail);return;}
    const transferOptions=e.target.closest('[data-transfer-options]');if(transferOptions){showTransferOptions(transferOptions.dataset.transferOptions);return;}
    const offerAccept=e.target.closest('[data-offer-accept]');if(offerAccept){const ok=E.acceptTransfer(world,offerAccept.dataset.offerAccept);if(ok){save();closeModal();renderTransfers();renderDashboard();renderClubs();toast('Трансфер успешно завершён');}else toast('Не удалось завершить трансфер: проверь бюджет клуба');return;}
    const offerReject=e.target.closest('[data-offer-reject]');if(offerReject){E.rejectTransfer(world,offerReject.dataset.offerReject);save();const t=world.transfers.find(x=>x.id===offerReject.dataset.offerReject);if(t)showTransferOptions(offerReject.dataset.offerReject);else closeModal();renderTransfers();toast('Предложение отклонено');return;}
    const history=e.target.closest('[data-player-history]');if(history){showPlayerTransferHistory(history.dataset.playerHistory);return;}
    const prof=e.target.closest('[data-profile]');if(prof){showPlayerProfile(prof.dataset.profile);return;}
    const club=e.target.closest('[data-club]');if(club){showClubProfile(club.dataset.club);return;}
    const tournament=e.target.closest('[data-tournament]');if(tournament){simulateTournament(Number(tournament.dataset.tournament));return;}
    const accept=e.target.closest('[data-accept]');if(accept){if(E.acceptTransfer(world,accept.dataset.accept)){save();renderTransfers();renderDashboard();toast('Трансфер успешно завершён');}return;}
  });
  $('#startGameBtn').onclick=()=>showMenuView('modes');
  $('#openSavesBtn').onclick=()=>showMenuView('saves');
  $('#openSettingsBtn').onclick=()=>showMenuView('settings');
  $('#openDataSettingsBtn').onclick=async()=>{if(!world){await enterGameMode('simulation');setPage('settings');}else{hideMainMenu();setPage('settings');}};
  $('#mainMenuBtn').onclick=()=>showMenuView('home');
  $('#launchWorldMode').onclick=()=>enterGameMode('simulation');
  $('#continueWorldBtn').onclick=()=>continueSavedWorld();
  $$('[data-menu-back]').forEach(b=>b.onclick=()=>showMenuView('home'));
  const UI_PREF_KEY='futsim_obsidian_ui_prefs_v2';let uiPrefs={scale:'large',animations:'on',theme:'dark'};try{uiPrefs={...uiPrefs,...JSON.parse(localStorage.getItem(UI_PREF_KEY)||'{}')};}catch(_){}
  function applyUiPrefs(){document.body.classList.toggle('large-ui',uiPrefs.scale==='large');document.body.classList.toggle('reduce-motion',uiPrefs.animations==='off');document.body.dataset.theme=uiPrefs.theme||'dark';if($('#menuUiScale'))$('#menuUiScale').value=uiPrefs.scale;if($('#menuAnimations'))$('#menuAnimations').value=uiPrefs.animations;if($('#menuTheme'))$('#menuTheme').value=uiPrefs.theme||'dark';if($('#settingsTheme'))$('#settingsTheme').value=uiPrefs.theme||'dark';}
  $('#menuUiScale').addEventListener('change',e=>{uiPrefs.scale=e.target.value;localStorage.setItem(UI_PREF_KEY,JSON.stringify(uiPrefs));applyUiPrefs();});
  $('#menuAnimations').addEventListener('change',e=>{uiPrefs.animations=e.target.value;localStorage.setItem(UI_PREF_KEY,JSON.stringify(uiPrefs));applyUiPrefs();});
  ['menuTheme','settingsTheme'].forEach(id=>{const el=$(`#${id}`);if(el)el.addEventListener('change',e=>{uiPrefs.theme=e.target.value;localStorage.setItem(UI_PREF_KEY,JSON.stringify(uiPrefs));applyUiPrefs();});});
  applyUiPrefs();
  $('#quickAddBtn').onclick=()=>openPlayerCreator('custom');$('#addPlayerPageBtn').onclick=()=>openPlayerCreator('custom');$('#profileShortcut').onclick=()=>setPage('settings');
  
  $('#playerSearch').addEventListener('input',()=>{playerPage=0;renderPlayers();});['playerLeagueFilter','playerPositionFilter','playerSort','playerNationalityFilter','playerAgeMin','playerAgeMax','playerStatusFilter','playerSourceFilter','playerRatingMin','playerFootFilter'].forEach(id=>$(`#${id}`).addEventListener('input',()=>{playerPage=0;renderPlayers();}));
  $('#resetPlayerFilters').onclick=()=>{['playerSearch','playerRatingMin'].forEach(id=>{const el=$(`#${id}`);if(el)el.value='';});$('#playerLeagueFilter').value='all';$('#playerPositionFilter').value='all';$('#playerNationalityFilter').value='all';$('#playerAgeMin').value='14';$('#playerAgeMax').value='42';$('#playerStatusFilter').value='all';$('#playerSourceFilter').value='all';$('#playerFootFilter').value='all';$('#playerSort').value='rating';playerPage=0;renderPlayers();};
  $('#playersPrev').onclick=()=>{playerPage--;renderPlayers();};$('#playersNext').onclick=()=>{playerPage++;renderPlayers();};$('#clubSearch').addEventListener('input',()=>{clubVisibleCount=80;renderClubs();});$('#clubLeagueFilter').addEventListener('change',()=>{clubVisibleCount=80;renderClubs();});$('#clubSort').addEventListener('change',renderClubs);
  ['transferSearch','transferCategory','transferStatus'].forEach(id=>$(`#${id}`).addEventListener('input',renderTransfers));$('#newsFilter').addEventListener('change',renderNews);$('#tableLeagueSelect').addEventListener('change',renderTables);$('#tableViewSelect').addEventListener('change',renderTables);['awardSeasonFilter','awardTypeFilter','awardCompetitionFilter'].forEach(id=>{if($(`#${id}`))$(`#${id}`).addEventListener('change',renderAwards);});$('#tableCompetitionSelect')?.addEventListener('change',renderTables);
  $('#simLeague').addEventListener('change',renderSimulation);

  // Create / randomise a footballer
  function openPlayerCreator(mode='custom',random=false){
    const clubOptions='<option value="">Без клуба</option>'+world.clubs.map(c=>`<option value="${c.id}">${safe(c.name)} · ${safe(c.league)}</option>`).join('');
    const posOptions=D.youthPositions.map(p=>`<option value="${p}">${p}</option>`).join('');
    const natOptions=[...new Set(D.nationalities.concat(['Украина','Уэльс','Шотландия','Ирландия','США','Япония','Южная Корея','Марокко','Кот-д Ивуар']))].map(n=>`<option>${safe(n)}</option>`).join('');
    const traits=(items,type)=>`<div class="traits-grid">${items.map((x,i)=>`<label class="trait-choice"><input type="checkbox" name="${type}" value="${safe(x)}">${safe(x)}</label>`).join('')}</div>`;
    const body=`<div class="form-grid"><div class="form-field"><label>ИМЯ И ФАМИЛИЯ</label><input id="newName" placeholder="Например, Alex Morgan" maxlength="44"></div><div class="form-field"><label>ВОЗРАСТ · 14–42</label><input id="newAge" type="number" min="14" max="42" value="19"></div><div class="form-field"><label>ФУТБОЛЬНОЕ ГРАЖДАНСТВО</label><select id="newNation">${natOptions}</select></div><div class="form-field"><label>РОСТ · СМ</label><input id="newHeight" type="number" min="145" max="215" value="180"></div><div class="form-field"><label>ВЕС · КГ</label><input id="newWeight" type="number" min="42" max="125" value="75"></div><div class="form-field"><label>РАБОЧАЯ НОГА</label><select id="newFoot"><option>Правая</option><option>Левая</option><option>Амбидекстер</option></select></div><div class="form-field"><label>ОСНОВНАЯ ПОЗИЦИЯ</label><select id="newPosition">${posOptions}</select></div><div class="form-field"><label>ДОПОЛНИТЕЛЬНЫЕ ПОЗИЦИИ</label><select id="newSecondary" multiple size="3">${posOptions}</select></div><div class="form-field"><label>КЛУБ / АКАДЕМИЯ</label><select id="newClub">${clubOptions}<option value="amateur">Создать любительский клуб</option></select></div><div class="form-field amateur-country-field hidden" id="amateurCountryWrap"><label>СТРАНА ЛЮБИТЕЛЬСКОГО КЛУБА</label><select id="newAmateurCountry">${natOptions}</select></div><div class="form-field"><label>СТИЛЬ ИГРЫ</label><select id="newStyle"><option value="">Выбери позицию</option></select></div><div class="form-field"><label>СТАРТОВЫЙ РЕЙТИНГ · 1–100</label><input id="newRating" type="number" min="1" max="100" value="66"></div><div class="form-field"><label>ПОТЕНЦИАЛ · 1–100</label><input id="newPotential" type="number" min="1" max="100" value="84"></div></div><div class="form-section-title">СИЛЬНЫЕ СТОРОНЫ · ПОЛОЖИТЕЛЬНЫЕ МОДИФИКАТОРЫ</div>${traits(D.strengths,'strength')}<div class="form-section-title">СЛАБЫЕ СТОРОНЫ · ОТРИЦАТЕЛЬНЫЕ МОДИФИКАТОРЫ</div>${traits(D.weaknesses,'weakness')}<div class="form-section-title">ВНЕШНОСТЬ / ИМПОРТ ИЗОБРАЖЕНИЯ</div><div class="appearance-row"><div class="appearance-preview" id="appearancePreview">♙</div><div><label class="btn btn-ghost file-button">Загрузить файл<input id="appearanceFile" type="file" accept="image/*" hidden></label><small>Поддерживаются JPG, PNG и WebP. Изображение уменьшится и сохранится локально.</small></div></div><div class="sim-warning">Если игрок моложе 21 года, его можно закрепить за молодёжной командой клуба. Игроки без клуба могут начать как свободные агенты; игровые контракты подбираются после анализа параметров.</div>`;
    const footer=`<button class="btn btn-ghost" id="randomizePlayerBtn">⤨ Случайный футболист</button><button class="btn btn-primary" id="createPlayerSubmit">Добавить футболиста <span>↗</span></button>`;
    openModal('Создание футболиста',body,footer);
    let avatar='';
    function updateStyles(){const pos=$('#newPosition').value,styles=D.styles[pos]||[];$('#newStyle').innerHTML=styles.map(s=>`<option>${safe(s)}</option>`).join('');}
    $('#newPosition').addEventListener('change',updateStyles);updateStyles();
    $('#newClub').addEventListener('change',()=>$('#amateurCountryWrap').classList.toggle('hidden',$('#newClub').value!=='amateur'));
    $('#appearanceFile').addEventListener('change',e=>{const file=e.target.files[0];if(!file)return;const reader=new FileReader();reader.onload=ev=>{const img=new Image();img.onload=()=>{const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');const scale=Math.min(1,240/Math.max(img.width,img.height));canvas.width=Math.round(img.width*scale);canvas.height=Math.round(img.height*scale);ctx.drawImage(img,0,0,canvas.width,canvas.height);avatar=canvas.toDataURL('image/jpeg',.78);$('#appearancePreview').innerHTML=`<img src="${avatar}" alt="">`;};img.src=ev.target.result;};reader.readAsDataURL(file);});
    function randomize(){const names=['Alex Morgan','Luca Moretti','Noah Petrov','Mateo Silva','Elias Berg','Ivan Kovac','Daniel Costa','Theo Laurent','Milan Novak','Oscar Fischer','Ruben Santos','Yanis Dubois'];$('#newName').value=E.pick(names);$('#newAge').value=E.rand(16,35);$('#newNation').value=E.pick(D.nationalities);$('#newHeight').value=E.rand(166,198);$('#newWeight').value=E.rand(59,91);$('#newFoot').value=E.pick(['Правая','Левая','Амбидекстер']);$('#newPosition').value=E.pick(D.youthPositions);updateStyles();$('#newSecondary').selectedIndex=-1;$('#newRating').value=E.rand(52,82);$('#newPotential').value=Math.min(99,Number($('#newRating').value)+E.rand(4,18));$$('input[name="strength"]').forEach(x=>x.checked=Math.random()<.13);$$('input[name="weakness"]').forEach(x=>x.checked=Math.random()<.08);}
    $('#randomizePlayerBtn').onclick=randomize;if(random)randomize();
    $('#createPlayerSubmit').onclick=()=>{
      const name=$('#newName').value.trim();if(!name){toast('Укажи имя и фамилию игрока');$('#newName').focus();return;}
      const age=Number($('#newAge').value);if(!Number.isFinite(age)||age<14||age>42){toast('Возраст должен быть от 14 до 42 лет');return;}
      const clubId=$('#newClub').value;let club=clubById(clubId);if(clubId==='amateur'){const country=$('#newAmateurCountry').value;const league=D.leagues.find(x=>x.country===country)||D.leagues.find(x=>x.id==='epl');const name=`Amateur FC · ${country}`;club=world.clubs.find(x=>x.name===name);if(!club){club={id:E.uid('amateur'),name,leagueId:league.id,league:league.name,country,coach:'Player-manager',formation:'4-4-2',style:'Сбалансированный футбол',power:52,stadium:`${country} Community Ground`,capacity:3500,form:72,morale:78,fatigue:0,injuries:0,played:0,wins:0,draws:0,losses:0,gf:0,ga:0,points:0,isAmateur:true};world.clubs.push(club);}}const pos=$('#newPosition').value;const secondary=[...$('#newSecondary').selectedOptions].map(x=>x.value);
      const player=E.createPlayer({name,age,nationality:$('#newNation').value,height:Number($('#newHeight').value),weight:Number($('#newWeight').value),foot:$('#newFoot').value,position:pos,secondary,style:$('#newStyle').value,clubId:club?.id||null,clubName:club?.name||(age<21?'Молодёжка / свободный агент':'Свободный агент'),leagueId:club?.leagueId||null,leagueName:club?.league||'',rating:Number($('#newRating').value),potential:Number($('#newPotential').value),strengths:$$('input[name="strength"]:checked').map(x=>x.value),weaknesses:$$('input[name="weakness"]:checked').map(x=>x.value),source:'custom',avatar,isYouth:age<21});
      world.players.unshift(player);save();closeModal();setPage('players');toast(`${player.name} добавлен в базу`);
    };
  }
  function showTransferOptions(transferId){
    const selected=world.transfers.find(t=>t.id===transferId);if(!selected)return;const p=byId(selected.playerId);if(!p){toast('Игрок не найден в базе');return;}
    const offers=world.transfers.filter(t=>t.playerId===p.id&&t.status==='offer');
    const offerCards=offers.map(o=>`<div class="transfer-option-card"><div><b>${safe(o.toClub)}</b><small>${safe(o.reason||'Интерес клуба')} · ${o.years} лет · зарплата €${Number(o.wage||0).toLocaleString('ru-RU')} / нед.</small><small>Трансфер: ${money(o.fee)} · бюджет клуба: ${money(clubById(o.toClubId)?.budget||0)}</small></div><div class="transfer-option-actions"><button class="btn btn-primary" data-offer-accept="${o.id}">Принять</button><button class="mini-action" data-offer-reject="${o.id}">Отклонить</button></div></div>`).join('');
    const body=`<div class="player-modal-top"><div class="player-modal-avatar">${p.avatar?`<img src="${p.avatar}" alt="">`:safe(E.initials(p.name))}</div><div><div class="eyebrow">ТРАНСФЕРНЫЙ ИНТЕРЕС</div><h2>${safe(p.name)}</h2><p>${safe(p.clubName)} · ${p.age} лет · ${safe(p.position)}</p></div><span class="rating-pill">${p.rating}</span></div><div class="player-stat-grid"><div class="player-stat"><b>${money(p.value)}</b><small>РЫНОЧНАЯ СТОИМОСТЬ</small></div><div class="player-stat"><b>${p.potential}</b><small>ПОТЕНЦИАЛ</small></div><div class="player-stat"><b>${p.contractYears}</b><small>ЛЕТ КОНТРАКТА</small></div><div class="player-stat"><b>€${Number(p.wage||0).toLocaleString('ru-RU')}</b><small>ЗАРПЛАТА / НЕД.</small></div></div><div class="form-section-title">ДОСТУПНЫЕ ВАРИАНТЫ · ${offers.length}</div>${offerCards||'<div class="empty-state">Активных предложений больше нет.</div>'}<p class="sim-warning">При принятии одного предложения остальные офферы этого игрока автоматически закрываются. Сумма сделки списывается из бюджета покупателя и поступает продавцу.</p>`;
    openModal('Варианты перехода',body,`<button class="btn btn-ghost" id="transferPlayerProfile">Профиль игрока</button><button class="btn btn-primary" id="transferOptionsClose">Готово</button>`);
    $('#transferOptionsClose').onclick=closeModal;$('#transferPlayerProfile').onclick=()=>{closeModal();showPlayerProfile(p.id);};
  }
  function copyText(text){const value=String(text||'');if(navigator.clipboard?.writeText){navigator.clipboard.writeText(value).then(()=>toast('Текст скопирован для Discord')).catch(()=>fallbackCopy(value));}else fallbackCopy(value);}
  function fallbackCopy(value){const area=document.createElement('textarea');area.value=value;area.style.position='fixed';area.style.opacity='0';document.body.appendChild(area);area.select();try{document.execCommand('copy');toast('Текст скопирован для Discord');}catch(_){toast('Не удалось скопировать текст');}area.remove();}
  function playerDiscordText(p){
    const c=clubById(p.clubId);
    const history=[...(p.historicalTransfers||[]),...(p.transferHistory||[])].map(t=>`${t.date||t.season||''}: ${t.from||'—'} → ${t.to||'—'} (${t.feeEur===0?'свободный':t.fee?money(t.fee):'сумма неизвестна'})`);
    return [`**${p.name}**`,`Клуб: ${c?.name||p.clubName||'Без клуба'}`,`Возраст: ${p.age} · ${p.nationality}`,`Позиция: ${p.position} (${(p.secondary||[]).join(', ')||'—'})`,`OVR: ${p.rating} · Потенциал: ${p.potential} · Стиль: ${p.style}`,`Рост/вес: ${p.height} см / ${p.weight} кг`,`Стоимость: ${money(p.value)} · Зарплата: €${Math.round(p.wage||0).toLocaleString('ru-RU')}/нед.`,`Роль: ${p.squadRole||'Резерв'} · Нога: ${p.foot}`,`Симуляция: ${p.stats.apps} матчей, ${p.stats.goals} голов, ${p.stats.assists} ассистов, средняя ${Number(p.stats.avgRating||0).toFixed(2)}`,`Источник: ${p.source||'unknown'}`,`FIFA 19: OVR ${p.fifaOverall??'—'} · потенциал ${p.fifaPotential??'—'} · FIFA value ${p.fifaValue!=null?money(p.fifaValue):'—'}`,`Трансферы:\n${history.length?history.join('\n'):'история пока пуста'}`].join('\n');
  }
  function clubDiscordText(c){
    const squad=world.players.filter(p=>p.clubId===c.id&&!p.isRetired).sort((a,b)=>b.rating-a.rating);
    return [`**${c.name}**`,`Страна: ${c.country} · Турнир: ${c.league}`,`Тренер: ${c.coach} · Схема: ${c.formation} · Стиль: ${c.style}`,`Сила: ${c.power} · Бюджет: ${money(c.budget||0)}`,`Заявка (${squad.length}):`,...squad.map(p=>`${p.squadRole||'Резерв'} — ${p.name} | ${p.age} лет | ${p.position} | ${p.rating} OVR | ${money(p.value)}`)].join('\n');
  }
  function editPlayer(id){const p=byId(id);if(!p)return;const clubOptions='<option value="">Без клуба</option>'+world.clubs.map(c=>`<option value="${c.id}" ${p.clubId===c.id?'selected':''}>${safe(c.name)}</option>`).join('');const roles=['Основа','Ротация','Резерв','Молодёжь'];const posOptions=D.youthPositions.map(x=>`<option ${p.position===x?'selected':''}>${x}</option>`).join('');openModal('Редактирование футболиста',`<div class="form-grid"><div class="form-field"><label>ИМЯ</label><input id="editName" value="${safe(p.name)}"></div><div class="form-field"><label>ВОЗРАСТ</label><input id="editAge" type="number" min="14" max="42" value="${p.age}"></div><div class="form-field"><label>ГРАЖДАНСТВО</label><input id="editNation" value="${safe(p.nationality)}"></div><div class="form-field"><label>РОСТ</label><input id="editHeight" type="number" value="${p.height}"></div><div class="form-field"><label>ВЕС</label><input id="editWeight" type="number" value="${p.weight}"></div><div class="form-field"><label>ПОЗИЦИЯ</label><select id="editPosition">${posOptions}</select></div><div class="form-field"><label>РЕЙТИНГ</label><input id="editRating" type="number" min="1" max="100" value="${p.rating}"></div><div class="form-field"><label>ПОТЕНЦИАЛ</label><input id="editPotential" type="number" min="1" max="100" value="${p.potential}"></div><div class="form-field"><label>КЛУБ</label><select id="editClub">${clubOptions}</select></div><div class="form-field"><label>ГРУППА ЗАЯВКИ</label><select id="editRole">${roles.map(r=>`<option ${p.squadRole===r?'selected':''}>${r}</option>`).join('')}</select></div></div>`,`<button class="btn btn-ghost" id="editCancel">Отмена</button><button class="btn btn-primary" id="editSave">Сохранить изменения</button>`);$('#editCancel').onclick=closeModal;$('#editSave').onclick=()=>{const age=Number($('#editAge').value),rating=Number($('#editRating').value),potential=Number($('#editPotential').value);if(!$('#editName').value.trim()||age<14||age>42||rating<1||rating>100||potential<1||potential>100){toast('Проверь имя, возраст и рейтинг');return;}p.name=$('#editName').value.trim();p.age=age;p.nationality=localizedNationality($('#editNation').value);p.height=Number($('#editHeight').value)||p.height;p.weight=Number($('#editWeight').value)||p.weight;p.position=$('#editPosition').value;p.rating=rating;p.potential=potential;const club=clubById($('#editClub').value);p.clubId=club?.id||null;p.clubName=club?.name||'Без клуба';p.leagueId=club?.leagueId||null;p.leagueName=club?.league||'';p.squadRole=$('#editRole').value;p.squadRoleManual=true;p.isYouth=p.squadRole==='Молодёжь';p.value=E.estimateValue(p.rating,p.age,{potential:p.potential,position:p.position,club});save();closeModal();renderPlayers();renderClubs();showPlayerProfile(p.id);toast('Профиль обновлён');};}
  function showContractChoices(playerId){const p=byId(playerId);if(!p)return;const options=E.generateOffersForPlayer(world,p);p.contractOptions=options;const isOpen=world.transferWindow?.status==='open';const list=options.map(o=>`<div class="contract-card"><div class="contract-club-badge">${clubBadge(o.clubName)}</div><div class="contract-info"><b>${safe(o.clubName)}</b><small>${safe(o.league)} · ${safe(o.role)}</small><p>${safe(o.reason)} · ${o.years} года · €${Math.round(o.wage).toLocaleString('ru-RU')}/нед. · трансфер ${money(o.fee)}</p></div>${isOpen?`<button class="btn btn-primary" data-contract-offer="${o.id}">Оформить</button>`:'<span class="status-tag">Интерес клуба</span>'}</div>`).join('');openModal('Варианты контрактов',`<p class="sim-warning">У игрока отображается несколько потенциальных вариантов. Официальные сделки можно оформить только в открытое летнее или зимнее окно. ${isOpen?'Окно открыто.':'Сейчас трансферное окно закрыто — интерес клубов сохранён, оформление станет доступно в следующее окно.'}</p><div class="contract-list">${list||'<div class="empty-state">Подходящих клубов пока нет.</div>'}</div>`,`<button class="btn btn-primary" id="contractClose">Готово</button>`);$('#contractClose').onclick=closeModal;$$('[data-contract-offer]').forEach(btn=>btn.onclick=()=>{const o=options.find(x=>x.id===btn.dataset.contractOffer);if(!o||!isOpen)return;const club=clubById(o.clubId);world.transfers.unshift({id:E.uid('t'),playerId:p.id,playerName:p.name,fromClubId:p.clubId,fromClub:p.clubName||'Без клуба',toClubId:o.clubId,toClub:o.clubName,fee:o.fee,wage:o.wage,years:o.years,reason:o.reason,status:'offer',rating:p.rating,age:p.age,marketValue:p.value,windowPhase:world.transferWindow.phase,season:world.season,clubPower:club?.power||0});save();closeModal();showPlayerProfile(p.id);toast(`Интерес ${o.clubName} оформлен как предложение`);});}
  function showPlayerProfile(id){
    const p=byId(id);if(!p)return;
    const sourceLabel=p.source?.startsWith('generated')?'GENERATED PLAYER':(p.transfermarktId||p.source?.startsWith('transfermarkt'))?'TRANSFERMARKT-DERIVED PLAYER':p.source==='fifa19'?'FIFA 19 DATABASE PLAYER':p.source==='curated-2018'?'2018/19 HISTORICAL RECORD':'CUSTOM FOOTBALLER';
    const valueSource=p.historicalMarketValue?`Архив Transfermarkt: ${money(p.historicalMarketValue.value)} · ${safe(p.historicalMarketValue.date||'дата не указана')}`:p.source==='fifa19'&&p.fifaValue?`FIFA 19 · оценка из игрового датасета: ${money(p.fifaValue)} · не является стоимостью Transfermarkt`:p.marketValueSource?`${safe(p.marketValueSource)} · ${safe(p.marketValueDate||'дата не указана')}`:'Игровая оценка; не подтверждена Transfermarkt';
    const h=p.historicalStats;
    const historicalBlock=h?`<div class="detail-box historical-data-box"><h4>Историческая статистика · ${safe(h.season||'2018/19')}</h4><div class="detail-row"><span>Матчи</span><b>${Number(h.apps||0)}</b></div><div class="detail-row"><span>Голы / ассисты</span><b>${Number(h.goals||0)} / ${Number(h.assists||0)}</b></div><div class="detail-row"><span>Минуты</span><b>${Number(h.minutes||0).toLocaleString('ru-RU')}</b></div><div class="detail-row"><span>Жёлтые / красные</span><b>${Number(h.yellow||0)} / ${Number(h.red||0)}</b></div><div class="detail-row"><span>Источник</span><b>${safe(h.source||'Исторический импорт')}</b></div><small>Эти показатели не входят в статистику текущей симуляции.</small></div>`:'';
    const transfers=[...(p.historicalTransfers||[]).map(t=>({...t,_source:'Transfermarkt'})),...(p.transferHistory||[]).map(t=>({...t,_source:'Симуляция'}))].sort((a,b)=>String(b.date).localeCompare(String(a.date)));
    const transferBlock=transfers.length?`<div class="detail-box historical-data-box"><h4>История трансферов</h4>${transfers.map(t=>`<div class="detail-row transfer-history-row"><span>${safe(t.date)} · ${safe(t.from)} → ${safe(t.to)}</span><b>${t.feeEur===0?'Свободный переход':t.feeEur?money(t.feeEur/1000000):'Сумма неизвестна'}</b></div>`).join('')}</div>`:'';
    const body=`<div class="player-modal-top"><div class="player-modal-avatar">${p.avatar?`<img src="${p.avatar}" alt="">`:safe(E.initials(p.name))}</div><div><div class="eyebrow">${sourceLabel}</div><h2>${safe(p.name)}</h2><p>${safe(p.clubName)} · ${safe(p.nationality)} · ${p.age} лет</p>${p.transfermarktId?`<small>Transfermarkt ID: ${safe(p.transfermarktId)} ${p.transfermarktProfileUrl?`· <a href="${safe(p.transfermarktProfileUrl)}" target="_blank" rel="noopener" class="text-button">Профиль источника ↗</a>`:''}</small>`:''}</div><span class="rating-pill">${p.rating} OVR</span></div><div class="player-stat-grid"><div class="player-stat"><b>${p.stats.apps}</b><small>МАТЧИ В СИМУЛЯЦИИ</small></div><div class="player-stat"><b>${p.stats.goals}</b><small>ГОЛЫ В СИМУЛЯЦИИ</small></div><div class="player-stat"><b>${p.stats.assists}</b><small>АССИСТЫ В СИМУЛЯЦИИ</small></div><div class="player-stat"><b>${(p.stats.avgRating||0).toFixed(2)}</b><small>СР. ОЦЕНКА</small></div><div class="player-stat"><b>${p.stats.cleanSheets}</b><small>СУХИЕ МАТЧИ</small></div><div class="player-stat"><b>${money(p.value)}</b><small>РЫНОЧНАЯ СТОИМОСТЬ</small></div><div class="player-stat"><b>${p.potential}</b><small>ПОТЕНЦИАЛ</small></div><div class="player-stat"><b>${p.age<21?'U21':'Senior'}</b><small>ВОЗРАСТНАЯ ГРУППА</small></div></div><div class="detail-box value-source-box"><div class="detail-row"><span>Происхождение стоимости</span><b>${valueSource}</b></div></div><div class="detail-columns"><div class="detail-box"><h4>Параметры</h4><div class="detail-row"><span>Роль в заявке</span><b>${safe(p.squadRole||'Резерв')}</b></div><div class="detail-row"><span>Позиция</span><b>${safe(p.position)}</b></div><div class="detail-row"><span>Доп. позиции</span><b>${safe(p.secondary.join(', ')||'—')}</b></div><div class="detail-row"><span>Стиль</span><b>${safe(p.style)}</b></div>${p.fifaOverall!=null?`<div class="detail-row"><span>FIFA 19 OVR / POT</span><b>${p.fifaOverall} / ${p.fifaPotential??'—'}</b></div>`:''}<div class="detail-row"><span>Рабочая нога</span><b>${safe(p.foot)}</b></div><div class="detail-row"><span>Рост / вес</span><b>${p.height} см / ${p.weight} кг</b></div><div class="detail-row"><span>Зарплата</span><b>€${p.wage.toLocaleString('ru-RU')} / нед.</b></div></div><div class="detail-box"><h4>Состояние и особенности</h4><div class="detail-row"><span>Форма</span><b>${p.form}/100</b></div><div class="detail-row"><span>Мораль</span><b>${p.morale}/100</b></div><div class="detail-row"><span>Усталость</span><b>${p.fatigue}/100</b></div><div class="detail-row"><span>Повреждение</span><b>${safe(p.injury||'Нет')}</b></div><div class="detail-row"><span>Сильные стороны</span><b>${safe(p.strengths.join(', ')||'Не заданы')}</b></div><div class="detail-row"><span>Слабые стороны</span><b>${safe(p.weaknesses.join(', ')||'Не заданы')}</b></div></div></div>${historicalBlock}${transferBlock}`;
    openModal('Профиль футболиста',body,`<button class="btn btn-ghost" id="profileWatchBtn">${p.watching?'Убрать из наблюдения':'Следить за игроком'} ☆</button><button class="btn btn-ghost" id="profileContractsBtn">Контракты ↗</button><button class="btn btn-ghost" id="profileEditBtn">Изменить</button><button class="btn btn-ghost" id="profileCopyBtn">Копировать для Discord</button><button class="btn btn-primary" id="profileCloseBtn">Закрыть</button>`);$('#profileCloseBtn').onclick=closeModal;$('#profileWatchBtn').onclick=()=>{p.watching=!p.watching;save();closeModal();renderPage(currentPage);toast(p.watching?'Добавлен в наблюдение':'Удалён из наблюдения');};$('#profileEditBtn').onclick=()=>editPlayer(p.id);$('#profileContractsBtn').onclick=()=>showContractChoices(p.id);$('#profileCopyBtn').onclick=()=>copyText(playerDiscordText(p));
  }
  function showClubProfile(id){
    const c=clubById(id);if(!c)return;
    E.ensureSquad(world,id);
    const squad=world.players.filter(p=>p.clubId===id&&!p.isRetired).sort((a,b)=>b.rating-a.rating);
    const roleOrder=['Основа','Ротация','Резерв','Молодёжь'];
    const roleLabels={'Основа':'Основной состав','Ротация':'Ротация','Резерв':'Резерв','Молодёжь':'Молодёжный резерв'};
    const rosterHtml=roleOrder.map(role=>{
      const list=squad.filter(p=>(p.squadRole||'Резерв')===role).sort((a,b)=>b.rating-a.rating);
      if(!list.length)return '';
      return `<section class="squad-role-section"><div class="squad-role-heading"><b>${roleLabels[role]}</b><span>${list.length} игроков</span></div>${list.map(p=>`<button type="button" class="detail-row squad-player-row" data-profile="${safe(p.id)}"><span><strong>${safe(p.name)}</strong><small>${safe(p.position)} · ${p.age} лет · ${safe(p.nationality||'')}</small></span><b>${p.rating} OVR</b></button>`).join('')}</section>`;
    }).join('');
    const byRole=Object.fromEntries(roleOrder.map(role=>[role,squad.filter(p=>(p.squadRole||'Резерв')===role).length]));
    const body=`<div class="club-detail-grid"><div class="club-detail-hero"><div class="club-badge">${clubBadge(c.name)}</div><h2>${safe(c.name)}</h2><p>${safe(c.league)} · ${safe(c.country)}</p><div class="club-detail-meta"><div><small>СИЛА КОМАНДЫ</small><b>${c.power} / 100</b></div><div><small>ТРАНСФЕРНЫЙ БЮДЖЕТ</small><b>${money(c.budget??E.estimateClubBudget(c))}</b></div><div><small>ТРЕНЕР</small><b>${safe(c.coach)}</b></div><div><small>ТАКТИЧЕСКАЯ СХЕМА</small><b>${safe(c.formation)}</b></div><div><small>СТИЛЬ</small><b>${safe(c.style)}</b></div><div><small>СТАДИОН</small><b>${safe(c.stadium)}</b></div><div><small>ВМЕСТИМОСТЬ</small><b>${Number(c.capacity).toLocaleString('ru-RU')}</b></div></div></div><div class="detail-box club-roster-box"><div class="club-roster-summary"><h4>Заявка клуба · ${squad.length} футболистов</h4><p>${byRole['Основа']} основа · ${byRole['Ротация']} ротация · ${byRole['Резерв']} резерв · ${byRole['Молодёжь']} молодёжь</p></div>${rosterHtml||'<div class="empty-state">Состав появится при загрузке команды.</div>'}</div></div>`;
    openModal('Информация о клубе',body,`<button class="btn btn-ghost" id="clubFollowBtn">${c.watching?'Убрать из наблюдения':'Следить за клубом'} ☆</button><button class="btn btn-ghost" id="clubCopyBtn">Копировать для Discord</button><button class="btn btn-primary" id="clubCloseBtn">Закрыть</button>`);$('#clubCloseBtn').onclick=closeModal;$('#clubFollowBtn').onclick=()=>{c.watching=!c.watching;save();closeModal();renderClubs();toast(c.watching?'Клуб добавлен в наблюдение':'Клуб убран из наблюдения');};$('#clubCopyBtn').onclick=()=>copyText(clubDiscordText(c));
  }
  // Match simulation
  $('#runSimulationBtn').onclick=async()=>{
    const leagueId=$('#simLeague').value,depth=$('#simDepth').value,opts={weather:$('#weatherToggle').checked,fatigue:$('#fatigueToggle').checked,tactics:$('#tacticsToggle').checked,chaos:$('#simChaos').value,media:$('#mediaToggle').checked};
    const isWorld=leagueId==='world';
    if(isWorld?E.worldSeasonComplete(world):((E.ensureLeague(world,leagueId).played>=E.ensureLeague(world,leagueId).total))){toast('Сезон уже завершён. Перейди к следующему сезону.');return;}
    const progress=$('#simulationProgress');progress.classList.remove('hidden');$('#runSimulationBtn').disabled=true;$('#progressLog').innerHTML='';
    const log=(txt)=>{$('#progressLog').innerHTML+=`<div>› ${safe(txt)}</div>`;$('#progressLog').scrollTop=$('#progressLog').scrollHeight;};
    $('#progressTitle').textContent=isWorld?'Подготовка мирового календаря':'Инициализация футбольного мира';$('#progressStatus').textContent='Проверка клубов, составов, финансов и доступности игроков';$('#progressBar').style.width='3%';$('#progressPercent').textContent='3%';
    await new Promise(r=>setTimeout(r,350));
    const start=Date.now();let processed=0;
    if(isWorld){
      world.clubs.forEach(c=>E.ensureSquad(world,c.id));log(`${world.clubs.length.toLocaleString('ru-RU')} клубов · ${D.leagues.length} лиг · составы синхронизированы`);
      log('Мировые чемпионаты запущены параллельно');
      await E.simulateWorldToEnd(world,depth,opts,({completed,total,matches,leagueRounds})=>{
        processed+=matches.length;const percent=Math.round(completed/Math.max(1,total)*90)+5;$('#progressBar').style.width=`${percent}%`;$('#progressPercent').textContent=`${percent}%`;
        $('#progressTitle').textContent=depth==='round'?`Мировой тур ${completed}`:`Мировой календарь · неделя ${completed} / ${total}`;
        $('#progressStatus').textContent=pickProgressStatus();if(completed===1||completed%3===0||completed===total){const labels=leagueRounds.slice(0,5).map(x=>`${x.league} ${x.round}/${world.rounds[x.leagueId].total}`).join(' · ');log(`Этап ${completed}: ${matches.length} матчей · ${labels}${leagueRounds.length>5?' · и другие лиги':''}`);}
        if(opts.media&&Math.random()<.22&&matches[0]){const m=matches[0];E.addNews(world,'club',`${m.home} — ${m.away}: ${m.homeGoals}:${m.awayGoals}`,`Результат мирового календаря вызвал обсуждение среди болельщиков. Лучшим игроком матча признан ${m.bestPlayer||'один из участников'}.`);}
      });
      if(E.worldSeasonComplete(world)){
        let awarded=0;D.leagues.forEach(l=>{const season=world.rounds[l.id];if(season&&!season._awarded){E.finishSeason(world,l.id);season._awarded=true;awarded++;}});
        if(world.continentalGeneratedForSeason!==world.season){world.continentalGeneratedForSeason=world.season;log('Клубные международные турниры завершены по календарю параллельно с лигами.');}
        if(world.nationalTournamentsGeneratedForSeason!==world.season){const national=E.runNationalTournaments(world);world.nationalTournamentsGeneratedForSeason=world.season;log(`Турниры сборных: ${national.map(x=>`${x.name} — ${x.winner}`).join(' · ')||'по календарю в этом году нет финальных турниров'}`);}
        world.globalWorldSeasonComplete=true;log(`Завершено ${awarded} чемпионатов · клубные и национальные кубки, награды, коэффициенты и трансферные рынки рассчитаны`);
        toast(`Мировой сезон ${world.season} завершён · завершено лиг: ${awarded}`);
      }else toast(`Мировая симуляция завершена · сыграно ${processed.toLocaleString('ru-RU')} матчей`);
      world.lastSimulation={leagueId:'world',depth,at:Date.now(),matches:processed,elapsedMs:Date.now()-start};
    }else{
      const season=E.ensureLeague(world,leagueId),clubs=world.clubs.filter(c=>c.leagueId===leagueId);clubs.forEach(c=>E.ensureSquad(world,c.id));log(`${clubs.length} клубов · составы синхронизированы`);
      const startRound=season.played;
      await E.simulateToEnd(world,leagueId,depth,opts,({completed,total,matches,round})=>{
        const percent=Math.round(completed/Math.max(1,total)*90)+5;$('#progressBar').style.width=`${percent}%`;$('#progressPercent').textContent=`${percent}%`;
        $('#progressTitle').textContent=depth==='round'?`Симуляция тура ${round}`:`Симуляция тура ${round} / ${season.total}`;$('#progressStatus').textContent=pickProgressStatus();processed+=matches.length;
        log(`Тур ${round}: сыграно матчей ${matches.length} · ${matches.reduce((s,m)=>s+m.homeGoals+m.awayGoals,0)} голов · замен ${matches.reduce((n,m)=>n+(m.substitutions?.length||0),0)}`);
        if(opts.media&&Math.random()<.16){const m=matches[0];if(m)E.addNews(world,'club',`${m.home} — ${m.away}: ${m.homeGoals}:${m.awayGoals}`,`Результат тура вызвал обсуждение среди болельщиков. Лучшим игроком матча признан ${m.bestPlayer||'один из участников'}.`);}
      });
      if(season.played>=season.total&&!season._awarded){const awards=E.finishSeason(world,leagueId);season._awarded=true;log('Награды турнира, команда сезона и трансферные предложения сформированы');toast(`Сезон завершён · чемпион: ${awards.table[0]?.name||'—'}`);}
      else if(depth==='round')toast(`Тур ${season.played} завершён`);else toast(`Симуляция завершена · обработано ${season.played-startRound} туров`);
      world.lastSimulation={leagueId,depth,at:Date.now()};
    }
    $('#progressBar').style.width='100%';$('#progressPercent').textContent='100%';$('#progressTitle').textContent='Симуляция завершена';$('#progressStatus').textContent='Результаты, таблицы и трансферные данные сохранены';
    save();renderSimulation();updateNextSeasonButton();renderDashboard();renderTables();renderTransfers();renderAwards();renderNews();renderClubs();$('#runSimulationBtn').disabled=false;
    const globalDone=isWorld&&E.worldSeasonComplete(world);if(globalDone||(!isWorld&&world.rounds[leagueId]?.played>=world.rounds[leagueId]?.total))$('#nextSeasonBtn').classList.remove('hidden');else setTimeout(()=>progress.classList.add('hidden'),1800);
  };
  function pickProgressStatus(){return E.pick(['Анализ тактических матчапов и ролей футболистов','Оценка физической формы и усталости','Проверка морального состояния команд','Моделирование погодных условий и темпа игры','Расчёт голевых моментов, оценок и ключевых событий','Обновление формы, травм и турнирной таблицы']);}
  $('#nextSeasonBtn').onclick=()=>{
    const id=$('#simLeague').value,done=E.worldSeasonComplete(world);
    if(!done){toast('Следующий сезон откроется после завершения всех мировых лиг и турниров.');return;}
    if(!confirm(`Начать следующий мировой сезон после ${world.season}? Будут применены повышения и вылеты, игроки повзрослеют, ветераны смогут завершить карьеру, академии пополнят составы, история и трофеи сохранятся.`))return;
    const moved=E.applyPromotions(world,'world');if(moved.length)toast(`Повышение и вылет применены: ${moved.length} пар лиг`);
    E.ageSeason(world);world.continentalGeneratedForSeason=null;world.nationalTournamentsGeneratedForSeason=null;$('#simulationProgress').classList.add('hidden');world.rounds={};world.globalWorldSeasonComplete=false;
    world.clubs.forEach(c=>Object.assign(c,{played:0,wins:0,draws:0,losses:0,gf:0,ga:0,points:0,fatigue:0,injuries:0}));
    E.addNews(world,'club',`Открыт сезон ${world.season}`,`Футбольный мир начинает новый сезон. Клубы обновляют составы, академии выпускают новых игроков, а трансферный рынок открывает новое окно.`);
    $('#seasonLabel').textContent=world.season;save();renderDashboard();renderSimulation();renderPlayers();renderClubs();renderTransfers();renderTables();renderAwards();renderNews();renderMenuWorldMeta();toast(`Добро пожаловать в сезон ${world.season}`);
  };
  $('#generateOffersBtn').onclick=()=>{const n=E.generateSeasonTransfers(world);save();renderTransfers();toast(`Сгенерировано ${n.length} контрактных предложений`);};
  $('#closeTransferWindowBtn').onclick=()=>{const result=E.closeTransferWindow(world,true);if(!result.closed){toast('Трансферное окно сейчас закрыто');return;}save();renderTransfers();const moves=result.completed.map(t=>`<div class="detail-row transfer-history-row"><button class="text-button" data-window-player="${safe(t.playerId)}">${safe(t.playerName)}</button><span>${safe(t.fromClub)} → ${safe(t.toClub)}</span><b>${money(t.fee)}</b></div>`).join('');openModal('Итоги трансферного окна',`<p>Окно ${world.transferWindow.phase==='summer'?'летнее':'зимнее'} закрыто. Завершено сделок: ${result.completed.length}. Нажми на футболиста, чтобы открыть его профиль и историю переходов.</p><div class="detail-box">${moves||'<div class="empty-state">В этот раз сделки не состоялись.</div>'}</div>`,`<button class="btn btn-primary" id="windowDone">Готово</button>`);$('#windowDone').onclick=closeModal;$$('[data-window-player]').forEach(b=>b.onclick=()=>{closeModal();showPlayerProfile(b.dataset.windowPlayer);});};
  $('#copyWorldDiscordBtn').onclick=()=>{const real=countRealPlayers(),comps=(world.competitions||[]).filter(c=>c.season===world.season),leaders=E.playerLeaders(world,null,'scorers').slice(0,5),followed=world.clubs.filter(c=>c.watching).slice(0,12),deals=world.transfers.filter(t=>t.status==='completed').slice(0,12);copyText([`**FutSim Obsidian · ${world.season}**`,`Мировой футбол: ${D.leagues.length} лиг · ${world.clubs.length} клубов · ${world.players.length} футболистов`,`Реальные источники: ${real} / 501 · цель ${world.realPlayerTargetMet?'достигнута':'пока не достигнута'}`,`Календарь: неделя ${world.calendarWeek||0} · турниров ${comps.length} (${comps.filter(c=>c.status==='completed').length} завершено)`,`Трансферное окно: ${world.transferWindow?.phase||'нет'} · ${world.transferWindow?.status||'закрыто'}`,`Трофеи: ${world.trophies.slice(0,10).map(t=>`${t.name}: ${t.winner}`).join(' | ')||'пока нет'}`,`Лучшие бомбардиры: ${leaders.map((p,i)=>`${i+1}. ${p.name} (${p.clubName}) — ${p.stats.goals}`).join(' | ')||'пока нет статистики'}`,`Клубы под наблюдением: ${followed.map(c=>c.name).join(', ')||'нет'}`,`Последние трансферы: ${deals.map(t=>`${t.playerName}: ${t.fromClub} → ${t.toClub} (${money(t.fee)})`).join(' | ')||'нет'}`].join('\n'));};
  // Historical data import: Transfermarkt-derived squads, player profiles and dated market values.
  function parseCSV(text){
    const lines=text.replace(/^\uFEFF/,'').split(/\r?\n/).filter(x=>x.trim());if(!lines.length)return [];
    const delimiter=(lines[0].match(/;/g)||[]).length>(lines[0].match(/,/g)||[]).length?';':',';
    const parseLine=line=>{const out=[];let cur='',q=false;for(let i=0;i<line.length;i++){const ch=line[i];if(ch==='"'){if(q&&line[i+1]==='"'){cur+='"';i++;}else q=!q;}else if(ch===delimiter&&!q){out.push(cur.trim());cur='';}else cur+=ch;}out.push(cur.trim());return out;};
    const headers=parseLine(lines.shift()).map(h=>h.toLowerCase().trim().replace(/[^a-z0-9_]/g,''));
    return lines.map(line=>{const cells=parseLine(line);const row={};headers.forEach((h,i)=>row[h]=cells[i]||'');return row;});
  }
  const normName=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
  const firstField=(r,keys)=>{for(const k of keys){const v=r?.[k];if(v!==undefined&&v!==null&&String(v).trim()!=='')return v;}return '';};
  function parseNumeric(v){if(v===undefined||v===null||v==='')return null;const n=Number(String(v).replace(/[ €£$,%]/g,'').replace(',','.'));return Number.isFinite(n)?n:null;}
  function parseMarketValueMillions(row){
    const eur=firstField(row,['market_value_in_eur','market_value_eur','value_eur']);
    if(eur!==''){const n=Number(String(eur).replace(/[ €£$,]/g,''));return Number.isFinite(n)&&n>0?n/1000000:null;}
    const raw=firstField(row,['market_value','marketvalue','value']);if(raw==='')return null;
    const text=String(raw).toLowerCase().replace(/\s/g,'').replace(/,/g,'.');let n=parseFloat(text.replace(/[^0-9.\-]/g,''));if(!Number.isFinite(n))return null;
    if(/bn|billion|млрд/.test(text))n*=1000;else if(/k|thousand|тыс/.test(text))n/=1000;else if(/m|mn|million|млн/.test(text)){}else if(Math.abs(n)>1000)n/=1000000;
    return n>0?n:null;
  }
  function ageAt2018(dob){
    if(!dob)return null;let d=new Date(dob);
    if(isNaN(d)){const m=String(dob).match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);if(m)d=new Date(Date.UTC(+m[3],+m[2]-1,+m[1]));}
    if(isNaN(d))return null;const target=new Date(Date.UTC(2018,8,1));let a=target.getUTCFullYear()-d.getUTCFullYear();if(target.getUTCMonth()<d.getUTCMonth()||(target.getUTCMonth()===d.getUTCMonth()&&target.getUTCDate()<d.getUTCDate()))a--;return a>0&&a<60?a:null;
  }
  function mapPosition(position,subPosition=''){
    const raw=String(position||'').trim().toUpperCase();
    const fifa={GK:'ВРТ',CB:'ЦЗ',LCB:'ЦЗ',RCB:'ЦЗ',LB:'ЛЗ',LWB:'ЛЗ',RB:'ПЗ',RWB:'ПЗ',CDM:'ОПЗ',LDM:'ОПЗ',RDM:'ОПЗ',CM:'ЦП',LCM:'ЦП',RCM:'ЦП',LM:'ЛВ',RM:'ПВ',CAM:'АПЗ',LAM:'АПЗ',RAM:'АПЗ',LW:'ЛВ',RW:'ПВ',LF:'ФРВ',RF:'ФРВ',CF:'ФРВ',ST:'НАП',LS:'НАП',RS:'НАП'};
    const tokens=raw.split(/[;,/|]+/).map(x=>x.trim()).filter(Boolean);for(const token of tokens){if(fifa[token])return fifa[token];}
    if(fifa[raw])return fifa[raw];
    const x=normName(`${position} ${subPosition}`);
    if(D.youthPositions.includes(position))return position;
    if(/goalkeeper|goal keeper/.test(x))return 'ВРТ';
    if(/left back|leftback|left wing back/.test(x))return 'ЛЗ';
    if(/right back|rightback|right wing back/.test(x))return 'ПЗ';
    if(/centre back|center back|centreback|centerback|central defender/.test(x))return 'ЦЗ';
    if(/defensive midfield|defensive midfielder|defensive mid|holding midfielder/.test(x))return 'ОПЗ';
    if(/attacking midfield|attacking midfielder|attacking mid/.test(x))return 'АПЗ';
    if(/central midfield|central midfielder|midfielder/.test(x))return 'ЦП';
    if(/left winger|left wing/.test(x))return 'ЛВ';if(/right winger|right wing/.test(x))return 'ПВ';
    if(/second striker|shadow striker|support striker/.test(x))return 'ФРВ';
    if(/centre forward|center forward|striker|forward|attack/.test(x))return 'НАП';
    if(/defender|defence/.test(x))return 'ЦЗ';if(/winger/.test(x))return 'ЛВ';return 'ЦП';
  }
  const clubAliases={
    'brighton and hove albion':'Brighton','brighton hove albion':'Brighton','tottenham hotspur':'Tottenham','wolverhampton wanderers':'Wolverhampton','west ham united':'West Ham',
    'fc bayern munchen':'Bayern Munich','bayern munich':'Bayern Munich','borussia monchengladbach':'Borussia Monchengladbach','vfb stuttgart':'Stuttgart','1 fc nurnberg':'Nurnberg','fc nurnberg':'Nurnberg','fortuna dusseldorf':'Fortuna Dusseldorf','1 fc koln':'FC Koln','fc koln':'FC Koln','hertha bsc':'Hertha Berlin','fc schalke 04':'Schalke 04','tsg 1899 hoffenheim':'Hoffenheim','bayer 04 leverkusen':'Bayer Leverkusen','sc freiburg':'Freiburg','fc augsburg':'Augsburg',
    'fc barcelona':'Barcelona','atletico madrid':'Atletico Madrid','real betis balompie':'Real Betis','athletic club':'Athletic Bilbao','real sociedad':'Real Sociedad','rc celta de vigo':'Celta Vigo','deportivo alaves':'Deportivo Alaves','ud levante':'Levante','villarreal cf':'Villarreal','sevilla fc':'Sevilla','valencia cf':'Valencia',
    'internazionale':'Inter','fc internazionale milano':'Inter','ac milan':'AC Milan','as roma':'Roma','ssc napoli':'Napoli','juventus fc':'Juventus','ss lazio':'Lazio','atalanta bc':'Atalanta','uc sampdoria':'Sampdoria','acf fiorentina':'Fiorentina',
    'paris saint germain':'Paris Saint-Germain','paris saint-germain':'Paris Saint-Germain','olympique lyonnais':'Lyon','olympique de marseille':'Marseille','as monaco':'Monaco','losc lille':'Lille','stade rennais':'Rennes','as saint etienne':'Saint-Etienne',
    'psv':'PSV Eindhoven','psv eindhoven':'PSV Eindhoven','afc ajax':'Ajax','feyenoord rotterdam':'Feyenoord','az alkmaar':'AZ Alkmaar','fc porto':'Porto','sl benfica':'Benfica','sporting clube de portugal':'Sporting CP','sporting cp':'Sporting CP'
  };
  function findWorldClub(rawName,leagueName=''){
    if(!rawName)return null;const raw=String(rawName).trim(),key=normName(raw),alias=clubAliases[key]||raw,ak=normName(alias);
    let club=world.clubs.find(c=>normName(c.name)===ak||normName(c.name)===key);
    if(!club)club=world.clubs.find(c=>normName(c.name).includes(ak)||ak.includes(normName(c.name))||normName(c.name).includes(key)||key.includes(normName(c.name)));
    if(!club&&leagueName){const lk=normName(leagueName);const leagues=D.leagues.filter(l=>lk.includes(normName(l.name))||normName(l.name).includes(lk));if(leagues.length===1)club=world.clubs.find(c=>c.leagueId===leagues[0].id&&normName(c.name).includes(ak));}
    return club||null;
  }
  function getPlayerName(r){return String(firstField(r,['player_name','playername','long_name','longname','name','full_name','fullname','player','short_name'])).trim();}
  function localizedNationality(value){const raw=String(value||'Не указано').trim();if(!raw)return 'Не указано';const aliases=D.nationalityAliases||{};if(aliases[raw])return aliases[raw];const key=normName(raw);const found=Object.entries(aliases).find(([k])=>normName(k)===key);return found?found[1]:raw;}
  function parseEuroAmount(v){if(v===undefined||v===null||v==='')return null;const s=String(v).toLowerCase().replace(/\s/g,'').replace(/,/g,'.');let n=parseFloat(s.replace(/[^0-9.]/g,''));if(!Number.isFinite(n))return null;if(/bn|billion|млрд/.test(s))n*=1e9;else if(/m|mn|million|млн/.test(s))n*=1e6;else if(/k|thousand|тыс/.test(s))n*=1e3;return Math.round(n);}
  function getAge(r){const dob=firstField(r,['date_of_birth','dateofbirth','dob','birth_date']);return ageAt2018(dob)||parseNumeric(firstField(r,['age','age_on_1_september','age_on_september_1']))||randCSV();}
  function getHeight(r){const raw=String(firstField(r,['height_in_cm','height_cm','height']));if(!raw)return null;const imp=raw.match(/(\d)\s*['’]\s*(\d{1,2})/);if(imp)return Math.round((Number(imp[1])*12+Number(imp[2]))*2.54);let n=parseFloat(raw.replace(',','.').replace(/[^0-9.]/g,''));if(!Number.isFinite(n))return null;if(n>100&&n<230)return n;if(n>1.4&&n<2.3)return Math.round(n*100);return null;}
  function getWeight(r){const raw=String(firstField(r,['weight_kg','weight']));if(!raw)return null;const n=parseFloat(raw.replace(',','.').replace(/[^0-9.]/g,''));if(!Number.isFinite(n))return null;return /lbs|lb/i.test(raw)?Math.round(n*.453592):Math.round(n);}
  function getStatsFromRow(r){
    const st={};const fields={apps:['appearances','apps','games','matches'],starts:['starts','starting_appearances'],goals:['goals','goal'],assists:['assists','assists_total'],minutes:['minutes','minutes_played','time'],yellow:['yellow_cards','yellow','yellows'],red:['red_cards','red'],cleanSheets:['clean_sheets','cleansheets']};
    Object.entries(fields).forEach(([k,keys])=>{const n=parseNumeric(firstField(r,keys));if(n!==null)st[k]=n;});
    const avg=parseNumeric(firstField(r,['avg_rating','average_rating','rating_avg']));if(avg!==null){st.avgRating=avg;st.totalRating=avg*(st.apps||0);}
    return st;
  }
  function importPlayerRows(rows,source='csv-import'){
    let added=0,updated=0,skipped=0;const clubCounts={};
    rows.forEach(r=>{
      const name=getPlayerName(r);if(!name){skipped++;return;}
      const rawClub=String(firstField(r,['club_name','club','current_club_name','team','team_name'])).trim();const leagueName=String(firstField(r,['league_name','league','competition']));const club=findWorldClub(rawClub,leagueName);
      const tmId=source==='fifa19'?null:(String(firstField(r,['player_id','transfermarkt_id','tm_id'])||'').trim()||null);
      const fifaId=source==='fifa19'?String(firstField(r,['sofifa_id','id','fifa_id'])||'').trim()||null:null;
      const position=mapPosition(String(firstField(r,['sub_position','subposition','position','pos'])),String(firstField(r,['position_group','positiongroup'])));
      const age=Math.max(14,Math.min(42,getAge(r)));const nationality=localizedNationality(firstField(r,['nationality','nation','country_of_citizenship','country','nationalities','nationality_name']));
      const value=parseMarketValueMillions(r),height=getHeight(r),foot=String(firstField(r,['foot','preferred_foot','preferredfoot']));
      const stats=getStatsFromRow(r);const hasStats=Object.keys(stats).length>0;const fifaRating=source==='fifa19'?parseNumeric(firstField(r,['overall','overall_rating','ovr','rating'])):null;const fifaPotential=source==='fifa19'?parseNumeric(firstField(r,['potential','potential_rating'])):null;const fifaWage=source==='fifa19'?parseEuroAmount(firstField(r,['wage','wage_eur'])):null;const weight=getWeight(r);
      const key=normName(name),clubKey=club?.id||normName(rawClub);
      let existing=(tmId?world.players.find(p=>String(p.transfermarktId||'')===tmId):null);
      if(!existing)existing=world.players.find(p=>normName(p.name)===key&&((club&&p.clubId===club.id)||(!club&&(!rawClub||normName(p.clubName)===clubKey))));
      const shirt=parseNumeric(firstField(r,['shirt_number','shirtnumber','number','squad_number']));
      const statsSource={...stats,source:source==='matchday-nightly-squads'?'Matchday Nightly':'Transfermarkt-derived'};
      if(existing){
        if(tmId)existing.transfermarktId=tmId;
        if(rawClub){existing.clubName=club?.name||rawClub;if(club){existing.clubId=club.id;existing.leagueId=club.leagueId;existing.leagueName=club.league;}}
        if(nationality!=='Не указано')existing.nationality=nationality;
        if(position)existing.position=position;
        if(age)existing.age=age;
        if(height)existing.height=height;
        if(weight)existing.weight=weight;
        if(foot)existing.foot=foot;
        if(source==='fifa19'){
          existing.fifaId=fifaId||existing.fifaId;
          existing.fifaOverall=fifaRating||existing.fifaOverall;
          existing.fifaPotential=fifaPotential||existing.fifaPotential;
          existing.fifaValue=value||existing.fifaValue;
          existing.fifaWage=fifaWage||existing.fifaWage;
          existing.fifaSource='FIFA 19 Complete Player Dataset';
          // FIFA game attributes are stored as a second opinion, never as a Transfermarkt valuation.
          const existingSource=String(existing.source||'');
          if(!existing.transfermarktId&&!existingSource.toLowerCase().includes('transfermarkt')&&!['curated-2018','custom'].includes(existingSource)){
            existing.rating=fifaRating||existing.rating;
            existing.potential=fifaPotential||existing.potential;
            existing.wage=fifaWage||existing.wage;
            existing.source='fifa19';
            if(value&&(!existing.marketValueSource||existing.marketValueSource==='FIFA 19 database')){
              existing.value=value;existing.marketValueSource='FIFA 19 database value (not Transfermarkt)';existing.marketValueDate='FIFA 19 · 2018';
            }
          }
        }else if(value){
          existing.value=value;
          existing.marketValueDate=String(firstField(r,['market_value_date','valuation_date','date'])||'2018/19');
          existing.marketValueSource='Transfermarkt';
          existing.historicalMarketValue={value,date:existing.marketValueDate,source:'Transfermarkt'};
        }
        if(shirt)existing.shirtNumber=shirt;
        if(hasStats)existing.historicalStats={...(existing.historicalStats||{}),...statsSource,season:'2018/19'};
        if(source.startsWith('transfermarkt'))existing.source='transfermarkt-squad-2018';
        else if(source==='fifa19'&&!existing.transfermarktId&&!String(existing.source||'').toLowerCase().includes('transfermarkt')&&!['curated-2018','custom'].includes(String(existing.source||'')))existing.source='fifa19';
        else if(source==='matchday-nightly-squads')existing.source=existing.source||source;
        updated++;if(club)clubCounts[club.id]=(clubCounts[club.id]||0)+1;return;
      }
      const estimate=fifaRating|| (value?Math.max(1,Math.min(98,Math.round(53+Math.log10(value+0.1)*8+(age<21?4:0)))):guessCSVRating(position));
      const player=E.createPlayer({name,age,nationality,position,clubId:club?.id||null,clubName:club?.name||rawClub||'Без клуба',leagueId:club?.leagueId||null,leagueName:club?.league||leagueName,transfermarktId:tmId,fifaId,fifaOverall:fifaRating||null,fifaPotential:fifaPotential||null,fifaValue:source==='fifa19'?value||null:null,fifaWage:fifaWage||null,fifaSource:source==='fifa19'?'FIFA 19 Complete Player Dataset':null,shirtNumber:shirt||null,height:height||undefined,weight:weight||undefined,foot:foot||undefined,rating:estimate,potential:fifaPotential||undefined,value:value||undefined,wage:fifaWage||undefined,marketValueSource:source==='fifa19'?'FIFA 19 database':(value?'Transfermarkt':null),marketValueDate:value?(source==='fifa19'?'2018/19 · FIFA 19':String(firstField(r,['market_value_date','valuation_date','date'])||'2018/19')):null,historicalMarketValue:(value&&source!=='fifa19')?{value,date:String(firstField(r,['market_value_date','valuation_date','date'])||'2018/19'),source:'Transfermarkt'}:null,historicalStats:hasStats?{...statsSource,season:'2018/19'}:null,source,isYouth:age<21});
      world.players.push(player);added++;if(club)clubCounts[club.id]=(clubCounts[club.id]||0)+1;
    });
    // Once a club has a full historical roster, remove only generated placeholders for that club.
    const fullClubs=new Set(Object.entries(clubCounts).filter(([id,n])=>world.players.filter(p=>p.clubId===id&&!String(p.source||'').startsWith('generated')).length>=14).map(([id])=>id));
    if(fullClubs.size)world.players=world.players.filter(p=>!(fullClubs.has(p.clubId)&&String(p.source||'').startsWith('generated')));
    return {added,updated,skipped,clubs:Object.keys(clubCounts).length};
  }
  function importTransfermarktValuations(rows){
    const latest=new Map();let outside=0;
    rows.forEach(r=>{const id=String(firstField(r,['player_id','transfermarkt_id','tm_id'])||'').trim();const date=String(firstField(r,['date','valuation_date','market_value_date'])||'');const value=parseMarketValueMillions(r);if(!id||!value)return;
      if(date){const dt=new Date(date);if(!isNaN(dt)&&(dt<new Date('2018-06-01')||dt>new Date('2019-06-30'))){outside++;return;}}
      const prev=latest.get(id);if(!prev||String(date)>String(prev.date))latest.set(id,{value,date});
    });
    let updated=0,unmatched=0;latest.forEach((v,id)=>{const p=world.players.find(x=>String(x.transfermarktId||'')===id);if(!p){unmatched++;return;}p.value=v.value;p.marketValueDate=v.date||'2018/19';p.marketValueSource='Transfermarkt historical valuation';p.historicalMarketValue={value:v.value,date:v.date||'2018/19',source:'Transfermarkt'};updated++;});
    return {updated,unmatched,outside,records:latest.size};
  }
  function importTransfermarktClubs(rows){
    world.tmClubMap=world.tmClubMap||{};let count=0;
    rows.forEach(r=>{const id=String(firstField(r,['club_id','id'])||'').trim(),name=String(firstField(r,['name','club_name'])||'').trim();if(id&&name){world.tmClubMap[id]=name;count++;}});
    return count;
  }
  function importTransfermarktProfiles(rows){
    let attached=0,unmatched=0,stored=0,created=0;const byName=new Map(),byTmId=new Map();
    world.players.forEach(x=>{if(x.transfermarktId)byTmId.set(String(x.transfermarktId),x);if(!String(x.source||'').startsWith('generated')){const k=normName(x.name);if(!byName.has(k))byName.set(k,[]);byName.get(k).push(x);}});
    rows.forEach(r=>{
      const name=getPlayerName(r);if(!name)return;
      const id=String(firstField(r,['player_id','transfermarkt_id','tm_id','id'])||'').trim();if(!id)return;
      const dob=String(firstField(r,['date_of_birth','dob'])||'');
      const nationality=localizedNationality(firstField(r,['country_of_citizenship','nationality']));
      const rawPosition=String(firstField(r,['position','pos'])||''),rawSubPosition=String(firstField(r,['sub_position','subposition'])||'');
      const height=getHeight(r)||null,rawFoot=String(firstField(r,['foot','preferred_foot'])||''),foot=/left/i.test(rawFoot)?'Левая':/both|ambidex/i.test(rawFoot)?'Амбидекстер':/right/i.test(rawFoot)?'Правая':rawFoot;
      const url=String(firstField(r,['url','profile_url'])||''),imageUrl=String(firstField(r,['image_url','image'])||'');
      const currentClubName=String(firstField(r,['current_club_name','club_name','club'])||''),currentClubId=String(firstField(r,['current_club_id','club_id'])||'');
      const currentValueMillions=parseMarketValueMillions(r),currentValueEur=Number.isFinite(currentValueMillions)?Math.round(currentValueMillions*1000000):null;
      const candidates=byName.get(normName(name))||[];
      let player=byTmId.get(id)||null;
      if(!player&&currentClubName){const exact=candidates.filter(x=>normName(x.clubName)===normName(currentClubName));if(exact.length===1)player=exact[0];}
      if(!player&&candidates.length===1)player=candidates[0];
      if(player){
        player.transfermarktId=id;byTmId.set(id,player);player.age=ageAt2018(dob)||player.age;player.nationality=nationality||player.nationality;player.height=height||player.height;player.foot=foot||player.foot;
        player.transfermarktProfileUrl=url||player.transfermarktProfileUrl||'';player.transfermarktCurrentClubName=currentClubName||player.transfermarktCurrentClubName||'';player.transfermarktCurrentClubId=currentClubId||player.transfermarktCurrentClubId||'';
        player.transfermarktDOB=dob||player.transfermarktDOB||'';player.transfermarktRawPosition=rawPosition||player.transfermarktRawPosition||'';player.transfermarktSubPosition=rawSubPosition||player.transfermarktSubPosition||'';
        if(currentValueEur)player.currentMarketValueEur=currentValueEur;if(imageUrl&&!player.avatar)player.transfermarktImageUrl=imageUrl;
        if(!['curated-2018','custom'].includes(String(player.source||'')))player.source='transfermarkt-player-profile';
        attached++;
      }else{
        // A profile's CURRENT club/value are never treated as 2018/19 facts. Historical appearances and dated valuations fill those fields later.
        const estimatedRating=clamp(Math.round(currentValueMillions>0?60+Math.log10(currentValueMillions+.1)*8:58),45,90),age=ageAt2018(dob)||25;
        player=E.createPlayer({name,transfermarktId:id,age,nationality:nationality||'Не указано',position:mapPosition(rawSubPosition,rawPosition),clubId:null,clubName:'Без клуба',rating:estimatedRating,potential:Math.min(96,estimatedRating+(age<23?rand(5,15):rand(0,8))),source:'transfermarkt-player-profile',height:height||undefined,foot:foot||undefined});
        player.transfermarktProfileUrl=url;player.transfermarktCurrentClubName=currentClubName;player.transfermarktCurrentClubId=currentClubId;player.transfermarktDOB=dob;player.currentMarketValueEur=currentValueEur;player.transfermarktImageUrl=imageUrl;player.transfermarktRawPosition=rawPosition;player.transfermarktSubPosition=rawSubPosition;player.ratingSource='Игровая оценка модели · профиль Transfermarkt';
        world.players.push(player);byTmId.set(id,player);const key=normName(name);if(!byName.has(key))byName.set(key,[]);byName.get(key).push(player);created++;
      }
      stored++;
    });
    return {attached,unmatched,stored,created};
  }
  function importHistoricalAppearanceRoster(statsMap){
    let matched=0,created=0,unmatched=0,linkedClubs=0;const realByClub=new Map(),byTmId=new Map();
    world.players.forEach(p=>{if(p.transfermarktId)byTmId.set(String(p.transfermarktId),p);});
    statsMap.forEach(entry=>{
      const clubRows=Object.values(entry.clubs||{}).sort((a,b)=>(b.minutes||0)-(a.minutes||0)||(b.apps||0)-(a.apps||0));
      const best=clubRows[0]||{apps:entry.apps||0,goals:entry.goals||0,assists:entry.assists||0,minutes:entry.minutes||0,yellow:entry.yellow||0,red:entry.red||0};
      const tmClubName=best.clubId?String(world.tmClubMap?.[String(best.clubId)]||''):'';
      const club=tmClubName?findWorldClub(tmClubName):null;
      let player=entry.id?byTmId.get(String(entry.id))||null:null;
      const profile=world.tmPlayerProfiles?.[String(entry.id)]||player||{};
      if(!player&&club&&entry.name){const candidates=world.players.filter(x=>x.clubId===club.id&&normName(x.name)===normName(entry.name)&&!String(x.source||'').startsWith('generated'));if(candidates.length===1)player=candidates[0];}
      if(!player&&club){
        const age=ageAt2018(profile.dob||profile.transfermarktDOB)||Number(profile.age)||25,position=mapPosition(profile.subPosition||profile.transfermarktSubPosition||'',profile.position||profile.transfermarktRawPosition||'')||profile.position||'ЦП';
        const rating=Math.max(48,Math.min(86,Math.round(club.power-rand(7,19))));
        player=E.createPlayer({name:entry.name||profile.name,transfermarktId:entry.id,age,nationality:localizedNationality(profile.nationality)||'Не указано',position,clubId:club.id,clubName:club.name,leagueId:club.leagueId,leagueName:club.league,foot:profile.foot||undefined,height:profile.height||undefined,rating,potential:Math.min(95,rating+rand(1,12)),source:'transfermarkt-appearance-2018',isYouth:age<21});
        player.transfermarktProfileUrl=profile.url||player.transfermarktProfileUrl||'';world.players.push(player);if(entry.id)byTmId.set(String(entry.id),player);created++;
      }
      if(!player){unmatched++;return;}
      if(entry.id&&!player.transfermarktId)player.transfermarktId=String(entry.id);
      if(profile.dob||profile.transfermarktDOB)player.age=ageAt2018(profile.dob||profile.transfermarktDOB)||player.age;
      if(profile.nationality&&profile.nationality!=='Не указано')player.nationality=localizedNationality(profile.nationality);
      if(profile.position||profile.subPosition||profile.transfermarktRawPosition||profile.transfermarktSubPosition)player.position=mapPosition(profile.subPosition||profile.transfermarktSubPosition||'',profile.position||profile.transfermarktRawPosition||'')||player.position;
      if(profile.height)player.height=profile.height;if(profile.foot)player.foot=profile.foot;
      if(profile.url||profile.transfermarktProfileUrl)player.transfermarktProfileUrl=profile.url||profile.transfermarktProfileUrl;
      if(club){player.clubId=club.id;player.clubName=club.name;player.leagueId=club.leagueId;player.leagueName=club.league;realByClub.set(club.id,(realByClub.get(club.id)||0)+1);linkedClubs++;}
      const seasonTotals=clubRows.reduce((acc,row)=>{['apps','goals','assists','minutes','yellow','red'].forEach(k=>acc[k]+=(Number(row[k])||0));return acc;},{apps:0,goals:0,assists:0,minutes:0,yellow:0,red:0});
      player.historicalStats={...(player.historicalStats||{}),season:'2018/19',source:'Transfermarkt appearances',...seasonTotals};
      player.historicalClubs=clubRows.filter(x=>x.clubName).map(x=>({club:x.clubName,apps:x.apps||0,minutes:x.minutes||0}));
      matched++;
    });
    // If a club now has a genuine historical squad, remove only its generated stand-ins; refill any remaining squad spots afterwards.
    const fullClubs=new Set([...realByClub.entries()].filter(([clubId])=>world.players.filter(p=>p.clubId===clubId&&!String(p.source||'').startsWith('generated')).length>=14).map(([clubId])=>clubId));
    if(fullClubs.size)world.players=world.players.filter(p=>!(fullClubs.has(p.clubId)&&String(p.source||'').startsWith('generated')));
    E.ensureWorldSquads(world);
    // The player profile fields needed for historical players have now been copied onto player records.
    if(world.tmPlayerProfiles)delete world.tmPlayerProfiles;
    return {matched,created,unmatched,linkedClubs:realByClub.size};
  }
  function isSeason2018Date(value){
    const d=String(value||'').slice(0,10);
    if(!d)return false;
    // European 2018/19 season; a little June/July buffer covers early transfers and pre-season records.
    return d>='2018-06-01'&&d<='2019-07-31';
  }
  function playerByTransfermarktId(id,name=''){
    const key=String(id||'').trim();
    let player=key?world.players.find(p=>String(p.transfermarktId||'')===key):null;
    if(!player&&name){const list=world.players.filter(p=>normName(p.name)===normName(name));if(list.length===1)player=list[0];}
    if(player&&key&&!player.transfermarktId)player.transfermarktId=key;
    return player||null;
  }
  function importTransfermarktAppearances(rows){
    const totals=new Map();let accepted=0,unmatched=0;
    rows.forEach(r=>{
      const date=String(firstField(r,['date','match_date'])||'');const season=String(firstField(r,['season','transfer_season'])||'');
      if(date?!isSeason2018Date(date):!/^2018\s*[/\-]\s*19$/.test(season))return;
      const id=String(firstField(r,['player_id','transfermarkt_id'])||'').trim();const name=String(firstField(r,['player_name','name'])||'');if(!id&&!name)return;
      const key=id||normName(name);const v=totals.get(key)||{id,name,apps:0,goals:0,assists:0,minutes:0,yellow:0,red:0};
      v.apps++;v.goals+=parseNumeric(firstField(r,['goals']))||0;v.assists+=parseNumeric(firstField(r,['assists']))||0;v.minutes+=parseNumeric(firstField(r,['minutes_played','minutes']))||0;v.yellow+=parseNumeric(firstField(r,['yellow_cards']))||0;v.red+=parseNumeric(firstField(r,['red_cards']))||0;totals.set(key,v);accepted++;
    });
    let matched=0;
    totals.forEach(v=>{const p=playerByTransfermarktId(v.id,v.name);if(!p){unmatched++;return;}p.historicalStats={...(p.historicalStats||{}),season:'2018/19',source:'Transfermarkt appearances',apps:v.apps,goals:v.goals,assists:v.assists,minutes:v.minutes,yellow:v.yellow,red:v.red};matched++;});
    return {rows:accepted,players:totals.size,matched,unmatched};
  }
  function importTransfermarktTransfers(rows){
    let accepted=0,matched=0,unmatched=0;
    rows.forEach(r=>{
      const date=String(firstField(r,['transfer_date','date'])||'');const season=String(firstField(r,['transfer_season','season'])||'');
      if(date?!isSeason2018Date(date):!/^2018\s*[/\-]\s*19$/.test(season))return;
      const id=String(firstField(r,['player_id','transfermarkt_id'])||'').trim();const name=String(firstField(r,['player_name','name'])||'');
      const p=playerByTransfermarktId(id,name);if(!p){unmatched++;return;}
      p.historicalTransfers=p.historicalTransfers||[];
      const entry={date,from:String(firstField(r,['from_club_name','from_club'])||'Неизвестно'),to:String(firstField(r,['to_club_name','to_club'])||'Неизвестно'),feeEur:parseNumeric(firstField(r,['transfer_fee','fee'])),valueEur:parseNumeric(firstField(r,['market_value_in_eur']))||0,season:'2018/19',source:'Transfermarkt'};
      if(!p.historicalTransfers.some(t=>t.date===entry.date&&t.from===entry.from&&t.to===entry.to)){p.historicalTransfers.push(entry);accepted++;matched++;}
    });
    return {accepted,matched,unmatched};
  }
  function handleImportedRows(rows){
    if(!rows.length)return 'Файл пуст.';const sample=rows[0],keys=Object.keys(sample);
    if(keys.includes('appearance_id')||keys.includes('minutes_played')){const v=new Map();rows.forEach(r=>{const date=String(firstField(r,['date','match_date'])||'');if(!isSeason2018Date(date))return;const id=String(firstField(r,['player_id','transfermarkt_id'])||'').trim(),name=String(firstField(r,['player_name','name'])||'').trim();if(!id&&!name)return;const key=id||normName(name),entry=v.get(key)||{id,name,clubs:{}};const clubId=String(firstField(r,['player_club_id','club_id'])||'').trim(),clubKey=clubId||'unknown',c=entry.clubs[clubKey]||{clubId,clubName:world.tmClubMap?.[clubId]||'',apps:0,goals:0,assists:0,minutes:0,yellow:0,red:0};c.apps++;c.goals+=parseNumeric(firstField(r,['goals']))||0;c.assists+=parseNumeric(firstField(r,['assists']))||0;c.minutes+=parseNumeric(firstField(r,['minutes_played','minutes']))||0;c.yellow+=parseNumeric(firstField(r,['yellow_cards']))||0;c.red+=parseNumeric(firstField(r,['red_cards']))||0;entry.clubs[clubKey]=c;v.set(key,entry);});const result=importHistoricalAppearanceRoster(v);save();return `Transfermarkt appearances 2018/19: ${result.matched} игроков сопоставлено, ${result.created} добавлено, ${result.unmatched} не найдено.`;}
    if(keys.includes('transfer_date')||keys.includes('transfer_fee')){const v=importTransfermarktTransfers(rows);save();return `Transfermarkt transfers 2018/19: ${v.matched} переходов привязано, ${v.unmatched} игроков не найдено.`;}
    if(keys.includes('market_value_in_eur')||keys.includes('market_value_eur')){if(keys.includes('player_id')&&!getPlayerName(sample)){const v=importTransfermarktValuations(rows);save();return `Transfermarkt valuations: обновлено ${v.updated}, не найдено ${v.unmatched}; учтены датированные оценки сезона 2018/19.`;}}
    if(keys.includes('club_id')&&keys.includes('name')&&(keys.includes('squad_size')||keys.includes('total_market_value'))){const n=importTransfermarktClubs(rows);save();return `Привязано идентификаторов клубов Transfermarkt: ${n}.` ;}
    if(keys.includes('player_id')&&getPlayerName(sample)&&keys.includes('date_of_birth')){const v=importTransfermarktProfiles(rows);save();return `Профили Transfermarkt: привязано ${v.attached}, без точного совпадения ${v.unmatched}. Текущая стоимость из players.csv намеренно не применялась к 2018/19.`;}
    const r=importPlayerRows(rows,'transfermarkt-csv');save();return `Импортировано: ${r.added} · обновлено: ${r.updated} · пропущено: ${r.skipped} · клубов: ${r.clubs}.`;
  }
  function parseCSVRecord(line,delimiter){
    const out=[];let cur='',quoted=false;
    for(let i=0;i<line.length;i++){const ch=line[i];if(ch==='"'){if(quoted&&line[i+1]==='"'){cur+='"';i++;}else quoted=!quoted;}else if(ch===delimiter&&!quoted){out.push(cur.trim());cur='';}else cur+=ch;}
    out.push(cur.trim());return out;
  }
  function detectCSVKind(headers){
    const has=k=>headers.includes(k);
    if(has('appearance_id')||has('minutes_played'))return 'appearances';
    if(has('transfer_date')||has('transfer_fee'))return 'transfers';
    if(has('player_id')&&(has('market_value_in_eur')||has('market_value_eur'))&&!has('name')&&!has('player_name'))return 'valuations';
    if(has('player_id')&&(has('name')||has('player_name'))&&has('date_of_birth'))return 'profiles';
    if(has('club_id')&&has('name')&&(has('squad_size')||has('total_market_value')||has('domestic_competition_id')||has('stadium_name')))return 'clubs';
    return 'squads';
  }
  async function importCSVFile(file,options={}){
    if(!file)return {success:false,error:'empty-file'};const status=$('#importStatus');
    try{
      if(status)status.textContent=`Читаю ${file.name} потоково…`;
      let stream=file.stream();
      if(file.name.toLowerCase().endsWith('.gz')){
        if(typeof DecompressionStream==='undefined')throw new Error('Этот браузер не поддерживает распаковку GZIP. Распакуй файл в CSV и импортируй его повторно.');
        stream=stream.pipeThrough(new DecompressionStream('gzip'));
      }
      const reader=stream.getReader(),decoder=new TextDecoder('utf-8');let buffer='',headers=null,delimiter=',',kind='squads',batch=[],rows=0;
      const statsMap=new Map(),valuesMap=new Map(),transfersMap=new Map();let result={added:0,updated:0,skipped:0,clubs:0,attached:0,unmatched:0,stored:0,created:0};
      const consume=part=>{
        if(kind==='profiles'){const v=importTransfermarktProfiles(part);result.attached+=v.attached;result.unmatched+=v.unmatched;result.stored+=v.stored;result.created+=v.created||0;}
        else if(kind==='squads'){const v=importPlayerRows(part,'transfermarkt-csv');result.added+=v.added;result.updated+=v.updated;result.skipped+=v.skipped;result.clubs+=v.clubs;}
        else if(kind==='valuations')part.forEach(r=>{const id=String(firstField(r,['player_id','transfermarkt_id','tm_id'])||'').trim(),date=String(firstField(r,['date','valuation_date','market_value_date'])||''),value=parseMarketValueMillions(r);if(!id||!value||!isSeason2018Date(date))return;const prev=valuesMap.get(id);if(!prev||date>prev.date)valuesMap.set(id,{value,date});});
        else if(kind==='appearances')part.forEach(r=>{
          const date=String(firstField(r,['date','match_date'])||'');if(!isSeason2018Date(date))return;
          const id=String(firstField(r,['player_id','transfermarkt_id'])||'').trim(),name=String(firstField(r,['player_name','name'])||'').trim();if(!id&&!name)return;
          const key=id||normName(name),entry=statsMap.get(key)||{id,name,clubs:{}};if(!entry.name&&name)entry.name=name;
          const clubId=String(firstField(r,['player_club_id','club_id'])||'').trim(),clubKey=clubId||'unknown';
          const v=entry.clubs[clubKey]||{clubId,clubName:world.tmClubMap?.[clubId]||'',apps:0,goals:0,assists:0,minutes:0,yellow:0,red:0};
          v.apps++;v.goals+=parseNumeric(firstField(r,['goals']))||0;v.assists+=parseNumeric(firstField(r,['assists']))||0;v.minutes+=parseNumeric(firstField(r,['minutes_played','minutes']))||0;v.yellow+=parseNumeric(firstField(r,['yellow_cards']))||0;v.red+=parseNumeric(firstField(r,['red_cards']))||0;
          if(!v.clubName&&clubId)v.clubName=world.tmClubMap?.[clubId]||'';entry.clubs[clubKey]=v;statsMap.set(key,entry);
        });
        else if(kind==='transfers')part.forEach(r=>{const date=String(firstField(r,['transfer_date','date'])||'');if(!isSeason2018Date(date))return;const id=String(firstField(r,['player_id','transfermarkt_id'])||'').trim(),name=String(firstField(r,['player_name','name'])||'');if(!id&&!name)return;const key=id||normName(name),arr=transfersMap.get(key)||[];arr.push({date,from:String(firstField(r,['from_club_name','from_club'])||'Неизвестно'),to:String(firstField(r,['to_club_name','to_club'])||'Неизвестно'),feeEur:parseNumeric(firstField(r,['transfer_fee','fee'])),valueEur:parseNumeric(firstField(r,['market_value_in_eur']))||0,season:'2018/19',source:'Transfermarkt'});transfersMap.set(key,arr);});
        else if(kind==='clubs'){result.clubs+=importTransfermarktClubs(part);}
      };
      const flush=()=>{if(batch.length){consume(batch);batch=[];}};
      const processRecord=record=>{
        const line=record.replace(/\r$/,'');if(!line.trim())return;
        if(!headers){delimiter=(line.match(/;/g)||[]).length>(line.match(/,/g)||[]).length?';':',';headers=parseCSVRecord(line,delimiter).map(h=>h.toLowerCase().trim().replace(/[^a-z0-9_]/g,''));kind=detectCSVKind(headers);return;}
        const cells=parseCSVRecord(line,delimiter),row={};headers.forEach((h,i)=>row[h]=cells[i]||'');batch.push(row);rows++;
      };
      while(true){
        const {value,done}=await reader.read();buffer+=decoder.decode(value||new Uint8Array(),{stream:!done});
        let ix;while((ix=buffer.indexOf('\n'))>=0){const record=buffer.slice(0,ix);buffer=buffer.slice(ix+1);processRecord(record);if(batch.length>=3500){flush();if(rows%35000<3500&&status)status.textContent=`${file.name}: обработано ${rows.toLocaleString('ru-RU')} строк…`;}}
        if(done)break;
      }
      if(buffer.trim())processRecord(buffer);flush();
      let finalMsg='';
      if(kind==='valuations'){let updated=0,unmatched=0;valuesMap.forEach((v,id)=>{const p=playerByTransfermarktId(id);if(!p){unmatched++;return;}p.value=v.value;p.marketValueDate=v.date;p.marketValueSource='Transfermarkt historical valuation';p.historicalMarketValue={value:v.value,date:v.date,source:'Transfermarkt'};updated++;});finalMsg=`исторические стоимости: ${updated} игроков обновлено, ${unmatched} ID не сопоставлено`;
      }else if(kind==='appearances'){const imported=importHistoricalAppearanceRoster(statsMap);finalMsg=`исторические выступления: ${imported.matched} игроков сопоставлено, ${imported.created} реальных игроков добавлено, ${imported.linkedClubs} клубов получили исторические записи, ${imported.unmatched} без клуба/профиля`;
      }else if(kind==='transfers'){let matched=0,unmatched=0;transfersMap.forEach((entries,key)=>{const first=entries[0],p=playerByTransfermarktId(key,first?.name);if(!p){unmatched++;return;}p.historicalTransfers=p.historicalTransfers||[];entries.forEach(t=>{if(!p.historicalTransfers.some(x=>x.date===t.date&&x.from===t.from&&x.to===t.to))p.historicalTransfers.push(t);});matched++;});finalMsg=`исторические переходы: ${matched} игроков обновлено, ${unmatched} не найдено`;
      }else if(kind==='profiles')finalMsg=`профили Transfermarkt: ${result.created} реальных игроков добавлено, ${result.attached} существующих профилей обновлено; текущий клуб и текущая стоимость не подставлялись в 2018/19`;
      else if(kind==='clubs')finalMsg=`идентификаторы клубов Transfermarkt: ${result.clubs} записей обработано`;
      else finalMsg=`составы: +${result.added}, обновлено ${result.updated}, пропущено ${result.skipped}, клубов ${result.clubs}`;
      save();if(!options.silent){renderDashboard();if(currentPage==='players')renderPlayers();if(currentPage==='clubs')renderClubs();}const message=`${file.name}: ${rows.toLocaleString('ru-RU')} строк · ${finalMsg}.`;if(status)status.textContent=message;if(!options.silent)toast(message);return {success:true,kind,rows,message};
    }catch(err){if(status)status.textContent=`Не удалось импортировать ${file.name}: ${err.message}`;if(!options.silent)toast('Не удалось прочитать файл.');console.error(err);return {success:false,error:err.message};}
  }
  async function importCSVFiles(files){
    const priority=name=>{const n=String(name||'').toLowerCase();if(n.startsWith('clubs'))return 0;if(n.startsWith('players'))return 1;if(n.startsWith('appearances'))return 2;if(n.startsWith('player_valuations')||n.startsWith('valuations'))return 3;if(n.startsWith('transfers'))return 4;return 5;};
    const list=Array.from(files||[]).sort((a,b)=>priority(a.name)-priority(b.name));
    for(const file of list)await importCSVFile(file);
  }
  async function loadTransfermarktSquads(options={}){
    if(!world)return {success:false,reason:'no-world'};
    const silent=!!options.silent,btn=$('#loadTransfermarktBtn'),status=$('#importStatus');if(btn)btn.disabled=true;if(status)status.textContent='Подключение к открытому историческому набору…';
    try{
      let csvFiles=[];let listingSource='GitHub API';
      try{
        const api='https://api.github.com/repos/ewenme/squads/contents/data/2018';const response=await fetch(api,{headers:{Accept:'application/vnd.github+json'}});if(!response.ok)throw new Error(`GitHub API: ${response.status}`);
        const files=await response.json();csvFiles=(Array.isArray(files)?files:[]).filter(f=>f.type==='file'&&/\.csv$/i.test(f.name)).map(f=>({name:f.name,download_url:f.download_url}));
      }catch(apiErr){
        listingSource='jsDelivr fallback';
        const response=await fetch('https://data.jsdelivr.com/v1/package/gh/ewenme/squads@master/flat');if(!response.ok)throw new Error(`GitHub API недоступен (${apiErr.message}), jsDelivr: ${response.status}`);
        const tree=await response.json();csvFiles=(tree.files||[]).filter(f=>/^\/data\/2018\/.*\.csv$/i.test(f.name)).map(f=>({name:f.name.split('/').pop(),download_url:`https://cdn.jsdelivr.net/gh/ewenme/squads@master${f.name}`}));
      }
      if(!csvFiles.length)throw new Error('В каталоге исторических составов не найдены CSV-файлы.');
      let total={added:0,updated:0,skipped:0,clubs:0},loaded=0,errors=[];
      for(const file of csvFiles){if(status)status.textContent=`Загружаю ${file.name} · ${loaded+1}/${csvFiles.length}…`;try{const res=await fetch(file.download_url);if(!res.ok)throw new Error(String(res.status));const rows=parseCSV(await res.text());const r=importPlayerRows(rows,'transfermarkt-squad-2018');total.added+=r.added;total.updated+=r.updated;total.skipped+=r.skipped;total.clubs+=r.clubs;loaded++;}catch(err){errors.push(`${file.name}: ${err.message}`);}}
      if(!loaded)throw new Error(errors.join('; ')||'CSV не удалось загрузить.');
      E.ensureWorldSquads(world);
      const real=countRealPlayers();world.realPlayerCount=real;world.realPlayerTargetMet=real>=501;
      world.realRosterSource={name:'ewenme/squads · Transfermarkt-derived',season:'2018/19',files:loaded,listingSource,realPlayers:real,loadedAt:Date.now()};
      if(!silent){save();renderDashboard();if(currentPage==='players')renderPlayers();renderClubs();}
      const msg=`Transfermarkt-derived 2018/19: новых ${total.added}, обновлено ${total.updated}, пропущено ${total.skipped}. Файлов: ${loaded}/${csvFiles.length} (${listingSource}). Реальных игроков: ${real}.`+(errors.length?` Не загружено: ${errors.length}.`:'');if(status)status.textContent=msg;if(!silent)toast(msg);
      return {success:true,...total,files:loaded,realPlayers:real,listingSource};
    }catch(err){const msg=`Автозагрузка не удалась: ${err.message}. Можно скачать CSV из репозитория вручную и загрузить через «Импорт CSV».`;if(status)status.textContent=msg;if(!silent)toast('Не удалось подключить историческую базу.');console.error(err);return {success:false,reason:err.message};}
    finally{if(btn)btn.disabled=false;}
  }
  async function loadTransfermarktFullDatabase(options={}){
    if(!world)return {success:false,reason:'no-world'};
    const btn=$('#loadTransfermarktFullBtn'),status=$('#importStatus');if(btn)btn.disabled=true;
    const base='https://pub-e682421888d945d684bcae8890b0ec20.r2.dev/data/';
    const files=[
      {name:'clubs.csv.gz',label:'справочник клубов'},
      {name:'players.csv.gz',label:'профили футболистов (50 000+)'},
      {name:'appearances.csv.gz',label:'исторические выступления 2018/19'},
      {name:'player_valuations.csv.gz',label:'исторические рыночные стоимости'},
      {name:'transfers.csv.gz',label:'исторические трансферы'}
    ];
    const loaded=[],errors=[];
    try{
      for(let i=0;i<files.length;i++){
        const item=files[i];if(status)status.textContent=`Transfermarkt Global · ${i+1}/${files.length}: ${item.label}…`;
        try{
          const response=await fetch(base+item.name,{cache:'force-cache'});if(!response.ok)throw new Error(`HTTP ${response.status}`);
          const fileLike={name:item.name,stream:()=>response.body};
          const result=await importCSVFile(fileLike,{silent:true});if(!result?.success)throw new Error(result?.error||'Ошибка импорта');
          loaded.push(item.name);
        }catch(err){errors.push(`${item.name}: ${err.message}`);if(item.name==='players.csv.gz')throw err;}
      }
      const real=countRealPlayers();world.realPlayerCount=real;world.realPlayerTargetMet=real>=501;
      world.transfermarktFullSource={name:'dcaribou/transfermarkt-datasets',loadedFiles:loaded.slice(),errors:errors.slice(),snapshot:'2026-07-06',realPlayers:real,loadedAt:Date.now()};
      E.ensureWorldSquads(world);save();prepareWorldUI();renderDashboard();renderPlayers();renderClubs();
      const msg=`Transfermarkt Global: файлов ${loaded.length}/5 · реальных профилей ${real.toLocaleString('ru-RU')} · ${real>=501?'цель 500+ достигнута':'нужно подключить резерв FIFA 19'}.`+(errors.length?` Ошибки: ${errors.join(' | ')}`:'');if(status)status.textContent=msg;if(!options.silent)toast(msg);
      return {success:loaded.includes('players.csv.gz'),loaded,errors,realPlayers:real};
    }catch(err){const msg=`Глобальная база Transfermarkt не завершила загрузку: ${err.message}. Можно импортировать CSV/GZIP вручную.`;if(status)status.textContent=msg;if(!options.silent)toast('Не удалось загрузить глобальную базу Transfermarkt.');return {success:false,reason:err.message,loaded,errors};}
    finally{if(btn)btn.disabled=false;}
  }
  function seasonIs2018(row){const raw=firstField(row,['season','season_name','season_start','year','season_year']);if(raw==='')return false;const s=String(raw).toLowerCase().replace(/[–—]/g,'-').replace(/\s/g,'');return s==='2018'||s==='2018/19'||s==='2018-19'||s==='2018/2019'||s==='2018-2019'||s.startsWith('2018/19')||s.startsWith('2018-19');}
  async function loadFifa19Dataset(options={}){
    if(!world)return {success:false,reason:'no-world'};
    const btn=$('#loadFifa19Btn'),status=$('#importStatus');if(btn)btn.disabled=true;if(status)status.textContent='Подключаю исторический датасет FIFA 19 (18 000+ записей)…';
    const urls=['https://raw.githubusercontent.com/dennymarcels/FIFA2019CompletePlayerDataset/master/data.csv','https://cdn.jsdelivr.net/gh/dennymarcels/FIFA2019CompletePlayerDataset@master/data.csv','https://raw.githubusercontent.com/yubialam/FIFA-19-complete-player-dataset/main/data.csv'];
    try{
      let csv='',used='';let lastError='';
      for(const url of urls){try{const response=await fetch(url,{cache:'force-cache'});if(!response.ok)throw new Error(`HTTP ${response.status}`);csv=await response.text();if(csv.length<100000)throw new Error('CSV слишком мал');used=url;break;}catch(err){lastError=err.message;}}
      if(!csv)throw new Error(lastError||'Источник FIFA 19 не ответил');
      const rows=parseCSV(csv);if(rows.length<500)throw new Error(`В файле обнаружено только ${rows.length} строк`);
      const normalized=rows.map(r=>({...r,player_name:r.name||r.longname||r.player_name,position:r.position||r.player_positions,club_name:r.club||r.club_name,nationality:r.nationality,market_value:r.value||r.value_eur,overall:r.overall,potential:r.potential}));
      const result=importPlayerRows(normalized,'fifa19');
      world.fifa19Source={name:'FIFA 19 Complete Player Dataset',rows:rows.length,added:result.added,updated:result.updated,url:used,loadedAt:Date.now()};
      E.ensureWorldSquads(world);save();prepareWorldUI();
      const real=countRealPlayers();world.realPlayerCount=real;world.realPlayerTargetMet=real>=501;
      const msg=`FIFA 19: строк ${rows.length.toLocaleString('ru-RU')}, добавлено ${result.added.toLocaleString('ru-RU')}, обновлено ${result.updated.toLocaleString('ru-RU')}. Реальных футболистов в текущей базе: ${real.toLocaleString('ru-RU')} из 501 требуемых.`;if(status)status.textContent=msg;if(!options.silent)toast(msg);renderDashboard();if(currentPage==='players')renderPlayers();if(currentPage==='clubs')renderClubs();return {success:true,rows:rows.length,...result,real};
    }catch(err){const msg=`FIFA 19 не удалось загрузить автоматически: ${err.message}. Скачай data.csv по ссылке FIFA 19 и импортируй через «Импорт CSV».`;if(status)status.textContent=msg;if(!options.silent)toast('Не удалось загрузить FIFA 19');console.error(err);return {success:false,reason:err.message};}
    finally{if(btn)btn.disabled=false;}
  }
  async function loadMatchdayNightly(){
    const btn=$('#loadMatchdayBtn'),status=$('#matchdayStatus');if(btn)btn.disabled=true;if(status)status.textContent='Загружаю историческую таблицу выступлений АПЛ…';
    try{
      const response=await fetch('https://matchdaynightly.com/api/open?part=squads',{cache:'no-store'});if(!response.ok)throw new Error(`HTTP ${response.status}`);const payload=await response.json();
      const rows=Array.isArray(payload)?payload:(payload.data||payload.rows||payload.squads||payload.results||[]);if(!Array.isArray(rows)||!rows.length)throw new Error('Источник не вернул строки состава.');
      const filtered=rows.filter(r=>seasonIs2018(r));if(!filtered.length)throw new Error('В открытом ответе не распознаны строки сезона 2018/19.');
      let added=0,updated=0,matched=0;
      filtered.forEach(r=>{
        const name=getPlayerName(r);if(!name)return;const clubName=String(firstField(r,['club','club_name','team','team_name']));const club=findWorldClub(clubName);const p=world.players.find(x=>normName(x.name)===normName(name)&&(club?x.clubId===club.id:true));
        const stats=getStatsFromRow(r);if(p){p.historicalStats={...(p.historicalStats||{}),...stats,season:'2018/19',source:'Matchday Nightly'};matched++;}else{const res=importPlayerRows([r],'matchday-nightly-squads');added+=res.added;updated+=res.updated;}
      });
      save();renderDashboard();if(currentPage==='players')renderPlayers();const msg=`АПЛ 2018/19 · строк ${filtered.length}; сопоставлено с базой ${matched}; добавлено ${added}; обновлено ${updated}. Исторические цифры не изменяют статистику новой симуляции.`;if(status)status.textContent=msg;toast('Историческая статистика АПЛ загружена.');
    }catch(err){const msg=`Не удалось загрузить статистику: ${err.message}. Источник публикует CSV/JSON и требует интернет.`;if(status)status.textContent=msg;toast('Загрузка статистики не удалась.');console.error(err);}
    finally{if(btn)btn.disabled=false;}
  }
  $('#loadTransfermarktBtn').onclick=async()=>{await loadTransfermarktSquads();if(countRealPlayers()<501){const full=await loadTransfermarktFullDatabase();if(!full.success||countRealPlayers()<501){toast('Transfermarkt не достиг 501 профиля — подключаю резервную базу FIFA 19.');await loadFifa19Dataset();}}};if($('#loadTransfermarktFullBtn'))$('#loadTransfermarktFullBtn').onclick=()=>loadTransfermarktFullDatabase();$('#loadFifa19Btn').onclick=()=>loadFifa19Dataset();$('#loadMatchdayBtn').onclick=loadMatchdayNightly;
  $('#csvImportInput').addEventListener('change',e=>{importCSVFiles(e.target.files);e.target.value='';});$('#quickCsvInput').addEventListener('change',e=>{importCSVFile(e.target.files[0]);e.target.value='';});$('#importQuickBtn').onclick=()=>$('#quickCsvInput').click();
  $('#exportSaveBtn').onclick=()=>{const blob=new Blob([JSON.stringify(world,null,2)],{type:'application/json'});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=`futsim-obsidian-${world.season.replace('/','-')}.json`;a.click();URL.revokeObjectURL(a.href);toast('Резервная копия подготовлена');};
  $('#saveImportInput').addEventListener('change',e=>{const f=e.target.files[0];if(!f)return;const rd=new FileReader();rd.onload=ev=>{try{const parsed=JSON.parse(ev.target.result);if(!parsed.players||!parsed.clubs)throw new Error('bad save');world=E.migrateWorld(parsed);prepareWorldUI();save();hideMainMenu();setPage('simulation');toast('Сохранение успешно загружено');}catch(err){toast('Файл сохранения не распознан');}};rd.readAsText(f);});
  $('#resetSaveBtn').onclick=async()=>{if(!confirm('Удалить локальный мир и начать заново? Экспортируй резервную копию перед сбросом.'))return;try{const db=await openSlotDB();await new Promise((resolve,reject)=>{const tx=db.transaction('slots','readwrite');tx.objectStore('slots').delete('autosave');tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);});}catch(_){}localStorage.removeItem(STORE);world=E.buildInitialWorld();prepareWorldUI();save();setPage('simulation');toast('Создан новый мир сезона 2018/19');};
  // Wire buttons on dynamically rendered sections.
  // Add a small RP post when player follows a new name.
  const originalAddNews=E.addNews;
  // Lightweight title-screen boot: nothing is read from autosaves/slots until the user asks.
  window.addEventListener('beforeunload',()=>{if(world)save();});
  applyUiPrefs();
  $('#mainMenu').classList.remove('loading');
  showMenuView('home');
})();
