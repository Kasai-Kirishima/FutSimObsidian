(() => {
  const D=window.FO_DATA,E=window.FO_ENGINE;
  const STORE='futsim_obsidian_091_save';
  // The title screen must stay lightweight: no autosave, world database or roster is read here.
  let world=null;
  let currentPage='simulation',playerPage=0,playersPageSize=32,clubVisibleCount=80,playerFilterCache=[],transferFilterCache=[],activeAwardsTab='beast',activeDrawId=null,activeDrawView='groups',activeNationalTeam=null,activeCoefficientTab='countries';
  let competitionViewCache=new Map(),competitionViewsMemo=new Map(),globalSearchIndex=null,globalSearchRefs=null;
  let playerNamesByClubIndexSource=null,playerNamesByClubIndexLength=-1,playerNamesByClubIndex=new Map();
  function invalidateDirectoryCaches(){competitionViewsMemo.clear();playerNamesByClubIndexSource=null;globalSearchIndex=null;globalSearchRefs=null;clubDirectorySource=null;playerDirectorySource=null;}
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
  const directoryText=value=>String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('ru-RU').replace(/ё/g,'е').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
  const directorySearchMatches=(query,value)=>{const q=directoryText(query);if(!q)return true;const haystack=directoryText(value);return q.split(' ').filter(Boolean).every(token=>haystack.includes(token));};
  const regionToken=value=>{const n=directoryText(value);if(['europe','европа'].includes(n))return 'Europe';if(['asia','азия'].includes(n))return 'Asia';if(['africa','африка'].includes(n))return 'Africa';if(['north america','северная америка'].includes(n))return 'North America';if(['south america','южная америка'].includes(n))return 'South America';if(['oceania','ocean','океания'].includes(n))return 'Oceania';return value||'';};
  const iffhsLeagueRanking=leagueId=>window.FO_LEAGUE_RANKINGS?.iffhs?.byLeagueId?.[leagueId]||null;
  const uefaAssociationRanking=country=>window.FO_LEAGUE_RANKINGS?.uefa?.byCountry?.[country]||null;
  const leagueRankingsFor=league=>({iffhs:iffhsLeagueRanking(league.id),uefa:uefaAssociationRanking(league.country)});
  let clubDirectorySource=null,clubDirectoryById=new Map(),clubDirectoryByName=new Map();
  let playerDirectorySource=null,playerDirectoryById=new Map(),playerDirectoryByClub=new Map();
  function ensureDirectoryIndexes(){
    if(!world)return;
    if(clubDirectorySource!==world.clubs||clubDirectoryById.size!==(world.clubs||[]).length){
      clubDirectorySource=world.clubs;clubDirectoryById=new Map();clubDirectoryByName=new Map();
      for(const club of world.clubs||[]){if(!club)continue;clubDirectoryById.set(String(club.id),club);const key=directoryText(club.name);if(key&&!clubDirectoryByName.has(key))clubDirectoryByName.set(key,club);}
    }
    if(playerDirectorySource!==world.players||playerDirectoryById.size!==(world.players||[]).length){
      playerDirectorySource=world.players;playerDirectoryById=new Map();playerDirectoryByClub=new Map();
      for(const player of world.players||[]){if(!player)continue;playerDirectoryById.set(String(player.id),player);if(player.clubId){const key=String(player.clubId);let list=playerDirectoryByClub.get(key);if(!list){list=[];playerDirectoryByClub.set(key,list);}list.push(player);}}
    }
  }
  const playerById=id=>{ensureDirectoryIndexes();return playerDirectoryById.get(String(id))||null;};
  const playersByClubId=id=>{ensureDirectoryIndexes();return playerDirectoryByClub.get(String(id))||[];};
  function getPlayerNamesByClubIndex(){
    if(playerNamesByClubIndexSource===world?.players&&playerNamesByClubIndexLength===(world?.players||[]).length)return playerNamesByClubIndex;
    ensureDirectoryIndexes();const index=new Map();
    playerDirectoryByClub.forEach((players,clubId)=>index.set(clubId,players.map(player=>player.name).filter(Boolean)));
    playerNamesByClubIndexSource=world?.players;playerNamesByClubIndexLength=(world?.players||[]).length;playerNamesByClubIndex=index;return index;
  }
  const byId=id=>playerById(id);
  const countRealPlayers=()=>{
    if(!world)return 0;
    const seen=new Set();
    for(const p of world.players){
      if(!p)continue;
      const source=String(p.source||'').toLowerCase();
      const isReal=source==='curated-2018'||source==='fifa19-2018'||source.includes('transfermarkt')||!!p.transfermarktId||!!p.fifa19Id||String(p.historicalStats?.source||'').toLowerCase().includes('transfermarkt');
      if(!isReal)continue;
      const name=normName(p.name||'');
      const dob=String(p.dateOfBirth||p.date_of_birth||'');
      const nationality=normName(p.nationality||'');
      const key=p.fifa19Id?`fifa19:${p.fifa19Id}`:p.transfermarktId?`tm:${p.transfermarktId}`:`name:${name}|${dob}|${nationality}`;
      seen.add(key);
    }
    return seen.size;
  };
  const clubById=id=>{ensureDirectoryIndexes();return clubDirectoryById.get(String(id))||null;};
  const assetKey=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
  const playerAsset=name=>window.FO_ASSETS?.players?.[assetKey(name)]?`assets/players/${window.FO_ASSETS.players[assetKey(name)]}`:'';
  const clubAsset=name=>window.FO_ASSETS?.clubs?.[assetKey(name)]?`assets/clubs/${window.FO_ASSETS.clubs[assetKey(name)]}`:'';
  const leagueById=id=>D.leagues.find(l=>l.id===id);
  const clubShort=n=>String(n||'—').replace('Manchester ','Man. ').replace('Borussia ','B. ').replace('Paris Saint-Germain','PSG');
  function matchScoreMarkup(r,compact=false){
    const h=r.regulationHomeGoals??(r.extraTime?Number(r.homeGoals||0)-Number(r.extraTime.homeGoals||0):r.homeGoals),a=r.regulationAwayGoals??(r.extraTime?Number(r.awayGoals||0)-Number(r.extraTime.awayGoals||0):r.awayGoals);
    const main=r.extraTime?`${Number(h)||0}:${Number(a)||0}`:`${Number(r.homeGoals)||0}:${Number(r.awayGoals)||0}`;
    const detail=r.extraTime?`<small>${compact?'д.в.':'Доп. время'} ${Number(r.extraTime.homeGoals)||0}:${Number(r.extraTime.awayGoals)||0} · ${compact?'итог':'итоговый счёт'} ${Number(r.homeGoals)||0}:${Number(r.awayGoals)||0}</small>`:'';
    return `${main}${r.penalties?` · пен. ${safe(r.penalties)}`:''}${detail}`;
  }
  function recentMatchRow(r){
    const extra=r.substitutions?.length?`<small class="match-sub-count">${r.substitutions.length} замен</small>`:'';
    return `<button type="button" class="recent-match recent-match-button" data-match-detail="${safe(r.id)}"><span class="club-name-with-badge">${teamBadge(r.home)}${safe(clubShort(r.home))}</span><b class="score-pill">${matchScoreMarkup(r,true)}</b><span class="club-name-with-badge">${teamBadge(r.away)}${safe(clubShort(r.away))}</span>${extra}</button>`;
  }
  function showMatchDetails(matchId){
    const sameId=r=>String(r?.id)===String(matchId);
    const m=world.results.find(sameId)||(world.competitions||[]).flatMap(c=>c.matchLog||[]).find(sameId)||(world.nationalTournamentHistory||[]).flatMap(h=>(h.outcomes||[]).flatMap(o=>(o.rounds||[]).flatMap(r=>r.matches||[]))).find(sameId);
    if(!m){toast('Отчёт по этому матчу не найден в сохранении.');return;}
    const events=(m.events||[]).slice().sort((a,b)=>(a.minute||0)-(b.minute||0));
    const performances=Array.isArray(m.performances)?m.performances:[];
    const subs=Array.isArray(m.substitutions)?m.substitutions:[];
    const goals=events.filter(x=>x.type==='goal'),cards=events.filter(x=>x.type==='yellow'||x.type==='red');
    const scoreHome=Number(m.homeGoals)||0,scoreAway=Number(m.awayGoals)||0;
    const outcome=scoreHome>scoreAway?`${m.home} одержал победу`:scoreAway>scoreHome?`${m.away} одержал победу`:'Команды сыграли вничью';
    const best=m.bestPlayer&&m.bestPlayer!=='—'?m.bestPlayer:'Не определён';
    const stat=m.teamStats||null,h=stat?.home||{},a=stat?.away||{};
    const statRows=[
      ['Владение мячом',h.possession!=null?`${h.possession}%`:'—',a.possession!=null?`${a.possession}%`:'—'],
      ['Ожидаемые голы (xG)',h.xg!=null?Number(h.xg).toFixed(2):'—',a.xg!=null?Number(a.xg).toFixed(2):'—'],
      ['Удары',h.shots??'—',a.shots??'—'],
      ['Удары в створ',h.shotsOnTarget??'—',a.shotsOnTarget??'—'],
      ['Угловые',h.corners??'—',a.corners??'—'],
      ['Фолы',h.fouls??'—',a.fouls??'—'],
      ['Офсайды',h.offsides??'—',a.offsides??'—'],
      ['Передачи',h.passes!=null?`${h.passes} · ${h.passAccuracy||'—'}%`:'—',a.passes!=null?`${a.passes} · ${a.passAccuracy||'—'}%`:'—']
    ];
    const statsHtml=stat?`<section class="match-report-section"><div class="form-section-title">СТАТИСТИКА КОМАНД</div><div class="match-team-stats"><div class="match-team-stats-head"><b>${safe(m.home)}</b><span>ПОКАЗАТЕЛЬ</span><b>${safe(m.away)}</b></div>${statRows.map(([label,left,right])=>`<div class="match-team-stats-row"><b>${safe(String(left))}</b><span>${safe(label)}</span><b>${safe(String(right))}</b></div>`).join('')}</div></section>`:'<div class="empty-state">Расширенная статистика команд для этого матча не сохранялась.</div>';
    const sideRows=(teamName,teamId)=>{
      const rows=performances.filter(x=>(teamId&&x.clubId===teamId)||(!teamId&&x.clubName===teamName)).sort((x,y)=>(Number(y.rating)||0)-(Number(x.rating)||0));
      return `<section class="match-team-performances"><div class="match-team-performances-head"><b>${teamBadge(teamName)}${safe(teamName||'Команда')}</b><small>${rows.length} игроков</small></div>${rows.length?rows.map(x=>`<div class="match-player-row"><span class="match-player-main"><b>${safe(x.name)}</b><small>${safe(x.position||'—')} · ${Number(x.minutes||0)} мин.</small></span><span class="match-player-rating">${Number(x.rating||0).toFixed(2)}</span><span class="match-player-actions">${Number(x.goals||0)?`⚽ ${Number(x.goals)} `:''}${Number(x.assists||0)?`🅰 ${Number(x.assists)} `:''}${Number(x.saves||0)?`🧤 ${Number(x.saves)} `:''}${Number(x.tackles||0)?`Отб. ${Number(x.tackles)} `:''}${Number(x.interceptions||0)?`Перех. ${Number(x.interceptions)} `:''}${Number(x.blocks||0)?`Блок. ${Number(x.blocks)} `:''}${x.cleanSheet?'· Сухой матч ':''}${Number(x.yellow||0)?`🟨 ${Number(x.yellow)} `:''}${Number(x.red||0)?`🟥 ${Number(x.red)}`:''}</span></div>`).join(''):'<small class="muted-description">Данные по игрокам не сохранены.</small>'}</section>`;
    };
    const performancesHtml=performances.length?`<section class="match-report-section"><div class="form-section-title">ВЫСТУПЛЕНИЯ ИГРОКОВ</div><div class="match-performances-grid">${sideRows(m.home,m.homeId)}${sideRows(m.away,m.awayId)}</div></section>`:'<div class="empty-state">Индивидуальная статистика игроков для этого матча не сохранена.</div>';
    const list=events.length?events.map(ev=>`<div class="match-event-row ${safe(ev.type||'event')}"><b>${Number.isFinite(ev.minute)?`${ev.minute}'`:'—'}</b><span>${safe(ev.text||ev.type||'Событие')}</span></div>`).join(''):'<div class="empty-state">В журнале нет отдельных событий.</div>';
    const goalSummary=goals.length?goals.map(ev=>`${Number.isFinite(ev.minute)?`${ev.minute}'`:''} ${safe(ev.text||'Гол')}`).join(' · '):'Голов в основное время не было';
    const reportMeta=[m.leagueName||m.tournamentName||'Матч',m.stage,m.leg?`Матч ${m.leg}`:null,m.date||m.season,m.weather,m.homeFormation&&m.awayFormation?`Схемы: ${m.homeFormation} / ${m.awayFormation}`:null,m.homeManager||m.awayManager?`Тренеры: ${m.homeManager||'—'} / ${m.awayManager||'—'}`:null].filter(Boolean);
    const body=`<div class="match-report-score"><div><small>ХОЗЯЕВА</small><b class="club-name-with-badge">${teamBadge(m.home)}${safe(m.home)}</b></div><strong>${m.regulationHomeGoals??(m.extraTime?scoreHome-Number(m.extraTime.homeGoals||0):scoreHome)} : ${m.regulationAwayGoals??(m.extraTime?scoreAway-Number(m.extraTime.awayGoals||0):scoreAway)}${m.extraTime?` <small>90 мин. · доп. время ${Number(m.extraTime.homeGoals)||0}:${Number(m.extraTime.awayGoals)||0} · итог ${scoreHome}:${scoreAway}</small>`:''}${m.penalties?` <small>пен. ${safe(m.penalties)}</small>`:''}</strong><div><small>ГОСТИ</small><b class="club-name-with-badge">${teamBadge(m.away)}${safe(m.away)}</b></div></div><div class="match-report-meta">${reportMeta.map(x=>`<span>${safe(x)}</span>`).join('')}${m.penaltyWinner?`<span>Победа по пенальти: ${safe(m.penaltyWinner)}</span>`:''}</div><section class="match-report-summary"><b>${safe(outcome)} — ${scoreHome}:${scoreAway}.</b><span>${goals.length} гол(ов) · ${subs.length} замен · ${cards.length} карточек. ${m.extraTime?'Победитель определился в дополнительное время. ':''}${m.penalties?`Победитель серии пенальти: ${safe(m.penaltyWinner||'—')}. `:''}</span><small>Голы: ${goalSummary}</small></section><div class="player-stat-grid"><div class="player-stat"><b>${safe(best)}</b><small>ЛУЧШИЙ ИГРОК</small></div><div class="player-stat"><b>${subs.length}</b><small>ЗАМЕНЫ</small></div><div class="player-stat"><b>${goals.length}</b><small>ГОЛЫ</small></div><div class="player-stat"><b>${cards.length}</b><small>КАРТОЧКИ</small></div></div>${statsHtml}${performancesHtml}<section class="match-report-section"><div class="form-section-title">ЗАМЕНЫ</div><div class="match-substitution-list">${subs.slice().sort((x,y)=>(x.minute||0)-(y.minute||0)).map(x=>`<div class="detail-row"><span>${Number(x.minute||0)}' · ${safe(x.clubName||'Команда')}</span><b>${safe(x.outName||x.out||'—')} → ${safe(x.inName||x.incomingName||'—')}</b></div>`).join('')||'<small>Замены не зафиксированы.</small>'}</div></section><section class="match-report-section"><div class="form-section-title">ХРОНОЛОГИЯ МАТЧА</div><div class="match-event-list">${list}</div></section>`;
    const matchDiscord=[
      `**⚽ ${m.home} ${scoreHome}:${scoreAway} ${m.away}**`,
      `🏆 ${m.tournamentName||m.leagueName||'Матч'}${m.stage?` · ${m.stage}`:''}${m.date?` · ${m.date}`:''}`,
      m.homeFormation&&m.awayFormation?`Схемы: ${m.homeFormation} — ${m.awayFormation}`:null,
      m.homeManager||m.awayManager?`Тренеры: ${m.homeManager||'—'} — ${m.awayManager||'—'}`:null,
      m.bestPlayer&&m.bestPlayer!=='—'?`⭐ Игрок матча: **${m.bestPlayer}**${m.bestPlayerRating?` · оценка ${Number(m.bestPlayerRating).toFixed(2)}`:''}`:null,
      goals.length?`⚽ Голы: ${goals.map(ev=>`${ev.minute||''}' ${String(ev.text||'').replace(/^Гол\s*·?\s*/,'')}`).join(' | ')}`:'⚽ Без голов',
      cards.length?`🟨 Карточки: ${cards.map(ev=>`${ev.minute||''}' ${ev.text||''}`).join(' | ')}`:null,
      subs.length?`🔁 Замены: ${subs.slice().sort((a,b)=>(a.minute||0)-(b.minute||0)).map(ev=>`${ev.minute||''}' ${ev.clubName||''}: ${ev.outName||ev.out||'—'} → ${ev.inName||ev.incomingName||'—'}`).join(' | ')}`:null,
      stat?`📊 Владение: ${h.possession??'—'}% — ${a.possession??'—'}% · xG: ${Number(h.xg||0).toFixed(2)} — ${Number(a.xg||0).toFixed(2)} · удары: ${h.shots??'—'} — ${a.shots??'—'} · в створ: ${h.shotsOnTarget??'—'} — ${a.shotsOnTarget??'—'}`:null,
      performances.length?`**Оценки игроков**\n${performances.slice().sort((x,y)=>(Number(y.rating)||0)-(Number(x.rating)||0)).slice(0,6).map(x=>`• ${x.name} (${x.clubName||'—'}) — ${Number(x.rating||0).toFixed(2)}${x.goals?` · ⚽ ${x.goals}`:''}${x.assists?` · 🅰 ${x.assists}`:''}`).join('\n')}`:null
    ].filter(Boolean).join('\n');
    openModal('Отчёт матча',body,`<button class="btn btn-ghost" id="matchReportCopy">Копировать для Discord</button><button class="btn btn-primary" id="matchReportClose">Закрыть</button>`);$('#matchReportClose').onclick=closeModal;$('#matchReportCopy').onclick=()=>copyText(matchDiscord);
  }
  let autoSaveQueue=Promise.resolve();
  function save(){
    if(!world)return;
    invalidateDirectoryCaches();
    const snapshotWorld=world;
    const state=$('#saveState');if(state)state.textContent='Сохранение…';
    autoSaveQueue=autoSaveQueue.then(async()=>{
      const db=await openSlotDB();
      await new Promise((resolve,reject)=>{
        const tx=db.transaction('slots','readwrite');
        tx.objectStore('slots').put(snapshotWorld,'autosave');
        tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error||new Error('Autosave failed'));
      });
      const node=$('#saveState');if(node)node.textContent='Автосохранение включено';
    }).catch(err=>{
      // Full worlds are far larger than localStorage quotas; do not block the UI by serializing
      // a 70 MB world into a storage backend that cannot hold it. Legacy localStorage saves
      // remain readable in restoreAutoSaveFromDB().
      const node=$('#saveState');if(node)node.textContent='Автосохранение недоступно · экспортируй мир';
      console.warn('Autosave unavailable; export a backup',err);
    });
  }
  async function restoreAutoSaveFromDB(){
    let snapshot=null;
    try{
      const db=await openSlotDB();
      snapshot=await new Promise((resolve,reject)=>{const req=db.transaction('slots','readonly').objectStore('slots').get('autosave');req.onsuccess=()=>resolve(req.result||null);req.onerror=()=>reject(req.error);});
    }catch(err){console.warn('IndexedDB autosave unavailable',err);}
    if(!snapshot){try{snapshot=localStorage.getItem(STORE)||null;}catch(_){} }
    if(!snapshot)return false;
    try{const parsed=typeof snapshot==='string'?JSON.parse(snapshot):snapshot;if(!Array.isArray(parsed.players)||!Array.isArray(parsed.clubs))return false;world=E.migrateWorld(parsed);return true;}
    catch(err){console.warn('Autosave is not readable',err);return false;}
  }
  function prepareWorldUI(){
    if(!world)return;
    world=E.migrateWorld(world);
    // Normalize only Latin-script legacy values; current generated rosters already use
    // localized nationalities. Generated players cannot have a bundled portrait, so skip
    // an asset-map lookup for tens of thousands of them on every world load.
    world.players.forEach(p=>{
      if(!p)return;
      if(p.nationality&&/[A-Za-z]/.test(p.nationality))p.nationality=localizedNationality(p.nationality);
      if(!p.avatar&&!String(p.source||'').startsWith('generated-')){const portrait=playerAsset(p.name);if(portrait)p.avatar=portrait;}
    });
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
  function buildGlobalSearchIndex(){
    const refs={players:world?.players,clubs:world?.clubs,competitions:world?.competitions,leagues:D.leagues,playerCount:world?.players?.length,clubCount:world?.clubs?.length,competitionCount:world?.competitions?.length,leagueCount:D.leagues?.length};
    if(globalSearchIndex&&globalSearchRefs&&Object.keys(refs).every(key=>refs[key]===globalSearchRefs[key]))return globalSearchIndex;
    const rows=[];
    const add=(kind,id,title,meta,fields=[])=>{const titleText=directoryText(title);const search=directoryText([title,meta,...fields].filter(Boolean).join(' '));if(search)rows.push({kind,id:String(id),title:String(title||''),meta:String(meta||''),titleText,search});};
    for(const p of world?.players||[])add('player',p.id,p.name,`Футболист · ${p.clubName||'Без клуба'} · ${p.position||''} · ${p.rating||''} OVR`,[p.clubName,p.nationality,p.position]);
    for(const c of world?.clubs||[])add('club',c.id,c.name,`Клуб · ${c.league||'Лига не указана'} · ${c.country||''}`,[c.league,c.country]);
    for(const l of D.leagues||[])add('league',l.id,l.name,`Лига · ${l.country||''}`,[l.country,l.region]);
    for(const c of world?.competitions||[])add('competition',c.id,c.name||c.competitionName||c.tournamentName||'Соревнование',`Соревнование · ${c.season||world.season||''}`,[c.competitionName,c.tournamentName,c.country,c.region,c.category]);
    // Search the country directory without building squads or mutating the saved world.
    for(const nation of D.nationalities||[])add('national',nation,nation,`Сборная · ${E.nationalRegionFor?.(nation)||''}`,[E.nationalRegionFor?.(nation)||'']);
    globalSearchIndex=rows;globalSearchRefs=refs;return rows;
  }
  function globalSearchResults(query){
    if(!world||!query)return [];
    const q=directoryText(query),tokens=q.split(' ').filter(Boolean);if(!tokens.length)return [];
    const priority={club:0,league:1,player:2,national:3,competition:4};
    return buildGlobalSearchIndex().filter(row=>tokens.every(token=>row.search.includes(token))).map(row=>({...row,rank:row.titleText===q?0:row.titleText.startsWith(q)?1:row.titleText.includes(q)?2:3})).sort((a,b)=>a.rank-b.rank||(priority[a.kind]-priority[b.kind])||a.title.localeCompare(b.title,'ru')).slice(0,14);
  }
  function renderGlobalSearch(){
    const input=$('#globalSearchInput'),box=$('#globalSearchResults');if(!input||!box)return;
    const q=input.value.trim();if(!q){box.classList.add('hidden');box.innerHTML='';return;}
    const results=globalSearchResults(q);
    box.innerHTML=results.length?results.map(r=>{const player=r.kind==='player'?byId(r.id):null;const visual=r.kind==='player'?(player?.avatar?`<img src="${safe(player.avatar)}" alt="">`:safe(E.initials(r.title))):r.kind==='club'?clubBadge(r.title):r.kind==='national'?nationFlag(r.title):r.kind==='league'?'▤':'🏆';return `<button type="button" class="global-search-result" data-global-kind="${safe(r.kind)}" data-global-id="${safe(r.id)}"><span class="global-search-visual ${safe(r.kind)}">${visual}</span><span class="global-search-type">${({club:'КЛУБ',league:'ЛИГА',player:'ИГРОК',national:'СБОРНАЯ',competition:'ТУРНИР'})[r.kind]}</span><span class="global-search-main"><b>${safe(r.title)}</b><small>${safe(r.meta)}</small></span><span class="global-search-arrow">↗</span></button>`;}).join(''):'<div class="global-search-empty">Ничего не найдено</div>';
    box.classList.remove('hidden');
  }
  function openGlobalSearchResult(kind,id){
    const box=$('#globalSearchResults'),input=$('#globalSearchInput');box?.classList.add('hidden');if(input)input.blur();
    if(kind==='player'){showPlayerProfile(id);return;}
    if(kind==='club'){showClubProfile(id);return;}
    if(kind==='league'){
      const league=(D.leagues||[]).find(x=>String(x.id)===String(id));if(!league)return;
      const clubs=world.clubs.filter(c=>c.leagueId===league.id).sort((a,b)=>a.name.localeCompare(b.name));
      const body=`<div class="global-detail-lead"><div class="eyebrow">ЛИГА · ${safe(league.region||'МИРОВОЙ ФУТБОЛ')}</div><h2>${safe(league.name)}</h2><p>${safe(league.country||'Страна не указана')} · ${clubs.length} клубов в мире</p></div><div class="global-detail-list">${clubs.map(c=>`<button class="global-detail-row" data-global-kind="club" data-global-id="${safe(c.id)}"><span class="club-name-with-badge"><i class="mini-club-badge">${clubBadge(c.name)}</i><span><b>${safe(c.name)}</b><small>${safe(c.country||'')}</small></span></span><strong>${Number(c.power||0)} OVR</strong></button>`).join('')||'<div class="no-results">Клубы этой лиги не найдены.</div>'}</div>`;
      openModal('Информация о лиге',body,'<button class="btn btn-primary" id="globalDetailClose">Закрыть</button>');$('#globalDetailClose').onclick=closeModal;return;
    }
    if(kind==='national'){
      const team=E.nationalTeam?.(world,id)||null;if(!team)return;
      const squad=(team.squad||team.members||[]).slice().sort((a,b)=>(b.rating||0)-(a.rating||0));
      const body=`<div class="global-detail-lead"><div class="eyebrow">НАЦИОНАЛЬНАЯ СБОРНАЯ</div><h2><span class="nation-flag-mini">${nationFlag(team.name)}</span> ${safe(team.name)}</h2><p>${safe(team.region||'')} · ${team.depth||squad.length} футболистов · сила ${Number(team.power||0).toFixed(1)}</p></div><div class="global-detail-list">${squad.map(p=>`<button class="global-detail-row" data-global-kind="player" data-global-id="${safe(p.id)}"><span><b>${safe(p.name)}</b><small class="club-name-with-badge"><i class="mini-club-badge">${p.clubId?clubBadge(p.clubName):''}</i>${safe(p.clubName||'Без клуба')} · ${safe(p.position||'')}</small></span><strong>${Number(p.rating||0)} OVR</strong></button>`).join('')||'<div class="no-results">Состав не найден.</div>'}</div>`;
      openModal('Состав сборной',body,'<button class="btn btn-primary" id="globalDetailClose">Закрыть</button>');$('#globalDetailClose').onclick=closeModal;return;
    }
    if(kind==='competition'){
      const c=(world.competitions||[]).find(x=>String(x.id)===String(id));if(!c)return;
      const body=`<div class="global-detail-lead"><div class="eyebrow">СОРЕВНОВАНИЕ · ${safe(c.season||world.season||'')}</div><h2>${safe(c.name||c.competitionName||c.tournamentName||'Соревнование')}</h2><p>${safe(c.status||'Статус не указан')} ${c.country?`· ${safe(c.country)}`:''}</p></div><div class="detail-box"><div class="detail-row"><span>Сезон</span><b>${safe(c.season||world.season||'—')}</b></div><div class="detail-row"><span>Статус</span><b>${safe(c.status||'—')}</b></div><div class="detail-row"><span>Этап</span><b>${safe(c.stage||'—')}</b></div></div>`;
      openModal('Информация о соревновании',body,'<button class="btn btn-primary" id="globalDetailClose">Закрыть</button>');$('#globalDetailClose').onclick=closeModal;
    }
  }
  function setPage(page){if(!world){showMenuView('modes');return;}if(page==='dashboard')page='simulation';currentPage=page;$$('.page').forEach(p=>p.classList.toggle('active',p.id===`page-${page}`));$$('.nav-item[data-page]').forEach(b=>b.classList.toggle('active',b.dataset.page===page));const titles={dashboard:'ОБЗОР МИРА',simulation:'ЦЕНТР СИМУЛЯЦИИ',players:'БАЗА ФУТБОЛИСТОВ',clubs:'КЛУБЫ',leagues:'ЛИГИ',transfers:'ТРАНСФЕРНЫЙ РЫНОК',tables:'ТУРНИРНЫЙ ЦЕНТР',awards:'ТРОФЕИ И НАГРАДЫ',news:'МЕДИА И СОЦСЕТИ',watchlist:'SCOUTING NETWORK',settings:'НАСТРОЙКИ И ДАННЫЕ',draws:'ЖЕРЕБЬЁВКИ ТУРНИРОВ','national-teams':'СБОРНЫЕ МИРА',coefficients:'ТАБЛИЦА КОЭФФИЦИЕНТОВ'};$('#crumbTitle').textContent=titles[page]||'FUTSIM';renderPage(page);window.scrollTo({top:0,behavior:'smooth'});}
  function renderPage(page){({dashboard:renderDashboard,simulation:renderSimulation,players:renderPlayers,clubs:renderClubs,leagues:renderLeagues,transfers:renderTransfers,tables:renderTables,draws:renderDraws,'national-teams':renderNationalTeams,coefficients:renderCoefficients,awards:renderAwards,news:renderNews,watchlist:renderWatchlist,settings:renderSettings})[page]?.();}
  const LOWER_TIER_LEAGUES=new Set(['championship','seg2','bund2','serieb','ligue2','eerste','leagueone','leaguetwo','primera_rfef','portugal2','belgium2','scottish2','austria2','swiss2','ukraine2','brazil2','argentina2','japan2','korea2','china2','saudi2','southafrica2','chile2','colombia2']);
  function averageLeagueClubPower(clubs){return clubs.length?clubs.reduce((sum,c)=>sum+Number(c.power||0),0)/clubs.length:0;}
  function compareLeagueRankings(a,b,kind){
    const ar=a[kind],br=b[kind];
    if(kind==='iffhs'){
      if(ar?.rank!=null&&br?.rank!=null)return ar.rank-br.rank;
      if(ar?.rank!=null)return -1;if(br?.rank!=null)return 1;
    }else{
      if(ar?.coefficient!=null&&br?.coefficient!=null)return br.coefficient-ar.coefficient;
      if(ar?.coefficient!=null)return -1;if(br?.coefficient!=null)return 1;
    }
    return averageLeagueClubPower(b.clubs)-averageLeagueClubPower(a.clubs);
  }
  function renderLeagues(){
    if(!world)return;
    const search=directoryText($('#leagueSearch')?.value||''),region=$('#leagueRegionFilter')?.value||'all',sort=$('#leagueSort')?.value||'iffhs';
    const all=[...D.leagues];
    const clubsByLeague=new Map();
    for(const club of world.clubs||[]){const key=String(club.leagueId||'');if(!clubsByLeague.has(key))clubsByLeague.set(key,[]);clubsByLeague.get(key).push(club);}
    const countries=[...new Set(all.filter(l=>region==='all'||regionToken(l.region)===region).map(l=>l.country).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'ru'));
    const countrySelect=$('#leagueCountryFilter');
    if(countrySelect){const prior=countrySelect.value;countrySelect.innerHTML='<option value="all">Все страны</option>'+countries.map(c=>`<option value="${safe(c)}">${safe(c)}</option>`).join('');countrySelect.value=countries.includes(prior)?prior:'all';}
    const selectedCountry=countrySelect?.value||'all',collator=new Intl.Collator('ru',{sensitivity:'base',numeric:true});
    const rows=all.map(l=>{
      const clubs=clubsByLeague.get(String(l.id))||[],rankings=leagueRankingsFor(l);
      return {league:l,clubs,iffhs:rankings.iffhs,uefa:rankings.uefa,power:averageLeagueClubPower(clubs)};
    }).filter(x=>(region==='all'||regionToken(x.league.region)===region)&&(selectedCountry==='all'||x.league.country===selectedCountry)&&directorySearchMatches(search,`${x.league.name} ${x.league.country} ${x.league.id} ${x.league.region} ${x.iffhs?.rank||''} ${x.iffhs?.points||''} ${x.uefa?.rank||''} ${x.uefa?.coefficient||''} ${x.clubs.map(c=>c.name).join(' ')}`));
    rows.sort((a,b)=>sort==='iffhs'?compareLeagueRankings(a,b,'iffhs'):sort==='uefa'?compareLeagueRankings(a,b,'uefa'):sort==='power'?(b.power-a.power||collator.compare(a.league.name,b.league.name)):sort==='clubs'?(b.clubs.length-a.clubs.length||b.power-a.power):collator.compare(a.league.name,b.league.name));
    const count=$('#leagueResultCount');if(count)count.textContent=`${rows.length} из ${all.length} лиг`;
    const grid=$('#leagueGrid');if(!grid)return;
    grid.innerHTML=rows.map(({league:l,clubs,iffhs,uefa,power})=>{
      const iffhsLine=iffhs?`<span class="league-rating-pill iffhs">IFFHS #${iffhs.rank}${iffhs.points!=null?` · ${Number(iffhs.points).toLocaleString('ru-RU')} очк.`:''}</span>`:'<span class="league-rating-pill no-rating">Нет в рейтинге IFFHS</span>';
      const uefaLine=uefa?`<span class="league-rating-pill uefa">UEFA #${uefa.rank} · ${Number(uefa.coefficient).toFixed(3)}</span>`:'';
      const tierNote=LOWER_TIER_LEAGUES.has(l.id)?'<small class="league-ranking-caption">Для дивизиона нет отдельного мирового рейтинга</small>':!iffhs?'<small class="league-ranking-caption">Нет места в опубликованном IFFHS Top 90</small>':'';
      const powerLine=`<span class="league-rating-pill power">Сила клубов в игре · ${power.toFixed(1)}</span>`;
      return `<article class="league-directory-card"><div class="league-directory-top"><span class="league-directory-region">${safe(l.region||'Мир')}</span><span class="league-directory-clubs">${clubs.length} клубов</span></div><h3>${safe(l.name)}</h3><div class="league-directory-country">${nationFlag(l.country)} ${safe(l.country)}</div><div class="league-directory-rankings">${iffhsLine}${uefaLine}${powerLine}</div>${tierNote}<div class="league-directory-footer"><button type="button" class="btn btn-ghost btn-small" data-open-league="${safe(l.id)}">Таблица ↗</button><button type="button" class="btn btn-ghost btn-small" data-open-league-clubs="${safe(l.id)}">Клубы (${clubs.length}) ↗</button></div></article>`;
    }).join('')||'<div class="empty-state league-empty">По заданным условиям лиги не найдены.</div>';
  }
  function renderSettings(){if(!world)return;const real=countRealPlayers(),generated=Math.max(0,world.players.length-real);const status=$('#importStatus');if(status)status.textContent=`Офлайн-режим активен · реальные профили: ${real.toLocaleString('ru-RU')} / 10 000 · сгенерированные игровые футболисты: ${generated.toLocaleString('ru-RU')} · всего: ${world.players.length.toLocaleString('ru-RU')} · ${world.clubs.length.toLocaleString('ru-RU')} клубов. Сгенерированные игроки не считаются реальными. CSV и JSON обрабатываются локально.`;const loader=$('#loadFifa19PlayersBtn');if(loader){loader.disabled=real>=10000||!canImportFifa19World();loader.textContent=real>=10000?'ЦЕЛЬ 10 000 ДОСТИГНУТА':!canImportFifa19World()?'ДОСТУПНО ДО СТАРТА СЕЗОНА 2018/19':'ЗАГРУЗИТЬ 10 000 РЕАЛЬНЫХ ИГРОКОВ';}const node=$('#settingsWorldSummary');if(node)node.innerHTML=`<div class="settings-metric"><b>${world.players.length.toLocaleString('ru-RU')}</b><small>ВСЕГО ФУТБОЛИСТОВ</small></div><div class="settings-metric"><b>${real.toLocaleString('ru-RU')}</b><small>РЕАЛЬНЫЕ ПРОФИЛИ</small></div><div class="settings-metric"><b>${generated.toLocaleString('ru-RU')}</b><small>СГЕНЕРИРОВАННЫЕ</small></div><div class="settings-metric"><b>${world.clubs.length.toLocaleString('ru-RU')}</b><small>КЛУБОВ · ${safe(world.season)}</small></div>`;const state=$('#settingsSaveState');if(state)state.textContent=world?`Сохранение доступно · v${world.dataVersion||'legacy'} данных · IndexedDB · поддержка старых копий localStorage`:'Мир не загружен';}
  function drawTypeLabel(d){
    const t=String(d.type||'');
    if(t==='club'){const comp=(world.competitions||[]).find(x=>x.id===d.competitionId);if(comp?.kind==='continental')return 'Международный турнир';}
    if(t.startsWith('national-youth'))return 'Молодёжные сборные';
    if(t==='national-qualification')return 'Квалификация сборных';
    if(t==='national-groups')return 'Группы сборных';
    if(t==='national-final')return 'Плей-офф сборных';
    if(t==='club-groups')return 'Групповой этап';
    if(t==='club-qualification')return 'Квалификация клубов';
    if(t==='club-international')return 'Международный турнир';
    return 'Клубный турнир';
  }
  function drawTypeIcon(d){
    const t=String(d.type||'');
    if(t==='club'){const comp=(world.competitions||[]).find(x=>x.id===d.competitionId);if(comp?.kind==='continental')return '🏆';}
    if(t.startsWith('national-youth'))return '🎓';
    if(t.startsWith('national'))return '⚑';
    if(t==='club-international')return '🏆';
    if(t==='club-groups')return '▦';
    return '⚽';
  }
  function renderDraws(){
    if(!world)return;
    const season=$('#drawSeasonFilter')?.value||'all',type=$('#drawTypeFilter')?.value||'all',query=directoryText($('#drawSearch')?.value||''),region=$('#drawRegionFilter')?.value||'all',countrySelect=$('#drawCountryFilter'),structure=$('#drawStructureFilter')?.value||'all',sort=$('#drawSortFilter')?.value||'newest';
    const drawCountries=[...new Set((world.drawHistory||[]).flatMap(drawCountryList).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'ru'));
    if(countrySelect){const old=countrySelect.value;countrySelect.innerHTML='<option value="all">Все страны</option>'+drawCountries.map(c=>`<option value="${safe(c)}">${safe(c)}</option>`).join('');countrySelect.value=drawCountries.includes(old)?old:'all';}
    const selectedCountry=countrySelect?.value||'all';
    const drawType=d=>{if(d.type==='club'){const c=(world.competitions||[]).find(x=>x.id===d.competitionId);return c?.kind==='continental'?'club-international':'club';}return d.type;};
    const drawTeamCount=d=>drawTeamNames(d).length;
    let history=(world.drawHistory||[]).filter(d=>{
      const names=drawTeamNames(d),r=drawRegion(d),countryList=drawCountryList(d),c=countryList.join(' '),hasGroups=(d.groups||[]).length>0,hasPairs=(d.pairs||[]).length>0,hasParticipants=names.length>0;
      const searchText=directoryText(`${d.competitionName||''} ${d.stage||''} ${drawTypeLabel(d)} ${d.region||''} ${c} ${names.join(' ')}`);
      return (season==='all'||String(d.season)===season)&&(type==='all'||drawType(d)===type)&&(region==='all'||r===region)&&(selectedCountry==='all'||countryList.includes(selectedCountry))&&(structure==='all'||(structure==='groups'?hasGroups:structure==='pairs'?hasPairs:hasParticipants))&&directorySearchMatches(query,searchText);
    });
    history.sort((a,b)=>sort==='oldest'?(Number(a.createdAt)||0)-(Number(b.createdAt)||0):sort==='name'?String(a.competitionName||'').localeCompare(String(b.competitionName||''),'ru'):sort==='teams'?drawTeamCount(b)-drawTeamCount(a):sort==='iffhs'||sort==='uefa'?compareDrawByRanking(a,b,sort):sort==='strength'?competitionStrength({participants:drawTeamNames(b)})-competitionStrength({participants:drawTeamNames(a)}):(Number(b.createdAt)||0)-(Number(a.createdAt)||0));
    const seasonSelect=$('#drawSeasonFilter');
    if(seasonSelect){const old=seasonSelect.value;const seasons=[...new Set((world.drawHistory||[]).map(d=>String(d.season)))].sort().reverse();seasonSelect.innerHTML='<option value="all">Все сезоны</option>'+seasons.map(s=>`<option value="${safe(s)}">Сезон ${safe(s)}</option>`).join('');seasonSelect.value=seasons.includes(old)?old:'all';}
    if(!history.some(x=>x.id===activeDrawId))activeDrawId=history[0]?.id||null;
    const selected=history.find(x=>x.id===activeDrawId)||history[0];
    if(selected&&selected.id!==activeDrawId)activeDrawId=selected.id;
    const list=$('#drawEventList');
    if(list)list.innerHTML=history.length?`<div class="draw-list-heading"><b>Архив жеребьёвок</b><span>${history.length} записей</span></div>${history.map(d=>{
      const pairCount=(d.pairs||[]).length,groupCount=(d.groups||[]).length,participantCount=drawTeamNames(d).length;
      const countLabel=pairCount?`${pairCount} пар`:groupCount?`${groupCount} групп`:`${participantCount} команд`;
      return `<button class="draw-event-card ${d.id===selected?.id?'active':''}" data-draw-open="${safe(d.id)}"><span class="draw-event-icon">${drawTypeIcon(d)}</span><span class="draw-event-copy"><b>${safe(d.competitionName||'Турнир')}</b><small>${safe(d.stage||'Жеребьёвка')} · ${safe(d.season||'—')}</small><span class="draw-event-tags"><em>${safe(drawTypeLabel(d))}</em><i>${countLabel}</i>${drawCountry(d)?`<i>${safe(drawCountry(d))}</i>`:drawCountryList(d).length>1?`<i>${drawCountryList(d).length} стран</i>`:''}${competitionStrength({participants:drawTeamNames(d)})?`<i>Сила ${competitionStrength({participants:drawTeamNames(d)}).toFixed(1)}</i>`:''}</span></span><span class="draw-event-arrow">›</span></button>`;
    }).join('')}`:'<div class="empty-state">Жеребьёвок пока нет. Они появятся после начала турниров.</div>';
    const detail=$('#drawDetail');if(!detail)return;
    if(!selected){detail.innerHTML='<div class="empty-state">Выбери жеребьёвку из списка.</div>';return;}
    const groups=selected.groups||[],pairs=selected.pairs||[],participants=(selected.participants||[]).map(t=>typeof t==='string'?{name:t}:t).filter(t=>t?.name);
    const hasGroups=groups.length>0,hasPairs=pairs.length>0,hasParticipants=participants.length>0;
    if(!['groups','pairs','participants'].includes(activeDrawView)||(activeDrawView==='groups'&&!hasGroups)||(activeDrawView==='pairs'&&!hasPairs)||(activeDrawView==='participants'&&!hasParticipants))activeDrawView=hasGroups?'groups':hasPairs?'pairs':'participants';
    const isNational=String(selected.type||'').startsWith('national');
    const teamMark=name=>isNational?`<span class="draw-national-mark">${nationFlag(name)}</span>`:`<span class="draw-club-mark">${clubBadge(name)}</span>`;
    const groupTables=new Map((selected.tables||[]).map(g=>[g.name,g.table||[]]));
    const groupsHtml=groups.map(g=>{
      const table=groupTables.get(g.name)||[];
      const teams=table.length?table:(g.teams||[]).map((t,i)=>typeof t==='string'?{name:t,place:i+1}:({...t,place:i+1}));
      const rows=teams.map((t,i)=>`<div class="draw-standing-row"><span class="draw-standing-rank">${Number(t.place)||i+1}</span>${teamMark(t.name)}<b class="draw-standing-name">${safe(t.name||'—')}</b><span>${Number(t.played)||0}</span><span>${Number(t.wins)||0}-${Number(t.draws)||0}-${Number(t.losses)||0}</span><span>${Number(t.gd??((Number(t.gf)||0)-(Number(t.ga)||0)))>0?'+':''}${Number(t.gd??((Number(t.gf)||0)-(Number(t.ga)||0)))}</span><strong>${Number(t.points)||0}</strong></div>`).join('');
      return `<section class="draw-group-card"><header class="draw-group-head"><b>Группа ${safe(g.name)}</b><small>${(g.teams||[]).length||teams.length} команд</small></header><div class="draw-standing-head"><span>#</span><span></span><span>Команда</span><span>И</span><span>В-Н-П</span><span>РМ</span><span>О</span></div>${rows||'<div class="draw-group-team">Состав группы не сохранён.</div>'}</section>`;
    }).join('');
    const pairHtml=pairs.map((p,i)=>{
      const a=p.a||p.home||'—',b=p.b||p.away||'—';
      return `<article class="draw-pair-card"><div class="draw-pair-number">${String(i+1).padStart(2,'0')}</div><div class="draw-pair-side">${teamMark(a)}<div><b>${safe(a)}</b>${p.aPower?`<small>Сила ${Number(p.aPower).toFixed(1)}</small>`:''}</div></div><span class="draw-pair-versus">VS</span><div class="draw-pair-side is-away"><div><b>${safe(b)}</b>${p.bPower?`<small>Сила ${Number(p.bPower).toFixed(1)}</small>`:''}</div>${teamMark(b)}</div></article>`;
    }).join('');
    const participantsHtml=participants.map((t,i)=>`<div class="draw-participant-row"><span>${String(i+1).padStart(2,'0')}</span>${teamMark(t.name)}<b>${safe(t.name)}</b>${t.country?`<small>${safe(t.country)}</small>`:''}${t.power?`<strong>${Number(t.power).toFixed(1)}</strong>`:''}</div>`).join('');
    const tab=(id,label,count,enabled)=>enabled?`<button type="button" class="draw-view-tab ${activeDrawView===id?'active':''}" data-draw-view="${id}">${label}<span>${count}</span></button>`:'';
    const content=activeDrawView==='groups'?(groupsHtml?`<div class="draw-groups-grid">${groupsHtml}</div>`:'<div class="empty-state">Группы в этой записи не сохранены.</div>'):activeDrawView==='pairs'?(pairHtml?`<div class="draw-pair-list">${pairHtml}</div>`:'<div class="empty-state">Пар в этой записи нет.</div>'):(participantsHtml?`<div class="draw-participants-list">${participantsHtml}</div>`:'<div class="empty-state">Список участников не сохранён.</div>');
    const pairCount=pairs.length,participantCount=participants.length||groups.reduce((n,g)=>n+(g.teams||[]).length,0)||pairCount*2,groupCount=groups.length;
    const stageWeek=Number(selected.week)>0?`Неделя ${Number(selected.week)}`:'';
    detail.innerHTML=`<div class="draw-detail-top"><div><div class="draw-detail-kicker"><span>${drawTypeIcon(selected)}</span>${safe(drawTypeLabel(selected))} ${stageWeek?`· ${stageWeek}`:''}</div><h2>${safe(selected.competitionName||'Жеребьёвка')}</h2><p>${safe(selected.stage||'Этап турнира')} · ${safe(selected.season||world.season)}${selected.region?` · ${safe(selected.region)}`:''}</p></div><button class="btn btn-ghost draw-copy-top" id="copySelectedDrawBtn">Копировать</button></div><div class="draw-detail-stats"><div><b>${participantCount}</b><small>КОМАНД</small></div><div><b>${groupCount}</b><small>ГРУПП</small></div><div><b>${pairCount}</b><small>ПАР</small></div></div>${selected.format?`<div class="draw-format-note">${safe(selected.format)}</div>`:''}<div class="draw-view-tabs">${tab('groups','Группы',groupCount,hasGroups)}${tab('pairs','Пары',pairCount,hasPairs)}${tab('participants','Участники',participants.length,hasParticipants)}</div><div class="draw-view-content">${content}</div>${(()=>{const byes=[...(selected.byes||[]),...(selected.bye?[selected.bye]:[])];const names=[...new Set(byes.map(x=>typeof x==='string'?x:x?.name).filter(Boolean))];return names.length?`<div class="draw-bye-note">Свободный проход: <b>${names.map(safe).join(', ')}</b></div>`:'';})()}<div class="draw-detail-footer"><span>${safe(selected.stage||'Жеребьёвка')} · ${safe(selected.season||world.season)}</span><button class="btn btn-ghost" id="copySelectedDrawBottomBtn">Копировать список</button></div>`;
    const copyDraw=()=>copyText([`${selected.competitionName} · ${selected.season}`,selected.stage||'',...(selected.groups||[]).flatMap(g=>[`Группа ${g.name}`,...(g.teams||[]).map(t=>typeof t==='string'?t:t.name)]),...(selected.pairs||[]).map(p=>`${p.a||'—'} — ${p.b||'—'}`)].join('\n'));
    $('#copySelectedDrawBtn')?.addEventListener('click',copyDraw);
    $('#copySelectedDrawBottomBtn')?.addEventListener('click',copyDraw);
    detail.querySelectorAll('[data-draw-view]').forEach(btn=>btn.addEventListener('click',()=>{activeDrawView=btn.dataset.drawView;renderDraws();}));
  }
  function renderNationalTeams(){
    if(!world)return;const query=normName(($('#nationalTeamSearch')?.value||'').trim()),region=$('#nationalRegionFilter')?.value||'all';const teams=(E.nationalTeamPreviews?.(world,region==='all'?null:region)||[]).filter(t=>!query||normName(`${t.name} ${t.region||''}`).includes(query)||normName(t.name.split(/\s+/).slice(-1)[0]).startsWith(query));
    if(!teams.some(t=>t.name===activeNationalTeam))activeNationalTeam=teams[0]?.name||null;const selectedPreview=teams.find(t=>t.name===activeNationalTeam)||teams[0];
    const list=$('#nationalTeamList');if(list)list.innerHTML=teams.map(t=>`<button class="national-team-card ${t.name===selectedPreview?.name?'active':''}" data-national-open="${safe(t.name)}"><span class="national-flag-mark nation-flag-large">${nationFlag(t.name)}</span><span><b>${safe(t.name)}</b><small>${safe(t.region)} · игроков в базе: ${t.poolDepth}</small></span><strong>${t.power?Number(t.power).toFixed(1):'—'}</strong></button>`).join('')||'<div class="empty-state">Сборные по этому фильтру не найдены.</div>';
    const detail=$('#nationalTeamDetail');if(!detail)return;if(!selectedPreview){detail.innerHTML='<div class="empty-state">Выбери сборную.</div>';return;}
    const playersBefore=world.players.length,selected=E.nationalTeam?.(world,selectedPreview.name);if(!selected){detail.innerHTML='<div class="empty-state">Состав сборной недоступен.</div>';return;}
    if(world.players.length!==playersBefore){const count=$('#navPlayersCount');if(count)count.textContent=world.players.length.toLocaleString('ru-RU');renderMenuWorldMeta();save();}
    const posOrder=['ВРТ','ЦЗ','ЛЗ','ПЗ','ОПЗ','ЦП','АПЗ','ЛВ','ПВ','ФРВ','НАП'];const roster=selected.squad.slice().sort((a,b)=>posOrder.indexOf(a.position)-posOrder.indexOf(b.position)||b.rating-a.rating);
    detail.innerHTML=`<div class="national-detail-hero"><div class="national-crest nation-flag-large">${nationFlag(selected.name)}</div><div><div class="eyebrow">НАЦИОНАЛЬНАЯ КОМАНДА · ${safe(selected.region)}</div><h2>${safe(selected.name)}</h2><p>${selected.depth} футболистов · ${selected.clubCount} клубов · ${selected.generatedCount||0} сгенерировано для состава</p></div><strong>${selected.power.toFixed(1)}<small>СИЛА</small></strong></div><div class="national-strength-bars">${[['Вратари',selected.goalkeeping],['Защита',selected.defence],['Полузащита',selected.midfield],['Атака',selected.attack]].map(([n,v])=>`<div><span>${n}</span><b>${v?Number(v).toFixed(1):'—'}</b><i><em style="width:${Math.max(0,Math.min(100,Number(v)||0))}%"></em></i></div>`).join('')}</div><div class="national-squad-header"><div><div class="eyebrow">Состав сборной</div><h3>Состав сборной</h3></div><button class="btn btn-ghost" id="copyNationalSquadBtn">Копировать состав</button></div><div class="national-squad-list">${roster.map((p,i)=>`<button class="national-player-row" data-profile="${safe(p.id)}"><span class="national-player-flag">${nationFlag(selected.name)}</span><span class="national-player-num">${String(i+1).padStart(2,'0')}</span><span class="national-player-main"><b>${safe(p.name)}</b><small>${safe(p.clubName||'Без клуба')} · ${safe(p.position)}</small></span><span class="national-player-age">${p.age} лет</span><strong>${p.rating}</strong></button>`).join('')}</div>`;
    $('#copyNationalSquadBtn')?.addEventListener('click',()=>copyText([`Сборная ${selected.name} · ${world.season}`,`Сила: ${selected.power.toFixed(1)}`,...roster.map((p,i)=>`${i+1}. ${p.name} · ${p.position} · ${p.clubName||'Без клуба'} · ${p.rating} OVR`)].join('\n')));
  }
  function renderCoefficients(){
    if(!world)return;const countries=E.coefficientTable(world),clubs=E.clubCoefficientTable(world);const items=activeCoefficientTab==='clubs'?clubs:countries;
    $$('.coefficient-tab[data-coefficient-tab]').forEach(b=>b.classList.toggle('active',b.dataset.coefficientTab===activeCoefficientTab));
    const head=$('#coefficientHead'),body=$('#coefficientBody');if(!head||!body)return;
    if(activeCoefficientTab==='clubs'){head.innerHTML='<tr><th>МЕСТО</th><th>КЛУБ</th><th>СТРАНА</th><th>ЛИГА</th><th>КОЭФФИЦИЕНТ</th><th>СИЛА</th></tr>';body.innerHTML=clubs.slice(0,100).map((c,i)=>`<tr><td><b class="coefficient-rank">${i+1}</b></td><td><b class="club-name-with-badge"><i class="mini-club-badge">${clubBadge(c.name)}</i>${safe(c.name)}</b></td><td><span class="nation-flag-mini">${nationFlag(c.country)}</span> ${safe(c.country)}</td><td>${safe(c.league||'—')}</td><td><strong class="coefficient-value">${c.coefficient.toFixed(3)}</strong></td><td>${c.power}</td></tr>`).join('');}
    else{head.innerHTML='<tr><th>МЕСТО</th><th>СТРАНА</th><th>КОНФЕДЕРАЦИЯ</th><th>КОЭФФИЦИЕНТ</th><th>ИСТОРИЯ</th></tr>';body.innerHTML=countries.map((c,i)=>`<tr><td><b class="coefficient-rank">${i+1}</b></td><td><b><span class="nation-flag-mini">${nationFlag(c.country)}</span> ${safe(c.country)}</b></td><td>${safe(c.region)}</td><td><strong class="coefficient-value">${c.coefficient.toFixed(3)}</strong></td><td>${c.history?.length?c.history.slice(0,3).map(x=>`${safe(x.season)}: ${Number(x.coefficient).toFixed(2)}`).join(' · '):'—'}</td></tr>`).join('');}
    const summary=$('#coefficientSummary');if(summary)summary.innerHTML=`<div class="stat-card"><small class="stat-label">Стран в рейтинге</small><b class="stat-value">${countries.length}</b></div><div class="stat-card"><small class="stat-label">Клубов с коэффициентом</small><b class="stat-value">${clubs.length.toLocaleString('ru-RU')}</b></div><div class="stat-card"><small class="stat-label">Сезон</small><b class="stat-value">${safe(world.season)}</b></div>`;
  }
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
    const real=countRealPlayers(),generated=Math.max(0,world.players.length-real);world.realPlayerCount=real;world.generatedPlayerCount=generated;world.realPlayerTargetMet=real>=10000;
    node.textContent=`${D.leagues.length} лиг · ${world.clubs.length.toLocaleString('ru-RU')} клубов · ${world.players.length.toLocaleString('ru-RU')} футболистов · реальные профили: ${real.toLocaleString('ru-RU')} · сгенерированные: ${generated.toLocaleString('ru-RU')} · сезон ${world.season}`;
  }
  function openSlotDB(){
    if(!('indexedDB' in window))return Promise.reject(new Error('IndexedDB unavailable'));
    if(slotDbPromise)return slotDbPromise;
    const opening=new Promise((resolve,reject)=>{
      const request=indexedDB.open('FutSimObsidianSaveSlots',1);
      request.onupgradeneeded=()=>{if(!request.result.objectStoreNames.contains('slots'))request.result.createObjectStore('slots');};
      request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error||new Error('IndexedDB error'));request.onblocked=()=>reject(new Error('IndexedDB upgrade is blocked'));
    });
    slotDbPromise=opening.catch(err=>{slotDbPromise=null;throw err;});
    return slotDbPromise;
  }
  async function putSlot(index,record){
    const db=await openSlotDB();
    await new Promise((resolve,reject)=>{const tx=db.transaction('slots','readwrite');tx.objectStore('slots').put(record,String(index));tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error||new Error('Save slot failed'));tx.onabort=()=>reject(tx.error||new Error('Save slot aborted'));});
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
      const record={name:clean,savedAt:Date.now(),season:world.season,players:world.players.length,clubs:world.clubs.length,world};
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
    if(world){
      if(!confirm('Создать новую игру? Сначала сохраню текущий мир в один из слотов, затем создам отдельный новый мир.'))return;
      loadSlotMeta();let backupSlot=['1','2','3','4','5'].find(id=>!slotMeta[id]);
      if(!backupSlot){const choice=prompt('Все 5 слотов заняты. В какой слот сохранить текущий мир? Введи номер 1–5 (этот слот будет перезаписан).','5');if(!/^[1-5]$/.test(String(choice||'')))return;backupSlot=String(choice);}
      try{
        const record={name:`Перед новой игрой · ${world.season||'Сохранение'}`,savedAt:Date.now(),season:world.season,players:world.players.length,clubs:world.clubs.length,world};
        await putSlot(backupSlot,record);slotMeta[backupSlot]={name:record.name,savedAt:record.savedAt,season:record.season,players:record.players,clubs:record.clubs};localStorage.setItem(SLOT_META_KEY,JSON.stringify(slotMeta));
      }catch(err){toast('Не удалось сохранить старый мир в слот. Новая игра не создана.');return;}
    }
    world=null;
    {
      menu.classList.add('loading');
      const meta=$('#menuWorldMeta');if(meta)meta.textContent='Создаю базовый мир…';
      try{
        // Offline world creation: all game data ships inside the project archive.
        await new Promise(resolve=>requestAnimationFrame(()=>resolve()));
        world=E.buildInitialWorld();
        world.realPlayerCount=countRealPlayers();world.generatedPlayerCount=Math.max(0,world.players.length-world.realPlayerCount);
        world.realPlayerTargetMet=world.realPlayerCount>=10000;
        prepareWorldUI();
        if(meta)meta.textContent=`Мир готов: ${world.clubs.length.toLocaleString('ru-RU')} клубов · ${world.players.length.toLocaleString('ru-RU')} игроков. Дополнительные базы можно подключить вручную в «Данные».`;
      }catch(err){
        console.error('World creation failed:',err);
        menu.classList.remove('loading');
        if(meta)meta.textContent=`Не удалось создать мир: ${err.message||err}`;
        toast('Ошибка создания мира. Открой консоль браузера для подробностей.');
        return;
      }finally{menu.classList.remove('loading');}
    }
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
    $('#overviewStats').innerHTML=statsCard('ФУТБОЛИСТЫ',count.toLocaleString('ru-RU'),'Все континенты и академии','♟')+statsCard('КЛУБЫ',clubs,'Все команды футбольного мира','▦')+statsCard('СЫГРАННЫЕ МАТЧИ',matches.toLocaleString('ru-RU'),'Во всех симулированных турнирах','◉')+statsCard('ПОД НАБЛЮДЕНИЕМ',watched,'Избранные футболисты','☆');
    $('#dashboardNews').innerHTML=world.news.slice(0,4).map(n=>`<div class="compact-news"><div class="news-marker"></div><div><b>${safe(n.title)}</b><small>${safe(n.time)} · ${safe(n.category.toUpperCase())}</small></div></div>`).join('');
    $('#navPlayersCount').textContent=count.toLocaleString('ru-RU');$('#navWatchCount').textContent=watched;
  }
  function fillLeagueSelects(){
    const options=D.leagues.map(l=>`<option value="${l.id}">${safe(l.name)} · ${safe(l.country)}</option>`).join('');
    ['simLeague','playerLeagueFilter','clubLeagueFilter','tableLeagueSelect'].forEach(id=>{const el=$(`#${id}`);if(!el)return;const old=el.value;const prefix=id==='simLeague'?`<option value="world">🌐 Весь мир · ${D.leagues.length} лиг и дивизионов</option>`:(id==='playerLeagueFilter'||id==='clubLeagueFilter'?'<option value="all">Все лиги</option>':'');el.innerHTML=prefix+options;if([...el.options].some(o=>o.value===old))el.value=old;else if(id==='simLeague')el.value='world';});
  }
  function renderSimulation(){
    fillLeagueSelects();const leagueId=$('#simLeague').value||'world';const isWorld=leagueId==='world';const league=leagueById(leagueId);const clubs=isWorld?world.clubs:world.clubs.filter(c=>c.leagueId===leagueId);const round=world.rounds[leagueId];
    const seasonMatches=world.results.filter(r=>String(r.season||world.season)===String(world.season));
    const visibleMatches=isWorld?seasonMatches:seasonMatches.filter(r=>r.leagueId===leagueId&&!r.tournamentId);
    const roundsPlayed=isWorld?Number(world.calendarWeek||0):Number(round?.played||0);
    const roundsTotal=isWorld?Math.max(0,...D.leagues.map(l=>Number(world.rounds?.[l.id]?.total)||(()=>{const n=world.clubs.filter(c=>c.leagueId===l.id).length;return n%2===0?Math.max(0,(n-1)*2):Math.max(0,n*2);})())):Number(round?.total||0);
    const heroSeason=$('#simHeroSeason'),heroMatches=$('#simHeroMatches'),heroClubs=$('#simHeroClubs'),heroRounds=$('#simHeroRounds'),heroScope=$('#simHeroScope');
    if(heroSeason)heroSeason.textContent=world.season;
    if(heroMatches)heroMatches.textContent=visibleMatches.length.toLocaleString('ru-RU');
    if(heroClubs)heroClubs.textContent=clubs.length.toLocaleString('ru-RU');
    if(heroRounds)heroRounds.textContent=`${roundsPlayed} / ${roundsTotal||'—'}`;
    if(heroScope)heroScope.textContent=isWorld?'ВСЕ ЛИГИ И ТУРНИРЫ':`${league?.country||''} · ${league?.name||''}`;
    if(isWorld){
      const completed=D.leagues.filter(l=>world.rounds[l.id]?.played>=world.rounds[l.id]?.total).length;
      const totalRounds=D.leagues.reduce((n,l)=>n+(world.rounds[l.id]?.total||(()=>{const n=world.clubs.filter(c=>c.leagueId===l.id).length;return n%2===0?Math.max(0,(n-1)*2):Math.max(0,n*2);})()),0);
      const playedRounds=D.leagues.reduce((n,l)=>n+(world.rounds[l.id]?.played||0),0);
      const windowState=world.transferWindow?.status==='open'?`${world.transferWindow.phase==='winter'?'Зимнее':'Летнее'} окно открыто`:'Окно закрыто';
      $('#simLeagueInfo').innerHTML=`<div class="context-row"><span>Охват</span><b>Весь футбольный мир</b></div><div class="context-row"><span>Соревнования</span><b>${D.leagues.length} чемпионатов</b></div><div class="context-row"><span>Клубы</span><b>${clubs.length.toLocaleString('ru-RU')}</b></div><div class="context-row"><span>Сыграно туров</span><b>${playedRounds} / ${totalRounds}</b></div><div class="context-row"><span>Завершено чемпионатов</span><b>${completed} / ${D.leagues.length}</b></div><div class="context-row"><span>Контракты</span><b>${windowState}</b></div>`;
      const results=world.results.filter(r=>(!r.season||r.season===world.season)).slice(-5).reverse();$('#recentResults').innerHTML=results.length?results.map(recentMatchRow).join(''):'<div class="empty-state">Пока нет результатов. Запусти мировую симуляцию.</div>';
    }else{
      const windowState=world.transferWindow?.status==='open'?`${world.transferWindow.phase==='winter'?'Зимнее':'Летнее'} окно открыто`:'Окно закрыто';
      $('#simLeagueInfo').innerHTML=`<div class="context-row"><span>Страна</span><b>${safe(league?.country||'—')}</b></div><div class="context-row"><span>Регион</span><b>${safe(league?.region||'Европа')}</b></div><div class="context-row"><span>Клубов в лиге</span><b>${clubs.length}</b></div><div class="context-row"><span>Формат</span><b>Два круга · ${Math.max(0,clubs.length%2===0?(clubs.length-1)*2:clubs.length*2)} туров</b></div><div class="context-row"><span>Сыграно</span><b>${round?.played||0} / ${round?.total||Math.max(0,clubs.length%2===0?(clubs.length-1)*2:clubs.length*2)}</b></div><div class="context-row"><span>Контракты</span><b>${windowState}</b></div>`;
      const results=world.results.filter(r=>r.leagueId===leagueId&&(!r.season||r.season===world.season)).slice(-5).reverse();$('#recentResults').innerHTML=results.length?results.map(recentMatchRow).join(''):'<div class="empty-state">Пока нет результатов. Запусти первый тур.</div>';
    }
    const stopLabel=$('#simStopPointLabel'),stopInput=$('#simStopPoint'),stopToggle=$('#simStopPointEnabled');
    if(stopLabel&&stopInput){const current=isWorld?(Number(world.calendarWeek)||0)+1:(Number(round?.played)||0)+1;const total=isWorld?Math.max(38,...D.leagues.map(l=>world.rounds?.[l.id]?.total||38)):(round?.total||Math.max(1,(clubs.length-1)*2));stopLabel.textContent=isWorld?'Неделя':'Тур';stopInput.min=String(current);stopInput.max=String(total);if(!stopInput.dataset.initialized||Number(stopInput.value)<current){stopInput.value=String(current);stopInput.dataset.initialized='1';}stopInput.disabled=!stopToggle?.checked;}
    const runButton=$('#runSimulationBtn');if(runButton){const needsFinalize=isWorld&&E.worldSeasonComplete(world)&&!world.globalWorldSeasonComplete;runButton.innerHTML=needsFinalize?'Завершить сезон':'Запустить симуляцию';runButton.disabled=false;}
    updateNextSeasonButton();
  }
  function updateNextSeasonButton(){const b=$('#nextSeasonBtn');if(!b)return;const done=!!world.globalWorldSeasonComplete;b.classList.toggle('hidden',!done);}
  function fillPlayerFilterOptions(){
    const select=$('#playerNationalityFilter');if(!select)return;const old=select.value;const nations=[...new Set([...(D.nationalities||[]),...world.players.map(p=>p.nationality).filter(Boolean)])].sort(new Intl.Collator('ru',{sensitivity:'base',numeric:true}).compare);
    select.innerHTML='<option value="all">Все страны</option>'+nations.map(n=>`<option value="${safe(n)}">${safe(n)}</option>`).join('');if(nations.includes(old))select.value=old;else select.value='all';
  }
  function renderPlayers(){
    fillLeagueSelects();fillPlayerFilterOptions();
    const search=($('#playerSearch')?.value||'').trim().toLowerCase(),league=$('#playerLeagueFilter')?.value||'all',position=$('#playerPositionFilter')?.value||'all',sort=$('#playerSort')?.value||'rating';
    const nation=$('#playerNationalityFilter')?.value||'all',watching=$('#playerWatchingFilter')?.value||'all',ageMinRaw=$('#playerAgeMin')?.value,ageMaxRaw=$('#playerAgeMax')?.value,ageMin=Math.max(14,ageMinRaw===''?14:Number(ageMinRaw)||14),ageMax=Math.min(42,ageMaxRaw===''?42:Number(ageMaxRaw)||42),status=$('#playerStatusFilter')?.value||'all',source=$('#playerSourceFilter')?.value||'all',ratingMin=Number($('#playerRatingMin')?.value)||0,foot=$('#playerFootFilter')?.value||'all';
    let list=world.players.filter(p=>{
      const generated=String(p.source||'').startsWith('generated'),real=!generated&&(p.source==='curated-2018'||p.source==='fifa19-2018'||String(p.source||'').includes('transfermarkt')||!!p.transfermarktId||!!p.fifa19Id||!!p.historicalStats);
      return (!search||`${p.name} ${p.clubName} ${p.nationality}`.toLowerCase().includes(search))&&(league==='all'||p.leagueId===league)&&(position==='all'||p.position===position)&&(nation==='all'||p.nationality===nation)&&p.age>=Math.min(ageMin,ageMax)&&p.age<=Math.max(ageMin,ageMax)&&(status==='all'||(status==='youth'&&!p.isRetired&&p.age<21)||(status==='senior'&&!p.isRetired&&p.age>=21)||(status==='retired'&&p.isRetired))&&(source==='all'||(source==='generated'&&generated)||(source==='real'&&real)||(source==='custom'&&p.source==='custom'))&&p.rating>=ratingMin&&(foot==='all'||p.foot===foot)&&(watching==='all'||(watching==='watched'&&p.watching)||(watching==='unwatched'&&!p.watching));
    });
    const sorters={rating:(a,b)=>b.rating-a.rating,value:(a,b)=>b.value-a.value,age:(a,b)=>a.age-b.age,name:(a,b)=>a.name.localeCompare(b.name)};list.sort(sorters[sort]||sorters.rating);playerFilterCache=list;
    const pages=Math.max(1,Math.ceil(list.length/playersPageSize));playerPage=Math.max(0,Math.min(playerPage,pages-1));const current=list.slice(playerPage*playersPageSize,(playerPage+1)*playersPageSize);
    $('#playersTableBody').innerHTML=current.map(p=>{const mark=p.isRetired?'<small class="source-flag retired-flag">RET</small>':p.source?.startsWith('generated')?'<small class="source-flag">GEN</small>':p.fifa19Id||p.source==='fifa19-2018'?'<small class="source-flag tm-flag">F19</small>':(p.transfermarktId||p.source?.startsWith('transfermarkt'))?'<small class="source-flag tm-flag">TM</small>':p.source==='curated-2018'?'<small class="source-flag">BASE</small>':'';return `<tr><td><div class="player-cell"><div class="player-avatar">${p.avatar?`<img src="${p.avatar}" alt="">`:safe(E.initials(p.name))}</div><div><b>${safe(p.name)} ${mark}</b><small>${safe(p.nationality)} · ${p.isRetired?'Завершил карьеру':safe(p.squadRole|| (p.isYouth?'Молодёжь':'Резерв'))}</small></div></div></td><td><span class="club-name-with-badge"><i class="mini-club-badge">${p.clubId?clubBadge(p.clubName):'—'}</i>${safe(p.clubName||'Без клуба')}</span></td><td>${p.age}</td><td>${safe(p.position)}</td><td><span class="rating-pill">${p.rating}</span></td><td class="money">${p.isRetired?'—':money(p.value||0)}</td><td>${p.stats.apps}</td><td>${p.stats.goals} · ${p.stats.assists}</td><td><div class="inline-actions"><button class="mini-action ${p.watching?'following':''}" data-follow="${p.id}" title="Наблюдать">☆</button><button class="mini-action" data-profile="${p.id}" title="Профиль">↗</button></div></td></tr>`;}).join('')||'<tr><td colspan="10" class="no-results">Ничего не найдено.</td></tr>';
    $('#playerListSummary').textContent=`ФУТБОЛИСТЫ · ${list.length.toLocaleString('ru-RU')}`;$('#playerFilterCount').textContent=`Найдено ${list.length.toLocaleString('ru-RU')} игроков`;
    $('#playerPaginationLabel').textContent=`Показано ${list.length?playerPage*playersPageSize+1:0}–${Math.min((playerPage+1)*playersPageSize,list.length)} из ${list.length}`;$('#playersPrev').disabled=playerPage===0;$('#playersNext').disabled=playerPage>=pages-1;$('#navPlayersCount').textContent=world.players.length.toLocaleString('ru-RU');
  }
  function clubBadge(name){const logo=clubAsset(name);return logo?`<img src="${safe(logo)}" alt="" loading="lazy">`:safe(String(name).split(/\s+/).map(x=>x[0]||'').join('').slice(0,3).toUpperCase());}
  function clubMonogram(name){const words=String(name||'Клуб').replace(/[^\p{L}\p{N} ]/gu,' ').trim().split(/\s+/).filter(Boolean);const common=new Set(['fc','cf','sc','ac','as','club','football','fk','afc','the']);const useful=words.filter(w=>!common.has(w.toLowerCase()));const src=useful.length?useful:words;return safe((src.slice(0,2).map(w=>w[0]).join('')||'FC').toUpperCase());}
  const euro=(n)=>`€${Math.round(Number(n)||0).toLocaleString('ru-RU')}`;
  const contractTermDefaults={signingBonus:0,appearanceBonus:0,goalBonus:0,assistBonus:0,cleanSheetBonus:0,releaseClause:0};
  const contractTerms=(value={})=>Object.fromEntries(Object.keys(contractTermDefaults).map(k=>[k,Math.max(0,Math.min(1_000_000_000,Math.round(Number(value?.[k])||0)))]));
  const nationFlag=name=>{const key=String(name||'').normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');const flags={unitedkingdom:'🇬🇧',england:'🏴',scotland:'🏴',wales:'🏴',northernireland:'🇬🇧',czechrepublic:'🇨🇿',czechia:'🇨🇿',bosniaandherzegovina:'🇧🇦',ivorycoast:'🇨🇮',cotedivoire:'🇨🇮',unitedstates:'🇺🇸',unitedstatesofamerica:'🇺🇸',southkorea:'🇰🇷',korearepublic:'🇰🇷',turkiye:'🇹🇷',türkiye:'🇹🇷',ukraine:'🇺🇦',украина:'🇺🇦',england:'🇬🇧',англия:'🇬🇧',scotland:'🇬🇧',шотландия:'🇬🇧',wales:'🇬🇧',уэльс:'🇬🇧',ireland:'🇮🇪',ирландия:'🇮🇪',northernireland:'🇬🇧',france:'🇫🇷',франция:'🇫🇷',germany:'🇩🇪',германия:'🇩🇪',spain:'🇪🇸',испания:'🇪🇸',italy:'🇮🇹',италия:'🇮🇹',portugal:'🇵🇹',португалия:'🇵🇹',netherlands:'🇳🇱',нидерланды:'🇳🇱',holland:'🇳🇱',belgium:'🇧🇪',бельгия:'🇧🇪',brazil:'🇧🇷',бразилия:'🇧🇷',argentina:'🇦🇷',аргентина:'🇦🇷',croatia:'🇭🇷',хорватия:'🇭🇷',serbia:'🇷🇸',сербия:'🇷🇸',poland:'🇵🇱',польша:'🇵🇱',turkey:'🇹🇷',турция:'🇹🇷',japan:'🇯🇵',япония:'🇯🇵',southkorea:'🇰🇷',южнаякорея:'🇰🇷',usa:'🇺🇸',сша:'🇺🇸',mexico:'🇲🇽',мексика:'🇲🇽',morocco:'🇲🇦',марокко:'🇲🇦',senegal:'🇸🇳',сенегал:'🇸🇳',nigeria:'🇳🇬',нигерия:'🇳🇬',cameroon:'🇨🇲',камерун:'🇨🇲',ghana:'🇬🇭',гана:'🇬🇭',cotedivoire:'🇨🇮',switzerland:'🇨🇭',швейцария:'🇨🇭',austria:'🇦🇹',австрия:'🇦🇹',denmark:'🇩🇰',дания:'🇩🇰',sweden:'🇸🇪',швеция:'🇸🇪',norway:'🇳🇴',норвегия:'🇳🇴',uk:'🇬🇧',россия:'🇷🇺',russia:'🇷🇺',уругвай:'🇺🇾',uruguay:'🇺🇾',колумбия:'🇨🇴',colombia:'🇨🇴',чехия:'🇨🇿',czechia:'🇨🇿',czechrepublic:'🇨🇿',словакия:'🇸🇰',slovakia:'🇸🇰',словения:'🇸🇮',slovenia:'🇸🇮',дания:'🇩🇰',denmark:'🇩🇰',румыния:'🇷🇴',romania:'🇷🇴',австрия:'🇦🇹',austria:'🇦🇹',китай:'🇨🇳',china:'🇨🇳',чили:'🇨🇱',chile:'🇨🇱',греция:'🇬🇷',greece:'🇬🇷',алжир:'🇩🇿',algeria:'🇩🇿',мали:'🇲🇱',mali:'🇲🇱',парагвай:'🇵🇾',paraguay:'🇵🇾',канада:'🇨🇦',canada:'🇨🇦',австралия:'🇦🇺',australia:'🇦🇺',таиланд:'🇹🇭',thailand:'🇹🇭',костарика:'🇨🇷',costarica:'🇨🇷',гондурас:'🇭🇳',honduras:'🇭🇳',габон:'🇬🇦',gabon:'🇬🇦',египет:'🇪🇬',egypt:'🇪🇬',эквадор:'🇪🇨',ecuador:'🇪🇨',ямайка:'🇯🇲',jamaica:'🇯🇲',ирак:'🇮🇶',iraq:'🇮🇶',новаязеландия:'🇳🇿',newzealand:'🇳🇿',буркинафасо:'🇧🇫',burkinafaso:'🇧🇫',кения:'🇰🇪',kenya:'🇰🇪',дрконго:'🇨🇩',democraticrepublicofthecongo:'🇨🇩',катар:'🇶🇦',qatar:'🇶🇦',иран:'🇮🇷',iran:'🇮🇷',вьетнам:'🇻🇳',vietnam:'🇻🇳',болгария:'🇧🇬',bulgaria:'🇧🇬',панама:'🇵🇦',panama:'🇵🇦',гаити:'🇭🇹',haiti:'🇭🇹',перу:'🇵🇪',peru:'🇵🇪',тунис:'🇹🇳',tunisia:'🇹🇳',тринидадитобаго:'🇹🇹',trinidadandtobago:'🇹🇹',исландия:'🇮🇸',iceland:'🇮🇸',саудовскаяаравия:'🇸🇦',saudiarabia:'🇸🇦',юар:'🇿🇦',southafrica:'🇿🇦',замбия:'🇿🇲',zambia:'🇿🇲',оаэ:'🇦🇪',uae:'🇦🇪',bosniaandherzegovina:'🇧🇦',боснияигерцеговина:'🇧🇦',котдивуар:'🇨🇮',котдивуара:'🇨🇮'};return flags[key]||'🏳️';};
  const teamBadge=name=>{const flag=nationFlag(name);return flag&&flag!=='🏳️'?`<i class="nation-flag-mini">${flag}</i>`:`<i class="mini-club-badge">${clubBadge(name||'')}</i>`;};
  function renderClubs(){
    fillLeagueSelects();const search=$('#clubSearch')?.value||'',filter=$('#clubLeagueFilter')?.value||'all',sort=$('#clubSort')?.value||'power';let clubs=world.clubs.filter(c=>(filter==='all'||c.leagueId===filter)&&directorySearchMatches(search,`${c.name} ${c.league} ${c.country} ${c.region}`));clubs.sort(sort==='name'?(a,b)=>a.name.localeCompare(b.name):(a,b)=>b.power-a.power);
    $('#clubGrid').innerHTML=clubs.slice(0,clubVisibleCount).map(c=>`<div class="club-card" data-club="${c.id}"><div class="club-card-top"><div class="club-badge">${clubBadge(c.name)}</div><button type="button" class="club-follow-star" data-follow-club="${c.id}" title="Следить за клубом">${c.watching?'★':'☆'}</button><div class="club-league-tag">${safe(c.region||'КЛУБ')}</div></div><h3>${safe(c.name)}</h3><div class="club-country">${safe(c.country)} · ${safe(c.formation)}</div><div class="club-card-foot"><span>${safe(c.coach)}</span><b>${c.power} OVR</b></div></div>`).join('');
    $('#clubGridMore').innerHTML=clubs.length>clubVisibleCount?`<div class="club-grid-more-note">Показано ${Math.min(clubVisibleCount,clubs.length)} из ${clubs.length.toLocaleString('ru-RU')} клубов</div><button id="clubShowMore" class="btn btn-ghost">Показать ещё 80 клубов ↓</button>`:`<div class="club-grid-more-note">Показано клубов: ${clubs.length.toLocaleString('ru-RU')}</div>`;
    if($('#clubShowMore'))$('#clubShowMore').onclick=()=>{clubVisibleCount+=80;renderClubs();};
    // International competitions are shown only in the Tournament Center, not mixed into club listings.
  }
  function renderTransfers(){
    const s=$('#transferSearch')?.value||'',cat=$('#transferCategory')?.value||'all',status=$('#transferStatus')?.value||'completed';
    let list=(world.transfers||[]).filter(t=>{
      const stateOk=status==='all'?(t.status==='completed'||t.status==='offer'):status==='offer'?t.status==='offer':t.status==='completed';
      const normalizedRole=t.role==='Резерв'?'Ротация':t.role;const roleOk=cat==='role-starter'?normalizedRole==='Основа':cat==='role-rotation'?normalizedRole==='Ротация':cat==='role-youth'?normalizedRole==='Молодёжь'&&Number(t.age)<21:cat==='loan'?(t.type==='loan'||t.isLoan===true):true;
      return stateOk&&roleOk&&(cat!=='offers'||t.status==='offer')&&directorySearchMatches(s,`${t.playerName} ${t.fromClub} ${t.toClub}`);
    });
    if(cat==='rating')list.sort((a,b)=>b.rating-a.rating);else if(cat==='value')list.sort((a,b)=>(b.actualFee??b.fee)-(a.actualFee??a.fee));else list.sort((a,b)=>(b.completedAt||0)-(a.completedAt||0)||String(b.id).localeCompare(String(a.id)));
    transferFilterCache=list;
    const offers=world.transfers.filter(t=>t.status==='offer').length,done=world.transfers.filter(t=>t.status==='completed').length;
    const w=world.transferWindow||{},phaseLabel=w.phase==='winter'?'зимнее':'летнее',nextLabel=w.status==='open'?(w.phase==='winter'?'ЗИМНЕЕ':'ЛЕТНЕЕ'):(w.phase==='summer'?'ЗИМНЕЕ':'ЛЕТНЕЕ');
    $('#transferStats').innerHTML=statsCard('ФАКТИЧЕСКИЕ ПЕРЕХОДЫ',done,'Только завершённые сделки','✓')+statsCard('ИНТЕРЕСЫ КЛУБОВ',offers,'Ожидают твоего решения','◷')+statsCard('АКТИВНОЕ ОКНО',w.status==='open'?phaseLabel.toUpperCase():'ЗАКРЫТО',w.status==='open'?'Клубы могут подписывать игроков':'Переходы временно недоступны','▣')+statsCard('СЛЕДУЮЩЕЕ ОКНО',nextLabel,'Переходы симулируются календарём сезона','⇄');
    const statusLine=$('#transferWindowStatus');if(statusLine)statusLine.innerHTML=`<span class="window-status-dot ${w.status==='open'?'is-open':''}"></span><div><b>${w.status==='open'?`${phaseLabel[0].toUpperCase()+phaseLabel.slice(1)} трансферное окно открыто`:`Трансферное окно закрыто`}</b><small>${w.status==='open'?`Сезон ${safe(world.season)} · создано предложений: ${Number(w.offersCreated||0)} · закрытие произойдёт автоматически по календарю`:`Следующее окно: ${nextLabel.toLowerCase()} · при полной симуляции летнее и зимнее окна обрабатываются отдельно`}</small></div>`;
    $('#closeTransferWindowBtn').textContent=`Завершить ${phaseLabel} окно`;
    $('#closeTransferWindowBtn').disabled=w.status!=='open';
    $('#transferSummary').textContent=`${status==='completed'?'СОСТОЯВШИЕСЯ ПЕРЕХОДЫ':status==='offer'?'АКТИВНЫЕ ИНТЕРЕСЫ КЛУБОВ':'ТРАНСФЕРЫ И ИНТЕРЕСЫ'} · ${list.length}`;
    $('#transferList').innerHTML=list.slice(0,180).map(t=>{
      const completed=t.status==='completed',isLoan=t.type==='loan'||t.isLoan===true,fee=completed?(t.actualFee??t.fee):t.fee;
      const playerAction=completed?'data-profile':'data-transfer-options';
      const dateLabel=completed?(t.completedAt?new Date(t.completedAt).toLocaleDateString('ru-RU'):`${safe(t.season||'')} · ${t.windowPhase==='winter'?'зима':'лето'}`):`${safe(t.season||world.season)} · ${t.windowPhase==='winter'?'зимнее окно':'летнее окно'}`;
      const transferPlayer=byId(t.playerId);const transferAvatar=transferPlayer?.avatar?`<img src="${safe(transferPlayer.avatar)}" alt="" loading="lazy">`:safe(E.initials(t.playerName));const roleLabel=t.role==='Резерв'?'Ротация':(['Основа','Ротация','Молодёжь'].includes(t.role)?t.role:'Роль не указана');const loanYear=Number(t.returnSeasonYear)||Number(String(t.season||world.season||'2018').slice(0,4));const loanUntil=`${loanYear}/${String(loanYear+1).slice(-2)}`;const termText=isLoan?`возврат до ${loanUntil}`:`${t.years||2} лет`;
      return `<div class="transfer-item ${completed?'transfer-completed':'transfer-pending'}"><div class="transfer-player-avatar">${transferAvatar}</div><div class="transfer-player"><button class="transfer-player-link" ${playerAction}="${safe(t.playerId)}">${safe(t.playerName)}</button><small>OVR ${t.rating||'—'} · ${t.age||'—'} лет · ${safe(dateLabel)}</small><small class="transfer-role-tag">${safe(roleLabel)}</small></div><div class="transfer-club"><b class="club-name-with-badge"><i class="mini-club-badge">${clubBadge(t.fromClub||'')}</i>${safe(t.fromClub||'Без клуба')}</b><small>${completed?'Откуда':'Текущий клуб'}</small></div><div class="transfer-club"><b class="club-name-with-badge"><i class="mini-club-badge">${clubBadge(t.toClub)}</i>${safe(t.toClub)}</b><small>${safe(t.reason||'Предложение клуба')}</small></div><div class="transfer-arrow">→</div><div class="transfer-fee"><b>${money(fee||0)}</b><small>${isLoan?'Аренда':completed?'Фактическая сумма':'Сумма предложения'} · ${termText}</small>${byId(t.playerId)?.isRetired?'':`<small>Рын. стоимость: ${money(t.marketValue||0)}</small>`}${isLoan?`<small class="loan-transfer-mark">АРЕНДА · ${Math.round((Number(t.wageShare??.6))*100)}% зарплаты платит арендатор</small>`:''}</div>${completed?`<span class="status-tag transfer-done-tag">Состоялся</span>`:`<button class="btn btn-primary" data-accept="${safe(t.id)}">Принять</button>`}</div>`;
    }).join('')||`<div class="empty-state"><strong>${status==='completed'?'Пока нет состоявшихся переходов':'Пока нет предложений'}</strong><p>${status==='completed'?'Когда клубы завершат сделки, они появятся здесь. Неудачные интересы и закрытые предложения не показываются.':'Открой профиль футболиста и запроси интересы клубов или продолжи симуляцию до следующего трансферного окна.'}</p></div>`;
  }
  const competitionCategoryLabels={leagues:'Лиги',cups:'Кубки',national:'Турниры сборных','national-youth':'Молодёжные турниры сборных','international-clubs':'Международные клубные турниры'};
  function competitionCategoryForResult(r,compMap){
    if(r.tournamentId&&compMap.has(r.tournamentId)){const c=compMap.get(r.tournamentId),parent=compMap.get(c.parentCompetitionId);return (c.kind==='qualification'?parent?.kind:c.kind)==='domestic'?'cups':'international-clubs';}
    if(r.youthNational||String(r.leagueId||'').startsWith('national_youth_'))return 'national-youth';
    if(r.nationalTeams||String(r.leagueId||'').startsWith('national_'))return 'national';
    if(String(r.leagueId||'').startsWith('continental_')||r.leagueId==='club_world_cup')return 'international-clubs';
    return r.tournamentName?'cups':null;
  }
  function leagueSeasonStandings(leagueId,season,matches){
    const rows=[],byId=new Map(),byName=new Map();
    const ensure=(id,name)=>{
      const clean=String(name||'').trim();
      if(id&&byId.has(String(id)))return byId.get(String(id));
      const nameKey=clean.toLocaleLowerCase('ru');
      if(nameKey&&byName.has(nameKey))return byName.get(nameKey);
      const row={id:id||null,name:clean||'—',played:0,wins:0,draws:0,losses:0,gf:0,ga:0,points:0};
      rows.push(row);if(id)byId.set(String(id),row);if(nameKey)byName.set(nameKey,row);return row;
    };
    const isHistorical=String(season)!==String(world.season);
    if(isHistorical&&!(matches||[]).length)return [];
    if(!isHistorical)(world.clubs||[]).filter(c=>c.leagueId===leagueId).forEach(c=>ensure(c.id,c.name));
    (matches||[]).forEach(m=>{ensure(m.homeId,m.home);ensure(m.awayId,m.away);});
    (matches||[]).forEach(m=>{
      const h=ensure(m.homeId,m.home),a=ensure(m.awayId,m.away);
      const hg=Math.max(0,Number(m.regulationHomeGoals??m.homeGoals)||0),ag=Math.max(0,Number(m.regulationAwayGoals??m.awayGoals)||0);
      h.played++;a.played++;h.gf+=hg;h.ga+=ag;a.gf+=ag;a.ga+=hg;
      if(hg>ag){h.wins++;a.losses++;h.points+=3;}
      else if(ag>hg){a.wins++;h.losses++;a.points+=3;}
      else{h.draws++;a.draws++;h.points++;a.points++;}
    });
    return rows.sort((a,b)=>b.points-a.points||(b.gf-b.ga)-(a.gf-a.ga)||b.gf-a.gf||b.wins-a.wins||a.name.localeCompare(b.name,'ru'));
  }
  function collectCompetitionViews(season){
    const memoKey=String(season),memo=competitionViewsMemo.get(memoKey);
    if(memo&&memo.world===world&&memo.resultsRef===world.results&&memo.resultsLength===(world.results||[]).length&&memo.competitionsRef===world.competitions&&memo.competitionsLength===(world.competitions||[]).length&&memo.drawLength===(world.drawHistory||[]).length&&memo.trophyLength===(world.trophies||[]).length&&memo.week===Number(world.calendarWeek||0))return memo.items;
    const map=new Map(), compMap=new Map((world.competitions||[]).map(c=>[c.id,c]));
    const clubsByLeague=new Map();
    for(const club of world.clubs||[]){if(!clubsByLeague.has(club.leagueId))clubsByLeague.set(club.leagueId,[]);clubsByLeague.get(club.leagueId).push(club);}
    const seasonResults=(world.results||[]).filter(r=>String(r.season||season)===String(season));
    const resultsByLeague=new Map(),resultsByTournament=new Map();
    for(const result of seasonResults){
      if(!result.tournamentId&&result.leagueId){if(!resultsByLeague.has(result.leagueId))resultsByLeague.set(result.leagueId,[]);resultsByLeague.get(result.leagueId).push(result);}
      if(result.tournamentId){if(!resultsByTournament.has(result.tournamentId))resultsByTournament.set(result.tournamentId,[]);resultsByTournament.get(result.tournamentId).push(result);}
    }
    const seasonCompetitions=(world.competitions||[]).filter(c=>String(c.season||season)===String(season));
    const add=(name,category,meta={})=>{
      const key=`${season}::${category}::${name}`;
      if(!map.has(key))map.set(key,{key,name,category,season,region:'',status:'Запланирован',winner:'',participants:[],matches:[],groups:[],leagueId:null,competitionId:null,stage:'',nextWeek:null});
      const item=map.get(key);Object.assign(item,Object.fromEntries(Object.entries(meta).filter(([,v])=>v!==undefined&&v!==null&&v!=='')));
      return item;
    };
    // Every domestic league can be opened independently, even before its first result.
    D.leagues.forEach(l=>{
      const item=add(l.name,'leagues',{region:l.region,country:l.country,leagueId:l.id,stage:'Чемпионат',status:'Идёт сезон'});
      item.participants=(clubsByLeague.get(l.id)||[]).map(c=>c.name);
      item.matches=resultsByLeague.get(l.id)||[];
      const isCurrentSeason=String(season)===String(world.season);
      const historicalTable=leagueSeasonStandings(l.id,season,item.matches);
      const participantCount=item.matches.length?new Set(item.matches.flatMap(m=>[m.homeId||m.home,m.awayId||m.away])).size:item.participants.length;
      const expectedMatches=participantCount>1?participantCount*(participantCount-1):0;
      const finished=isCurrentSeason
        ? world.rounds?.[l.id]?.total>0&&world.rounds[l.id].played>=world.rounds[l.id].total
        : expectedMatches>0&&item.matches.length>=expectedMatches;
      if(finished){item.winner=historicalTable[0]?.name||'';item.status='Завершён';}
      else if(!isCurrentSeason)item.status=item.matches.length?'Архив неполный':'Нет сохранённых матчей';
      item.totalMatches=item.matches.length;
    });
    seasonCompetitions.forEach(c=>{
      const parent=compMap.get(c.parentCompetitionId),kind=c.kind==='qualification'?(parent?.kind||'continental'):c.kind;const category=kind==='domestic'?'cups':'international-clubs';
      const competitionStatus=c.status==='completed'?'Завершён':c.status==='league-phase'?`League phase · ${Number(c.leagueRound||0)}/8`:c.status==='group-stage'?'Групповой этап':c.playoffPhase?'Стыковые матчи':c.groupStageComplete?'Плей-офф':(c.status==='waiting-qualification'?'Ожидает квалификацию':(c.roundNumber>0?'Идёт':'Запланирован'));
      const nextStage=c.status==='league-phase'?`League phase · ${Number(c.leagueRound||0)+1}/8`:c.playoffPhase?'Стыковые матчи за выход в 1/8 финала':c.status==='group-stage'?`Групповой этап · ${Number(c.groupRound||0)+1}/6`:c.teamIds?.length<=2?'Финал':c.teamIds?.length<=4?'Полуфинал':c.teamIds?.length<=8?'Четвертьфинал':c.teamIds?.length<=16?'1/8 финала':'Плей-офф';
      const item=add(c.name,category,{region:c.region,country:c.country,competitionId:c.id,stage:c.stage||'Плей-офф',nextStage,status:competitionStatus,winner:c.winnerName||'',nextWeek:c.nextWeek});
      item.participants=(c.leaguePhaseParticipants||c.participantIds||c.teamIds||[]).map(id=>clubById(id)?.name).filter(Boolean);item.twoLegged=!!c.twoLegged;
      item.groups=(c.groupStageGroups||[]).map(g=>({name:g.name,teams:(g.teamIds||[]).map(id=>clubById(id)?.name).filter(Boolean),table:(g.table||[]).map(x=>({...x}))}));
      if(c.leaguePhaseTable?.length)item.groups=[{name:'League phase',teams:c.leaguePhaseTable.map(x=>x.name),table:c.leaguePhaseTable.map(x=>({...x}))}];
      const logged=c.matchLog||[];const live=resultsByTournament.get(c.id)||[];
      const unique=new Map();[...logged,...live].forEach(m=>unique.set(m.id,m));item.matches=[...unique.values()];
      item.totalMatches=item.matches.length;
      if(item.matches.length){const latestMatch=item.matches[0];item.stage=latestMatch?.stage||item.stage;}
      if(c.status!=='completed'&&item.matches.length){const remaining=c.teamIds?.length||item.participants.length||0;item.nextStage=remaining<=2?'Финал':remaining<=4?'Полуфинал':remaining<=8?'Четвертьфинал':remaining<=16?'1/8 финала':item.stage||'Групповой этап';}
    });
    seasonResults.filter(r=>r.tournamentName).forEach(r=>{
      const category=competitionCategoryForResult(r,compMap);if(!category)return;
      const item=add(r.tournamentName,category,{region:itemRegion(r,category),status:'Завершён'});
      if(!item.matches.includes(r))item.matches.push(r);
      [r.home,r.away].filter(Boolean).forEach(n=>{if(!item.participants.includes(n))item.participants.push(n);});
      item.totalMatches=item.matches.length;
    });
    // Add summary records for one-shot continental and national tournaments when match logs are absent.
    (world.continentalHistory||[]).filter(h=>String(h.season)===String(season)).forEach(h=>(h.outcomes||[]).forEach(o=>{
      const item=add(o.name,'international-clubs',{region:o.region,status:'Завершён',winner:o.winner||''});
      (o.participants||[]).forEach(n=>{if(!item.participants.includes(n))item.participants.push(n);});
    }));
    (world.nationalTournamentHistory||[]).filter(h=>String(h.season)===String(season)).forEach(h=>(h.outcomes||[]).forEach(o=>{
      const item=add(o.name,o.category||'national',{region:o.region,status:'Завершён',winner:o.winner||'',stage:'Завершён',nextStage:'Завершён',ageBand:o.ageBand||null});
      (o.teams||[]).forEach(n=>{if(!item.participants.includes(n))item.participants.push(n);});
      (o.rounds||[]).forEach(round=>{
        (round.matches||[]).forEach(m=>{if(!item.matches.some(x=>x.id===m.id))item.matches.push(m);});
        if(round.stage==='Групповой этап'&&round.groups?.length)item.groups=round.groups.map(g=>({name:g.name,teams:(g.table||[]).map(t=>t.name),table:(g.table||[]).map(t=>({...t}))}));
      });
    }));
    // Show the current season's international national-team calendar even before the final tournament is played.
    const endYear=Number(String(season).slice(0,4))+1;
    if(Number.isFinite(endYear)){
      const scheduled=[];
      if(endYear>=2022&&(endYear-2022)%4===0)scheduled.push({name:`Чемпионат мира ${endYear}`,region:'Мир',stage:'Финальная часть',nextWeek:30});
      if(endYear>=2019&&(endYear-2019)%2===0)scheduled.push({name:`UEFA Nations League ${endYear}`,region:'Европа',stage:'Групповой этап',nextWeek:24});
      if(endYear>=2020&&endYear%4===0)scheduled.push({name:`UEFA Euro ${endYear}`,region:'Европа',stage:'Финальная часть',nextWeek:30});
      if(endYear>=2019&&(endYear-2019)%2===0)scheduled.push({name:`Africa Cup of Nations ${endYear}`,region:'Африка',stage:'Финальная часть',nextWeek:30});
      if([2019,2021,2024,2028,2032].includes(endYear))scheduled.push({name:`Copa América ${endYear}`,region:'Южная Америка',stage:'Финальная часть',nextWeek:30});
      if([2019,2023,2027,2031].includes(endYear))scheduled.push({name:`AFC Asian Cup ${endYear}`,region:'Азия',stage:'Финальная часть',nextWeek:30});
      if(endYear>=2019&&(endYear-2019)%2===0)scheduled.push({name:`CONCACAF Gold Cup ${endYear}`,region:'Северная Америка',stage:'Финальная часть',nextWeek:30});
      if([2020,2024,2028,2032].includes(endYear))scheduled.push({name:`OFC Nations Cup ${endYear}`,region:'Океания',stage:'Финальная часть',nextWeek:30});
      if(endYear>=2019&&(endYear-2019)%2===0){
        scheduled.push({name:`FIFA U-20 World Cup ${endYear}`,region:'Мир',stage:'Молодёжный турнир',nextWeek:27,category:'national-youth'});
        scheduled.push({name:`FIFA U-17 World Cup ${endYear}`,region:'Мир',stage:'Молодёжный турнир',nextWeek:27,category:'national-youth'});
        scheduled.push({name:`UEFA U-21 EURO ${endYear}`,region:'Европа',stage:'Молодёжный турнир',nextWeek:27,category:'national-youth'});
        scheduled.push({name:`CAF U-20 Africa Cup of Nations ${endYear}`,region:'Африка',stage:'Молодёжный турнир',nextWeek:27,category:'national-youth'});
        scheduled.push({name:`AFC U-20 Asian Cup ${endYear}`,region:'Азия',stage:'Молодёжный турнир',nextWeek:27,category:'national-youth'});
        scheduled.push({name:`CONCACAF U-20 Championship ${endYear}`,region:'Северная Америка',stage:'Молодёжный турнир',nextWeek:27,category:'national-youth'});
        scheduled.push({name:`CONMEBOL U-20 Championship ${endYear}`,region:'Южная Америка',stage:'Молодёжный турнир',nextWeek:27,category:'national-youth'});
        scheduled.push({name:`OFC U-19 Championship ${endYear}`,region:'Океания',stage:'Молодёжный турнир',nextWeek:27,category:'national-youth'});
      }
      scheduled.push({name:`UEFA U-19 EURO ${endYear}`,region:'Европа',stage:'Молодёжный турнир',nextWeek:27,category:'national-youth'});
      if(endYear>=2020&&endYear%4===0)scheduled.push({name:`Olympic Football Tournament U-23 ${endYear}`,region:'Мир',stage:'Молодёжный турнир',nextWeek:30,category:'national-youth'});
      scheduled.forEach(s=>{const category=s.category||'national',key=`${season}::${category}::${s.name}`;if(!map.has(key)){const item=add(s.name,category,{region:s.region,status:'Запланирован',stage:s.stage,nextWeek:s.nextWeek,nextStage:s.stage});item.participants=[];item.matches=[];}});
    }
    (world.trophies||[]).filter(t=>String(t.season)===String(season)).forEach(t=>{
      const category=t.category|| (t.type==='league'?'leagues':t.type==='national'?'national':['continental','club-world'].includes(t.type)?'international-clubs':'cups');
      const item=add(t.name,category,{winner:t.winner||t.winnerName||'',status:'Завершён'});
      if(t.winnerClubId){const c=clubById(t.winnerClubId);if(c&&!item.participants.includes(c.name))item.participants.push(c.name);}
    });
    const items=[...map.values()].map(item=>{
      item.matches.sort((a,b)=>String(a.date||'').localeCompare(String(b.date||'')));
      if(item.matches.length&&item.status==='Запланирован')item.status='Идёт';
      if(item.winner)item.status='Завершён';
      if(item.leagueId){const table=E.standings(world,item.leagueId);item.winner=item.winner||((world.rounds?.[item.leagueId]?.played>=world.rounds?.[item.leagueId]?.total)?table[0]?.name:'')||'';}
      if(!item.country)item.country=competitionCountry(item);
      if(!item.region)item.region=competitionRegion(item);
      return item;
    }).sort((a,b)=>a.category.localeCompare(b.category)||a.name.localeCompare(b.name,'ru'));
    competitionViewsMemo.set(memoKey,{world,resultsRef:world.results,resultsLength:(world.results||[]).length,competitionsRef:world.competitions,competitionsLength:(world.competitions||[]).length,drawLength:(world.drawHistory||[]).length,trophyLength:(world.trophies||[]).length,week:Number(world.calendarWeek||0),items});
    if(competitionViewsMemo.size>6)competitionViewsMemo.delete(competitionViewsMemo.keys().next().value);
    return items;
  }
  function itemRegion(r,category){
    if(r.region)return r.region;
    const lid=String(r.leagueId||'');
    if(lid.includes('Europe'))return 'Европа';if(lid.includes('South America'))return 'Южная Америка';if(lid.includes('North America'))return 'Северная Америка';if(lid.includes('Africa'))return 'Африка';if(lid.includes('Asia'))return 'Азия';if(lid.includes('Oceania'))return 'Океания';
    return category==='national'?'Мир':'Международный';
  }
  function clubByName(name){const key=directoryText(name);if(!key)return null;ensureDirectoryIndexes();return clubDirectoryByName.get(key)||null;}
  function drawTeamNames(draw){return [...new Set([...(draw.participants||[]).map(x=>typeof x==='string'?x:x?.name||''),...(draw.groups||[]).flatMap(g=>(g.teams||[]).map(x=>typeof x==='string'?x:x?.name||'')),...(draw.pairs||[]).flatMap(p=>[p.a||p.home||'',p.b||p.away||''])].filter(Boolean))];}
  function drawCountryList(draw){
    if(draw.country)return [draw.country];
    const comp=(world.competitions||[]).find(c=>String(c.id)===String(draw.competitionId)||directoryText(c.name)===directoryText(draw.competitionName));
    if(comp?.country)return [comp.country];
    if(draw.leagueId){const country=leagueById(draw.leagueId)?.country;return country?[country]:[];}
    const names=drawTeamNames(draw),clubCountries=names.map(name=>clubByName(name)?.country).filter(Boolean);
    if(clubCountries.length)return [...new Set(clubCountries)];
    const nations=new Set((D.nationalities||[]).map(directoryText));
    return [...new Set(names.filter(name=>nations.has(directoryText(name))))];
  }
  function drawCountry(draw){const list=drawCountryList(draw);return list.length===1?list[0]:'';}
  function drawRegion(draw){
    const comp=(world.competitions||[]).find(c=>String(c.id)===String(draw.competitionId)||directoryText(c.name)===directoryText(draw.competitionName));
    if(draw.region||comp?.region)return regionToken(draw.region||comp.region);
    const league=draw.leagueId?leagueById(draw.leagueId):null;if(league?.region)return regionToken(league.region);
    const regions=[...new Set(drawTeamNames(draw).map(n=>clubByName(n)?.region).filter(Boolean).map(regionToken))];
    return regions.length===1?regions[0]:'';
  }
  function drawCompetitionRecord(draw){return (world.competitions||[]).find(c=>String(c.id)===String(draw.competitionId)||directoryText(c.name)===directoryText(draw.competitionName))||null;}
  function drawIffhsRanking(draw){
    if(String(draw.type||'').startsWith('national'))return null;
    const comp=drawCompetitionRecord(draw);if(comp)return competitionIffhsRanking(comp);
    if(draw.leagueId)return iffhsLeagueRanking(draw.leagueId);
    const countries=drawCountryList(draw);return countries.length===1?window.FO_LEAGUE_RANKINGS?.iffhs?.byCountry?.[countries[0]]||null:null;
  }
  function drawUefaCoefficient(draw){
    if(String(draw.type||'').startsWith('national'))return null;
    const comp=drawCompetitionRecord(draw);if(comp)return competitionUefaCoefficient(comp);
    const countries=draw.leagueId?[leagueById(draw.leagueId)?.country].filter(Boolean):drawCountryList(draw);
    return countries.length===1?uefaAssociationRanking(countries[0]):null;
  }
  function compareDrawByRanking(a,b,kind){
    const ar=kind==='iffhs'?drawIffhsRanking(a):drawUefaCoefficient(a),br=kind==='iffhs'?drawIffhsRanking(b):drawUefaCoefficient(b);
    if(kind==='iffhs'){
      if(ar?.rank!=null&&br?.rank!=null&&ar.rank!==br.rank)return ar.rank-br.rank;
      if(ar?.rank!=null&&br?.rank==null)return -1;if(br?.rank!=null&&ar?.rank==null)return 1;
    }else{
      if(ar?.coefficient!=null&&br?.coefficient!=null&&ar.coefficient!==br.coefficient)return br.coefficient-ar.coefficient;
      if(ar?.coefficient!=null&&br?.coefficient==null)return -1;if(br?.coefficient!=null&&ar?.coefficient==null)return 1;
    }
    return competitionStrength({participants:drawTeamNames(b)})-competitionStrength({participants:drawTeamNames(a)})||String(a.competitionName||'').localeCompare(String(b.competitionName||''),'ru');
  }
  function competitionClubs(item){
    const names=[...(item.participants||[]),...(item.matches||[]).flatMap(m=>[m.home,m.away]),...(item.groups||[]).flatMap(g=>(g.teams||[]).map(t=>typeof t==='string'?t:t?.name||''))].filter(Boolean);
    const seen=new Set();return names.map(clubByName).filter(c=>c&&!seen.has(c.id)&&(seen.add(c.id),true));
  }
  function competitionCountryList(item){
    if(item.country)return [item.country];
    if(item.leagueId){const country=leagueById(item.leagueId)?.country;return country?[country]:[];}
    const clubs=competitionClubs(item),clubCountries=clubs.map(c=>c.country).filter(Boolean);
    if(clubCountries.length)return [...new Set(clubCountries)];
    const names=[...(item.participants||[]),...(item.matches||[]).flatMap(m=>[m.home,m.away]),...(item.groups||[]).flatMap(g=>(g.teams||[]).map(t=>typeof t==='string'?t:t?.name||''))].filter(Boolean);
    const nations=new Set((D.nationalities||[]).map(directoryText));
    return [...new Set(names.filter(name=>nations.has(directoryText(name))))];
  }
  function competitionCountry(item){const countries=competitionCountryList(item);return countries.length===1?countries[0]:'';}
  function competitionRegion(item){
    if(item.region)return regionToken(item.region);
    if(item.leagueId)return regionToken(leagueById(item.leagueId)?.region||'');
    const regions=[...new Set(competitionClubs(item).map(c=>regionToken(c.region)).filter(Boolean))];return regions.length===1?regions[0]:'';
  }
  let nationalPowerCacheWorld=null,nationalPowerCache=new Map();
  function competitionStrength(item){
    const clubs=competitionClubs(item);
    if(clubs.length)return clubs.reduce((n,c)=>n+Number(c.power||0),0)/clubs.length;
    // Read existing national players only. Do not call E.nationalTeams here: that helper
    // intentionally generates missing squad fillers and must never run during sorting.
    if(nationalPowerCacheWorld!==world){
      nationalPowerCacheWorld=world;nationalPowerCache=new Map();
      const byNation=new Map();
      (world.players||[]).filter(p=>!p.isRetired&&p.nationality&&p.nationality!=='Не указано').forEach(p=>{
        const key=directoryText(p.nationality);if(!byNation.has(key))byNation.set(key,[]);byNation.get(key).push(Number(p.rating)||0);
      });
      byNation.forEach((ratings,nation)=>{ratings.sort((a,b)=>b-a);const top=ratings.slice(0,23);nationalPowerCache.set(nation,top.reduce((a,b)=>a+b,0)/top.length);});
    }
    const names=[...(item.participants||[]),...(item.matches||[]).flatMap(m=>[m.home,m.away]),...(item.groups||[]).flatMap(g=>(g.teams||[]).map(t=>typeof t==='string'?t:t?.name||''))].filter(Boolean);
    const powers=[...new Set(names.map(directoryText))].map(n=>nationalPowerCache.get(n)).filter(Number.isFinite);
    return powers.length?powers.reduce((a,b)=>a+b,0)/powers.length:0;
  }
  function competitionParticipantsCount(item){return new Set([...(item.participants||[]),...(item.groups||[]).flatMap(g=>(g.teams||[]).map(t=>typeof t==='string'?t:t?.name||'')),...(item.matches||[]).flatMap(m=>[m.home,m.away])].filter(Boolean).map(directoryText)).size;}
  function competitionUefaCoefficient(item){if(!['leagues','cups'].includes(item.category))return null;const country=competitionCountry(item);return country?uefaAssociationRanking(country):null;}
  function competitionIffhsRanking(item){if(!['leagues','cups'].includes(item.category))return null;if(item.leagueId)return iffhsLeagueRanking(item.leagueId);const country=competitionCountry(item);return country?window.FO_LEAGUE_RANKINGS?.iffhs?.byCountry?.[country]||null:null;}
  function populateCompetitionSelectors(){
    const seasonEl=$('#tableSeasonSelect'),categoryEl=$('#tableCategorySelect'),compEl=$('#tableCompetitionSelect');
    if(!seasonEl||!categoryEl||!compEl)return {season:world.season,items:[]};
    const seasons=[...new Set([world.season,...(world.results||[]).map(x=>x.season),...(world.competitions||[]).map(x=>x.season),...(world.trophies||[]).map(x=>x.season)].filter(Boolean).map(String))].sort((a,b)=>Number(String(b).split('/')[0])-Number(String(a).split('/')[0]));
    const oldSeason=seasonEl.value;seasonEl.innerHTML=seasons.map(x=>`<option value="${safe(x)}">Сезон ${safe(x)}</option>`).join('');
    seasonEl.value=seasons.includes(oldSeason)?oldSeason:world.season;
    const season=seasonEl.value||world.season,category=categoryEl.value||'all';
    const rail=$('#tableSeasonRail');
    if(rail)rail.innerHTML=`<div class="season-rail-heading"><b>ИСТОРИЯ СЕЗОНОВ</b><span>${seasons.length} сезонов</span></div><div class="season-rail-list">${seasons.map(s=>`<button type="button" class="season-rail-chip ${s===season?'active':''}" data-season-pick="${safe(s)}"><b>${safe(s)}</b>${s===world.season?'<small>ТЕКУЩИЙ</small>':''}</button>`).join('')}</div>`;
    const items=collectCompetitionViews(season).filter(x=>category==='all'||x.category===category);
    competitionViewCache=new Map(items.map((x,i)=>[`competition_${i}`,x]));
    const oldComp=compEl.value;
    const groups=['leagues','cups','national','national-youth','international-clubs'];
    const keysByItem=new Map([...competitionViewCache].map(([key,value])=>[value,key]));
    compEl.innerHTML='<option value="all">Все турниры</option>'+groups.filter(g=>items.some(x=>x.category===g)).map(g=>`<optgroup label="${competitionCategoryLabels[g]}">${items.filter(x=>x.category===g).map(x=>{const key=keysByItem.get(x);return `<option value="${key}">${safe(x.name)}${x.winner?' · завершён':''}</option>`;}).join('')}</optgroup>`).join('');
    if(competitionViewCache.has(oldComp))compEl.value=oldComp;else compEl.value='all';
    return {season,items};
  }
  function renderSelectedCompetition(item){
    const details=$('#competitionDetails');details?.classList.remove('hidden');
    const matches=item.matches||[];
    const winner=item.winner||'Пока не определён';
    const stageMeta=raw=>{
      const value=String(raw||'Плей-офф').toLowerCase();
      if(value.includes('групп'))return {key:'group',label:'Групповой этап',order:0};
      if(value.includes('квалификац'))return {key:'qualification',label:'Квалификация',order:1};
      if(value.includes('стыков'))return {key:'playoff',label:'Стыковые матчи',order:2};
      if(value.includes('1/16'))return {key:'r32',label:'1/16 финала',order:3};
      if(value.includes('1/8'))return {key:'r16',label:'1/8 финала',order:4};
      if(value.includes('четверт')||value.includes('1/4'))return {key:'qf',label:'Четвертьфинал',order:5};
      if(value.includes('полуфин')||value.includes('1/2'))return {key:'sf',label:'Полуфинал',order:6};
      if(value.includes('финал'))return {key:'final',label:'Финал',order:7};
      return {key:`other:${raw||'unknown'}`,label:raw||'Плей-офф',order:8};
    };
    const formatScore=(m)=>`${safe(m.home||'—')} ${matchScoreMarkup(m,true)} ${safe(m.away||'—')}`;
    const matchButton=(m,label)=>`<button type="button" class="tie-leg-link" data-match-detail="${safe(m.id)}"><span>${safe(label)}</span><b>${formatScore(m)}</b><small>${safe(m.date||'')} ${m.bestPlayer?`· Лучший: ${safe(m.bestPlayer)}`:''}${m.penalties?` · пен. ${safe(m.penalties)}`:''}${m.aggregate?` · общий счёт ${safe(m.aggregate)}`:''}</small></button>`;
    const groupMap=new Map();
    matches.forEach(m=>{const rawStage=m.stage||m.competitionRound||'Плей-офф';const meta=String(rawStage).toLowerCase().includes('league phase')&&m.round?{key:`league:${Number(m.round)}`,label:`Лиговая фаза · тур ${Number(m.round)}`,order:0.5+Number(m.round)/100}:stageMeta(rawStage);if(!groupMap.has(meta.key))groupMap.set(meta.key,{...meta,matches:[]});groupMap.get(meta.key).matches.push(m);});
    const stageGroups=[...groupMap.values()].sort((a,b)=>a.order-b.order||a.label.localeCompare(b.label,'ru'));
    const playoffHtml=stageGroups.filter(g=>g.key!=='group').map(group=>{
      const shouldPairLegs=!!item.twoLegged&&group.key!=='final'&&group.key!=='qualification'&&group.key!=='playoff';
      const cards=[];
      if(shouldPairLegs){
        const ties=new Map();
        group.matches.forEach(m=>{const ids=[m.homeId||m.home,m.awayId||m.away].map(String).sort();const key=ids.join('|');if(!ties.has(key))ties.set(key,[]);ties.get(key).push(m);});
        [...ties.values()].forEach(list=>{
          const legs=list.slice().sort((a,b)=>(Number(a.leg)||1)-(Number(b.leg)||1));
          const first=legs.find(x=>Number(x.leg)===1)||legs[0],second=legs.find(x=>Number(x.leg)===2)||legs.find(x=>x.id!==first.id)||null;
          const teamLine=first?`${safe(first.home)} — ${safe(first.away)}`:'Противостояние';
          const aggregate=second?.aggregate||'';
          cards.push(`<article class="competition-tie-card"><div class="competition-tie-head"><b>${teamLine}</b><span>${aggregate?`Общий счёт ${safe(aggregate)}`:second?'Два матча':'Двухматчевое противостояние'}</span></div><div class="competition-tie-legs">${matchButton(first,Number(first.leg)===2?'Ответный матч':'Первый матч')}${second?matchButton(second,'Ответный матч'):'<div class="tie-leg-pending">Ответный матч ещё не сыгран</div>'}</div></article>`);
        });
      }else{
        group.matches.slice().sort((a,b)=>String(a.date||'').localeCompare(String(b.date||''),'ru')).forEach(m=>{
          const label=group.key==='final'?'Финал':group.key==='qualification'?'Матч квалификации':group.key==='playoff'?'Стыковой матч':'Один матч';
          cards.push(`<article class="competition-tie-card one-legged-match-card"><div class="competition-tie-head"><b>${safe(m.home||'—')} — ${safe(m.away||'—')}</b><span>${m.penalties?`Пенальти ${safe(m.penalties)}`:safe(m.date||'Матч')}</span></div><div class="competition-tie-legs single-match-leg">${matchButton(m,label)}</div></article>`);
        });
      }
      return `<section class="playoff-stage-block"><div class="playoff-stage-heading"><div><div class="eyebrow">ЭТАП ${group.order+1}</div><h3>${safe(group.label)}</h3></div><span>${group.matches.length} матчей</span></div><div class="playoff-stage-cards">${cards.join('')}</div></section>`;
    }).join('');
    const groups=item.groups||[];
    const groupsHtml=groups.length?`<div class="competition-groups-grid">${groups.map(g=>`<section class="competition-group-card"><h4>${g.name==='League phase'?'LEAGUE PHASE':`ГРУППА ${safe(g.name)}`}</h4><div class="competition-group-table"><div class="competition-group-row head"><span>КОМАНДА</span><span>И</span><span>О</span></div>${(g.table||[]).map(t=>`<div class="competition-group-row"><b class="club-name-with-badge">${teamBadge(t.name||'')}${safe(t.name||'—')}</b><span>${Number(t.played)||0}</span><strong>${Number(t.points)||0}</strong></div>`).join('')||((g.teams||[]).map(t=>`<div class="competition-group-row"><b>${safe(typeof t==='string'?t:t.name||'—')}</b><span>—</span><strong>—</strong></div>`).join(''))}</div></section>`).join('')}</div>`:'';
    const activeStage=stageGroups.length?stageGroups[stageGroups.length-1].label:'Ожидается старт';
    if(details)details.innerHTML=`<div class="competition-detail-head"><div><div class="eyebrow">${safe(competitionCategoryLabels[item.category]||'СОРЕВНОВАНИЕ')} · ${safe(item.region||'Мир')}</div><h2>${safe(item.name)}</h2><p>Сезон ${safe(item.season)} · ${safe(item.status)} · ${matches.length} сыгранных матчей · ${safe(item.nextStage||activeStage)}</p></div><div class="competition-winner"><small>ПОБЕДИТЕЛЬ</small><b class="club-name-with-badge">${['national','national-youth'].includes(item.category)?`<span class="nation-flag-mini">${nationFlag(winner)}</span>`:`<i class="mini-club-badge">${clubBadge(winner)}</i>`}${safe(winner)}</b></div><div class="competition-progress"><b>${matches.length}</b><small>СЫГРАНО МАТЧЕЙ</small></div><button id="copyCompetitionInfo" class="btn btn-ghost">Копировать турнир</button></div>${groupsHtml}${playoffHtml||(!item.leagueId&&matches.length?'<div class="empty-state">Этапы турнира появятся в сетке после определения матчей.</div>':'')}`;
    $('#tableSubtitle').textContent=`${item.region||'Мир'} · ${item.season}`;
    $('#tableTitle').textContent=item.leagueId?'Турнирная таблица · '+item.name:'Сетка · '+item.name;
    const standingsPanel=$('#page-tables .standings-panel'),recentPanel=$('#page-tables .recent-results');
    standingsPanel?.classList.toggle('hidden',!item.leagueId);recentPanel?.classList.toggle('hidden',!item.leagueId);
    if(item.leagueId){
      $('#tableHead').innerHTML='<tr><th>#</th><th>КОМАНДА</th><th>И</th><th>В</th><th>Н</th><th>П</th><th>ЗМ</th><th>ПМ</th><th>РМ</th><th>ОЧКИ</th></tr>';
      $('#tableBody').innerHTML=leagueSeasonStandings(item.leagueId,item.season,item.matches).map((c,i)=>`<tr><td>${i+1}</td><td class="team-name-cell"><span class="club-name-with-badge">${teamBadge(c.name)}${safe(c.name)}</span></td><td>${c.played}</td><td>${c.wins}</td><td>${c.draws}</td><td>${c.losses}</td><td>${c.gf}</td><td>${c.ga}</td><td>${c.gf-c.ga>0?'+':''}${c.gf-c.ga}</td><td><b>${c.points}</b></td></tr>`).join('')||'<tr><td colspan="10" class="no-results">Таблица ещё пуста.</td></tr>';
      $('#matchResultsList').innerHTML=matches.slice().reverse().slice(0,12).map(recentMatchRow).join('')||'<div class="empty-state">Пока нет сыгранных матчей.</div>';
    }else{
      $('#tableHead').innerHTML='';$('#tableBody').innerHTML='';
      $('#matchResultsList').innerHTML='<div class="empty-state">Все матчи турнира сгруппированы по стадиям выше. Нажми на отдельную встречу, чтобы открыть подробный отчёт.</div>';
    }
    const copy=$('#copyCompetitionInfo');if(copy)copy.onclick=()=>copyText([`${item.name} · ${item.season}`,`Категория: ${competitionCategoryLabels[item.category]}`,`Регион: ${item.region||'Мир'}`,`Победитель: ${item.winner||'не определён'}`,`Матчи:`,...matches.slice().sort((a,b)=>{const aa=stageMeta(a.stage).order,bb=stageMeta(b.stage).order;return aa-bb||(Number(a.leg)||1)-(Number(b.leg)||1);}).map(m=>`${m.stage||''} · ${m.home||''} ${m.homeGoals??''}:${m.awayGoals??''} ${m.away||''} · ${m.date||''}${m.extraTime?` · доп. время ${m.extraTime.homeGoals}:${m.extraTime.awayGoals}`:''}${m.penalties?` · пен. ${m.penalties}`:''}${m.aggregate?` · общий счёт ${m.aggregate}`:''}`)].join('\n'));
  }
  function renderTables(){
    fillLeagueSelects();
    const selection=populateCompetitionSelectors(),season=selection.season,category=$('#tableCategorySelect')?.value||'all';
    const selectedKey=$('#tableCompetitionSelect')?.value||'all',selected=competitionViewCache.get(selectedKey);
    const leagueSelect=$('#tableLeagueSelect'),details=$('#competitionDetails');
    if(selected){
      leagueSelect?.classList.add('hidden');$('#tableViewSelect')?.classList.add('hidden');
      renderSelectedCompetition(selected);return;
    }
    details?.classList.add('hidden');leagueSelect?.classList.remove('hidden');$('#tableViewSelect')?.classList.remove('hidden');$('#page-tables .standings-panel')?.classList.remove('hidden');$('#page-tables .recent-results')?.classList.remove('hidden');
    const id=leagueSelect?.value||'epl',view=$('#tableViewSelect').value||'standings',league=leagueById(id);
    leagueSelect?.classList.toggle('hidden',view==='tournaments');
    $('#tableSubtitle').textContent=`${view==='tournaments'?'Архив турниров':(league?.name||'')} · ${season}`;
    if(view==='tournaments'){
      const search=directoryText($('#tableQuickSearch')?.value||''),region=$('#tableRegionFilter')?.value||'all',countrySelect=$('#tableCountryFilter'),status=$('#tableStatusFilter')?.value||'all',sort=$('#tableSortFilter')?.value||'default';
      const countries=[...new Set(selection.items.flatMap(competitionCountryList).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'ru'));
      if(countrySelect){const oldCountry=countrySelect.value;countrySelect.innerHTML='<option value="all">Все страны</option>'+countries.map(c=>`<option value="${safe(c)}">${safe(c)}</option>`).join('');countrySelect.value=countries.includes(oldCountry)?oldCountry:'all';}
      const playerNamesByClub=search?getPlayerNamesByClubIndex():null;
      let comps=selection.items.filter(x=>{
        const r=competitionRegion(x),countryList=competitionCountryList(x),c=countryList.join(' '),statusText=directoryText(x.status||''),isDone=x.status==='Завершён'||!!x.winner||statusText.includes('completed'),isActive=!isDone&&((x.matches||[]).length>0||/идет|групповой|стыков|league phase|плей офф/i.test(x.status||'')),isUpcoming=!isDone&&!isActive;
        const statusOk=status==='all'||(status==='completed'?isDone:status==='active'?isActive:isUpcoming);
        if(region!=='all'&&r!==region)return false;
        if(countrySelect?.value!=='all'&&!countryList.includes(countrySelect?.value))return false;
        if(!statusOk)return false;
        if(!search)return true;
        const clubs=competitionClubs(x),clubNames=clubs.map(cl=>cl.name).join(' '),playerNames=clubs.flatMap(cl=>playerNamesByClub.get(cl.id)||[]).join(' ');
        const searchText=`${x.name} ${x.category} ${competitionCategoryLabels[x.category]||''} ${c} ${r} ${x.status} ${x.stage} ${x.nextStage} ${x.winner} ${(x.participants||[]).join(' ')} ${clubNames} ${playerNames} ${competitionIffhsRanking(x)?.rank||''} ${competitionUefaCoefficient(x)?.coefficient||''}`;
        return directorySearchMatches(search,searchText);
      });
      if(sort==='iffhs')comps.sort((a,b)=>{const ar=competitionIffhsRanking(a),br=competitionIffhsRanking(b);if(ar?.rank!=null&&br?.rank!=null)return ar.rank-br.rank;if(ar?.rank!=null)return -1;if(br?.rank!=null)return 1;return competitionStrength(b)-competitionStrength(a);});
      else if(sort==='coefficient')comps.sort((a,b)=>{const ar=competitionUefaCoefficient(a),br=competitionUefaCoefficient(b);if(ar&&br)return ar.coefficient===br.coefficient?competitionStrength(b)-competitionStrength(a):br.coefficient-ar.coefficient;if(ar)return -1;if(br)return 1;return competitionStrength(b)-competitionStrength(a);});
      else if(sort==='strength')comps.sort((a,b)=>competitionStrength(b)-competitionStrength(a)||a.name.localeCompare(b.name,'ru'));
      else if(sort==='participants')comps.sort((a,b)=>competitionParticipantsCount(b)-competitionParticipantsCount(a)||a.name.localeCompare(b.name,'ru'));
      else if(sort==='matches')comps.sort((a,b)=>(b.matches?.length||0)-(a.matches?.length||0)||a.name.localeCompare(b.name,'ru'));
      else if(sort==='name')comps.sort((a,b)=>a.name.localeCompare(b.name,'ru'));
      else comps.sort((a,b)=>{const category=a.category.localeCompare(b.category);if(category)return category;const ar=competitionIffhsRanking(a),br=competitionIffhsRanking(b);if(ar?.rank!=null&&br?.rank!=null&&ar.rank!==br.rank)return ar.rank-br.rank;if(ar?.rank!=null)return -1;if(br?.rank!=null)return 1;return competitionStrength(b)-competitionStrength(a)||a.name.localeCompare(b.name,'ru');});
      $('#tableTitle').textContent=(category==='all'?'Все соревнования':competitionCategoryLabels[category])+` · ${comps.length}`;
      $('#tableSubtitle').textContent=`${season} · найдено ${comps.length} из ${selection.items.length}`;
      $('#tableHead').innerHTML='<tr><th>СОРЕВНОВАНИЕ</th><th>КАТЕГОРИЯ</th><th>СТРАНА / РЕГИОН</th><th>IFFHS · ЛИГА СТРАНЫ</th><th>UEFA · АССОЦИАЦИЯ</th><th>СИЛА УЧАСТНИКОВ</th><th>МАТЧИ</th><th>ПОБЕДИТЕЛЬ</th><th>СТАТУС</th><th></th></tr>';
      $('#tableBody').innerHTML=comps.map(x=>{const key=[...competitionViewCache].find(([,v])=>v===x)?.[0],assoc=competitionUefaCoefficient(x),iffhs=competitionIffhsRanking(x),strength=competitionClubs(x).length?competitionStrength(x).toFixed(1):'—';const winner=x.winner?`<span class="club-name-with-badge">${['national','national-youth'].includes(x.category)?`<i class="nation-flag-mini">${nationFlag(x.winner)}</i>`:`<i class="mini-club-badge">${clubBadge(x.winner)}</i>`}${safe(x.winner)}</span>`:'—';return `<tr><td class="team-name-cell"><button type="button" class="tournament-name-open" data-open-competition="${safe(key)}"><span class="tournament-kind-mark">${x.category==='leagues'?'▤':x.category==='cups'?'♜':x.category==='national'?'⚑':x.category==='national-youth'?'🎓':'◈'}</span><b>${safe(x.name)}</b><small>${safe(x.season)} · ${safe(x.stage||'')}</small></button></td><td>${safe(competitionCategoryLabels[x.category])}</td><td>${safe(competitionCountry(x)||((competitionCountryList(x).length>1)?`${competitionCountryList(x).length} стран`:'—'))}<small class="table-region-sub">${safe(competitionRegion(x)||'Международный')}</small></td><td>${iffhs?`#${iffhs.rank}${iffhs.points!=null?` · ${Number(iffhs.points).toLocaleString('ru-RU')} очк.`:''}`:'—'}${iffhs&&x.category==='cups'?'<small class="table-region-sub">рейтинг лиги страны, не кубка</small>':''}</td><td>${assoc?`${assoc.coefficient.toFixed(3)} <small class="table-region-sub">#${assoc.rank}</small>`:'—'}</td><td>${strength}</td><td>${x.matches.length}</td><td>${winner}</td><td><span class="tournament-status ${x.status==='Завершён'?'complete':''}">${safe(x.status)}${x.status!=='Завершён'&&x.nextWeek!==null?` · нед. ${Number(x.nextWeek)}`:''}</span></td><td><button class="btn btn-ghost btn-small" data-open-competition="${safe(key)}">Открыть ↗</button></td></tr>`;}).join('')||'<tr><td colspan="10" class="no-results">По заданным фильтрам соревнования не найдены.</td></tr>';
    }else if(view==='standings'){
      $('#tableTitle').textContent='Турнирная таблица';$('#tableHead').innerHTML='<tr><th>#</th><th>КОМАНДА</th><th>И</th><th>В</th><th>Н</th><th>П</th><th>ЗМ</th><th>ПМ</th><th>РМ</th><th>ОЧКИ</th></tr>';
      const isUpper=E.PROMOTION_PAIRS.some(x=>x[0]===id),isLower=E.PROMOTION_PAIRS.some(x=>x[1]===id),tableRows=E.standings(world,id);
      $('#tableBody').innerHTML=tableRows.map((c,i)=>{const tags=[];if(isLower&&i<3)tags.push('<small class="movement-tag up">↑ Повышение</small>');if(isUpper&&i>=Math.max(0,tableRows.length-3))tags.push('<small class="movement-tag down">↓ Вылет</small>');return `<tr><td class="rank-num">${i+1}</td><td class="team-name-cell"><span class="club-name-with-badge">${teamBadge(c.name)}${safe(c.name)}</span> ${tags.join(' ')}</td><td>${c.played}</td><td>${c.wins}</td><td>${c.draws}</td><td>${c.losses}</td><td>${c.gf}</td><td>${c.ga}</td><td class="${c.gf-c.ga>=0?'positive':'negative'}">${c.gf-c.ga>0?'+':''}${c.gf-c.ga}</td><td><b>${c.points}</b></td></tr>`;}).join('');
    }else if(view==='matches'){
      $('#tableTitle').textContent='Выбери соревнование';$('#tableHead').innerHTML='';$('#tableBody').innerHTML='<tr><td class="no-results">Выбери лигу, кубок, турнир сборных или международный клубный турнир в списке выше.</td></tr>';
    }else{
      const metric={scorers:'scorers',assists:'assists',ratings:'ratings',keepers:'keepers'}[view],list=E.playerLeaders(world,id,metric);
      const head=view==='scorers'?['№','Игрок','Клуб','Матчи','Голы','Ассисты']:view==='assists'?['№','Игрок','Клуб','Матчи','Ассисты','Голы']:view==='ratings'?['№','Игрок','Клуб','Матчи','Средняя оценка','Рейтинг']:['№','Вратарь','Клуб','Матчи','Сухие матчи','Средняя оценка'];
      $('#tableTitle').textContent=({scorers:'Бомбардиры',assists:'Ассистенты',ratings:'Средние оценки игроков',keepers:'Вратари · сухие матчи'})[view];$('#tableHead').innerHTML=`<tr>${head.map(h=>`<th>${h}</th>`).join('')}</tr>`;
      $('#tableBody').innerHTML=list.map((p,i)=>`<tr><td>${i+1}</td><td class="team-name-cell"><button class="table-player-link" data-profile="${safe(p.id)}">${safe(p.name)}</button></td><td><span class="club-name-with-badge"><i class="mini-club-badge">${p.clubId?clubBadge(p.clubName):'—'}</i>${safe(p.clubName)}</span></td><td>${p.stats.apps}</td><td>${view==='scorers'?p.stats.goals:view==='assists'?p.stats.assists:view==='ratings'?(p.stats.avgRating||0).toFixed(2):p.stats.cleanSheets}</td><td>${view==='ratings'?p.rating:view==='keepers'?(p.stats.avgRating||0).toFixed(2):view==='scorers'?p.stats.assists:p.stats.goals}</td></tr>`).join('')||`<tr><td colspan="6" class="no-results">${view==='keepers'?'Вратари появятся после появления статистики сухих матчей.':'Статистика появится после симуляции матчей.'}</td></tr>`;
    }
    const results=world.results.filter(r=>r.leagueId===id&&!r.tournamentId&&String(r.season||season)===String(season)).slice(-12).reverse();$('#matchResultsList').innerHTML=results.map(recentMatchRow).join('')||'<div class="empty-state">Пока нет сыгранных матчей.</div>';
  }
  function awardCategory(a){
    if(a.category)return a.category;
    if(a.leagueId)return 'leagues';
    const name=String(a.competitionName||a.detail||'');
    const historicTrophy=(world.trophies||[]).find(t=>t.name===name&&String(t.season||'')===String(a.season||''));if(historicTrophy)return trophyCategory(historicTrophy);
    const comp=(world.competitions||[]).find(c=>c.name===name);
    if(comp?.kind==='domestic')return 'cups';
    if(comp?.kind==='continental')return 'international-clubs';
    if(String(a.type||'').includes('Континентальный'))return 'international-clubs';
    const historyOutcome=(world.nationalTournamentHistory||[]).flatMap(h=>h.outcomes||[]).find(x=>x.name===name);if(historyOutcome)return historyOutcome.category||'national';
    return 'leagues';
  }
  function trophyCategory(t){
    if(t.category)return t.category;
    if(t.type==='league')return 'leagues';
    if(t.type==='domestic')return 'cups';
    if(t.type==='national')return 'national';
    if(t.type==='national-youth')return 'national-youth';
    if(['continental','club-world'].includes(t.type))return 'international-clubs';
    return 'leagues';
  }
  function renderBeastAwards(){
    const seasonSelect=$('#beastScreenSeason'),categorySelect=$('#beastScreenCategory');
    if(!seasonSelect||!categorySelect)return;
    const seasonList=(world.beastHistory||[]).map(x=>x.season).filter(Boolean),oldSeason=seasonSelect.value;
    seasonSelect.innerHTML=[...new Set(seasonList)].map(x=>`<option value="${safe(x)}">Сезон ${safe(x)}</option>`).join('')||`<option value="${safe(world.season)}">Сезон ${safe(world.season)}</option>`;
    if(seasonList.includes(oldSeason))seasonSelect.value=oldSeason;
    const chosenSeason=seasonSelect.value||world.season;
    let record=(world.beastHistory||[]).find(x=>x.season===chosenSeason);
    if(!record&&E.worldSeasonComplete(world)){record=E.generateBeastAwards(world);save();}
    const options=[['best_player','Лучший игрок мира'],['best_goalkeeper','Лучший вратарь мира'],['best_forward','Лучший нападающий мира'],['best_defender','Лучший защитник мира'],['best_midfielder','Лучший полузащитник мира'],['best_young','Лучший молодой игрок мира'],['team_of_season',`Команда сезона · ${chosenSeason}`]];
    const previousCategory=categorySelect.value;
    categorySelect.innerHTML=options.map(([id,label])=>`<option value="${id}">${label}</option>`).join('');
    const state=world.beastRevealState||{season:chosenSeason,category:'best_player',revealed:0};
    if(state.season!==chosenSeason){state.season=chosenSeason;state.revealed=0;}
    if(!record?.categories?.[state.category])state.category=options.some(x=>x[0]===previousCategory)?previousCategory:'best_player';
    if(previousCategory&&previousCategory!==state.category)state.revealed=0;
    categorySelect.value=state.category;world.beastRevealState=state;
    const data=record?.categories?.[state.category],entries=data?.entries||[],isTeam=state.category==='team_of_season';
    const total=entries.length,shownCount=Math.max(0,Math.min(total,Number(state.revealed)||0));
    const shown=isTeam?entries.slice(0,shownCount):entries.slice(Math.max(0,total-shownCount)).reverse();
    // The stage only displays a candidate after the player explicitly reveals a place.
    const featured=shown.length?shown[shown.length-1]:null;
    const profile=featured?byId(featured.playerId):null;
    const photo=profile?.avatar?`<img src="${safe(profile.avatar)}" alt="${safe(featured.name)}">`:`<div class="beast-photo-placeholder"><span>♟</span><b>ФОТО ФУТБОЛИСТА</b><small>${safe(E.initials(featured?.name||'Игрок'))}</small></div>`;
    $('#beastTeaserCaption').textContent=record?`Доступна церемония сезона ${record.season}. Открой большой экран, чтобы посмотреть все номинации.`:'Церемония станет доступна после завершения мирового сезона.';
    $('#beastScreenProgressText').textContent=total?`${shownCount} / ${total} открыто`:'Нет кандидатов';
    $('#beastScreenListCount').textContent=`${shownCount} открыто`;
    $('#beastScreenProgressBar').style.width=`${total?shownCount/total*100:0}%`;
    const reveal=$('#beastScreenReveal');reveal.disabled=!record||!total||shownCount>=total;
    reveal.textContent=!record?'Награды ещё не сформированы':!total?'Нет кандидатов':shownCount>=total?'Церемония завершена':shownCount===0?(isTeam?'Начать объявление команды':'Начать церемонию'):isTeam?`Открыть следующего игрока (${shownCount+1}/${total})`:'Открыть следующее место';
    $('#beastFeatureEyebrow').textContent=!record?'THE BEST · МИРОВЫЕ НАГРАДЫ':!total?'THE BEST · НЕТ КАНДИДАТОВ':shownCount>=total?'THE BEST · ИТОГИ ЦЕРЕМОНИИ':isTeam?'THE BEST · КОМАНДА СЕЗОНА':'THE BEST · ОБЪЯВЛЕНИЕ НОМИНАНТОВ';
    $('#beastFeatureRank').textContent=featured?(isTeam?featured.position:`#${featured.rank}`):'—';
    const portraitEl=$('#beastFeaturePortrait');portraitEl.innerHTML=featured?photo:`<div class="beast-photo-placeholder"><span>♟</span><b>МЕСТО ЕЩЁ НЕ ОТКРЫТО</b><small>Портрет появится после объявления</small></div>`;
    if(featured){portraitEl.dataset.beastProfile=featured.playerId||'';portraitEl.classList.add('is-clickable');}else{portraitEl.removeAttribute('data-beast-profile');portraitEl.classList.remove('is-clickable');}
    $('#beastFeatureName').textContent=featured?.name||(!record?'ЦЕРЕМОНИЯ ЕЩЁ НЕ ДОСТУПНА':'УЧАСТНИКИ СКРЫТЫ');
    $('#beastFeatureClub').innerHTML=featured?`<span class="club-name-with-badge"><i class="mini-club-badge">${clubBadge(featured.clubName||'')}</i>${safe(featured.clubName||'—')}</span> · ${safe(featured.position||'—')} · ${featured.age||'—'} лет`:'Футболисты и места не показываются до объявления.';
    $('#beastFeatureStats').innerHTML=featured?`<div><b>${featured.rating||'—'}</b><small>OVR</small></div><div><b>${Number(featured.average||0).toFixed(2)}</b><small>СР. ОЦЕНКА</small></div><div><b>${featured.goals||0}</b><small>ГОЛЫ</small></div><div><b>${featured.assists||0}</b><small>АССИСТЫ</small></div><div><b>${featured.apps||0}</b><small>МАТЧИ</small></div>`:'';
    $('#beastFeatureStatus').textContent=!record?'Сначала заверши мировой сезон. После этого будут сформированы номинации.':!total?'В этой номинации пока нет подходящих кандидатов.':!featured?'Участники и места скрыты до начала церемонии. Нажми кнопку, чтобы объявить первого участника.':isTeam?`${featured.position||'Игрок'} · ${featured.reason||'Показатели сезона и вклад в команду.'} · открыто ${shownCount} из ${total}.`:`${shownCount>=total?'Церемония завершена. ':'Объявлено место #'+featured.rank+'. '}${featured.reason||'Итоговая оценка учитывает выступления, форму, вклад и силу лиги.'} · открыто ${shownCount} из ${total}.`;
    $('#beastScreenRanking').innerHTML=shown.length?shown.map(x=>{
      const player=byId(x.playerId),img=player?.avatar?`<img src="${safe(player.avatar)}" alt="${safe(x.name)}">`:`<div class="beast-mini-placeholder">${safe(E.initials(x.name))}</div>`;
      return `<button type="button" class="beast-screen-rank-card ${!isTeam&&x.rank===1?'is-champion':''}" data-beast-profile="${safe(x.playerId)}"><div class="beast-screen-rank-photo">${img}</div><div class="beast-screen-rank-meta"><b>${isTeam?safe(x.position):`#${x.rank}`}</b><strong>${safe(x.name)}</strong><small class="club-name-with-badge"><i class="mini-club-badge">${clubBadge(x.clubName||'')}</i>${safe(x.clubName||'—')}</small><span>OVR ${x.rating||'—'} · ${Number(x.average||0).toFixed(2)} · сила лиги ${Math.round(Number(x.leagueStrength||0))}/100</span>${x.achievements?.length?`<small>🏆 ${safe([...new Set(x.achievements)].join(' · '))}</small>`:''}<em>${safe(x.reason||'Оценка по итогам сезона')}</em></div></button>`;
    }).join(''):'<div class="beast-empty">Пока никто не объявлен. Первое место будет показано после нажатия кнопки церемонии.</div>';
    const winnerRevealed=!isTeam&&shown.some(x=>x.rank===1);
    $('#beastScreenWinner').innerHTML=winnerRevealed?`<span>♛</span><div class="eyebrow">THE BEST · ПОБЕДИТЕЛЬ</div><b>${safe(entries[0]?.name||'—')}</b><small class="club-name-with-badge"><i class="mini-club-badge">${clubBadge(entries[0]?.clubName||'')}</i>${safe(entries[0]?.clubName||'')} · OVR ${entries[0]?.rating||'—'} · ${Number(entries[0]?.average||0).toFixed(2)}</small>`:`<span>♛</span><div class="eyebrow">THE BEST</div><b>ПОБЕДИТЕЛЬ ПОКА СЕКРЕТ</b><small>${isTeam?'Состав команды сезона откроется постепенно.':'Имя победителя появится после объявления первого места.'}</small>`;
    const bestClub=record?.bestClub, bestClubEntity=bestClub?.clubId?clubById(bestClub.clubId):null;
    const bestClubCard=$('#bestClubSeasonCard');
    if(bestClubCard)bestClubCard.innerHTML=bestClub?`<b>ЛУЧШИЙ КЛУБ СЕЗОНА</b><div class="beast-best-club-main"><span class="beast-best-club-logo">${clubBadge(bestClubEntity?.name||bestClub.name||'')}</span><div><strong>${safe(bestClubEntity?.name||bestClub.name||'—')}</strong><small>Сезон ${safe(record.season)} · ${Number(bestClub.score||0).toFixed(1)} балла</small></div></div><p>${safe(bestClub.reason||'Учитываются результат в чемпионате, сила лиги и трофеи.')}</p>`:'<b>ЛУЧШИЙ КЛУБ СЕЗОНА</b><p>Награда будет объявлена после завершения сезона.</p>';
    $('#beastScreenCopy').disabled=!shown.length;const formationBtn=$('#beastTeamFormationBtn');if(formationBtn){formationBtn.classList.toggle('hidden',!isTeam);formationBtn.disabled=!record||entries.length<11;}
  }

  function openBeastFormation(){
    const season=$('#beastScreenSeason')?.value||world.season;
    const record=(world.beastHistory||[]).find(x=>x.season===season);
    const players=record?.categories?.team_of_season?.entries||[];
    if(players.length<11){toast('Для схемы пока нет полного состава команды сезона');return;}
    const coords={'ВРТ':[50,88],'ПЗ':[84,70],'ЦЗ':[62,73],'ЦЗ2':[38,73],'ЛЗ':[16,70],'ОПЗ':[50,57],'ЦП':[38,45],'АПЗ':[62,45],'ПВ':[84,24],'ЛВ':[16,24],'НАП':[50,12]};
    const seen=new Set();
    const markers=players.map((p,i)=>{
      let key=p.position==='ЦЗ'?(seen.has('ЦЗ')?'ЦЗ2':'ЦЗ'):(p.position||'');seen.add(key);
      const [x,y]=coords[key]||[50,50];
      return `<button class="formation-player" style="left:${x}%;top:${y}%" data-profile="${safe(p.playerId)}" title="${safe(p.name)}"><span class="formation-player-dot">${safe(p.position||'')}</span><b>${safe(p.name)}</b><small>${safe(p.clubName||'')} · ${p.rating||'—'} OVR</small></button>`;
    }).join('');
    const body=`<div class="formation-modal-head"><div><div class="eyebrow">THE BEST · ${safe(season)}</div><h3>Команда сезона</h3></div><strong>4–3–3</strong></div><div class="formation-pitch"><div class="pitch-line pitch-halfway"></div><div class="pitch-circle"></div><div class="pitch-box pitch-box-top"></div><div class="pitch-box pitch-box-bottom"></div><div class="pitch-goal pitch-goal-top"></div><div class="pitch-goal pitch-goal-bottom"></div>${markers}</div><div class="formation-footnote">Нажми на игрока, чтобы открыть профиль.</div>`;
    openModal('Команда сезона · схема 4–3–3',body,'<button class="btn btn-primary" id="formationCloseBtn">Закрыть</button>');$('#formationCloseBtn').onclick=closeModal;
  }
  function renderAwards(){
    const beastPanel=$('#awardBeastPanel'),archivePanel=$('#awardArchivePanel');
    $$('#awardTabs [data-award-tab]').forEach(b=>b.classList.toggle('active',b.dataset.awardTab===activeAwardsTab));
    beastPanel?.classList.toggle('hidden',activeAwardsTab!=='beast');archivePanel?.classList.toggle('hidden',activeAwardsTab==='beast');
    if(activeAwardsTab==='beast'){renderBeastAwards();return;}
    const category=activeAwardsTab;
    const filteredAwards=world.awards.filter(a=>awardCategory(a)===category);
    const filteredTrophies=world.trophies.filter(t=>trophyCategory(t)===category);
    const seasons=[...new Set(filteredAwards.concat(filteredTrophies).map(a=>a.season||world.season))].sort().reverse();
    const types=[...new Set(filteredAwards.map(a=>a.type).filter(Boolean))].sort();
    const comps=[...new Set(filteredAwards.map(a=>a.leagueId?leagueById(a.leagueId)?.name:(a.competitionName||a.detail||'Международные соревнования')).filter(Boolean))].sort();
    [['awardSeasonFilter',seasons,'Все сезоны'],['awardTypeFilter',types,'Все награды'],['awardCompetitionFilter',comps,'Все соревнования']].forEach(([id,items,label])=>{const el=$(`#${id}`);if(el){const old=el.value;el.innerHTML=`<option value="all">${label}</option>`+items.map(x=>`<option value="${safe(x)}">${safe(x)}</option>`).join('');if(items.includes(old))el.value=old;else el.value='all';}});
    const sf=$('#awardSeasonFilter')?.value||'all',tf=$('#awardTypeFilter')?.value||'all',cf=$('#awardCompetitionFilter')?.value||'all';
    const current=filteredAwards.filter(a=>(sf==='all'||String(a.season||world.season)===sf)&&(tf==='all'||a.type===tf)&&(cf==='all'||(a.leagueId?leagueById(a.leagueId)?.name:(a.competitionName||a.detail||'Международные соревнования'))===cf)).slice(0,120);
    const icons={'Чемпион лиги':'♜','Лучший бомбардир':'⚽','Лучший ассистент':'✦','Игрок сезона':'★','Команда сезона':'♛','Континентальный чемпион':'🏆','Лучший игрок турнира':'✧','Победитель турнира':'🏆','Игрок матча':'★','Лучший игрок мира':'♛','Лучший клуб сезона':'🏟️','Лучший вратарь мира':'🧤','Лучший нападающий мира':'⚽','Лучший защитник мира':'🛡','Лучший полузащитник мира':'✦'};
    const tabNames={leagues:'Чемпионаты и лиги',cups:'Национальные кубки',national:'Взрослые сборные','national-youth':'Молодёжные сборные','international-clubs':'Международные клубные турниры'};
    $('#awardsSeasonText').textContent=current.length?`В архиве ${current.length} записей категории «${tabNames[category]}». Выбери сезон или соревнование для просмотра истории.`:`В категории «${tabNames[category]}» пока нет завершённых наград.`;
    $('#awardGrid').innerHTML=current.length?current.map((a,i)=>{const awardPlayer=a.playerId?byId(a.playerId):null;const awardClub=a.winnerClubId?clubById(a.winnerClubId):awardPlayer?.clubId?clubById(awardPlayer.clubId):world.clubs.find(c=>String(c.name).toLowerCase()===String(a.winner||'').toLowerCase())||null;const flag=['national','national-youth'].includes(category)?nationFlag(a.nation||a.country||a.winner):'';return `<article class="award-card award-premium ${i<3?'award-featured':''}"><div class="award-card-top"><span class="award-medal">${icons[a.type]||'✧'}</span><small>${safe(a.season||world.season)} · ${safe(a.leagueId?leagueById(a.leagueId)?.name||'ЛИГА':a.competitionName||a.detail||'WORLD AWARD')}</small></div><div class="award-type">${safe(a.type)}</div><div class="award-winner-line">${awardClub?`<i class="mini-club-badge">${clubBadge(awardClub.name)}</i>`:''}${flag&&flag!=='🏳️'?`<span class="nation-flag-mini">${flag}</span>`:''}${a.playerId?`<button class="award-winner-link" data-profile="${safe(a.playerId)}">${safe(a.winner)}</button>`:`<strong>${safe(a.winner)}</strong>`}</div><p>${safe(a.detail||'Официальная награда сезона')}</p></article>`;}).join(''):'<div class="award-card award-premium"><div class="award-medal">🏆</div><small>HONOURS ARCHIVE</small><b>Пока нет записей</b><p>Результаты появятся после завершения соответствующих соревнований.</p></div>';
  }
  function renderNews(){
    getNewsDefaults();
    const category=$('#newsFilter')?.value||'all',search=String($('#newsSearch')?.value||'').trim().toLowerCase(),period=$('#newsPeriod')?.value||'all',sort=$('#newsSort')?.value||'newest',type=$('#newsType')?.value||'all',region=$('#newsRegion')?.value||'all';
    const days=period==='7d'?7:period==='30d'?30:period==='90d'?90:null,cutoff=days?Date.now()-days*86400000:0;
    const list=(world.news||[]).filter(n=>{
      if(category!=='all'&&n.category!==category&&!(category==='injury'&&n.type==='injury')&&!(category==='academy'&&n.type==='academy')&&!(category==='competition'&&['result','national-tournament','youth-tournament'].includes(n.type)))return false;
      if(type!=='all'&&(n.type||n.category)!==type)return false;
      if(region!=='all'&&(n.region||'Мир')!==region)return false;
      if(days&&Number(n.createdAt||0)<cutoff)return false;
      if(search&&!`${n.title||''} ${n.text||''} ${(n.tags||[]).join(' ')} ${n.season||''} ${n.category||''} ${n.type||''}`.toLowerCase().includes(search))return false;
      return true;
    }).slice();
    list.sort((x,y)=>sort==='popular'?(Number(y.likes||0)-Number(x.likes||0)):sort==='comments'?(Number(y.comments||0)-Number(x.comments||0)):sort==='oldest'?(Number(x.createdAt||0)-Number(y.createdAt||0)):(Number(y.createdAt||0)-Number(x.createdAt||0)));
    const icon=n=>n.category==='transfer'?'⇄':n.category==='player'?'♟':n.category==='national'?'♜':n.category==='youth'?'🎓':n.category==='social'?'◎':n.type==='injury'?'✚':'▦';
    $('#newsFeed').innerHTML=list.map(n=>`<div class="news-item"><div class="news-kind">${icon(n)}</div><div><div class="news-meta">${safe(n.time||'')} · ${safe(String(n.category||'news').toUpperCase())}${n.season?` · ${safe(n.season)}`:''}${n.region?` · ${safe(n.region)}`:''} · OBSIDIAN NETWORK</div><h4>${safe(n.title||'Новость')}</h4><p>${safe(n.text||'')}</p>${(n.tags||[]).length?`<div class="news-tags">${n.tags.map(tag=>`<span>#${safe(tag)}</span>`).join('')}</div>`:''}<div class="news-reaction"><button type="button" class="news-action" data-news-like="${safe(n.id)}">♡ ${Number(n.likes)||0}</button><span>◌ ${Number(n.comments)||0} комментариев</span><button type="button" class="news-action" data-news-share="${safe(n.id)}">↗ Поделиться</button></div></div></div>`).join('')||'<div class="empty-state">Нет публикаций по выбранным фильтрам.</div>';
    const trendCounts=new Map();(world.news||[]).slice(0,120).forEach(n=>(n.tags||[]).forEach(tag=>trendCounts.set(tag,(trendCounts.get(tag)||0)+1)));
    if(!trendCounts.size)['Трансферы','Сборные','Молодёжь','Турниры','Клубы'].forEach(x=>trendCounts.set(x,0));
    $('#trendingTopics').innerHTML=[...trendCounts.entries()].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0],'ru')).slice(0,6).map(([tag,count])=>`<div class="trend-row"><b>#${safe(tag)}</b><small>${count?`${count} публикаций в ленте`:'пока без публикаций'}</small></div>`).join('');
    renderFollowedMini();
  }
  function renderFollowedMini(){const list=world.players.filter(p=>p.watching).slice(0,6);$('#followedMini').innerHTML=list.length?list.map(p=>`<div class="followed-mini"><div class="player-avatar">${safe(E.initials(p.name))}</div><div><b>${safe(p.name)}</b><small>${safe(p.clubName)} · OVR ${p.rating}</small></div></div>`).join(''):'<div class="empty-state">Добавь игрока в список наблюдения.</div>';}
  function showPlayerTransferHistory(playerId){
    const p=byId(playerId);if(!p)return;
    const history=[...(p.historicalTransfers||[]).map(t=>({...t,_origin:'Transfermarkt'})),...(p.transferHistory||[]).map(t=>({...t,_origin:'Симуляция'}))].sort((a,b)=>String(b.date||b.season||'').localeCompare(String(a.date||a.season||'')));
    const rows=history.map(t=>{const fee=t.feeEur===0?'Свободный переход':t.feeEur!=null?money(Number(t.feeEur)/1000000):t.fee!=null?money(t.fee):'Сумма неизвестна';return `<div class="detail-row"><span>${safe(t.date||t.season||'Дата неизвестна')} · ${safe(t.from||'—')} → ${safe(t.to||'—')}<small class="transfer-history-source">${safe(t._origin||t.source||'Источник')}</small></span><b>${fee}</b></div>`;}).join('');
    openModal(`История трансферов · ${safe(p.name)}`,`<div class="player-modal-top"><div class="player-modal-avatar">${safe(E.initials(p.name))}</div><div><h2>${safe(p.name)}</h2><p>${safe(p.clubName||'Без клуба')} · ${p.age} лет · ${safe(p.nationality)}</p></div><span class="rating-pill">${p.rating}</span></div><div class="detail-box">${rows||'<div class="empty-state">В доступных источниках пока нет истории переходов этого футболиста.</div>'}</div>`,`<button class="btn btn-primary" id="historyProfileBtn">Профиль игрока</button><button class="btn btn-ghost" id="historyCloseBtn">Закрыть</button>`);
    $('#historyCloseBtn').onclick=closeModal;$('#historyProfileBtn').onclick=()=>{closeModal();showPlayerProfile(p.id);};
  }
  function renderWatchlist(){const list=world.players.filter(p=>p.watching),clubs=world.clubs.filter(c=>c.watching);$('#watchlistContent').innerHTML=(list.length||clubs.length)?`<div class="watch-cards">${list.map(p=>`<div class="watch-card"><div class="watch-card-top"><div class="player-avatar">${p.avatar?`<img src="${p.avatar}" alt="">`:safe(E.initials(p.name))}</div><span class="rating-pill">${p.rating}</span></div><h3>${safe(p.name)}</h3><small class="club-name-with-badge">${p.clubId?`<i class="mini-club-badge">${clubBadge(p.clubName)}</i>`:''}${safe(p.clubName)} · ${p.age} лет · ${p.position}</small><div class="watch-metrics"><div><b>${p.stats.goals}</b><span>ГОЛЫ</span></div><div><b>${p.stats.assists}</b><span>АССИСТЫ</span></div><div><b>${(p.stats.avgRating||0).toFixed(1)}</b><span>СР. ОЦЕНКА</span></div></div><div class="profile-actions"><button class="mini-action" data-profile="${p.id}">Профиль ↗</button><button class="mini-action" data-player-history="${p.id}">Трансферы ↗</button><button class="mini-action" data-follow="${p.id}">Убрать ☆</button></div></div>`).join('')}</div>`:'<div class="panel empty-state"><strong>Список наблюдения пуст</strong><p>Нажимай на звёздочку в базе игроков, чтобы следить за выбранными футболистами.</p><button class="btn btn-primary" data-go="players">Открыть базу игроков</button></div>' ; if(clubs.length)$('#watchlistContent').insertAdjacentHTML('beforeend',`<div class="panel followed-clubs"><div class="panel-head"><h3>Клубы под наблюдением · ${clubs.length}</h3></div><div class="watch-cards">${clubs.map(c=>`<div class="watch-card"><div class="club-badge">${clubBadge(c.name)}</div><h3>${safe(c.name)}</h3><small>${safe(c.league)} · ${safe(c.country)}</small><div class="profile-actions"><button class="mini-action" data-club="${c.id}">Профиль ↗</button><button class="mini-action" data-follow-club="${c.id}">Убрать ☆</button></div></div>`).join('')}</div></div>`);}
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
    }else if(name==='Club World Cup'){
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
    while(teams.length>1){const next=[];const stage=teams.length===16?'1/8 финала':teams.length===8?'1/4 финала':teams.length===4?'1/2 финала':'Финал';const pairs=[];for(let i=0;i<teams.length;i+=2){const a=teams[i],b=teams[i+1];if(!b){next.push(a);continue;}let ag=randomGoals(a.power),bg=randomGoals(b.power),extraTime=null,penalties=null,penaltyWinner=null,events=[];let winner=null;
      if(ag===bg){const eh=Math.random()<E.clamp(.20+(a.power-b.power)/150,.06,.42)?1:0,eb=Math.random()<E.clamp(.20+(b.power-a.power)/150,.06,.42)?1:0;extraTime={homeGoals:eh,awayGoals:eb};ag+=eh;bg+=eb;if(eh)events.push({minute:105,text:`Дополнительное время: гол ${a.name}`,type:'goal'});if(eb)events.push({minute:113,text:`Дополнительное время: гол ${b.name}`,type:'goal'});}
      if(ag===bg){const hc=E.clamp(.75+(a.power-b.power)/350,.66,.83),ac=E.clamp(.75-(a.power-b.power)/350,.66,.83);let hp=0,ap=0;for(let k=0;k<5;k++){if(Math.random()<hc)hp++;if(Math.random()<ac)ap++;}let sudden=0;while(hp===ap&&sudden<20){if(Math.random()<hc)hp++;if(Math.random()<ac)ap++;sudden++;}if(hp===ap){if(Math.random()<hc)hp++;else ap++;}penalties=`${hp}:${ap}`;penaltyWinner=hp>ap?a.name:b.name;winner=hp>ap?a:b;events.push({minute:120,text:`Серия пенальти: ${a.name} ${penalties} ${b.name}`,type:'penalty'});
      }else winner=ag>bg?a:b;
      const bestPool=(winner.members||[]).length?winner.members:(a.members||[]).concat(b.members||[]);const best=bestPool.length?E.pick(bestPool).name:'Игрок матча';const row={id:E.uid('cupm'),season:world.season,leagueId:`tournament_${D.slug(name)}`,leagueName:name,tournamentName:name,stage,home:a.name,away:b.name,homeGoals:ag,awayGoals:bg,bestPlayer:best,extraTime,penalties,penaltyWinner,penaltyWinnerId:penaltyWinner?(winner===a?a.clubId:b.clubId):null,winnerName:winner.name,events};E.addMatchResult(world,row);pairs.push(row);next.push(winner);}bracket.push({stage,matches:pairs});teams=next;round++;}
    const winner=teams[0],allMembers=tournamentParticipants.flatMap(t=>t.members||[]),bestPlayer=allMembers.sort((a,b)=>b.rating-a.rating)[0];
    world.trophies.unshift({id:E.uid('trophy'),name,winner:winner.name,season:world.season,type:'international'});
    world.awards.unshift({id:E.uid('award'),type:'Победитель турнира',winner:winner.name,detail:name,season:world.season});if(bestPlayer)world.awards.unshift({id:E.uid('award'),type:'Лучший игрок турнира',winner:bestPlayer.name,detail:`${name} · OVR ${bestPlayer.rating}`,season:world.season});
    E.addNews(world,'national',`${winner.name} выигрывает ${name}`,`В финальной части турнира ${name} команда ${winner.name} завоевала трофей сезона ${world.season}. Лучший игрок по OVR участников: ${bestPlayer?.name||'не определён'}.`);
    save();renderAwards();renderNews();renderDashboard();
    const body=`<div class="trophy-hero"><div class="trophy-big">♜</div><div><div class="eyebrow">TOURNAMENT CHAMPION · ${safe(world.season)}</div><h2>${safe(winner.name)}</h2><p>Победитель турнира ${safe(name)}. ${bestPlayer?`Лучший игрок по OVR участников — ${safe(bestPlayer.name)}.`:''}</p></div></div><div class="form-section-title">ТУРНИРНАЯ СЕТКА</div>${bracket.map(r=>`<div class="form-section-title">${safe(r.stage)}</div>${r.matches.map(m=>`<div class="recent-match"><span>${safe(m.home)}</span><b class="score-pill">${matchScoreMarkup(m,true)}</b><span>${safe(m.away)}</span></div>${m.extraTime?`<small class="cup-result-meta">Доп. время: ${m.extraTime.homeGoals}:${m.extraTime.awayGoals}${m.penaltyWinner?` · победа по пенальти: ${safe(m.penaltyWinner)}`:''}</small>`:''}`).join('')}`).join('')}`;
    openModal('Итоги турнира',body,`<button class="btn btn-primary" id="tournamentClose">Готово</button>`);$('#tournamentClose').onclick=closeModal;toast(`${winner.name} — победитель ${name}`);
  }

  // Navigation and quick controls
  $('#mainNav').addEventListener('click',e=>{const b=e.target.closest('[data-page]');if(b)setPage(b.dataset.page);});document.querySelector('.sidebar-bottom [data-page="settings"]')?.addEventListener('click',()=>setPage('settings'));
  document.body.addEventListener('click',e=>{
    const drawOpen=e.target.closest('[data-draw-open]');if(drawOpen){activeDrawId=drawOpen.dataset.drawOpen;renderDraws();return;}
    const openLeague=e.target.closest('[data-open-league]');if(openLeague){const id=openLeague.dataset.openLeague;const category=$('#tableCategorySelect'),comp=$('#tableCompetitionSelect'),league=$('#tableLeagueSelect'),view=$('#tableViewSelect');if(category)category.value='leagues';if(comp)comp.value='all';if(league)league.value=id;if(view)view.value='standings';if($('#tableQuickSearch'))$('#tableQuickSearch').value='';if($('#tableRegionFilter'))$('#tableRegionFilter').value='all';if($('#tableCountryFilter'))$('#tableCountryFilter').value='all';if($('#tableStatusFilter'))$('#tableStatusFilter').value='all';setPage('tables');return;}
    const openLeagueClubs=e.target.closest('[data-open-league-clubs]');if(openLeagueClubs){const id=openLeagueClubs.dataset.openLeagueClubs,filter=$('#clubLeagueFilter'),search=$('#clubSearch');if(filter)filter.value=id;if(search)search.value='';clubVisibleCount=80;setPage('clubs');return;}
    const nationalOpen=e.target.closest('[data-national-open]');if(nationalOpen){activeNationalTeam=nationalOpen.dataset.nationalOpen;renderNationalTeams();return;}
    const slotSave=e.target.closest('[data-slot-save]');if(slotSave){saveWorldToSlot(slotSave.dataset.slotSave);return;}
    const slotLoad=e.target.closest('[data-slot-load]');if(slotLoad){loadWorldFromSlot(slotLoad.dataset.slotLoad);return;}
    const slotDelete=e.target.closest('[data-slot-delete]');if(slotDelete){const id=slotDelete.dataset.slotDelete;if(confirm(`Удалить сохранение в слоте ${id}?`)){removeSlot(id).then(()=>{renderMenuSaveSlots();toast('Слот удалён');});}return;}
    const go=e.target.closest('[data-go]');if(go){hideMainMenu();setPage(go.dataset.go);return;}
    const folClub=e.target.closest('[data-follow-club]');if(folClub){e.stopPropagation();const c=clubById(folClub.dataset.followClub);if(c){c.watching=!c.watching;save();renderPage(currentPage);toast(c.watching?'Клуб добавлен в наблюдение':'Клуб убран из наблюдения');}return;}
    const fol=e.target.closest('[data-follow]');if(fol){const p=byId(fol.dataset.follow);if(p){p.watching=!p.watching;save();renderPage(currentPage);toast(p.watching?'Игрок добавлен в наблюдение':'Игрок убран из наблюдения');}return;}
    const matchDetail=e.target.closest('[data-match-detail]');if(matchDetail){showMatchDetails(matchDetail.dataset.matchDetail);return;}
    const beastProfile=e.target.closest('[data-beast-profile]');if(beastProfile){showPlayerProfile(beastProfile.dataset.beastProfile);return;}
    const transferOptions=e.target.closest('[data-transfer-options]');if(transferOptions){showTransferOptions(transferOptions.dataset.transferOptions);return;}
    const offerNegotiate=e.target.closest('[data-offer-negotiate]');if(offerNegotiate){const offer=world.transfers.find(x=>x.id===offerNegotiate.dataset.offerNegotiate);if(offer?.type==='loan')showLoanOfferNegotiation(offer.id);else showTransferOfferNegotiation(offerNegotiate.dataset.offerNegotiate);return;}
    const offerAccept=e.target.closest('[data-offer-accept]');if(offerAccept){const offer=world.transfers.find(x=>x.id===offerAccept.dataset.offerAccept),isLoan=offer?.type==='loan',ok=E.acceptTransfer(world,offerAccept.dataset.offerAccept);if(ok){save();closeModal();renderTransfers();renderDashboard();renderClubs();renderPlayers();toast(isLoan?'Аренда оформлена':'Трансфер успешно завершён');}else toast('Не удалось завершить сделку: проверь статус окна и бюджет клуба');return;}
    const offerReject=e.target.closest('[data-offer-reject]');if(offerReject){E.rejectTransfer(world,offerReject.dataset.offerReject);save();const t=world.transfers.find(x=>x.id===offerReject.dataset.offerReject);if(t)showTransferOptions(offerReject.dataset.offerReject);else closeModal();renderTransfers();toast('Предложение отклонено');return;}
    const history=e.target.closest('[data-player-history]');if(history){showPlayerTransferHistory(history.dataset.playerHistory);return;}
    const prof=e.target.closest('[data-profile]');if(prof){showPlayerProfile(prof.dataset.profile);return;}
    const club=e.target.closest('[data-club]');if(club){showClubProfile(club.dataset.club);return;}
    const tournament=e.target.closest('[data-tournament]');if(tournament){simulateTournament(Number(tournament.dataset.tournament));return;}
    const accept=e.target.closest('[data-accept]');if(accept){const offer=world.transfers.find(x=>x.id===accept.dataset.accept),isLoan=offer?.type==='loan';if(E.acceptTransfer(world,accept.dataset.accept)){save();renderTransfers();renderDashboard();renderClubs();renderPlayers();toast(isLoan?'Аренда оформлена':'Трансфер успешно завершён');}else{toast('Не удалось принять предложение: окно закрыто, игрок уже перешёл или бюджету клуба не хватает средств.');}return;}
  });
  $('#startGameBtn').onclick=()=>showMenuView('modes');
  $('#openSavesBtn').onclick=()=>showMenuView('saves');
  $('#openSettingsBtn').onclick=()=>showMenuView('settings');
  $('#openDataSettingsBtn').onclick=async()=>{if(!world){await enterGameMode('simulation');setPage('settings');}else{hideMainMenu();setPage('settings');}};$('#openDataSettingsBtn').addEventListener('touchend',e=>{e.preventDefault();$('#openDataSettingsBtn').click();},{passive:false});
  let globalSearchRenderTimer=0;$('#globalSearchInput')?.addEventListener('input',()=>{clearTimeout(globalSearchRenderTimer);globalSearchRenderTimer=setTimeout(renderGlobalSearch,75);});
  $('#globalSearchInput')?.addEventListener('focus',renderGlobalSearch);
  $('#globalSearchInput')?.addEventListener('keydown',e=>{if(e.key==='Escape'){$('#globalSearchResults')?.classList.add('hidden');e.target.blur();}else if(e.key==='Enter'){const first=$('#globalSearchResults [data-global-kind]');if(first)openGlobalSearchResult(first.dataset.globalKind,first.dataset.globalId);}});
  document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();$('#globalSearchInput')?.focus();$('#globalSearchInput')?.select();}});
  document.addEventListener('click',e=>{const result=e.target.closest('[data-global-kind][data-global-id]');if(result){openGlobalSearchResult(result.dataset.globalKind,result.dataset.globalId);return;}if(!e.target.closest('#globalSearchWrap'))$('#globalSearchResults')?.classList.add('hidden');});
    $('#mainMenuBtn').onclick=()=>{if(window.matchMedia('(max-width: 900px)').matches){document.body.classList.toggle('sidebar-open');}else showMenuView('home');};document.addEventListener('click',e=>{if(window.matchMedia('(max-width: 900px)').matches&&document.body.classList.contains('sidebar-open')&&!e.target.closest('.sidebar')&&!e.target.closest('#mainMenuBtn'))document.body.classList.remove('sidebar-open');});$$('.nav-item[data-page]').forEach(b=>b.addEventListener('click',()=>document.body.classList.remove('sidebar-open')));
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
  
  $('#playerSearch').addEventListener('input',()=>{playerPage=0;renderPlayers();});['playerLeagueFilter','playerPositionFilter','playerSort','playerNationalityFilter','playerAgeMin','playerAgeMax','playerStatusFilter','playerSourceFilter','playerRatingMin','playerFootFilter','playerWatchingFilter'].forEach(id=>$(`#${id}`).addEventListener('input',()=>{playerPage=0;renderPlayers();}));
  $('#resetPlayerFilters').onclick=()=>{['playerSearch','playerRatingMin'].forEach(id=>{const el=$(`#${id}`);if(el)el.value='';});$('#playerLeagueFilter').value='all';$('#playerPositionFilter').value='all';$('#playerNationalityFilter').value='all';$('#playerAgeMin').value='14';$('#playerAgeMax').value='42';$('#playerStatusFilter').value='all';$('#playerSourceFilter').value='all';$('#playerFootFilter').value='all';$('#playerWatchingFilter').value='all';$('#playerSort').value='rating';playerPage=0;renderPlayers();};
  $('#playersPrev').onclick=()=>{playerPage--;renderPlayers();};$('#playersNext').onclick=()=>{playerPage++;renderPlayers();};$('#clubSearch').addEventListener('input',()=>{clubVisibleCount=80;renderClubs();});$('#clubLeagueFilter').addEventListener('change',()=>{clubVisibleCount=80;renderClubs();});$('#clubSort').addEventListener('change',renderClubs);$('#leagueSearch')?.addEventListener('input',renderLeagues);$('#leagueRegionFilter')?.addEventListener('change',()=>{const c=$('#leagueCountryFilter');if(c)c.value='all';renderLeagues();});$('#leagueCountryFilter')?.addEventListener('change',renderLeagues);$('#leagueSort')?.addEventListener('change',renderLeagues);
  ['transferSearch','transferCategory','transferStatus'].forEach(id=>$(`#${id}`).addEventListener('input',renderTransfers));
  $('#awardTabs')?.addEventListener('click',e=>{const tab=e.target.closest('[data-award-tab]');if(!tab)return;activeAwardsTab=tab.dataset.awardTab;renderAwards();});
  $('#openBeastScreen')?.addEventListener('click',()=>{const screen=$('#beastExperience');screen?.classList.remove('hidden');screen?.setAttribute('aria-hidden','false');document.body.classList.add('beast-screen-open');renderBeastAwards();});
  $('#closeBeastScreen')?.addEventListener('click',()=>{const screen=$('#beastExperience');screen?.classList.add('hidden');screen?.setAttribute('aria-hidden','true');document.body.classList.remove('beast-screen-open');});
  $('#beastScreenCategory')?.addEventListener('change',e=>{world.beastRevealState={season:$('#beastScreenSeason').value||world.season,category:e.target.value,revealed:0};save();renderBeastAwards();});
  $('#beastScreenSeason')?.addEventListener('change',()=>{world.beastRevealState={season:$('#beastScreenSeason').value||world.season,category:$('#beastScreenCategory').value||'best_player',revealed:0};save();renderBeastAwards();});
  $('#beastTeamFormationBtn')?.addEventListener('click',openBeastFormation);
  $('#beastScreenReveal')?.addEventListener('click',()=>{const season=$('#beastScreenSeason')?.value||world.season,record=(world.beastHistory||[]).find(x=>x.season===season);if(!record&&E.worldSeasonComplete(world))E.generateBeastAwards(world);const current=(world.beastHistory||[]).find(x=>x.season===season);if(!current)return;const key=$('#beastScreenCategory').value,total=current.categories?.[key]?.entries?.length||0;world.beastRevealState=world.beastRevealState||{season,category:key,revealed:0};world.beastRevealState.season=season;world.beastRevealState.category=key;world.beastRevealState.revealed=Math.min(total,(Number(world.beastRevealState.revealed)||0)+1);save();renderBeastAwards();});
  $('#beastScreenSkip')?.addEventListener('click',()=>{const season=$('#beastScreenSeason')?.value||world.season,record=(world.beastHistory||[]).find(x=>x.season===season);if(!record)return;const key=$('#beastScreenCategory').value,total=record.categories?.[key]?.entries?.length||0;world.beastRevealState={season,category:key,revealed:total};save();renderBeastAwards();});
  $('#beastScreenCopy')?.addEventListener('click',()=>{const season=$('#beastScreenSeason')?.value||world.season,key=$('#beastScreenCategory').value,record=(world.beastHistory||[]).find(x=>x.season===season),entries=record?.categories?.[key]?.entries||[],n=Math.max(0,Math.min(entries.length,Number(world.beastRevealState?.revealed)||0));const shown=key==='team_of_season'?entries.slice(0,n):entries.slice(Math.max(0,entries.length-n)).reverse();const label=record?.categories?.[key]?.label||key;copyText([`**🏆 The Best · ${record?.season||season}**`,`**${label}**`,...shown.map((x,i)=>`${key==='team_of_season'?x.position:'#'+x.rank}. ${nationFlag(x.nationality)} ${x.name} — ${x.clubName} · ${x.rating||'—'} OVR · ${Number(x.average||0).toFixed(2)} · сила лиги ${Math.round(Number(x.leagueStrength||0))}/100${x.achievements?.length?` · 🏆 ${[...new Set(x.achievements)].join(', ')}`:''}`)].join('\n'));});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('#beastExperience')?.classList.contains('hidden'))$('#closeBeastScreen')?.click();});
  $('#copyTransfersBtn')?.addEventListener('click',()=>{const items=(transferFilterCache||[]).slice(0,250);const completed=items.filter(t=>t.status==='completed').length;copyText([`**🔁 Трансферы · ${world.season}**`,`В выборке: ${items.length} · состоявшихся: ${completed}`,`Окно: ${world.transferWindow?.phase==='winter'?'зимнее':'летнее'} · ${world.transferWindow?.status==='open'?'открыто':'закрыто'}`,...items.map(t=>{const p=byId(t.playerId);const kind=t.type==='loan'?'🤝 Аренда':`💶 ${money(t.actualFee??t.fee??0)}`;return `${t.status==='completed'?'✅':'🔄'} ${p?nationFlag(p.nationality)+' ':''}**${t.playerName}**\n${t.fromClub||'Без клуба'} → ${t.toClub} · ${kind} · роль: ${t.role||'Ротация'} · ${t.type==='loan'?`до ${t.returnSeasonYear||'конца сезона'} · зарплата ${Math.round((t.wageShare??.6)*100)}%`: `${t.years||3} лет`} · €${Math.round(t.wage||0).toLocaleString('ru-RU')}/нед.`;})].join('\n'));});
  $('#copyPlayerPageBtn')?.addEventListener('click',()=>{const from=playerPage*playersPageSize,items=(playerFilterCache||[]).slice(from,from+playersPageSize);copyText([`**⚽ База футболистов · ${world.season}**`,`Страница ${playerPage+1} · футболистов: ${items.length}`,...items.map(p=>`${nationFlag(p.nationality)} **${p.name}** — ${p.clubName||'Без клуба'}\n${p.age} лет · ${p.position} · **${p.rating} OVR** · ${p.isRetired?'🏁 карьера завершена':`💶 ${money(p.value||0)}`}\n${p.stats?.apps||0} матчей · ${p.stats?.goals||0} голов · ${p.stats?.assists||0} ассистов · ср. оценка ${Number(p.stats?.avgRating||0).toFixed(2)}`)].join('\n'));});
  $('#copyClubListBtn')?.addEventListener('click',()=>{const search=($('#clubSearch')?.value||'').toLowerCase(),league=$('#clubLeagueFilter')?.value||'all',items=world.clubs.filter(c=>(league==='all'||c.leagueId===league)&&(!search||`${c.name} ${c.league} ${c.country}`.toLowerCase().includes(search))).sort((a,b)=>b.power-a.power);copyText([`**🏟️ Клубы · ${world.season}**`,`Найдено: ${items.length}`, ...items.map((c,i)=>`${i+1}. ${nationFlag(c.country)} **${c.name}**\n${c.country} · ${c.league} · сила ${Number(c.power||0).toFixed(1)} · ${c.played||0} матчей · ${c.points||0} очков · бюджет ${money(c.budget||0)}`)].join('\n'));});
  $('#copyTableBtn')?.addEventListener('click',()=>{const table=$('#tableBody')?.closest('table');const headers=[...(table?.querySelectorAll('thead th')||[])].map(x=>x.textContent.trim().replace(/\s+/g,' ').toLocaleLowerCase('ru-RU').replace(/^([а-яёa-z])/u,m=>m.toLocaleUpperCase('ru-RU')));const rows=[...($('#tableBody')?.querySelectorAll('tr')||[])].map(tr=>[...tr.querySelectorAll('td')].map(td=>td.textContent.trim().replace(/\s+/g,' '))).filter(r=>r.length);const title=$('#tableTitle')?.textContent||'Таблица';const subtitle=$('#tableSubtitle')?.textContent||world.season;const lines=rows.map((cells,i)=>{const name=cells[1]||cells[0]||'Команда';const rest=cells.slice(2).filter(Boolean);return `${cells[0]||i+1}. ${name}${rest.length?` — ${rest.join(' | ')}`:''}`;});copyText([`**📊 ${title}**`,`_${subtitle}_`,headers.length?`Поля: ${headers.join(' · ')}`:null,'```',...lines,'```'].filter(Boolean).join('\n'));});
  $('#copyAwardsArchiveBtn')?.addEventListener('click',()=>{const season=$('#awardSeasonFilter')?.value||'all',type=$('#awardTypeFilter')?.value||'all',competition=$('#awardCompetitionFilter')?.value||'all';const list=(world.awards||[]).filter(a=>(season==='all'||String(a.season)===season)&&(type==='all'||a.type===type)&&(competition==='all'||(a.competitionName||a.detail||'')===competition));copyText([`**🏆 Архив наград · ${activeAwardsTab}**`,`Сезон: ${season==='all'?'все':season} · записей: ${list.length}`,...list.map(a=>`• ${a.season||'—'} · **${a.type||'Награда'}** — ${a.winner||a.playerName||'—'}${a.competitionName?` · ${a.competitionName}`:a.detail?` · ${a.detail}`:''}`)].join('\n'));});
  ['drawSeasonFilter','drawTypeFilter','drawRegionFilter','drawCountryFilter','drawStructureFilter','drawSortFilter'].forEach(id=>$(`#${id}`)?.addEventListener('change',renderDraws));$('#drawSearch')?.addEventListener('input',renderDraws);$('#resetDrawFilters')?.addEventListener('click',()=>{['drawSeasonFilter','drawTypeFilter','drawRegionFilter','drawCountryFilter','drawStructureFilter'].forEach(id=>{const el=$(`#${id}`);if(el)el.value='all';});const sort=$('#drawSortFilter');if(sort)sort.value='newest';const search=$('#drawSearch');if(search)search.value='';renderDraws();});$('#copyDrawListBtn')?.addEventListener('click',()=>copyText((world.drawHistory||[]).map(d=>{const groups=(d.groups||[]).map(g=>`Группа ${g.name}: ${(g.teams||[]).map(t=>typeof t==='string'?t:t.name).join(', ')}`).join(' | ');const pairs=(d.pairs||[]).map(p=>`${p.a} — ${p.b}`).join('; ');return `${d.season} · ${d.competitionName} · ${d.stage} · ${groups||pairs||((d.participants||[]).map(t=>typeof t==='string'?t:t.name).join(', '))}`;}).join('\n')));
  $('#nationalTeamSearch')?.addEventListener('input',renderNationalTeams);$('#nationalRegionFilter')?.addEventListener('change',renderNationalTeams);$('#copyNationalTeamsBtn')?.addEventListener('click',()=>{const teams=E.nationalTeamPreviews?.(world)||[];copyText([`**🌍 Сборные · ${teams.length}**`,`Сезон: ${world.season}`,...teams.map(t=>`${nationFlag(t.name)} **${t.name}** · ${t.region} · ${t.depth} игроков · сила ${t.power.toFixed(1)}`)].join('\n'));});
  $$('.coefficient-tab[data-coefficient-tab]').forEach(b=>b.addEventListener('click',()=>{activeCoefficientTab=b.dataset.coefficientTab;renderCoefficients();}));$('#copyCoefficientsBtn')?.addEventListener('click',()=>{const c=activeCoefficientTab==='clubs'?E.clubCoefficientTable(world):E.coefficientTable(world);copyText([`**${activeCoefficientTab==='clubs'?'🏟️ Клубные коэффициенты':'🌍 Коэффициенты стран'}**`,...c.map((x,i)=>`${i+1}. ${nationFlag(x.country||x.name)} **${x.name||x.country}** · ${x.country||x.region||''} · ${Number(x.coefficient).toFixed(3)}`)].join('\n'));});
    ['newsFilter','newsPeriod','newsSort','newsType','newsRegion'].forEach(id=>$(`#${id}`)?.addEventListener('change',renderNews));$('#newsSearch')?.addEventListener('input',renderNews);$('#newsFeed')?.addEventListener('click',e=>{const like=e.target.closest('[data-news-like]');if(like){const item=world.news.find(n=>n.id===like.dataset.newsLike);if(item){item.likes=Number(item.likes||0)+1;save();renderNews();}return;}const share=e.target.closest('[data-news-share]');if(share){const item=world.news.find(n=>n.id===share.dataset.newsShare);if(item)copyText(`📰 ${item.title}\n${item.text}\n${item.time||''}`);}});$('#tableQuickSearch')?.addEventListener('input',renderTables);['tableRegionFilter','tableCountryFilter','tableStatusFilter','tableSortFilter'].forEach(id=>$(`#${id}`)?.addEventListener('change',renderTables));$('#resetTableFilters')?.addEventListener('click',()=>{const ids=['tableQuickSearch'];ids.forEach(id=>{const el=$(`#${id}`);if(el)el.value='';});['tableRegionFilter','tableCountryFilter','tableStatusFilter'].forEach(id=>{const el=$(`#${id}`);if(el)el.value='all';});const sort=$('#tableSortFilter');if(sort)sort.value='default';const category=$('#tableCategorySelect');if(category)category.value='all';const comp=$('#tableCompetitionSelect');if(comp)comp.value='all';const view=$('#tableViewSelect');if(view)view.value='tournaments';renderTables();});$('#tableLeagueSelect').addEventListener('change',()=>{const s=$('#tableCompetitionSelect');if(s)s.value='all';renderTables();});$('#tableViewSelect').addEventListener('change',renderTables);$('#tableCategorySelect')?.addEventListener('change',()=>{const s=$('#tableCompetitionSelect');if(s)s.value='all';renderTables();});$('#tableSeasonSelect')?.addEventListener('change',()=>{const s=$('#tableCompetitionSelect');if(s)s.value='all';renderTables();});$('#tableSeasonRail')?.addEventListener('click',e=>{const button=e.target.closest('[data-season-pick]');if(!button)return;const season=$('#tableSeasonSelect');if(season){season.value=button.dataset.seasonPick;const comp=$('#tableCompetitionSelect');if(comp)comp.value='all';renderTables();}});$('#tableBody')?.addEventListener('click',e=>{const open=e.target.closest('[data-open-competition]');if(open){$('#tableCompetitionSelect').value=open.dataset.openCompetition;renderTables();}});['awardSeasonFilter','awardTypeFilter','awardCompetitionFilter'].forEach(id=>{if($(`#${id}`))$(`#${id}`).addEventListener('change',renderAwards);});$('#tableCompetitionSelect')?.addEventListener('change',renderTables);
  $('#simLeague').addEventListener('change',renderSimulation);
  $('#simStopPointEnabled')?.addEventListener('change',()=>{const input=$('#simStopPoint');if(input)input.disabled=!$('#simStopPointEnabled').checked;});

  // Create / randomise a footballer
  function openPlayerCreator(mode='custom',random=false){
    const clubNameCollator=new Intl.Collator('ru',{sensitivity:'base',numeric:true});
    const creationClubs=[...(world.clubs||[])].sort((a,b)=>clubNameCollator.compare(String(a.name||''),String(b.name||'')));
    const posOptions=D.youthPositions.map(p=>`<option value="${p}">${p}</option>`).join('');
    const natCollator=new Intl.Collator('ru',{sensitivity:'base',numeric:true});const fifaCountries=[...new Set(D.nationalities||[])].sort((a,b)=>natCollator.compare(a,b));const natOptions=fifaCountries.map(n=>`<option>${safe(n)}</option>`).join('');
    const traits=(items,type)=>`<div class="traits-grid">${items.map((x,i)=>`<label class="trait-choice"><input type="checkbox" name="${type}" value="${safe(x)}">${safe(x)}</label>`).join('')}</div>`;
    const body=`<div class="form-grid"><div class="form-field"><label>ИМЯ И ФАМИЛИЯ</label><input id="newName" placeholder="Например, Alex Morgan" maxlength="44"></div><div class="form-field"><label>ВОЗРАСТ · 14–42</label><input id="newAge" type="number" min="14" max="42" value="19"></div><div class="form-field"><label>ФУТБОЛЬНОЕ ГРАЖДАНСТВО</label><select id="newNation">${natOptions}</select></div><div class="form-field"><label>РОСТ · СМ</label><input id="newHeight" type="number" min="145" max="215" value="180"></div><div class="form-field"><label>ВЕС · КГ</label><input id="newWeight" type="number" min="42" max="125" value="75"></div><div class="form-field"><label>РАБОЧАЯ НОГА</label><select id="newFoot"><option>Правая</option><option>Левая</option><option>Амбидекстер</option></select></div><div class="form-field"><label>ОСНОВНАЯ ПОЗИЦИЯ</label><select id="newPosition">${posOptions}</select></div><div class="form-field secondary-position-field"><label>ДОПОЛНИТЕЛЬНЫЕ ПОЗИЦИИ · НЕОБЯЗАТЕЛЬНО</label><div id="newSecondary" class="secondary-position-grid">${D.youthPositions.map(p=>`<label><input type="checkbox" value="${p}"><span>${p}</span></label>`).join('')}</div></div><div class="form-field creator-club-field"><label>КЛУБ / АКАДЕМИЯ</label><input id="newClubSearch" class="form-control creator-club-search" type="search" placeholder="⌕ Найти клуб по названию…" autocomplete="off" aria-label="Поиск клуба по названию"><select id="newClub" class="form-control"><option value="">Без клуба</option>${creationClubs.map(c=>`<option value="${safe(c.id)}">${safe(c.name)} · ${safe(c.league||c.country||'')}</option>`).join('')}<option value="amateur">Создать любительский клуб</option></select><small id="newClubSearchMeta" class="creator-club-meta">Все клубы · ${creationClubs.length.toLocaleString('ru-RU')} в базе. Начни вводить название для поиска.</small></div><div class="form-field amateur-country-field hidden" id="amateurCountryWrap"><label>СТРАНА ЛЮБИТЕЛЬСКОГО КЛУБА</label><select id="newAmateurCountry">${natOptions}</select></div><div class="form-field"><label>СТИЛЬ ИГРЫ</label><select id="newStyle"><option value="">Выбери позицию</option></select></div><div class="form-field"><label>СТАРТОВЫЙ РЕЙТИНГ · 1–94</label><input id="newRating" type="number" min="1" max="94" value="66"></div></div><div class="trait-points-panel"><b>Характеристики игрока</b><button type="button" class="btn btn-ghost" id="openTraitsWindowBtn">Сильные и слабые стороны ↗</button></div><div class="traits-editor-window hidden" id="traitsEditorWindow"><div class="traits-editor-card"><div class="form-section-title">СИЛЬНЫЕ СТОРОНЫ · ПОЛОЖИТЕЛЬНЫЕ МОДИФИКАТОРЫ · ДО 5</div>${traits(D.strengths,'strength')}<div class="form-section-title">СЛАБЫЕ СТОРОНЫ · ОТРИЦАТЕЛЬНЫЕ МОДИФИКАТОРЫ · ДО 5</div>${traits(D.weaknesses,'weakness')}<button type="button" class="btn btn-primary" id="closeTraitsWindowBtn">Готово</button></div></div><div class="trait-points-panel"><b id="traitPointsLabel">Очки характеристик: —</b><span id="traitPointsHelp">Минимум: 1 сильная сторона и 2 слабые. Плюс стоит 2 очка, слабость возвращает 1 очко. Минимум: 1 плюс и 2 слабости.</span></div><div class="form-section-title">ВНЕШНОСТЬ / ИМПОРТ ИЗОБРАЖЕНИЯ</div><div class="appearance-row"><div class="appearance-preview" id="appearancePreview">♙</div><div><label class="btn btn-ghost file-button">Загрузить файл<input id="appearanceFile" type="file" accept="image/*" hidden></label><small>Поддерживаются JPG, PNG и WebP. Изображение уменьшится и сохранится локально.</small></div></div>`;
    const footer=`<button class="btn btn-ghost" id="randomizePlayerBtn">⤨ Случайный футболист</button><button class="btn btn-primary" id="createPlayerSubmit">Добавить футболиста <span>↗</span></button>`;
    openModal('Создание футболиста',body,footer);
    let avatar='';
    function updateStyles(){const pos=$('#newPosition').value,styles=D.styles[pos]||[];$('#newStyle').innerHTML=styles.map(s=>`<option>${safe(s)}</option>`).join('');}
    $('#newPosition').addEventListener('change',()=>{updateStyles();$$('#newSecondary input').forEach(x=>{x.disabled=x.value===$('#newPosition').value;if(x.disabled)x.checked=false;});});updateStyles();$$('#newSecondary input').forEach(x=>x.disabled=x.value===$('#newPosition').value);
    const newClubSelect=$('#newClub'),newClubSearch=$('#newClubSearch'),newClubMeta=$('#newClubSearchMeta');
    const normalizeClubQuery=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('ru-RU').replace(/\s+/g,' ').trim();
    function filterCreatorClubs(){
      const selected=newClubSelect.value,query=normalizeClubQuery(newClubSearch.value);
      const matches=query?creationClubs.filter(c=>normalizeClubQuery(c.name).includes(query)):creationClubs;
      const selectedClub=selected&&selected!=='amateur'?creationClubs.find(c=>String(c.id)===String(selected)):null;
      const visible=selectedClub&&!matches.some(c=>String(c.id)===String(selectedClub.id))?[selectedClub,...matches]:matches;
      newClubSelect.innerHTML='<option value="">Без клуба</option>'+visible.map(c=>`<option value="${safe(c.id)}">${safe(c.name)} · ${safe(c.league||c.country||'')}</option>`).join('')+'<option value="amateur">Создать любительский клуб</option>';
      if(selected&&[...newClubSelect.options].some(option=>option.value===selected))newClubSelect.value=selected;
      if(newClubMeta){
        const suffix=query?`Найдено клубов: ${matches.length.toLocaleString('ru-RU')}`:`Все клубы · ${creationClubs.length.toLocaleString('ru-RU')} в базе`;
        newClubMeta.textContent=matches.length===0&&query?'Совпадений нет. Проверь название или попробуй другую часть.':`${suffix}. Поиск ведётся по названию клуба.`;
      }
    }
    newClubSearch.addEventListener('input',filterCreatorClubs);
    newClubSelect.addEventListener('change',()=>{$('#amateurCountryWrap').classList.toggle('hidden',newClubSelect.value!=='amateur');});
    $('#appearanceFile').addEventListener('change',e=>{const file=e.target.files[0];if(!file)return;const reader=new FileReader();reader.onload=ev=>{const img=new Image();img.onload=()=>{const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');const scale=Math.min(1,240/Math.max(img.width,img.height));canvas.width=Math.round(img.width*scale);canvas.height=Math.round(img.height*scale);ctx.drawImage(img,0,0,canvas.width,canvas.height);avatar=canvas.toDataURL('image/jpeg',.78);$('#appearancePreview').innerHTML=`<img src="${avatar}" alt="">`;};img.src=ev.target.result;};reader.readAsDataURL(file);});
    function updateTraitBudget(){
      const strengthInputs=$$('input[name="strength"]'),weaknessInputs=$$('input[name="weakness"]');
      const positives=strengthInputs.filter(x=>x.checked).length,negatives=weaknessInputs.filter(x=>x.checked).length,points=6+negatives-positives*2;
      strengthInputs.forEach(x=>{x.disabled=!x.checked&&positives>=5;});
      weaknessInputs.forEach(x=>{x.disabled=!x.checked&&negatives>=5;});
      const ok=positives>=1&&negatives>=2&&points>=0&&positives<=5&&negatives<=5;
      $('#traitPointsLabel').textContent=`Баланс: 6 стартовых + ${negatives} за слабости − ${positives*2} за сильные стороны = ${points} очков`;
      $('#traitPointsHelp').textContent=`Правила: сильная сторона стоит 2 очка, слабая возвращает 1. Минимум — 1 сильная и 2 слабые. Максимум — 5 сильных и 5 слабых; для 5 сильных нужно не менее 4 слабых.`;
      $('#createPlayerSubmit').disabled=!ok;return ok;
    }
    $$('input[name="strength"],input[name="weakness"]').forEach(x=>x.addEventListener('change',updateTraitBudget));$('#openTraitsWindowBtn').onclick=()=>$('#traitsEditorWindow').classList.remove('hidden');$('#closeTraitsWindowBtn').onclick=()=>$('#traitsEditorWindow').classList.add('hidden');
    function randomize(){const first=D.youthFirst||['Alex'],last=D.youthLast||['Smith'],used=new Set((world.players||[]).map(p=>String(p.name||'').normalize('NFKD').toLowerCase().replace(/[^a-zа-я0-9]+/gi,' ').trim()));let generated='';for(let tries=0;tries<500;tries++){const candidate=`${E.pick(first)} ${E.pick(last)}`;const key=candidate.normalize('NFKD').toLowerCase().replace(/[^a-zа-я0-9]+/gi,' ').trim();if(!used.has(key)){generated=candidate;break;}}$('#newName').value=generated||`${E.pick(first)} ${E.pick(last)} ${world.players.length+1}`;$('#newAge').value=E.rand(16,35);$('#newNation').value=E.pick(D.nationalities);$('#newHeight').value=E.rand(166,198);$('#newWeight').value=E.rand(59,91);$('#newFoot').value=E.pick(['Правая','Левая','Амбидекстер']);$('#newPosition').value=E.pick(D.youthPositions);updateStyles();$$('#newSecondary input').forEach(x=>{x.checked=false;x.disabled=x.value===$('#newPosition').value;});$('#newRating').value=E.rand(52,82);$$('input[name="strength"]').forEach(x=>x.checked=false);$$('input[name="weakness"]').forEach(x=>x.checked=false);const shuffle=a=>a.slice().sort(()=>Math.random()-.5);shuffle($$('input[name="strength"]')).slice(0,1).forEach(x=>x.checked=true);shuffle($$('input[name="weakness"]')).slice(0,2).forEach(x=>x.checked=true);updateTraitBudget();}
    $('#randomizePlayerBtn').onclick=randomize;updateTraitBudget();if(random)randomize();
    $('#createPlayerSubmit').onclick=()=>{
      if(!updateTraitBudget()){toast('Баланс характеристик не соблюдён: минимум 1 плюс и 2 минуса.');return;}const name=$('#newName').value.trim();if(!name){toast('Укажи имя и фамилию игрока');$('#newName').focus();return;}
      const age=Number($('#newAge').value);if(!Number.isFinite(age)||age<14||age>42){toast('Возраст должен быть от 14 до 42 лет');return;}
      const clubId=$('#newClub').value;let club=clubById(clubId);if(clubId==='amateur'){const country=$('#newAmateurCountry').value;const league=D.leagues.find(x=>x.country===country)||D.leagues.find(x=>x.id==='epl');const name=`Amateur FC · ${country}`;club=world.clubs.find(x=>x.name===name);if(!club){club={id:E.uid('amateur'),name,leagueId:league.id,league:league.name,country,coach:'Player-manager',formation:'4-4-2',style:'Сбалансированный футбол',power:52,stadium:`${country} Community Ground`,capacity:3500,form:72,morale:78,fatigue:0,injuries:0,played:0,wins:0,draws:0,losses:0,gf:0,ga:0,points:0,isAmateur:true};world.clubs.push(club);}}const pos=$('#newPosition').value;const secondary=$$('#newSecondary input:checked').map(x=>x.value).filter(x=>x!==pos);
      const player=E.createPlayer({name,age,nationality:$('#newNation').value,height:Number($('#newHeight').value),weight:Number($('#newWeight').value),foot:$('#newFoot').value,position:pos,secondary,style:$('#newStyle').value,clubId:club?.id||null,clubName:club?.name||(age<21?'Молодёжка / свободный агент':'Свободный агент'),leagueId:club?.leagueId||null,leagueName:club?.league||'',rating:Number($('#newRating').value),strengths:$$('input[name="strength"]:checked').map(x=>x.value),weaknesses:$$('input[name="weakness"]:checked').map(x=>x.value),source:'custom',avatar:avatar||playerAsset(name),isYouth:age<21});
      world.players.unshift(player);save();closeModal();setPage('players');toast(`${player.name} добавлен в базу`);
    };
  }
  function showTransferOptions(transferId){
    const selected=world.transfers.find(t=>t.id===transferId);if(!selected)return;const p=byId(selected.playerId);if(!p){toast('Игрок не найден в базе');return;}
    const offers=world.transfers.filter(t=>t.playerId===p.id&&t.status==='offer'&&t.season===world.season&&t.windowPhase===world.transferWindow?.phase);
    const offerCards=offers.map(o=>{const isLoan=o.type==='loan',year=Number(o.returnSeasonYear)||Number(String(o.season||world.season||'2018').slice(0,4));return `<div class="transfer-option-card"><div><b>${safe(o.toClub)} ${isLoan?'<span class="loan-transfer-mark">· АРЕНДА</span>':''}</b><small>${safe(o.reason||'Интерес клуба')} · ${isLoan?`до конца ${year}/${String(year+1).slice(-2)}`:`${o.years||3} лет`} · зарплата €${Number(o.wage||0).toLocaleString('ru-RU')} / нед.</small><small>${isLoan?`Арендная плата: ${money(o.fee||0)} · клуб оплачивает ${Math.round((o.wageShare??.6)*100)}% зарплаты · ${o.buyOption?`выкуп ${money(o.buyOptionFee||0)}`:'без выкупа'}`:`Трансфер: ${money(o.fee)} · бюджет клуба: ${money(clubById(o.toClubId)?.budget||0)}`}</small></div><div class="transfer-option-actions"><button class="btn btn-ghost" data-offer-negotiate="${o.id}">${isLoan?'Изменить условия аренды':'Изменить контракт'}</button><button class="btn btn-primary" data-offer-accept="${o.id}">${isLoan?'Принять аренду':'Принять'}</button><button class="mini-action" data-offer-reject="${o.id}">Отклонить</button></div></div>`;}).join('');
    const body=`<div class="player-modal-top"><div class="player-modal-avatar">${p.avatar?`<img src="${p.avatar}" alt="">`:safe(E.initials(p.name))}</div><div><div class="eyebrow">ТРАНСФЕРНЫЙ ИНТЕРЕС</div><h2>${safe(p.name)}</h2><p>${safe(p.clubName)} · ${p.age} лет · ${safe(p.position)}</p></div><span class="rating-pill">${p.rating}</span></div><div class="player-stat-grid">${p.isRetired?'':`<div class="player-stat"><b>${money(p.value)}</b><small>РЫНОЧНАЯ СТОИМОСТЬ</small></div>`}<div class="player-stat"><b>${p.contractYears}</b><small>ЛЕТ КОНТРАКТА</small></div><div class="player-stat"><b>€${Number(p.wage||0).toLocaleString('ru-RU')}</b><small>ЗАРПЛАТА / НЕД.</small></div></div><div class="form-section-title">ДОСТУПНЫЕ ВАРИАНТЫ · ${offers.length}</div>${offerCards||'<div class="empty-state">Активных предложений больше нет.</div>'}`;
    openModal('Варианты перехода',body,`<button class="btn btn-ghost" id="transferPlayerProfile">Профиль игрока</button><button class="btn btn-primary" id="transferOptionsClose">Готово</button>`);
    $('#transferOptionsClose').onclick=closeModal;$('#transferPlayerProfile').onclick=()=>{closeModal();showPlayerProfile(p.id);};
  }
  function normalizeDiscordCopy(text){
    return String(text||'').replace(/\r\n?/g,'\n').split('\n').map(line=>{
      const letters=line.replace(/[`*_>#]/g,'').replace(/[\s\d\p{P}\p{S}]/gu,'');
      if(letters.length>=4&&/[А-ЯЁ]/u.test(letters)&&!/[а-яё]/u.test(letters)&&!/[A-Za-z]/u.test(letters)){
        const lower=line.toLocaleLowerCase('ru-RU'),index=lower.search(/[а-яё]/u);
        return index<0?lower:lower.slice(0,index)+lower[index].toLocaleUpperCase('ru-RU')+lower.slice(index+1);
      }
      return line;
    }).join('\n').replace(/[ \t]+\n/g,'\n').replace(/\n{3,}/g,'\n\n').trim();
  }
  function copyText(text){
    const value=normalizeDiscordCopy(text);
    if(!value){toast('Нет данных для копирования');return;}
    const done=()=>toast('Готово · формат для Discord скопирован');
    if(navigator.clipboard?.writeText){navigator.clipboard.writeText(value).then(done).catch(()=>fallbackCopy(value));}else fallbackCopy(value);
  }
  function fallbackCopy(value){
    const area=document.createElement('textarea');area.value=value;area.setAttribute('readonly','');area.style.position='fixed';area.style.left='-9999px';area.style.top='0';document.body.appendChild(area);area.focus();area.select();area.setSelectionRange(0,area.value.length);
    let copied=false;try{copied=document.execCommand('copy');}catch(_){copied=false;}area.remove();toast(copied?'Готово · формат для Discord скопирован':'Не удалось скопировать текст');
  }
  function playerDiscordText(p){
    const c=clubById(p.clubId),flag=nationFlag(p.nationality);
    const history=[...(p.historicalTransfers||[]),...(p.transferHistory||[]),...(p.loanHistory||[]).map(t=>({...t,date:t.season,fee:t.fee,loan:true}))].slice(-5).map(t=>{
      const fee=Number(t.feeEur??t.fee);const feeText=t.feeEur===0||t.fee===0?'свободный переход':Number.isFinite(fee)?money(fee>100000?fee/1_000_000:fee):'сумма не указана';
      return `• ${t.date||t.season||'—'} · ${t.from||'—'} → ${t.to||'—'} · ${t.loan?'аренда':feeText}`;
    });
    const senior=p.seniorStats||{},youth=p.youthStats||{},stats=p.stats||{};
    const trophies=(p.trophies||[]).slice(0,8).map(t=>`• ${t.season||'—'} · ${t.name||t.title||'Трофей'}`);
    const strengths=(p.strengths||[]).slice(0,5),weaknesses=(p.weaknesses||[]).slice(0,5);
    const lines=[
      `**⚽ ${flag} ${p.name}**`,
      `🏟️ ${c?.name||p.clubName||'Без клуба'} · ${p.nationality} · ${p.age} лет`,
      `**Рейтинг:** ${p.rating} OVR · **Позиция:** ${p.position}${(p.secondary||[]).length?` / ${(p.secondary||[]).join(', ')}`:''}`,
      `**Стиль:** ${p.style||'—'} · **Роль:** ${p.squadRole||'Резерв'} · **Рабочая нога:** ${p.foot||'—'}`,
      `📏 ${p.height||'—'} см · ${p.weight||'—'} кг`,
      p.isRetired?'🏁 Карьера завершена':`💶 Стоимость: ${money(p.value||0)} · зарплата: €${Math.round(p.wage||0).toLocaleString('ru-RU')} / нед.`,
      p.loan?`🤝 Аренда: ${p.loan.parentClubName} → ${p.loan.loanClubName} · возврат ${p.loan.returnSeasonYear||'по окончании сезона'} · арендатор платит ${Math.round((p.loan.wageShare??.6)*100)}% зарплаты${p.loan.buyOption?` · выкуп ${money(p.loan.buyOptionFee||0)}`:''}`:null,
      `Форма: ${p.form??'—'}/100 · мораль: ${p.morale??'—'}/100 · усталость: ${p.fatigue??'—'}/100`,
      '**📊 Статистика сезона**',
      `• Первая команда: ${senior.apps||0} матчей · ${senior.goals||0} голов · ${senior.assists||0} ассистов · ${Number(senior.minutes||0).toLocaleString('ru-RU')} мин.`,
      `• Молодёжная команда: ${youth.apps||0} матчей · ${youth.goals||0} голов · ${youth.assists||0} ассистов · ${Number(youth.minutes||0).toLocaleString('ru-RU')} мин.`,
      `• Всего: ${stats.apps||0} матчей · средняя оценка ${Number(stats.avgRating||0).toFixed(2)}`,
      strengths.length?`**Сильные стороны:** ${strengths.join(', ')}`:null,
      weaknesses.length?`**Слабые стороны:** ${weaknesses.join(', ')}`:null,
      trophies.length?`**🏆 Трофеи**\n${trophies.join('\n')}`:null,
      history.length?`**🔁 Последние переходы**\n${history.join('\n')}`:null
    ];
    return lines.filter(Boolean).join('\n');
  }
  function clubDiscordText(c){
    const squad=world.players.filter(p=>p.clubId===c.id&&!p.isRetired).sort((a,b)=>b.rating-a.rating),flag=nationFlag(c.country);
    const groups=[['Основной состав',squad.filter(p=>p.squadRole==='Основа')],['Ротация',squad.filter(p=>p.squadRole==='Ротация')],['Молодёжка',squad.filter(p=>p.squadRole==='Молодёжь')],['Резерв',squad.filter(p=>!['Основа','Ротация','Молодёжь'].includes(p.squadRole))]];
    const lines=[
      `**🏟️ ${flag} ${c.name}**`,
      `${c.country} · ${c.league}`,
      `Тренер: ${c.coach||'—'} · схема: ${c.formation||'—'} · стиль: ${c.style||'—'}`,
      `**Сила клуба:** ${Number(c.power||0).toFixed(1)}/100 · **Репутация:** ${Number(c.reputation||c.power||0).toFixed(1)}/100`,
      `**Бюджет:** ${money(c.budget||0)} · **Сезон:** ${world.season}`,
      `Матчи: ${c.played||0} · победы/ничьи/поражения: ${c.wins||0}/${c.draws||0}/${c.losses||0} · очки: ${c.points||0}`,
      `Голы: ${c.gf||0}:${c.ga||0} · игроков: ${squad.length}`
    ];
    groups.forEach(([label,list])=>{if(!list.length)return;lines.push(`\n**${label} · ${list.length}**`);list.forEach(p=>lines.push(`${nationFlag(p.nationality)} ${p.name} — ${p.position}, ${p.age} лет · **${p.rating} OVR**${p.injury?` · травма ${p.injuryWeeksRemaining||'?'} нед.`:''}`));});
    const leaders=squad.slice().sort((a,b)=>((b.stats?.goals||0)+(b.stats?.assists||0))-((a.stats?.goals||0)+(a.stats?.assists||0))).slice(0,5);
    if(leaders.length)lines.push('\n**Лучшие игроки сезона**',...leaders.map(p=>`• ${p.name} — ${p.stats?.goals||0} голов · ${p.stats?.assists||0} ассистов · оценка ${Number(p.stats?.avgRating||0).toFixed(2)}`));
    return lines.join('\n');
  }
  function editPlayer(id){
    const p=byId(id);if(!p)return;
    const clubOptions='<option value="">Без клуба</option>'+world.clubs.map(c=>`<option value="${c.id}" ${p.clubId===c.id?'selected':''}>${safe(c.name)}</option>`).join('');
    const roles=['Основа','Ротация','Резерв','Молодёжь'];
    const posOptions=D.youthPositions.map(x=>`<option ${p.position===x?'selected':''}>${x}</option>`).join('');
    const secondaryHtml=D.youthPositions.map(x=>`<label><input type="checkbox" value="${safe(x)}" ${(p.secondary||[]).includes(x)&&p.position!==x?'checked':''} ${p.position===x?'disabled':''}><span>${safe(x)}</span></label>`).join('');
    const currentStrengths=(p.strengths||[]).filter(x=>D.strengths.includes(x)).slice(0,5);
    const currentWeaknesses=(p.weaknesses||[]).filter(x=>D.weaknesses.includes(x)).slice(0,5);
    const traitChoices=(items,selected,attr)=>items.map(x=>`<label class="trait-choice ${selected.includes(x)?'selected':''}"><input type="checkbox" data-edit-${attr} value="${safe(x)}" ${selected.includes(x)?'checked':''}><span>${safe(x)}</span></label>`).join('');
    const traitsMarkup=`<div class="edit-traits-wrap"><div class="edit-traits-head"><div><h3>Сильные и слабые стороны</h3><p>Измени особенности игрока. Они влияют на его игру.</p></div><span class="edit-traits-status" id="editTraitsStatus"></span></div><div class="edit-traits-columns"><section class="edit-trait-section"><div class="edit-trait-title"><b>Сильные стороны</b><small id="editStrengthCount"></small></div><div class="traits-grid" id="editStrengthsGrid">${traitChoices(D.strengths,currentStrengths,'strength')}</div></section><section class="edit-trait-section"><div class="edit-trait-title"><b>Слабые стороны</b><small id="editWeaknessCount"></small></div><div class="traits-grid" id="editWeaknessesGrid">${traitChoices(D.weaknesses,currentWeaknesses,'weakness')}</div></section></div><div class="edit-traits-hint" id="editTraitsHint">Сильная сторона стоит 2 очка, слабая возвращает 1. Минимум: 1 сильная и 2 слабые. Максимум: 5 каждого типа.</div></div>`;
    openModal('Редактирование футболиста',`<div class="form-grid">
      <div class="form-field"><label>ИМЯ</label><input id="editName" value="${safe(p.name)}"></div>
      <div class="form-field"><label>ВОЗРАСТ</label><input id="editAge" type="number" min="14" max="42" value="${p.age}"></div>
      <div class="form-field"><label>ГРАЖДАНСТВО</label><input id="editNation" value="${safe(p.nationality)}"></div>
      <div class="form-field"><label>РОСТ</label><input id="editHeight" type="number" min="145" max="215" value="${p.height}"></div>
      <div class="form-field"><label>ВЕС</label><input id="editWeight" type="number" min="42" max="125" value="${p.weight}"></div>
      <div class="form-field"><label>ОСНОВНАЯ ПОЗИЦИЯ</label><select id="editPosition">${posOptions}</select></div>
      <div class="form-field secondary-position-field"><label>ДОПОЛНИТЕЛЬНЫЕ ПОЗИЦИИ · НЕОБЯЗАТЕЛЬНО</label><div id="editSecondary" class="secondary-position-grid">${secondaryHtml}</div></div>
      <div class="form-field"><label>РЕЙТИНГ</label><input id="editRating" type="number" min="1" max="95" value="${p.rating}"></div>
      <div class="form-field"><label>КЛУБ</label><select id="editClub">${clubOptions}</select></div>
      <div class="form-field"><label>ГРУППА ЗАЯВКИ</label><select id="editRole">${roles.map(r=>`<option ${p.squadRole===r?'selected':''}>${r}</option>`).join('')}</select></div>
    </div>${traitsMarkup}`,`<button class="btn btn-ghost" id="editCancel">Отмена</button><button class="btn btn-primary" id="editSave">Сохранить изменения</button>`);
    const selectedTraits=selector=>$$(`${selector}:checked`).map(x=>x.value);
    const refreshTraitEditor=()=>{
      const strengths=selectedTraits('[data-edit-strength]'),weaknesses=selectedTraits('[data-edit-weakness]');
      const points=6+weaknesses.length-strengths.length*2;
      const status=$('#editTraitsStatus');if(status){status.textContent=`Очки: ${points}`;status.classList.toggle('is-invalid',points<0||strengths.length<1||weaknesses.length<2);}
      const strongCount=$('#editStrengthCount'),weakCount=$('#editWeaknessCount');if(strongCount)strongCount.textContent=`${strengths.length}/5`;if(weakCount)weakCount.textContent=`${weaknesses.length}/5`;
      const hint=$('#editTraitsHint');if(hint){hint.textContent=points<0?'Не хватает очков. Добавь слабую сторону или убери сильную.':strengths.length<1||weaknesses.length<2?'Нужно выбрать минимум 1 сильную и 2 слабые стороны.':'Баланс подходит. Сохрани изменения.';hint.classList.toggle('is-invalid',points<0||strengths.length<1||weaknesses.length<2);}
      $$('[data-edit-strength]').forEach(input=>{input.closest('.trait-choice')?.classList.toggle('selected',input.checked);input.disabled=!input.checked&&(strengths.length>=5||Math.floor((6+weaknesses.length)/2)<=strengths.length);});
      $$('[data-edit-weakness]').forEach(input=>{input.closest('.trait-choice')?.classList.toggle('selected',input.checked);input.disabled=!input.checked&&weaknesses.length>=5;});
    };
    $$('[data-edit-strength],[data-edit-weakness]').forEach(input=>input.addEventListener('change',refreshTraitEditor));
    $('#editPosition').addEventListener('change',()=>$$('#editSecondary input').forEach(x=>{x.disabled=x.value===$('#editPosition').value;if(x.disabled)x.checked=false;}));
    $('#editCancel').onclick=closeModal;
    refreshTraitEditor();
    $('#editSave').onclick=()=>{
      const age=Number($('#editAge').value),rating=Number($('#editRating').value),height=Number($('#editHeight').value),weight=Number($('#editWeight').value);
      const strengths=selectedTraits('[data-edit-strength]'),weaknesses=selectedTraits('[data-edit-weakness]'),traitPoints=6+weaknesses.length-strengths.length*2;
      if(!$('#editName').value.trim()||age<14||age>42||rating<1||rating>95){toast('Проверь имя, возраст и рейтинг (максимум 95)');return;}
      if(strengths.length<1||weaknesses.length<2||strengths.length>5||weaknesses.length>5||traitPoints<0){toast('Проверь сильные и слабые стороны: минимум 1 и 2, максимум 5 каждого типа.');return;}
      p.name=$('#editName').value.trim();p.age=age;p.nationality=localizedNationality($('#editNation').value);p.height=height>=145&&height<=215?height:p.height;p.weight=weight>=42&&weight<=125?weight:p.weight;
      p.position=$('#editPosition').value;p.secondary=$$('#editSecondary input:checked').map(x=>x.value).filter(x=>x!==p.position);
      p.rating=Math.min(95,rating);p.strengths=strengths;p.weaknesses=weaknesses;const club=clubById($('#editClub').value);p.clubId=club?.id||null;p.clubName=club?.name||'Без клуба';p.leagueId=club?.leagueId||null;p.leagueName=club?.league||'';
      p.squadRole=$('#editRole').value;p.squadRoleManual=true;p.isYouth=p.squadRole==='Молодёжь';p.value=E.estimateValue(p.rating,p.age,{position:p.position,club});
      save();closeModal();renderPlayers();renderClubs();showPlayerProfile(p.id);toast('Профиль обновлён');
    };
  }

  function deletePlayer(id){
    const player=byId(id);if(!player)return false;
    const playerId=String(player.id),playerName=player.name;
    if(!confirm(`Удалить ${playerName} из базы? Игрок исчезнет из состава и трансферного рынка. История уже сыгранных матчей останется в архиве. Это действие нельзя отменить.`))return false;
    world.players=world.players.filter(x=>String(x.id)!==playerId);
    world.retiredPlayers=(world.retiredPlayers||[]).filter(x=>String(x.playerId)!==playerId);
    world.transfers=(world.transfers||[]).filter(x=>String(x.playerId)!==playerId);
    (world.clubs||[]).forEach(club=>{
      if(String(club.captainPlayerId||'')===playerId||String(club.captainId||'')===playerId){
        const replacement=world.players.filter(x=>x.clubId===club.id&&!x.isRetired).sort((a,b)=>(Number(b.rating)||0)-(Number(a.rating)||0))[0];
        if('captainPlayerId' in club)club.captainPlayerId=replacement?.id||null;
        if('captainId' in club)club.captainId=replacement?.id||null;
      }
    });
    if(String(world.careerPlayerId||'')===playerId)world.careerPlayerId=null;
    const scrubRefs=(value,seen=new WeakSet())=>{
      if(!value||typeof value!=='object'||seen.has(value))return;seen.add(value);
      if(Array.isArray(value)){value.forEach(x=>scrubRefs(x,seen));return;}
      for(const key of Object.keys(value)){
        const ref=value[key];
        if(['playerId','bestPlayerId','penaltyWinnerId','captainPlayerId','selectedPlayerId'].includes(key)&&String(ref||'')===playerId){delete value[key];continue;}
        if(['playerIds','selectedPlayerIds'].includes(key)&&Array.isArray(ref)){value[key]=ref.filter(x=>String(x)!==playerId);continue;}
        scrubRefs(ref,seen);
      }
    };
    scrubRefs(world);
    invalidateDirectoryCaches();save();closeModal();renderPage(currentPage);renderMenuWorldMeta();
    if($('#navPlayersCount'))$('#navPlayersCount').textContent=world.players.length.toLocaleString('ru-RU');
    toast(`${playerName} удалён из базы`);return true;
  }


  function showContractChoices(playerId){
    const p=byId(playerId);if(!p)return;
    const isOpen=world.transferWindow?.status==='open';
    let offers=world.transfers.filter(t=>t.playerId===p.id&&t.status==='offer'&&t.season===world.season&&t.windowPhase===world.transferWindow?.phase);
    if(isOpen&&offers.length<6&&!p.loan){E.requestPlayerContractOffers(world,p.id);offers=world.transfers.filter(t=>t.playerId===p.id&&t.status==='offer'&&t.season===world.season&&t.windowPhase===world.transferWindow.phase);}
    if(isOpen)save();
    const club=clubById(p.clubId),contractClub=p.loan?(clubById(p.loan.parentClubId)||{name:p.loan.parentClubName}):club,displayWage=p.loan?(Number(p.loan.parentWage)||p.wage):p.wage,terms=contractTerms(p.contractTerms||{}),years=Math.max(0,Number(p.contractYears)||0),contractRoles=['Основа','Ротация','Резерв',...(p.age<21?['Молодёжь']:[])];
    const status=p.loan?'В АРЕНДЕ':!p.clubId?'Свободный агент':years<=0?'Контракт истёк':years===1?'Истекает через сезон':'Действует';
    const statusTone=p.loan?'active':!p.clubId?'free':years<=1?'warning':'active';
    const monthly=Math.round((Number(displayWage)||0)*52/12),annual=Math.round((Number(displayWage)||0)*52);
    const termLine=(label,value)=>`<div class="contract-term"><small>${label}</small><b>${value}</b></div>`;
    const offerCards=offers.map(o=>{
      const ot=contractTerms(o.contractTerms||{}),buyer=clubById(o.toClubId),loanYear=Number(o.returnSeasonYear)||Number(String(world.season||'2018').slice(0,4)),loanUntil=`${loanYear}/${String(loanYear+1).slice(-2)}`;
      const extra=o.type==='loan'?`Клуб-арендатор оплачивает ${Math.round((Number(o.wageShare??.6))*100)}% зарплаты · аренда: ${money(o.fee||0)} · ${o.buyOption?`опция выкупа: ${money(o.buyOptionFee||0)}`:'без опции выкупа'}`:`${ot.signingBonus?`Подписной бонус: ${euro(ot.signingBonus)} · `:''}${ot.appearanceBonus?`За матч: ${euro(ot.appearanceBonus)} · `:''}${ot.goalBonus?`За гол: ${euro(ot.goalBonus)} · `:''}${ot.assistBonus?`За ассист: ${euro(ot.assistBonus)} · `:''}${ot.releaseClause?`Отступные: ${money(ot.releaseClause/1_000_000)}`:'Дополнительные бонусы не указаны'}`;
      return `<article class="contract-offer-card"><div class="contract-offer-head"><div class="contract-club-monogram club-logo-frame">${clubBadge(buyer?.name||o.toClub)}</div><div class="contract-offer-club"><b>${safe(o.toClub)}</b><small>${safe(buyer?.league||'Лига не указана')} · ${safe(o.reason||'Интерес клуба')}</small></div><span class="contract-offer-status ${o.type==='loan'?'loan-offer-status':''}">${o.type==='loan'?'АРЕНДА':'ПРЕДЛОЖЕНИЕ'}</span></div><div class="contract-offer-data"><div><small>${o.type==='loan'?'АРЕНДНАЯ ПЛАТА':'ТРАНСФЕР'}</small><b>${money(o.fee||0)}</b></div><div><small>ЗАРПЛАТА / НЕД.</small><b>${euro(o.wage)}</b></div><div><small>СРОК</small><b>${o.type==='loan'?`До ${loanUntil}`:`${o.years} лет`}</b></div><div><small>РОЛЬ</small><b>${safe(o.role||'Ротация')}</b></div></div><div class="contract-offer-extra">${extra}</div><div class="contract-offer-actions"><button class="btn btn-ghost" data-offer-negotiate="${safe(o.id)}">${o.type==='loan'?'Обсудить аренду':'Обсудить условия'}</button><button class="btn btn-primary" data-offer-accept="${safe(o.id)}">${o.type==='loan'?'Принять аренду':'Принять предложение'}</button><button class="mini-action" data-offer-reject="${safe(o.id)}" title="Отклонить">×</button></div></article>`;
    }).join('');
    const pending=p.contractNegotiation?.status==='counter'?p.contractNegotiation.counterOffer:null;
    const counterTerms=pending?contractTerms(pending):null;
    const counterBox=pending?`<div class="contract-counter-box"><div><b>Встречное предложение текущего клуба</b><small>${pending.years} лет · ${euro(pending.wage)} в неделю · ${safe(pending.role)}</small><p>${counterTerms.signingBonus?`Подписной бонус ${euro(counterTerms.signingBonus)} · `:''}${counterTerms.appearanceBonus?`Премия за матч ${euro(counterTerms.appearanceBonus)} · `:''}${counterTerms.goalBonus?`Премия за гол ${euro(counterTerms.goalBonus)} · `:''}${counterTerms.assistBonus?`Премия за ассист ${euro(counterTerms.assistBonus)} · `:''}${counterTerms.releaseClause?`Отступные ${money(counterTerms.releaseClause/1_000_000)}`:'Без дополнительных отступных'}</p></div><button id="acceptContractCounterBtn" class="btn btn-primary">Подписать встречный вариант</button></div>`:'';
    const renewal= p.clubId&&!p.loan?`<section class="contract-panel contract-renewal"><div class="contract-section-head"><div><div class="eyebrow">ПЕРЕГОВОРЫ</div><h3>Предложить новый договор</h3></div><span class="contract-section-index">01</span></div><p class="contract-helper">Укажи срок, зарплату и бонусы.</p><div class="contract-form-block"><div class="contract-fields-grid"><div class="form-field"><label>СРОК СОГЛАШЕНИЯ</label><select id="contractYearsInput" class="form-control">${[1,2,3,4,5].map(y=>`<option value="${y}" ${y===Math.max(1,Math.min(5,years||2))?'selected':''}>${y} ${y===1?'год':y<5?'года':'лет'}</option>`).join('')}</select></div><div class="form-field"><label>ЗАРПЛАТА В НЕДЕЛЮ (€)</label><input id="contractWageInput" class="form-control" type="number" min="100" step="50" value="${Math.round(p.wage||100)}"></div><div class="form-field"><label>РОЛЬ В СОСТАВЕ</label><select id="contractRoleInput" class="form-control">${contractRoles.map(r=>`<option ${r===(p.squadRole||'Ротация')?'selected':''}>${r}</option>`).join('')}</select></div></div><div class="contract-subsection-title">ДОПОЛНИТЕЛЬНЫЕ УСЛОВИЯ</div><div class="contract-fields-grid contract-bonus-grid"><div class="form-field"><label>БОНУС ПРИ ПОДПИСАНИИ (€)</label><input id="contractSigningBonus" class="form-control" type="number" min="0" step="500" value="${terms.signingBonus}"></div><div class="form-field"><label>ЗА ВЫХОД НА МАТЧ (€)</label><input id="contractAppearanceBonus" class="form-control" type="number" min="0" step="50" value="${terms.appearanceBonus}"></div><div class="form-field"><label>ЗА ГОЛ (€)</label><input id="contractGoalBonus" class="form-control" type="number" min="0" step="50" value="${terms.goalBonus}"></div><div class="form-field"><label>ЗА АССИСТ (€)</label><input id="contractAssistBonus" class="form-control" type="number" min="0" step="50" value="${terms.assistBonus}"></div><div class="form-field"><label>ЗА СУХОЙ МАТЧ (€)</label><input id="contractCleanSheetBonus" class="form-control" type="number" min="0" step="50" value="${terms.cleanSheetBonus}"></div><div class="form-field"><label>СУММА ОТСТУПНЫХ (€)</label><input id="contractReleaseClause" class="form-control" type="number" min="0" step="100000" value="${terms.releaseClause}"><small class="field-hint">0 — без пункта об отступных</small></div></div><button id="submitContractProposal" class="btn btn-primary contract-submit">Отправить предложение клубу</button><div id="contractNegotiationFeedback" class="contract-feedback" aria-live="polite"></div>${counterBox}</div></section>`:'';
    const contractCountries=[...new Set(D.nationalities||[])].sort((a,b)=>a.localeCompare(b,'ru'));
    const loanCountryOptions=contractCountries.map(n=>`<option value="${safe(n)}">${safe(n)}</option>`).join('');
    const targetClubs=world.clubs.filter(c=>c.id!==p.clubId).sort((a,b)=>Math.abs((a.power||60)-p.rating)-Math.abs((b.power||60)-p.rating)).slice(0,120);
    const clubOptions=targetClubs.map(c=>`<option value="${safe(c.id)}">${safe(c.name)} · ${safe(c.league||'')} · ${c.power||'—'} OVR</option>`).join('');
    const loan=p.loan;
    const loanYear=Number(loan?.returnSeasonYear)||Number(String(world.season||'2018').slice(0,4));
    const loanUntil=`${loanYear}/${String(loanYear+1).slice(-2)}`;
    const loanManagement=loan?`<section class="contract-panel loan-active-panel"><div class="contract-section-head"><div><div class="eyebrow">ДЕЙСТВУЮЩАЯ АРЕНДА</div><h3>${safe(loan.loanClubName||p.clubName)} <span>↔</span> ${safe(loan.parentClubName||'Исходный клуб')}</h3></div><span class="contract-section-index">АКТИВНА</span></div><div class="loan-active-meta"><div><small>СРОК ВОЗВРАТА</small><b>До конца ${loanUntil}</b></div><div><small>ЗАРПЛАТА</small><b>${Math.round((Number(loan.wageShare??.6))*100)}% · клуб-арендатор</b></div><div><small>АРЕНДНАЯ ПЛАТА</small><b>${money(loan.loanFee||0)}</b></div><div><small>СТАТУС ВЫКУПА</small><b>${loan.buyOption?money(loan.buyOptionFee||0):'Опция не предусмотрена'}</b></div></div>${loan.returnRequested?'<p class="contract-window-note">Запрошен досрочный возврат.</p>':'<p class="contract-helper">Можно запросить возврат или оформить выкуп.</p>'}<div class="loan-active-actions"><button id="loanRecallBtn" class="btn btn-ghost" ${loan.returnRequested?'disabled':''}>Запросить досрочный возврат</button>${loan.buyOption?`<button id="loanBuyOptionBtn" class="btn btn-primary">Активировать опцию выкупа</button>`:''}</div></section>`:'';
    const clubLoanRequest=(!loan&&p.clubId)?(p.loanRequest?.status==='pending'?`<section class="contract-panel loan-club-request-panel"><div class="contract-section-head"><div><div class="eyebrow">ПОИСК АРЕНДЫ</div><h3>Запрос отправлен</h3></div><span class="contract-section-index">В РАБОТЕ</span></div><p class="contract-helper">Поиск: ${p.loanRequest.mode==='random'?'случайный':'по настройкам'} · предложений: ${Number(p.loanRequest.offersCreated)||0}.</p><button id="cancelClubLoanRequestBtn" class="btn btn-ghost">Отменить запрос</button></section>`:`<section class="contract-panel loan-club-request-panel"><div class="contract-section-head"><div><div class="eyebrow">ПОИСК АРЕНДЫ</div><h3>Попросить клуб найти аренду</h3></div><span class="contract-section-index">01A</span></div><p class="contract-helper">Настрой поиск или выбери случайные предложения.</p><div class="form-field"><label>РЕЖИМ ПОИСКА</label><select id="clubLoanRequestMode" class="form-control"><option value="custom">Настроить поиск</option><option value="random">Полный рандом — любые предложения</option></select></div><div id="clubLoanCustomFields"><div class="contract-fields-grid"><div class="form-field"><label>СТРАНА</label><select id="clubLoanRequestCountry" class="form-control"><option value="">Любая страна</option>${loanCountryOptions}</select></div><div class="form-field"><label>ЛИГА</label><select id="clubLoanRequestLeague" class="form-control"><option value="">Любая лига</option>${D.leagues.map(l=>`<option value="${safe(l.id)}">${safe(l.name)} · ${safe(l.country||'')}</option>`).join('')}</select><small class="contract-window-note">Предложений может не быть, если нет подходящих клубов.</small></div><div class="form-field"><label>СРОК АРЕНДЫ</label><select id="clubLoanRequestDuration" class="form-control"><option value="0">До конца текущего сезона</option><option value="1">До конца следующего сезона</option><option value="2">На два сезона</option></select></div><div class="form-field"><label>РОЛЬ В КОМАНДЕ</label><select id="clubLoanRequestRole" class="form-control"><option value="">На усмотрение клуба</option>${['Основа','Ротация','Резерв',...(p.age<21?['Молодёжь']:[])].map(r=>`<option>${r}</option>`).join('')}</select></div><div class="form-field"><label>ДОЛЯ ЗАРПЛАТЫ АРЕНДАТОРА</label><select id="clubLoanRequestShare" class="form-control"><option value="0">0% — исходный клуб платит всю зарплату</option><option value="0.25">25%</option><option value="0.5">50%</option><option value="0.6" selected>60%</option><option value="0.75">75%</option><option value="1">100% — арендатор платит всю зарплату</option></select></div><div class="form-field"><label>АРЕНДНАЯ ПЛАТА (€ млн)</label><input id="clubLoanRequestFee" class="form-control" type="number" min="0" step="0.05" value="0"></div><div class="form-field"><label>ОПЦИЯ ВЫКУПА</label><select id="clubLoanRequestBuyOption" class="form-control"><option value="0">Без опции</option><option value="1">С правом выкупа</option></select></div><div class="form-field hidden" id="clubLoanRequestBuyFeeField"><label>СУММА ВЫКУПА (€ млн)</label><input id="clubLoanRequestBuyFee" class="form-control" type="number" min="0.1" step="0.1" value="1"></div></div></div><div id="clubLoanRandomNote" class="contract-window-note hidden">Клуб сам подберёт условия. Предложения не гарантированы.</div><button id="requestClubLoanBtn" class="btn btn-primary">Начать поиск аренды</button><small class="contract-window-note">${isOpen?'Окно открыто. Поиск начнётся сейчас.':'Окно закрыто. Запрос сохранится до следующего окна.'}</small></section>`):'';
    const transferRequest=loan?'':`<section class="contract-panel transfer-request-box"><div class="contract-section-head"><div><div class="eyebrow">ПЕРЕХОД</div><h3>Предложение другому клубу</h3></div><span class="contract-section-index">02</span></div><p class="contract-helper">Выбери клуб и отправь запрос на переход или аренду.</p><div class="form-field loan-mode-field"><label>ТИП ПЕРЕХОДА</label><select id="careerMoveType" class="form-control" ${!isOpen?'disabled':''}><option value="permanent">Постоянный трансфер</option><option value="loan">Аренда</option></select></div><div class="form-field"><label>КЛУБ</label><div class="contract-target-row"><select id="transferTargetClub" class="form-control" ${!isOpen?'disabled':''}><option value="">Выбери клуб...</option>${clubOptions}</select><button id="requestChosenTransferBtn" class="btn btn-primary" ${!isOpen?'disabled':''}>Отправить запрос</button></div></div><div id="loanRequestFields" class="loan-request-fields hidden"><div class="contract-subsection-title">УСЛОВИЯ АРЕНДЫ</div><div class="contract-fields-grid"><div class="form-field"><label>СРОК АРЕНДЫ</label><select id="loanDurationInput" class="form-control"><option value="0">До конца текущего сезона</option><option value="1">До конца следующего сезона</option><option value="2">На два сезона</option></select></div><div class="form-field"><label>ДОЛЯ ЗАРПЛАТЫ КЛУБА (%)</label><select id="loanWageShareInput" class="form-control"><option value="0">0% — исходный клуб платит всю зарплату</option><option value="0.5">50%</option><option value="0.6" selected>60%</option><option value="0.75">75%</option><option value="1">100%</option></select></div><div class="form-field"><label>АРЕНДНАЯ ПЛАТА (€)</label><input id="loanFeeInput" class="form-control" type="number" min="0" step="10000" value="0"></div><div class="form-field"><label>РОЛЬ В КОМАНДЕ</label><select id="loanRoleInput" class="form-control">${['Основа','Ротация','Резерв',...(p.age<21?['Молодёжь']:[])].map(r=>`<option ${r===(p.age<21?'Молодёжь':'Ротация')?'selected':''}>${r}</option>`).join('')}</select></div><div class="form-field"><label>ОПЦИЯ ВЫКУПА</label><select id="loanBuyOptionInput" class="form-control"><option value="0">Без опции</option><option value="1">С правом выкупа</option></select></div><div class="form-field hidden" id="loanBuyOptionFeeField"><label>СУММА ВЫКУПА (€)</label><input id="loanBuyOptionFeeInput" class="form-control" type="number" min="1" step="100000" value="1000000"></div></div></div><small class="contract-window-note">${isOpen?'Открыто '+(world.transferWindow.phase==='winter'?'зимнее':'летнее')+' трансферное окно.':'Окно закрыто. Запрос будет доступен позже.'}</small></section>`;
    const message=isOpen?'Трансферное окно открыто.':'Трансферное окно закрыто. Продление контракта доступно.';
    const seasonYear=Number(String(world.season||'2018/19').slice(0,4))||2018;
    const contractEndYear=seasonYear+Math.max(0,years-1);
    const contractEndLabel=years?`${contractEndYear}/${String(contractEndYear+1).slice(-2)}`:'—';
    const currentTerms=`${termLine('СРОК',years?`${years} ${years===1?'год':years<5?'года':'лет'}`:'Нет контракта')}${termLine('ЗАРПЛАТА / НЕД.',euro(displayWage))}${termLine('В МЕСЯЦ',euro(monthly))}${termLine('В ГОД',euro(annual))}${termLine('РОЛЬ',safe(p.loan?.parentRole||p.squadRole||'Резерв'))}${termLine('ОТСТУПНЫЕ',terms.releaseClause?euro(terms.releaseClause):'Не прописаны')}`;
    const body=`<div class="contract-player-head"><div class="player-modal-avatar">${p.avatar?`<img src="${safe(p.avatar)}" alt="">`:safe(E.initials(p.name))}</div><div class="contract-player-title"><div class="eyebrow">ЛИЧНОЕ ДЕЛО · ${safe(p.position)}</div><h2>${safe(p.name)}</h2><p>${safe(p.clubName||'Без клуба')} · ${p.age} лет · ${p.rating} OVR</p></div><span class="contract-status ${statusTone}">${status}</span></div><section class="contract-current"><div class="contract-section-head"><div><div class="eyebrow">ТЕКУЩЕЕ СОГЛАШЕНИЕ</div><h3>${safe(contractClub?.name||'Статус свободного агента')}</h3></div><span class="contract-section-index">${contractClub?'ДОГОВОР':'FREE AGENT'}</span></div><div class="contract-terms-grid">${currentTerms}</div><div class="contract-expiry-line">${contractClub&&years?`СОГЛАШЕНИЕ ДЕЙСТВУЕТ ДО КОНЦА СЕЗОНА <b>${contractEndLabel}</b>`:'Контракт не действует'}</div><div class="contract-current-extras"><span>Бонус при подписании <b>${euro(terms.signingBonus)}</b></span><span>За матч <b>${euro(terms.appearanceBonus)}</b></span><span>За гол <b>${euro(terms.goalBonus)}</b></span><span>За ассист <b>${euro(terms.assistBonus)}</b></span><span>За сухой матч <b>${euro(terms.cleanSheetBonus)}</b></span></div></section><p class="contract-window-note">${message}</p>${clubLoanRequest}${loanManagement}${renewal}${transferRequest}<section class="contract-offers-section"><div class="contract-section-head"><div><div class="eyebrow">ТРАНСФЕРНЫЙ РЫНОК</div><h3>Предложения клубов <span>${offers.length}</span></h3></div></div><div class="contract-offers-list">${offerCards||'<div class="empty-state contract-empty">Пока нет активных предложений. Они появятся в период трансферного окна, если клубы заинтересуются игроком.</div>'}</div></section>`;
    openModal('Контракты и карьера',body,`<button class="btn btn-ghost" id="contractCopyBtn">Копировать карьеру</button><button class="btn btn-primary" id="contractClose">Закрыть</button>`);
    $('#contractClose').onclick=closeModal;$('#contractCopyBtn').onclick=()=>copyText(playerDiscordText(p));
    const readTerms=()=>({signingBonus:Number($('#contractSigningBonus')?.value)||0,appearanceBonus:Number($('#contractAppearanceBonus')?.value)||0,goalBonus:Number($('#contractGoalBonus')?.value)||0,assistBonus:Number($('#contractAssistBonus')?.value)||0,cleanSheetBonus:Number($('#contractCleanSheetBonus')?.value)||0,releaseClause:Number($('#contractReleaseClause')?.value)||0});
    if($('#submitContractProposal'))$('#submitContractProposal').onclick=()=>{
      const result=E.negotiatePlayerContract(world,p.id,{years:Number($('#contractYearsInput').value),wage:Number($('#contractWageInput').value),role:$('#contractRoleInput').value,...readTerms()});
      const feedback=$('#contractNegotiationFeedback');feedback.textContent=result.message;feedback.classList.toggle('is-counter',result.status==='counter');feedback.classList.toggle('is-rejected',result.status==='rejected');save();
      if(result.status==='accepted'){toast('Новый контракт подписан');showContractChoices(p.id);}
      else if(result.status==='counter'){showContractChoices(p.id);}
    };
    if($('#acceptContractCounterBtn'))$('#acceptContractCounterBtn').onclick=()=>{if(E.acceptContractCounterOffer(world,p.id)){save();toast('Встречное предложение принято');showContractChoices(p.id);}};
    if($('#careerMoveType'))$('#careerMoveType').onchange=()=>{const loanMode=$('#careerMoveType').value==='loan';$('#loanRequestFields')?.classList.toggle('hidden',!loanMode);$('#requestChosenTransferBtn').textContent=loanMode?'Создать предложение аренды':'Отправить запрос';};
    if($('#loanBuyOptionInput'))$('#loanBuyOptionInput').onchange=()=>$('#loanBuyOptionFeeField')?.classList.toggle('hidden',$('#loanBuyOptionInput').value!=='1');
    if($('#clubLoanRequestMode'))$('#clubLoanRequestMode').onchange=()=>{const random=$('#clubLoanRequestMode').value==='random';$('#clubLoanCustomFields')?.classList.toggle('hidden',random);$('#clubLoanRandomNote')?.classList.toggle('hidden',!random);};
    if($('#clubLoanRequestCountry'))$('#clubLoanRequestCountry').onchange=()=>{const country=$('#clubLoanRequestCountry').value,league=$('#clubLoanRequestLeague'),previous=league.value,available=D.leagues.filter(l=>!country||l.country===country);league.innerHTML='<option value="">'+(country?'Любая лига выбранной страны':'Любая лига')+'</option>'+available.map(l=>`<option value="${safe(l.id)}">${safe(l.name)} · ${safe(l.country||'')}</option>`).join('');if(available.some(l=>String(l.id)===String(previous)))league.value=previous;};
    if($('#clubLoanRequestBuyOption'))$('#clubLoanRequestBuyOption').onchange=()=>$('#clubLoanRequestBuyFeeField')?.classList.toggle('hidden',$('#clubLoanRequestBuyOption').value!=='1');
    if($('#requestClubLoanBtn'))$('#requestClubLoanBtn').onclick=()=>{const random=$('#clubLoanRequestMode')?.value==='random';const result=E.requestClubLoan(world,p.id,random?{mode:'random'}:{mode:'custom',preferredCountry:$('#clubLoanRequestCountry')?.value||'',preferredLeagueId:$('#clubLoanRequestLeague')?.value||'',loanSeasons:Number($('#clubLoanRequestDuration')?.value)||0,wageShare:Number($('#clubLoanRequestShare')?.value??.6),loanFee:Number($('#clubLoanRequestFee')?.value)||0,role:$('#clubLoanRequestRole')?.value||null,buyOption:$('#clubLoanRequestBuyOption')?.value==='1',buyOptionFee:Number($('#clubLoanRequestBuyFee')?.value)||0});if(result.ok){save();toast(result.offers?.length?`Клуб подобрал ${result.offers.length} вариантов аренды`:result.queued?'Запрос сохранён до следующего трансферного окна':'Поиск начат: предложений пока нет');showContractChoices(p.id);}else toast(result.reason||'Не удалось отправить запрос');};
    if($('#cancelClubLoanRequestBtn'))$('#cancelClubLoanRequestBtn').onclick=()=>{const result=E.cancelClubLoanRequest(world,p.id);if(result.ok){save();toast('Запрос на поиск аренды отменён');showContractChoices(p.id);}else toast(result.reason||'Не удалось отменить запрос');};
    if($('#requestChosenTransferBtn'))$('#requestChosenTransferBtn').onclick=()=>{const target=$('#transferTargetClub').value;if(!target){toast('Выбери клуб для запроса');return;}const loanMode=$('#careerMoveType')?.value==='loan';const result=loanMode?E.requestLoanToClub(world,p.id,target,{loanSeasons:Number($('#loanDurationInput')?.value)||0,wageShare:Number($('#loanWageShareInput')?.value??.6),loanFeeEuro:Number($('#loanFeeInput')?.value)||0,buyOption:$('#loanBuyOptionInput')?.value==='1',buyOptionFeeEuro:Number($('#loanBuyOptionFeeInput')?.value)||0,role:$('#loanRoleInput')?.value}):E.requestTransferToClub(world,p.id,target);if(result.ok){save();toast(loanMode?`Запрос на аренду отправлен: ${result.offer.toClub}`:`Запрос отправлен: ${result.offer.toClub}`);showContractChoices(p.id);}else toast(result.reason||'Не удалось отправить запрос');};
    if($('#loanRecallBtn'))$('#loanRecallBtn').onclick=()=>{const result=E.requestLoanReturn(world,p.id);if(result.ok){save();toast('Запрос на досрочный возврат отправлен');showContractChoices(p.id);}else toast(result.reason||'Не удалось отправить запрос');};
    if($('#loanBuyOptionBtn'))$('#loanBuyOptionBtn').onclick=()=>{const result=E.exerciseLoanBuyOption(world,p.id);if(result.ok){save();toast(`Выкуп оформлен за ${money(result.fee)}`);showContractChoices(p.id);renderPlayers();renderClubs();}else toast(result.reason||'Не удалось активировать опцию выкупа');};
  }
  function showLoanOfferNegotiation(transferId){
    const offer=world.transfers.find(t=>t.id===transferId&&t.status==='offer'&&t.type==='loan');if(!offer){toast('Предложение аренды больше не действует');return;}
    const p=byId(offer.playerId);if(!p)return;const club=clubById(offer.toClubId),year=Number(offer.returnSeasonYear)||Number(String(world.season||'2018').slice(0,4));
    const body=`<div class="contract-player-head"><div class="player-modal-avatar">${p.avatar?`<img src="${safe(p.avatar)}" alt="">`:safe(E.initials(p.name))}</div><div class="contract-player-title"><div class="eyebrow">ПРЕДЛОЖЕНИЕ ОБ АРЕНДЕ</div><h2>${safe(p.name)}</h2><p>${safe(offer.fromClub||p.clubName)} → ${safe(offer.toClub)} · ${safe(club?.league||'')}</p></div><span class="rating-pill">${p.rating} OVR</span></div><div class="contract-offer-overview"><div><small>АРЕНДНАЯ ПЛАТА</small><b>${money(offer.fee||0)}</b></div><div><small>ДОЛЯ ЗАРПЛАТЫ</small><b>${Math.round((offer.wageShare??.6)*100)}%</b></div><div><small>ВОЗВРАТ</small><b>${year}/${String(year+1).slice(-2)}</b></div></div><div class="contract-subsection-title">УСЛОВИЯ АРЕНДЫ</div><div class="contract-fields-grid"><div class="form-field"><label>СРОК</label><select id="loanOfferDuration" class="form-control">${[0,1,2].map(n=>`<option value="${n}" ${n===Number(offer.loanSeasons||0)?'selected':''}>${n===0?'До конца текущего сезона':n===1?'До конца следующего сезона':'На два сезона'}</option>`).join('')}</select></div><div class="form-field"><label>ДОЛЯ ЗАРПЛАТЫ (%)</label><select id="loanOfferShare" class="form-control">${[0,.5,.6,.75,1].map(n=>`<option value="${n}" ${Math.abs(n-(Number(offer.wageShare??.6)))<.01?'selected':''}>${Math.round(n*100)}%</option>`).join('')}</select></div><div class="form-field"><label>АРЕНДНАЯ ПЛАТА (€)</label><input id="loanOfferFee" class="form-control" type="number" min="0" step="10000" value="${Math.round((offer.fee||0)*1_000_000)}"></div><div class="form-field"><label>РОЛЬ</label><select id="loanOfferRole" class="form-control">${['Основа','Ротация','Резерв',...(p.age<21?['Молодёжь']:[])].map(r=>`<option ${r===(offer.role||'Ротация')?'selected':''}>${r}</option>`).join('')}</select></div><div class="form-field"><label>ОПЦИЯ ВЫКУПА</label><select id="loanOfferBuyOption" class="form-control"><option value="0" ${offer.buyOption?'':'selected'}>Без опции</option><option value="1" ${offer.buyOption?'selected':''}>С правом выкупа</option></select></div><div class="form-field ${offer.buyOption?'':'hidden'}" id="loanOfferBuyFeeField"><label>СУММА ВЫКУПА (€)</label><input id="loanOfferBuyFee" class="form-control" type="number" min="1" step="100000" value="${Math.round((offer.buyOptionFee||0)*1_000_000)||1000000}"></div></div><div id="loanOfferFeedback" class="contract-feedback" aria-live="polite"></div>`;
    openModal('Переговоры по аренде',body,`<button id="loanOfferCancel" class="btn btn-ghost">Назад</button><button id="submitLoanOffer" class="btn btn-primary">Согласовать условия</button>`);
    $('#loanOfferCancel').onclick=()=>showContractChoices(p.id);
    $('#loanOfferBuyOption').onchange=()=>$('#loanOfferBuyFeeField')?.classList.toggle('hidden',$('#loanOfferBuyOption').value!=='1');
    $('#submitLoanOffer').onclick=()=>{const result=E.negotiateLoanOffer(world,offer.id,{loanSeasons:Number($('#loanOfferDuration').value),wageShare:Number($('#loanOfferShare').value),loanFeeEuro:Number($('#loanOfferFee').value)||0,role:$('#loanOfferRole').value,buyOption:$('#loanOfferBuyOption').value==='1',buyOptionFeeEuro:Number($('#loanOfferBuyFee').value)||0});const fb=$('#loanOfferFeedback');fb.textContent=result.message;fb.classList.toggle('is-rejected',result.status==='rejected');save();if(result.status==='accepted'){toast('Условия аренды согласованы');showContractChoices(p.id);}};
  }
  function showTransferOfferNegotiation(transferId){
    const offer=world.transfers.find(t=>t.id===transferId&&t.status==='offer');if(!offer){toast('Предложение больше не действует');return;}
    const p=byId(offer.playerId);if(!p)return;const club=clubById(offer.toClubId),t=contractTerms(offer.contractTerms||{}),offerRoles=['Основа','Ротация','Резерв',...(p.age<21?['Молодёжь']:[])],defaultOfferRole=offer.role==='Молодёжь'&&p.age>=21?'Ротация':(offer.role||'Ротация');
    const body=`<div class="contract-player-head"><div class="player-modal-avatar">${p.avatar?`<img src="${safe(p.avatar)}" alt="">`:safe(E.initials(p.name))}</div><div class="contract-player-title"><div class="eyebrow">ОФИЦИАЛЬНОЕ ПРЕДЛОЖЕНИЕ</div><h2>${safe(p.name)}</h2><p>${safe(p.clubName||'Без клуба')} → ${safe(offer.toClub)} · ${safe(club?.league||'')}</p></div><span class="rating-pill">${p.rating} OVR</span></div><div class="contract-offer-overview"><div><small>ТРАНСФЕРНАЯ СУММА</small><b>${money(offer.fee||0)}</b></div><div><small>ЗАРПЛАТА / НЕД.</small><b>${euro(offer.wage)}</b></div><div><small>СРОК</small><b>${offer.years||3} лет</b></div></div><div class="contract-subsection-title">ПЕРСОНАЛЬНЫЕ УСЛОВИЯ</div><div class="contract-fields-grid"><div class="form-field"><label>ЖЕЛАЕМАЯ ЗАРПЛАТА / НЕД. (€)</label><input id="offerWageProposal" class="form-control" type="number" min="100" step="50" value="${Math.round(offer.wage||100)}"></div><div class="form-field"><label>СРОК КОНТРАКТА</label><select id="offerYearsProposal" class="form-control">${[1,2,3,4,5].map(y=>`<option value="${y}" ${y===Number(offer.years||3)?'selected':''}>${y} ${y===1?'год':y<5?'года':'лет'}</option>`).join('')}</select></div><div class="form-field"><label>РОЛЬ В КОМАНДЕ</label><select id="offerRoleProposal" class="form-control">${offerRoles.map(r=>`<option ${r===defaultOfferRole?'selected':''}>${r}</option>`).join('')}</select></div><div class="form-field"><label>БОНУС ПРИ ПОДПИСАНИИ (€)</label><input id="offerSigningBonus" class="form-control" type="number" min="0" step="500" value="${t.signingBonus}"></div><div class="form-field"><label>ЗА ВЫХОД НА МАТЧ (€)</label><input id="offerAppearanceBonus" class="form-control" type="number" min="0" step="50" value="${t.appearanceBonus}"></div><div class="form-field"><label>ЗА ГОЛ (€)</label><input id="offerGoalBonus" class="form-control" type="number" min="0" step="50" value="${t.goalBonus}"></div><div class="form-field"><label>ЗА АССИСТ (€)</label><input id="offerAssistBonus" class="form-control" type="number" min="0" step="50" value="${t.assistBonus}"></div><div class="form-field"><label>ЗА СУХОЙ МАТЧ (€)</label><input id="offerCleanSheetBonus" class="form-control" type="number" min="0" step="50" value="${t.cleanSheetBonus}"></div><div class="form-field"><label>ОТСТУПНЫЕ (€)</label><input id="offerReleaseClause" class="form-control" type="number" min="0" step="100000" value="${t.releaseClause}"></div></div><div id="offerNegotiationFeedback" class="contract-feedback" aria-live="polite"></div>${offer.counterTerms?`<div class="contract-counter-box"><b>Встречные условия клуба</b><small>${euro(offer.counterTerms.wage)} в неделю · ${offer.counterTerms.years} лет</small><button id="acceptTransferCounterTermsBtn" class="btn btn-primary">Принять встречные условия</button></div>`:''}`;
    openModal('Переговоры по контракту',body,`<button id="offerNegotiationCancel" class="btn btn-ghost">Назад</button><button id="submitOfferNegotiation" class="btn btn-primary">Отправить встречное предложение</button>`);
    $('#offerNegotiationCancel').onclick=()=>showContractChoices(p.id);
    $('#submitOfferNegotiation').onclick=()=>{
      const result=E.negotiateTransferOffer(world,offer.id,{wage:Number($('#offerWageProposal').value),years:Number($('#offerYearsProposal').value),role:$('#offerRoleProposal')?.value,signingBonus:Number($('#offerSigningBonus').value)||0,appearanceBonus:Number($('#offerAppearanceBonus').value)||0,goalBonus:Number($('#offerGoalBonus').value)||0,assistBonus:Number($('#offerAssistBonus').value)||0,cleanSheetBonus:Number($('#offerCleanSheetBonus').value)||0,releaseClause:Number($('#offerReleaseClause').value)||0});
      const feedback=$('#offerNegotiationFeedback');feedback.textContent=result.message;feedback.classList.toggle('is-counter',result.status==='counter');feedback.classList.toggle('is-rejected',result.status==='rejected');save();
      if(result.status==='accepted'){toast('Условия личного контракта согласованы');showContractChoices(p.id);}else if(result.status==='counter'){showTransferOfferNegotiation(offer.id);}
    };
    if($('#acceptTransferCounterTermsBtn'))$('#acceptTransferCounterTermsBtn').onclick=()=>{if(E.acceptTransferCounterTerms(world,offer.id)){save();toast('Встречные условия приняты');showContractChoices(p.id);}};
  }
  function showPlayerProfile(id){
    const p=byId(id);if(!p)return;
    const sourceClub=p.clubId?clubById(p.clubId):null;const captainId=sourceClub?.captainPlayerId||sourceClub?.captainId||(sourceClub?playersByClubId(p.clubId).filter(x=>!x.isRetired).sort((a,b)=>(b.rating||0)-(a.rating||0))[0]?.id:null);const sourceLabel=p.source?.startsWith('generated')?'GENERATED PLAYER':(p.fifa19Id||p.source==='fifa19-2018')?'FIFA 19 · SEASON 2018/19':(p.transfermarktId||p.source?.startsWith('transfermarkt'))?'TRANSFERMARKT PLAYER':p.source==='curated-2018'?'2018/19 HISTORICAL RECORD':'CUSTOM FOOTBALLER';
    const valueSource=p.isRetired?'':p.historicalMarketValue?`Архив Transfermarkt: ${money(p.historicalMarketValue.value)} · ${safe(p.historicalMarketValue.date||'дата не указана')}`:p.marketValueSource?`${safe(p.marketValueSource)} · ${safe(p.marketValueDate||'дата не указана')}`:'Расчётная игровая оценка';
    const h=p.historicalStats;
    const sumStat=(base,current,key)=>Number(base?.[key]||0)+Number(current?.[key]||0);
    const career={};['apps','goals','assists','minutes','cleanSheets'].forEach(k=>career[k]=sumStat(p.careerStats,p.stats,k));
    const careerSenior={};['apps','goals','assists','minutes'].forEach(k=>careerSenior[k]=sumStat(p.careerSeniorStats,p.seniorStats,k));
    const careerYouth={};['apps','goals','assists','minutes'].forEach(k=>careerYouth[k]=sumStat(p.careerYouthStats,p.youthStats,k));
    const seasonHistoryBlock=(p.pastSeasons||[]).slice().reverse().slice(0,10);
    const seasonHistoryHtml=seasonHistoryBlock.length?`<div class="detail-box season-history-box"><h4>Статистика по сезонам</h4><div class="season-history-table-wrap"><table class="season-history-table"><thead><tr><th>Сезон</th><th>Взрослая · М/Г/А</th><th>Молодёжка · М/Г/А</th></tr></thead><tbody>${seasonHistoryBlock.map(x=>`<tr><td>${safe(x.season||'—')}</td><td>${Number(x.seniorStats?.apps||0)} / ${Number(x.seniorStats?.goals||0)} / ${Number(x.seniorStats?.assists||0)}</td><td>${Number(x.youthStats?.apps||0)} / ${Number(x.youthStats?.goals||0)} / ${Number(x.youthStats?.assists||0)}</td></tr>`).join('')}</tbody></table></div></div>`:'<div class="detail-box season-history-box"><h4>Статистика по сезонам</h4><p class="muted-description">Сезонная история начнёт заполняться после первого завершённого сезона.</p></div>';
    const seasonSquadBlock=`<div class="detail-box season-squad-stats senior-stats-box"><h4>Взрослая команда · за сезон</h4><div class="detail-row"><span>Матчи</span><b>${Number(p.seniorStats?.apps||0)}</b></div><div class="detail-row"><span>Голы / ассисты</span><b>${p.seniorStats?.goals||0} / ${p.seniorStats?.assists||0}</b></div><div class="detail-row"><span>Игровое время</span><b>${Number(p.seniorStats?.minutes||0).toLocaleString('ru-RU')} мин.</b></div></div><div class="detail-box season-squad-stats youth-stats-box"><h4>Молодёжная команда · за сезон</h4><div class="detail-row"><span>Матчи</span><b>${Number(p.youthStats?.apps||0)}</b></div><div class="detail-row"><span>Голы / ассисты</span><b>${p.youthStats?.goals||0} / ${p.youthStats?.assists||0}</b></div><div class="detail-row"><span>Игровое время</span><b>${Number(p.youthStats?.minutes||0).toLocaleString('ru-RU')} мин.</b></div></div>`;
    const careerStatsBlock=`<div class="detail-box career-stats-box senior-stats-box"><h4>Взрослая карьера · всего</h4><div class="detail-row"><span>Матчи</span><b>${careerSenior.apps}</b></div><div class="detail-row"><span>Голы / ассисты</span><b>${careerSenior.goals} / ${careerSenior.assists}</b></div><div class="detail-row"><span>Игровое время</span><b>${Number(careerSenior.minutes||0).toLocaleString('ru-RU')} мин.</b></div></div><div class="detail-box career-stats-box youth-stats-box"><h4>Молодёжная карьера · всего</h4><div class="detail-row"><span>Матчи</span><b>${careerYouth.apps}</b></div><div class="detail-row"><span>Голы / ассисты</span><b>${careerYouth.goals} / ${careerYouth.assists}</b></div><div class="detail-row"><span>Игровое время</span><b>${Number(careerYouth.minutes||0).toLocaleString('ru-RU')} мин.</b></div></div>`;
    const historicalBlock=h?`<div class="detail-box historical-data-box"><h4>Историческая статистика · ${safe(h.season||'2018/19')}</h4><div class="detail-row"><span>Матчи</span><b>${Number(h.apps||0)}</b></div><div class="detail-row"><span>Голы / ассисты</span><b>${Number(h.goals||0)} / ${Number(h.assists||0)}</b></div><div class="detail-row"><span>Минуты</span><b>${Number(h.minutes||0).toLocaleString('ru-RU')}</b></div><div class="detail-row"><span>Жёлтые / красные</span><b>${Number(h.yellow||0)} / ${Number(h.red||0)}</b></div><div class="detail-row"><span>Источник</span><b>${safe(h.source||'Исторический импорт')}</b></div><small>Эти показатели не входят в статистику текущей симуляции.</small></div>`:'';
    const rawTransfers=[...(p.historicalTransfers||[]).map(t=>({...t,_source:'Transfermarkt'})),...(p.transferHistory||[]).map(t=>({...t,_source:'Симуляция'})),...(p.loanHistory||[]).map(t=>({date:t.season,from:t.from,to:t.to,fee:t.fee,_source:'Аренда'}))];const transferSeen=new Set();const transfers=rawTransfers.filter(t=>{const key=[t.date||t.season||'',t.from||'',t.to||'',t.feeEur??t.fee??''].join('|');if(transferSeen.has(key))return false;transferSeen.add(key);return true;}).sort((a,b)=>String(b.date).localeCompare(String(a.date)));
    const transferBlock=transfers.length?`<div class="detail-box historical-data-box"><h4>История трансферов</h4>${transfers.map(t=>`<div class="detail-row transfer-history-row"><span>${safe(t.date)} · ${safe(t.from)} → ${safe(t.to)}</span><b>${t.feeEur===0?'Свободный переход':t.feeEur?money(t.feeEur/1000000):t.fee!=null?money(t.fee):'Сумма неизвестна'}</b></div>`).join('')}</div>`:'';
    const injuryHistoryBlock=`<div class="detail-box injury-history-box"><h4>История травм · ${(p.injuryHistory||[]).length}</h4>${(p.injuryHistory||[]).length?(p.injuryHistory||[]).slice(0,15).map(x=>`<div class="detail-row"><span>${safe(x.season||'—')} · неделя ${Number(x.week||0)}</span><b>${safe(x.description||'Повреждение')} · ${Number(x.weeks||0)} нед.</b></div>`).join(''):'<small>История травм пока пуста.</small>'}</div>`;
    const contractHistory=(p.contractHistory||[]).map(x=>{const t=contractTerms(x.contractTerms||{});return `${x.season||'—'} · ${x.club||'—'} · ${x.kind==='transfer'?'Переход':'Новый контракт'} · ${x.years||'—'} лет · €${Number(x.wage||0).toLocaleString('ru-RU')}/нед. · ${x.role||'—'} · бонусы ${[t.signingBonus,t.appearanceBonus,t.goalBonus,t.assistBonus,t.cleanSheetBonus].some(Boolean)?'есть':'нет'} · отступные ${t.releaseClause?euro(t.releaseClause):'нет'}`;});
    const contractHistoryBlock=`<div class="detail-box contract-history-box"><h4>История контрактов · ${contractHistory.length}</h4>${contractHistory.length?contractHistory.map(x=>`<div class="detail-row"><span>${safe(x)}</span></div>`).join(''):'<p class="muted-description">История начнёт заполняться после подписания нового контракта или трансфера.</p>'}</div>`;
    const personalTrophies=[...(p.trophies||[]),...world.awards.filter(a=>a.playerId===p.id||a.playerIds?.includes(p.id)).map(a=>({name:a.type,season:a.season,category:a.category,detail:a.detail||a.competitionName||''}))];const uniqueTrophies=[...new Map(personalTrophies.map(t=>[`${t.season}|${t.name}|${t.category||''}`,t])).values()].sort((a,b)=>String(b.season).localeCompare(String(a.season)));const playerTrophyBlock=`<div class="detail-box player-trophies-box"><h4>Трофеи и личные награды · ${uniqueTrophies.length}</h4>${uniqueTrophies.length?uniqueTrophies.map(t=>`<div class="detail-row"><span><b class="player-trophy-icon">🏆</b> ${safe(t.name)} <small>${safe(t.detail||'')}</small></span><b>${safe(t.season||'—')}</b></div>`).join(''):'<p class="muted-description">У игрока пока нет записанных личных наград и клубных трофеев.</p>'}</div>`;
    const body=`<div class="player-modal-top"><div class="player-modal-avatar">${p.avatar?`<img src="${p.avatar}" alt="">`:safe(E.initials(p.name))}</div><div><div class="eyebrow">${sourceLabel}</div><h2>${safe(p.name)}</h2><p class="club-name-with-badge">${p.clubId?`<i class="mini-club-badge">${clubBadge(sourceClub?.name||p.clubName)}</i>`:'' }${safe(p.isRetired?'Завершил карьеру':p.clubName)} · ${safe(p.nationality)} · ${p.age} лет</p>${p.clubId?`<div class="profile-entity-links"><button type="button" class="btn btn-ghost btn-small" data-club="${safe(p.clubId)}">Профиль клуба ↗</button>${sourceClub?.leagueId?`<button type="button" class="btn btn-ghost btn-small" data-open-league="${safe(sourceClub.leagueId)}">Таблица лиги ↗</button>`:''}</div>`:''}${p.transfermarktId?`<small>Transfermarkt ID: ${safe(p.transfermarktId)}</small>`:''}</div><span class="rating-pill">${p.rating} OVR</span></div><div class="player-stat-grid"><div class="player-stat"><b>${Number(p.isRetired?p.retiredSeasonStats?.avgRating||0:p.stats.avgRating||0).toFixed(2)}</b><small>СРЕДНЯЯ ОЦЕНКА · ЗА СЕЗОН</small></div><div class="player-stat"><b>${p.age<21?'U21':'Senior'}</b><small>ВОЗРАСТНАЯ ГРУППА</small></div>${p.isRetired?'':`<div class="player-stat"><b>${money(p.value)}</b><small>РЫНОЧНАЯ СТОИМОСТЬ</small></div>`}</div>${seasonSquadBlock}${careerStatsBlock}${seasonHistoryHtml}${p.isRetired?'':`<div class="detail-box value-source-box"><div class="detail-row"><span>Происхождение стоимости</span><b>${valueSource}</b></div></div>`}<div class="detail-columns"><div class="detail-box"><h4>Параметры</h4><div class="detail-row"><span>Роль в заявке</span><b>${safe(p.squadRole||'Резерв')}</b></div><div class="detail-row"><span>Капитан команды</span><b>${p.clubId&&captainId===p.id?'Да · Капитан':'Нет'}</b></div><div class="detail-row"><span>Позиция</span><b>${safe(p.position)}</b></div><div class="detail-row"><span>Доп. позиции</span><b>${safe(p.secondary.join(', ')||'—')}</b></div><div class="detail-row"><span>Стиль</span><b>${safe(p.style)}</b></div><div class="detail-row"><span>Рабочая нога</span><b>${safe(p.foot)}</b></div><div class="detail-row"><span>Рост / вес</span><b>${p.height} см / ${p.weight} кг</b></div><div class="detail-row"><span>Зарплата</span><b>€${p.wage.toLocaleString('ru-RU')} / нед.</b></div></div><div class="detail-box"><h4>Состояние и особенности</h4><div class="detail-row"><span>Форма</span><b>${p.form}/100</b></div><div class="detail-row"><span>Мораль</span><b>${p.morale}/100</b></div><div class="detail-row"><span>Усталость</span><b>${p.fatigue}/100</b></div><div class="detail-row"><span>Повреждение</span><b>${safe(p.injury||'Нет')}${p.injury?` · ${p.injuryWeeksRemaining||'—'} нед.`:''}</b></div><div class="detail-row"><span>Трансферный статус</span><b>${p.loan?`В аренде · ${safe(p.loan.parentClubName)} → ${safe(p.loan.loanClubName)} · возврат ${Number(p.loan.returnSeasonYear)||'конец сезона'}`:p.blockTransfers?'Переходы запрещены':'Открыт к предложениям'}</b></div><div class="detail-row"><span>Динамика рейтинга</span><b>${safe(p.developmentTrend||'Стабильность')}</b></div><div class="detail-row"><span>Сильные стороны</span><b>${safe(p.strengths.join(', ')||'Не заданы')}</b></div><div class="detail-row"><span>Слабые стороны</span><b>${safe(p.weaknesses.join(', ')||'Не заданы')}</b></div></div></div>${historicalBlock}${transferBlock}${injuryHistoryBlock}${contractHistoryBlock}${playerTrophyBlock}<div class="detail-box profile-copy-box"><h4>Быстрое копирование</h4><div class="profile-copy-actions"><button class="btn btn-ghost" id="profileCopyStatsBtn">Статистика</button><button class="btn btn-ghost" id="profileCopyCareerBtn">Карьера и трансферы</button><button class="btn btn-ghost" id="profileCopyTrophiesBtn">Трофеи</button><button class="btn btn-ghost" id="profileCopyContractsBtn">Контракты</button><button class="btn btn-ghost" id="profileCopyJsonBtn">JSON-профиль</button></div></div>`;
    openModal('Профиль футболиста',body,`<button class="btn btn-danger" id="profileDeleteBtn">Удалить игрока</button><button class="btn btn-ghost" id="profileWatchBtn">${p.watching?'Убрать из наблюдения':'Следить за игроком'} ☆</button><button class="btn btn-ghost" id="profileBlockTransfersBtn">${p.blockTransfers?'Разрешить переходы':'Запретить переходы'}</button>${p.isRetired?'<button class="btn btn-ghost" id="profileResumeCareerBtn">Возобновить карьеру</button>':''}<button class="btn btn-ghost" id="profileContractsBtn">Контракты ↗</button><button class="btn btn-ghost" id="profileEditBtn">Изменить</button><button class="btn btn-ghost" id="profileCopyBtn">Копировать для Discord</button><button class="btn btn-primary" id="profileCloseBtn">Закрыть</button>`);$('#profileCloseBtn').onclick=closeModal;$('#profileDeleteBtn').onclick=()=>deletePlayer(p.id);if(p.isRetired)$('#profileResumeCareerBtn').onclick=()=>{if(E.resumeCareer(world,p.id)){save();closeModal();showPlayerProfile(p.id);toast('Карьера возобновлена');}};$('#profileWatchBtn').onclick=()=>{p.watching=!p.watching;save();closeModal();renderPage(currentPage);toast(p.watching?'Добавлен в наблюдение':'Удалён из наблюдения');};$('#profileBlockTransfersBtn').onclick=()=>{p.blockTransfers=!p.blockTransfers;save();closeModal();showPlayerProfile(p.id);toast(p.blockTransfers?'Футболист запретил переходы':'Футболист снова открыт к предложениям');};$('#profileEditBtn').onclick=()=>editPlayer(p.id);$('#profileContractsBtn').onclick=()=>showContractChoices(p.id);$('#profileCopyBtn').onclick=()=>copyText(playerDiscordText(p));$('#profileCopyStatsBtn').onclick=()=>copyText([`**📊 ${p.name} · статистика сезона**`,`\n**Первая команда**`,`• Матчи: ${p.seniorStats?.apps||0} · голы: ${p.seniorStats?.goals||0} · ассисты: ${p.seniorStats?.assists||0} · минуты: ${p.seniorStats?.minutes||0}`,`\n**Молодёжная команда**`,`• Матчи: ${p.youthStats?.apps||0} · голы: ${p.youthStats?.goals||0} · ассисты: ${p.youthStats?.assists||0} · минуты: ${p.youthStats?.minutes||0}`,`\nСредняя оценка: ${Number(p.stats.avgRating||0).toFixed(2)} · **Рейтинг: ${p.rating} OVR**`].join('\n'));$('#profileCopyCareerBtn').onclick=()=>copyText([`Карьера: ${p.name}`,...[...(p.historicalTransfers||[]),...(p.transferHistory||[])].map(t=>`${t.date||t.season||''}: ${t.from||'—'} → ${t.to||'—'} · ${t.feeEur===0?'свободный переход':t.feeEur?money(t.feeEur/1000000):t.fee!=null?money(t.fee):'сумма неизвестна'}`),'Контракты:',...contractHistory].join('\n'));$('#profileCopyTrophiesBtn').onclick=()=>copyText(uniqueTrophies.map(t=>`${t.season||'—'} · ${t.name} · ${t.detail||''}`).join('\n')||'У игрока пока нет трофеев');$('#profileCopyContractsBtn').onclick=()=>copyText(contractHistory.join('\n')||'История контрактов пока пуста');$('#profileCopyJsonBtn').onclick=()=>copyText(JSON.stringify(p,null,2));
  }
  function showClubProfile(id){
    const c=clubById(id);if(!c)return;
    E.ensureSquad(world,id);
    const squad=playersByClubId(id).filter(p=>!p.isRetired).sort((a,b)=>b.rating-a.rating);
    const roleOrder=['Основа','Ротация','Резерв','Молодёжь'];
    const roleLabels={'Основа':'Основной состав','Ротация':'Ротация','Резерв':'Резерв','Молодёжь':'Молодёжный резерв'};
    const rosterHtml=roleOrder.map(role=>{
      const list=squad.filter(p=>(p.squadRole||'Резерв')===role).sort((a,b)=>b.rating-a.rating);
      if(!list.length)return '';
      return `<section class="squad-role-section"><div class="squad-role-heading"><b>${roleLabels[role]}</b><span>${list.length} игроков</span></div>${list.map(p=>`<button type="button" class="detail-row squad-player-row" data-profile="${safe(p.id)}"><span><strong>${safe(p.name)}</strong><small>${safe(p.position)} · ${p.age} лет · ${safe(p.nationality||'')}</small></span><b>${p.rating} OVR</b></button>`).join('')}</section>`;
    }).join('');
    const byRole=Object.fromEntries(roleOrder.map(role=>[role,squad.filter(p=>(p.squadRole||'Резерв')===role).length]));
    const seasonKey=String(world.season||'');
    const league=leagueById(c.leagueId);
    const leagueSeason=world.rounds?.[c.leagueId]||null;
    const leaguePlayed=Number(leagueSeason?.played)||0,leagueTotal=Number(leagueSeason?.total)||0;
    const leagueStatus=leagueTotal&&leaguePlayed>=leagueTotal?'Завершена':leaguePlayed?'Сезон идёт':'Ожидает старта';
    const competitionRows=[];
    if(league||c.league){
      competitionRows.push({id:c.leagueId,name:league?.name||c.league,kind:'league',status:leagueStatus,stage:leagueSeason?`${leaguePlayed} из ${leagueTotal||'—'} матчей`:'Национальный чемпионат',matches:leaguePlayed});
    }
    const resultsByTournament=new Map();
    for(const match of world.results||[]){if(String(match.season||seasonKey)!==seasonKey||!match.tournamentId)continue;const key=String(match.tournamentId);let list=resultsByTournament.get(key);if(!list){list=[];resultsByTournament.set(key,list);}list.push(match);}
    const transitionsByFrom=new Map((world.internationalQualificationLedger?.transitions||[]).filter(x=>String(x.clubId)===String(id)).map(x=>[String(x.from),x]));
    const clubIdString=String(id),clubName=c.name,compSeen=new Set();
    (world.competitions||[]).filter(x=>String(x.season||seasonKey)===seasonKey).forEach(comp=>{
      const memberIds=[...(comp.teamIds||[]),...(comp.participantIds||[]),...(comp.directTeamIds||[]),...(comp.qualifiedTeamIds||[])].map(String);
      const logged=(comp.matchLog||[]).some(m=>String(m.homeId||'')===String(id)||String(m.awayId||'')===String(id)||m.home===c.name||m.away===c.name);
      const results=resultsByTournament.get(String(comp.id))||[];
      const hasResult=results.some(m=>String(m.homeId||'')===clubIdString||String(m.awayId||'')===clubIdString||m.home===clubName||m.away===clubName);
      if(!memberIds.includes(String(id))&&!logged&&!hasResult)return;
      if(compSeen.has(comp.id))return;compSeen.add(comp.id);
      const clubMatches=[...results,...(comp.matchLog||[])].filter(m=>String(m.homeId||'')===String(id)||String(m.awayId||'')===String(id)||m.home===c.name||m.away===c.name);
      const playedCount=new Set(clubMatches.map((m,i)=>m.id||`${m.date||m.week||''}|${m.home||''}|${m.away||''}|${m.homeGoals??''}|${m.awayGoals??''}|${m.stage||''}|${m.leg||''}`)).size;
      const statusMap={upcoming:'Предстоит',waiting:'Ожидает старта','waiting-qualification':'Ждёт квалификацию',active:'Идёт',running:'Идёт',completed:'Завершён'};
      const transition=transitionsByFrom.get(String(comp.name));
      const eliminated=(comp.eliminatedTeamIds||[]).map(String).includes(String(id));
      const status=transition&&eliminated?'Перешёл в следующий турнир':statusMap[comp.status]||((comp.matchLog||[]).length?'Идёт':'Предстоит');
      const kind=comp.qualificationOnly?'qualification':comp.kind==='continental'?'international':'cup';
      const stage=transition&&eliminated?`Вылет из квалификации · ${transition.to}`:comp.qualificationOnly?'Квалификация':comp.status==='waiting-qualification'?'Ожидание основного этапа':comp.drawStage|| (Number(comp.roundNumber)>0?`Раунд ${Number(comp.roundNumber)}`:'Основной этап');
      competitionRows.push({id:comp.id,name:comp.name,kind,status,stage,matches:playedCount,week:comp.nextWeek,region:comp.region});
    });
    const kindNames={league:'Лига',cup:'Кубок',qualification:'Квалификация',international:'Международный турнир'};
    const kindIcons={league:'▤',cup:'♜',qualification:'◉',international:'🏆'};
    const tournamentBlock=`<div class="detail-box club-competitions-box"><div class="club-competitions-head"><div><h4>Турниры сезона</h4><small>${safe(seasonKey)}</small></div><strong>${competitionRows.length}</strong></div>${competitionRows.length?`<div class="club-competition-list">${competitionRows.map(item=>`<div class="club-competition-row"><span class="club-competition-icon">${kindIcons[item.kind]||'⚽'}</span><div class="club-competition-main"><b>${safe(item.name)}</b><small>${kindNames[item.kind]||'Турнир'}${item.region?` · ${safe(item.region)}`:''} · ${safe(item.stage)}</small></div><div class="club-competition-meta"><strong class="club-competition-status ${item.status==='Завершён'?'is-complete':''}">${safe(item.status)}</strong><small>${item.matches?`${item.matches} матчей`:item.week?`Неделя ${item.week}`:'Участник'}</small></div></div>`).join('')}</div>`:'<p class="muted-description">В этом сезоне клуб пока не заявлен в дополнительные турниры.</p>'}</div>`;
    const body=`<div class="club-detail-grid"><div class="club-detail-hero"><div class="club-badge">${clubBadge(c.name)}</div><h2>${safe(c.name)}</h2><p>${safe(c.league)} · ${safe(c.country)}</p>${league?`<div class="profile-entity-links"><button type="button" class="btn btn-ghost btn-small" data-global-kind="league" data-global-id="${safe(c.leagueId)}">Информация о лиге ↗</button><button type="button" class="btn btn-ghost btn-small" data-open-league="${safe(c.leagueId)}">Таблица лиги ↗</button></div>`:''}<div class="club-detail-meta"><div><small>СИЛА КОМАНДЫ</small><b>${c.power} / 100</b></div><div><small>СТАТУС КЛУБА</small><b>${safe(c.status||'Не определён')}</b></div><div><small>РЕПУТАЦИЯ</small><b>${Math.round(c.reputation||c.power||55)} / 100</b></div><div><small>ТРАНСФЕРНЫЙ БЮДЖЕТ</small><b>${money(c.budget??E.estimateClubBudget(c))}</b></div><div><small>ТРЕНЕР</small><b>${safe(c.coach)}</b></div><div><small>ТАКТИЧЕСКАЯ СХЕМА</small><b>${safe(c.formation)}</b></div><div><small>СТИЛЬ</small><b>${safe(c.style)}</b></div><div><small>СТАДИОН</small><b>${safe(c.stadium)}</b></div><div><small>ВМЕСТИМОСТЬ</small><b>${Number(c.capacity).toLocaleString('ru-RU')}</b></div></div></div>${tournamentBlock}<div class="detail-box club-roster-box"><div class="club-roster-summary"><h4>Заявка клуба · ${squad.length} футболистов</h4><p>${byRole['Основа']} основа · ${byRole['Ротация']} ротация · ${byRole['Резерв']} резерв · ${byRole['Молодёжь']} молодёжь</p></div>${rosterHtml||'<div class="empty-state">Состав появится при загрузке команды.</div>'}</div></div>`;
    openModal('Информация о клубе',body,`<button class="btn btn-ghost" id="clubFollowBtn">${c.watching?'Убрать из наблюдения':'Следить за клубом'} ☆</button><button class="btn btn-ghost" id="clubCopyBtn">Копировать для Discord</button><button class="btn btn-primary" id="clubCloseBtn">Закрыть</button>`);$('#clubCloseBtn').onclick=closeModal;$('#clubFollowBtn').onclick=()=>{c.watching=!c.watching;save();closeModal();renderClubs();toast(c.watching?'Клуб добавлен в наблюдение':'Клуб убран из наблюдения');};$('#clubCopyBtn').onclick=()=>copyText(clubDiscordText(c));
  }
  // Match simulation
  $('#runSimulationBtn').onclick=async()=>{
    const leagueId=$('#simLeague').value,depth=$('#simDepth').value,isWorld=leagueId==='world',useStopPoint=!!$('#simStopPointEnabled')?.checked,stopPoint=Number($('#simStopPoint')?.value)||0,opts={weather:$('#weatherToggle').checked,fatigue:$('#fatigueToggle').checked,tactics:$('#tacticsToggle').checked,chaos:$('#simChaos').value,media:$('#mediaToggle').checked,...(useStopPoint&&stopPoint?(isWorld?{stopAtWeek:stopPoint}:{stopAfterRound:stopPoint}):{})};
    const localSeason=isWorld?null:E.ensureLeague(world,leagueId);
    const needsFinalize=isWorld&&E.worldSeasonComplete(world)&&!world.globalWorldSeasonComplete;
    const needsLeagueFinalize=!isWorld&&localSeason.played>=localSeason.total&&!localSeason._awarded;
    if((isWorld&&E.worldSeasonComplete(world)&&!needsFinalize)||(!isWorld&&localSeason.played>=localSeason.total&&!needsLeagueFinalize)){toast('Сезон уже завершён. Перейди к следующему сезону.');return;}
    const progress=$('#simulationProgress');progress.classList.remove('hidden');$('#runSimulationBtn').disabled=true;$('#progressLog').innerHTML='';
    const log=()=>{};
    $('#progressTitle').textContent=isWorld?'Мировая симуляция':'Симуляция лиги';$('#progressStatus').textContent='Подготовка';$('#progressBar').style.width='3%';$('#progressPercent').textContent='3%';
    await new Promise(r=>setTimeout(r,350));
    const start=Date.now();let processed=0;
    try{
    if(isWorld){
      world.clubs.forEach(c=>E.ensureSquad(world,c.id));log(`${world.clubs.length.toLocaleString('ru-RU')} клубов · ${D.leagues.length} лиг · составы синхронизированы`);
      log('Мировые чемпионаты запущены параллельно');
      let lastWindowState=`${world.transferWindow?.phase||'summer'}:${world.transferWindow?.status||'closed'}`;
      let worldSimResult={};
      if(needsFinalize){log('Все матчи лиг и международных турниров уже завершены. Продолжаем оформление итогов сезона.');}
      else worldSimResult=await E.simulateWorldToEnd(world,depth,opts,({completed,total,matches,leagueRounds})=>{
        const windowState=`${world.transferWindow?.phase||'summer'}:${world.transferWindow?.status||'closed'}`;
        if(windowState!==lastWindowState)lastWindowState=windowState;
        processed+=matches.length;const percent=Math.round(completed/Math.max(1,total)*90)+5;$('#progressBar').style.width=`${percent}%`;$('#progressPercent').textContent=`${percent}%`;
        $('#progressTitle').textContent=`Неделя ${world.calendarWeek} / ${total}`;
        $('#progressStatus').textContent=`${Math.min(100,percent)}%`;
        if(opts.media&&Math.random()<.22&&matches[0]){const m=matches[0];E.addNews(world,'club',`${m.home} — ${m.away}: ${m.homeGoals}:${m.awayGoals}`,`Результат мирового календаря вызвал обсуждение среди болельщиков. Лучшим игроком матча признан ${m.bestPlayer||'один из участников'}.`);}
      });
      if(worldSimResult.cancelled){
        $('#progressTitle').textContent='Симуляция остановлена';$('#progressStatus').textContent='Мир сохранён. Можно продолжить симуляцию с текущей игровой недели.';
        log('Остановка выполнена после завершения текущей игровой недели. Прогресс сохранён.');
        save();$('#runSimulationBtn').disabled=false;renderSimulation();renderDashboard();renderTables();renderTransfers();renderAwards();renderNews();return;
      }
      if(worldSimResult.stoppedBySelection){
        $('#progressTitle').textContent=`Пауза · неделя ${world.calendarWeek}`;$('#progressStatus').textContent='Прогресс сохранён';
        save();$('#runSimulationBtn').disabled=false;renderSimulation();renderDashboard();renderTables();renderTransfers();return;
      }
      if(E.worldSeasonComplete(world)){
        let awarded=0;D.leagues.forEach(l=>{const season=world.rounds[l.id];if(season&&!season._awarded){E.finishSeason(world,l.id);season._awarded=true;awarded++;}});
        if(world.continentalGeneratedForSeason!==world.season){world.continentalGeneratedForSeason=world.season;log('Клубные международные турниры завершены по календарю параллельно с лигами.');}
        if(world.nationalTournamentsGeneratedForSeason!==world.season){const national=E.runNationalTournaments(world);world.nationalTournamentsGeneratedForSeason=world.season;log(`Турниры сборных: ${national.map(x=>`${x.name} — ${x.winner}`).join(' · ')||'по календарю в этом году нет финальных турниров'}`);}
        E.finalizeCoefficientSeason(world);E.generateBeastAwards(world);E.settleClubFinances(world);world.globalWorldSeasonComplete=true;log(`Завершено ${awarded} чемпионатов · кубки и турниры сборных рассчитаны · The Beast определил мировых лауреатов`);
        toast(`Мировой сезон ${world.season} завершён · завершено лиг: ${awarded}`);
      }else toast(`Мировая симуляция завершена · сыграно ${processed.toLocaleString('ru-RU')} матчей`);
      world.lastSimulation={leagueId:'world',depth,at:Date.now(),matches:processed,elapsedMs:Date.now()-start};
    }else{
      const season=E.ensureLeague(world,leagueId),clubs=world.clubs.filter(c=>c.leagueId===leagueId);clubs.forEach(c=>E.ensureSquad(world,c.id));log(`${clubs.length} клубов · составы синхронизированы`);
      const startRound=season.played;
      let localSimResult={};
      if(needsLeagueFinalize)log('Матчи этого чемпионата уже завершены. Продолжаем оформление наград сезона.');
      else localSimResult=await E.simulateToEnd(world,leagueId,depth,opts,({completed,total,matches,round})=>{
        const percent=Math.round(completed/Math.max(1,total)*90)+5;$('#progressBar').style.width=`${percent}%`;$('#progressPercent').textContent=`${percent}%`;
        $('#progressTitle').textContent=`Тур ${round} / ${season.total}`;$('#progressStatus').textContent=`${Math.round(completed/Math.max(1,total)*100)}%`;processed+=matches.length;
        if(opts.media&&Math.random()<.16){const m=matches[0];if(m)E.addNews(world,'club',`${m.home} — ${m.away}: ${m.homeGoals}:${m.awayGoals}`,`Результат тура вызвал обсуждение среди болельщиков. Лучшим игроком матча признан ${m.bestPlayer||'один из участников'}.`);}
      });
      if(localSimResult?.stoppedBySelection){$('#progressTitle').textContent=`Пауза · тур ${season.played}`;$('#progressStatus').textContent='Прогресс сохранён';save();$('#runSimulationBtn').disabled=false;renderSimulation();renderDashboard();renderTables();renderTransfers();return;}
      if(localSimResult?.cancelled){$('#progressTitle').textContent='Симуляция остановлена';$('#progressStatus').textContent='Мир сохранён. Можно продолжить с текущего тура.';log('Остановка выполнена после завершения текущего тура. Прогресс сохранён.');save();$('#runSimulationBtn').disabled=false;renderSimulation();renderDashboard();renderTables();renderTransfers();return;}
      if(season.played>=season.total&&!season._awarded){const awards=E.finishSeason(world,leagueId);season._awarded=true;log('Награды турнира, команда сезона и трансферные предложения сформированы');toast(`Сезон завершён · чемпион: ${awards.table[0]?.name||'—'}`);}
      else if(depth==='round')toast(`Тур ${season.played} завершён`);else toast(`Симуляция завершена · обработано ${season.played-startRound} туров`);
      world.lastSimulation={leagueId,depth,at:Date.now()};
    }
    }catch(error){
      console.error('Simulation failed:',error);
      $('#progressTitle').textContent='Симуляция остановлена';
      $('#progressStatus').textContent='Возникла ошибка. Текущий прогресс мира сохранён.';
      log(`Ошибка: ${error?.message||error}`);
      $('#runSimulationBtn').disabled=false;
      save();renderSimulation();updateNextSeasonButton();
      toast('Симуляция остановлена из-за ошибки. Прогресс сохранён; можно повторить завершение.');
      return;
    }
    $('#progressBar').style.width='100%';$('#progressPercent').textContent='100%';$('#progressTitle').textContent='Симуляция завершена';$('#progressStatus').textContent='Результаты, таблицы и трансферные данные сохранены';
    save();renderSimulation();updateNextSeasonButton();renderDashboard();renderTables();renderTransfers();renderAwards();renderNews();renderClubs();$('#runSimulationBtn').disabled=false;
    const globalDone=isWorld&&!!world.globalWorldSeasonComplete;if(globalDone)$('#nextSeasonBtn').classList.remove('hidden');else setTimeout(()=>progress.classList.add('hidden'),1800);
  };
  function pickProgressStatus(){return E.pick(['Анализ тактических матчапов и ролей футболистов','Оценка физической формы и усталости','Проверка морального состояния команд','Моделирование погодных условий и темпа игры','Расчёт голевых моментов, оценок и ключевых событий','Обновление формы, травм и турнирной таблицы']);}
  $('#nextSeasonBtn').onclick=()=>{
    const id=$('#simLeague').value,done=E.worldSeasonComplete(world);
    if(!done||!world.globalWorldSeasonComplete){toast('Сначала заверши симуляцию и оформление итогов всех мировых турниров.');return;}
    if(!confirm(`Начать следующий мировой сезон после ${world.season}? Будут применены повышения и вылеты, игроки повзрослеют, ветераны смогут завершить карьеру, академии пополнят составы, история и трофеи сохранятся.`))return;
    const moved=E.applyPromotions(world,'world');if(moved.length)toast(`Повышение и вылет применены: ${moved.length} пар лиг`);
    E.ageSeason(world);world.continentalGeneratedForSeason=null;world.nationalTournamentsGeneratedForSeason=null;$('#simulationProgress').classList.add('hidden');world.rounds={};world.globalWorldSeasonComplete=false;
    world.clubs.forEach(c=>Object.assign(c,{played:0,wins:0,draws:0,losses:0,gf:0,ga:0,points:0,fatigue:0,injuries:0}));
    E.addNews(world,'club',`Открыт сезон ${world.season}`,`Футбольный мир начинает новый сезон. Клубы обновляют составы, академии выпускают новых игроков, а трансферный рынок открывает новое окно.`);
    $('#seasonLabel').textContent=world.season;save();renderDashboard();renderSimulation();renderPlayers();renderClubs();renderTransfers();renderTables();renderAwards();renderNews();renderMenuWorldMeta();toast(`Добро пожаловать в сезон ${world.season}`);
  };
  $('#generateOffersBtn').onclick=()=>{const n=E.generateSeasonTransfers(world);save();renderTransfers();toast(`Сгенерировано ${n.length} контрактных предложений`);};
  $('#closeTransferWindowBtn').onclick=()=>{const result=E.closeTransferWindow(world,true);if(!result.closed){toast('Трансферное окно сейчас закрыто');return;}save();renderTransfers();const moves=result.completed.map(t=>`<div class="detail-row transfer-history-row"><button class="text-button" data-window-player="${safe(t.playerId)}">${safe(t.playerName)}</button><span>${safe(t.fromClub)} → ${safe(t.toClub)}</span><b>${money(t.fee)}</b></div>`).join('');openModal('Итоги трансферного окна',`<p>Окно ${world.transferWindow.phase==='summer'?'летнее':'зимнее'} закрыто. Завершено сделок: ${result.completed.length}. Нажми на футболиста, чтобы открыть его профиль и историю переходов.</p><div class="detail-box">${moves||'<div class="empty-state">В этот раз сделки не состоялись.</div>'}</div>`,`<button class="btn btn-primary" id="windowDone">Готово</button>`);$('#windowDone').onclick=closeModal;$$('[data-window-player]').forEach(b=>b.onclick=()=>{closeModal();showPlayerProfile(b.dataset.windowPlayer);});};
  $('#copyWorldDiscordBtn').onclick=()=>{const comps=(world.competitions||[]).filter(c=>c.season===world.season),leaders=E.playerLeaders(world,null,'scorers').slice(0,4),assists=E.playerLeaders(world,null,'assists').slice(0,3),deals=world.transfers.filter(t=>t.status==='completed'&&t.season===world.season).slice(0,6),recent=(world.results||[]).slice(-5).reverse(),trophies=(world.trophies||[]).filter(t=>t.season===world.season).slice(0,6);const matchLines=recent.map(m=>`${m.home} **${m.homeGoals}:${m.awayGoals}** ${m.away}${m.stage?` · ${m.stage}`:''}`);copyText([`**🌍 FutSim Obsidian · ${world.season}**`,`> ${D.leagues.length} лиг · ${world.clubs.length} клубов · ${world.players.length.toLocaleString('ru-RU')} футболистов`,`**Сезон и симуляция**`,`Неделя ${world.calendarWeek||0} · турниры ${comps.length} · завершено ${comps.filter(c=>c.status==='completed').length}`,`Трансферное окно: ${world.transferWindow?.phase==='winter'?'зимнее':'летнее'} · ${world.transferWindow?.status==='open'?'открыто':'закрыто'}`,`**⚽ Бомбардиры**`,...leaders.map((p,i)=>`${i+1}. ${nationFlag(p.nationality)} ${p.name} (${p.clubName}) — ${p.stats.goals} голов · ${p.stats.assists||0} ассистов`),`**🅰 Ассистенты**`,...assists.map((p,i)=>`${i+1}. ${nationFlag(p.nationality)} ${p.name} (${p.clubName}) — ${p.stats.assists} ассистов`),recent.length?`**🗓 Последние результаты**`:null,...matchLines,trophies.length?`**🏆 Трофеи сезона**`:null,...trophies.map(t=>`${t.name} — ${t.winner||world.clubs.find(c=>c.id===t.winnerClubId)?.name||'—'}`),`**🔁 Трансферы**`,...deals.map(t=>`• ${nationFlag(byId(t.playerId)?.nationality)} ${t.playerName}: ${t.fromClub||'Свободный агент'} → ${t.toClub} · ${t.type==='loan'?'аренда':money(t.actualFee??t.fee??0)}`)].filter(Boolean).join('\n'));};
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
    const positionCodes={GK:'ВРТ',CB:'ЦЗ',LCB:'ЦЗ',RCB:'ЦЗ',LB:'ЛЗ',LWB:'ЛЗ',RB:'ПЗ',RWB:'ПЗ',CDM:'ОПЗ',LDM:'ОПЗ',RDM:'ОПЗ',CM:'ЦП',LCM:'ЦП',RCM:'ЦП',LM:'ЛВ',RM:'ПВ',CAM:'АПЗ',LAM:'АПЗ',RAM:'АПЗ',LW:'ЛВ',RW:'ПВ',LF:'ФРВ',RF:'ФРВ',CF:'ФРВ',ST:'НАП',LS:'НАП',RS:'НАП'};
    const tokens=raw.split(/[;,/|]+/).map(x=>x.trim()).filter(Boolean);for(const token of tokens){if(positionCodes[token])return positionCodes[token];}
    if(positionCodes[raw])return positionCodes[raw];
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
  let nationalityAliasSource=null,nationalityAliasIndex=new Map();
  function localizedNationality(value){
    const raw=String(value||'Не указано').trim();if(!raw)return 'Не указано';
    const aliases=D.nationalityAliases||{};if(aliases[raw])return aliases[raw];
    if(!/[A-Za-z]/.test(raw))return raw;
    if(nationalityAliasSource!==aliases){nationalityAliasSource=aliases;nationalityAliasIndex=new Map(Object.entries(aliases).map(([key,label])=>[normName(key),label]));}
    return nationalityAliasIndex.get(normName(raw))||raw;
  }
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
      const tmId=String(firstField(r,['player_id','transfermarkt_id','tm_id'])||'').trim()||null;
      const position=mapPosition(String(firstField(r,['sub_position','subposition','position','pos'])),String(firstField(r,['position_group','positiongroup'])));
      const age=Math.max(14,Math.min(42,getAge(r))),nationality=localizedNationality(firstField(r,['nationality','nation','country_of_citizenship','country','nationalities','nationality_name']));
      const value=parseMarketValueMillions(r),height=getHeight(r),foot=String(firstField(r,['foot','preferred_foot','preferredfoot']));
      const stats=getStatsFromRow(r),hasStats=Object.keys(stats).length>0,weight=getWeight(r);
      const key=normName(name),clubKey=club?.id||normName(rawClub);
      let existing=tmId?world.players.find(p=>String(p.transfermarktId||'')===tmId):null;
      if(!existing)existing=world.players.find(p=>normName(p.name)===key&&((club&&p.clubId===club.id)||(!club&&(!rawClub||normName(p.clubName)===clubKey))));
      const shirt=parseNumeric(firstField(r,['shirt_number','shirtnumber','number','squad_number']));
      const statsSource={...stats,source:source==='matchday-nightly-squads'?'Matchday Nightly':'Transfermarkt-derived'};
      if(existing){
        if(tmId)existing.transfermarktId=tmId;
        if(rawClub){existing.clubName=club?.name||rawClub;if(club){existing.clubId=club.id;existing.leagueId=club.leagueId;existing.leagueName=club.league;}}
        if(nationality!=='Не указано')existing.nationality=nationality;
        if(position)existing.position=position;if(age)existing.age=age;if(height)existing.height=height;if(weight)existing.weight=weight;if(foot)existing.foot=foot;
        if(value){existing.value=value;existing.marketValueDate=String(firstField(r,['market_value_date','valuation_date','date'])||'2018/19');existing.marketValueSource='Transfermarkt';existing.historicalMarketValue={value,date:existing.marketValueDate,source:'Transfermarkt'};}
        if(shirt)existing.shirtNumber=shirt;if(hasStats)existing.historicalStats={...(existing.historicalStats||{}),...statsSource,season:'2018/19'};
        if(source.startsWith('transfermarkt'))existing.source='transfermarkt-squad-2018';else if(source==='matchday-nightly-squads')existing.source=existing.source||source;
        updated++;if(club)clubCounts[club.id]=(clubCounts[club.id]||0)+1;return;
      }
      const estimate=value?Math.max(1,Math.min(98,Math.round(53+Math.log10(value+0.1)*8+(age<21?4:0)))):guessCSVRating(position);
      const marketDate=value?String(firstField(r,['market_value_date','valuation_date','date'])||'2018/19'):null;
      const player=E.createPlayer({name,age,nationality,position,clubId:club?.id||null,clubName:club?.name||rawClub||'Без клуба',leagueId:club?.leagueId||null,leagueName:club?.league||leagueName,transfermarktId:tmId,shirtNumber:shirt||null,height:height||undefined,weight:weight||undefined,foot:foot||undefined,rating:estimate,value:value||undefined,marketValueSource:value?'Transfermarkt':null,marketValueDate:marketDate,historicalMarketValue:value?{value,date:marketDate,source:'Transfermarkt'}:null,historicalStats:hasStats?{...statsSource,season:'2018/19'}:null,source,isYouth:age<21});
      world.players.push(player);added++;if(club)clubCounts[club.id]=(clubCounts[club.id]||0)+1;
    });
    const fullClubs=new Set(Object.entries(clubCounts).filter(([id])=>world.players.filter(p=>p.clubId===id&&!String(p.source||'').startsWith('generated')).length>=14).map(([id])=>id));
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
        player=E.createPlayer({name,transfermarktId:id,age,nationality:nationality||'Не указано',position:mapPosition(rawSubPosition,rawPosition),clubId:null,clubName:'Без клуба',rating:estimatedRating,avatar:playerAsset(name),source:'transfermarkt-player-profile',height:height||undefined,foot:foot||undefined});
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
        player=E.createPlayer({name:entry.name||profile.name,transfermarktId:entry.id,age,nationality:localizedNationality(profile.nationality)||'Не указано',position,clubId:club.id,clubName:club.name,leagueId:club.leagueId,leagueName:club.league,foot:profile.foot||undefined,height:profile.height||undefined,rating,avatar:playerAsset(entry.name||profile.name),source:'transfermarkt-appearance-2018',isYouth:age<21});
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
  function findFifa19WorldClub(rawName){
    const raw=String(rawName||'').trim();if(!raw)return null;const key=normName(raw),alias=clubAliases[key]||raw,aliasKey=normName(alias);
    let matches=world.clubs.filter(c=>normName(c.name)===aliasKey||normName(c.name)===key);if(matches.length===1)return matches[0];if(matches.length>1)return null;
    matches=world.clubs.filter(c=>{const n=normName(c.name);return n&&aliasKey&&(n.includes(aliasKey)||aliasKey.includes(n));});return matches.length===1?matches[0]:null;
  }
  const FIFA19_CSV_URL='https://gist.githubusercontent.com/GabrielSGoncalves/259bd0e067f4a18c88a609fef17b9b6d/raw/6036328f8185e5bd3cb1670fe9f21b35ca2ba065/fifa19_kaggle.csv';
  const FIFA19_TARGET_REAL_PLAYERS=10000;
  const canImportFifa19World=()=>!!world&&String(world.season)==='2018/19'&&Number(world.calendarWeek||0)===0&&!(world.results||[]).length&&!world.globalWorldSeasonComplete;
  function fifa19Foot(raw){const s=String(raw||'').toLowerCase();return s.includes('left')?'Левая':s.includes('right')?'Правая':s.includes('both')?'Амбидекстер':'';}
  function fifa19NameMatches(a,b){
    const x=normName(a),y=normName(b);if(!x||!y)return false;if(x===y)return true;
    const xt=x.split(' '),yt=y.split(' ');if(xt.length<2||yt.length<2)return false;
    const xLast=xt[xt.length-1],yLast=yt[yt.length-1];
    return xLast===yLast&&xt[0][0]===yt[0][0]&&(xt.length===2||yt.length===2);
  }
  function parseFifa19CsvText(raw){
    const lines=String(raw||'').replace(/^\uFEFF/,'').split(/\r?\n/).filter(x=>x.trim());if(lines.length<2)throw new Error('CSV FIFA 19 пустой или повреждён');
    const headers=parseCSVRecord(lines.shift(),',').map(h=>h.toLowerCase().trim().replace(/[^a-z0-9_]/g,''));
    if(!headers.includes('id')||!headers.includes('name')||!headers.includes('overall')||!headers.includes('nationality')||!headers.includes('club'))throw new Error('Файл не похож на базу FIFA 19');
    const rows=[];for(const line of lines){const cells=parseCSVRecord(line,',');const r={};headers.forEach((h,i)=>{if(h)r[h]=cells[i]||'';});rows.push(r);}return rows;
  }
  function importFifa19Rows(rows,target=FIFA19_TARGET_REAL_PLAYERS){
    if(!world)return {added:0,updated:0,skipped:rows?.length||0,real:0,error:'Мир не загружен'};
    const existingIds=new Set(world.players.map(p=>String(p.fifa19Id||'')).filter(Boolean));
    const existingByName=new Map();
    world.players.forEach(p=>{if(!p||p.isRetired||String(p.source||'').startsWith('generated'))return;const src=String(p.source||'').toLowerCase();const isVerified=src==='curated-2018'||src==='fifa19-2018'||src.includes('transfermarkt')||!!p.transfermarktId||!!p.fifa19Id;if(!isVerified)return;const k=normName(p.name);if(!k)return;if(!existingByName.has(k))existingByName.set(k,[]);existingByName.get(k).push(p);});
    const usedRowIds=new Set(),groups=new Map();let skipped=0;
    for(const r of (rows||[])){
      const id=String(firstField(r,['id','sofifa_id','player_id'])).trim(),name=String(firstField(r,['name','long_name'])).trim();
      const age=parseNumeric(firstField(r,['age'])),overall=parseNumeric(firstField(r,['overall','rating']));
      const nation=String(firstField(r,['nationality','country'])).trim(),clubName=String(firstField(r,['club','club_name'])).trim(),pos=String(firstField(r,['position','pos'])).trim();
      if(!id||!name||!nation||!clubName||!pos||age===null||age<14||age>42||overall===null||overall<35||overall>94||usedRowIds.has(id)){skipped++;continue;}
      usedRowIds.add(id);const key=normName(clubName);if(!groups.has(key))groups.set(key,{name:clubName,rows:[]});groups.get(key).rows.push(r);
    }
    // Distribute the historical player pool across clubs before reaching the target;
    // this avoids filling the database with only the highest-rated clubs from the CSV order.
    const groupList=[...groups.values()].sort((a,b)=>a.name.localeCompare(b.name,'en'));
    groupList.forEach(g=>g.rows.sort((a,b)=>(parseNumeric(firstField(b,['overall']))||0)-(parseNumeric(firstField(a,['overall']))||0)));
    const ordered=[];let depth=0,remaining=true;while(remaining){remaining=false;for(const g of groupList){if(g.rows[depth]){ordered.push(g.rows[depth]);remaining=true;}}depth++;}
    let added=0,updated=0,skippedExisting=0;const importedByClub=new Map();
    let current=countRealPlayers(),needed=Math.max(0,target-current);
    for(const r of ordered){if(current>=target)break;
      const id=String(firstField(r,['id','sofifa_id','player_id'])).trim();if(!id||existingIds.has(id)){skippedExisting++;continue;}
      const name=String(firstField(r,['name','long_name'])).trim(),rawClub=String(firstField(r,['club','club_name'])).trim();
      const club=findFifa19WorldClub(rawClub),nationality=localizedNationality(firstField(r,['nationality','country']));
      const position=mapPosition(firstField(r,['position','pos']));const age=parseNumeric(firstField(r,['age']))||22;
      const rating=Math.max(35,Math.min(94,Math.round(parseNumeric(firstField(r,['overall','rating']))||60)));
      const h=getHeight(r),w=getWeight(r),foot=fifa19Foot(firstField(r,['preferred_foot','foot'])),value=parseMarketValueMillions(r),shirt=parseNumeric(firstField(r,['jersey_number','number']));
      const candidates=existingByName.get(normName(name))||[];
      let existing=candidates.find(p=>club&&p.clubId===club.id);
      if(!existing&&candidates.length===1)existing=candidates[0];
      if(!existing){
        // FIFA abbreviates some names (e.g. initials + surname); only merge those when the club also matches.
        existing=club?world.players.find(p=>{const src=String(p.source||'').toLowerCase();const verified=src==='curated-2018'||src==='fifa19-2018'||src.includes('transfermarkt')||!!p.transfermarktId||!!p.fifa19Id;return verified&&!p.isRetired&&p.clubId===club.id&&fifa19NameMatches(p.name,name);}):null;
      }
      if(existing){
        const countedBefore=!!(existing.fifa19Id||existing.transfermarktId||existing.source==='curated-2018'||String(existing.source||'').toLowerCase().includes('transfermarkt')||String(existing.historicalStats?.source||'').toLowerCase().includes('transfermarkt'));
        existing.fifa19Id=id;existing.fifa19Version='FIFA 19';
        if(!existing.source||existing.source==='curated-2018')existing.source='fifa19-2018';
        existing.age=age;existing.nationality=nationality||existing.nationality;existing.position=position||existing.position;
        existing.rating=rating;existing.baseRating=rating;if(h)existing.height=h;if(w)existing.weight=w;if(foot)existing.foot=foot;
        if(club){existing.clubId=club.id;existing.clubName=club.name;existing.leagueId=club.leagueId;existing.leagueName=club.league;}
        else if(rawClub&&!existing.clubId)existing.clubName=rawClub;
        if(value){existing.value=value;existing.marketValueSource='FIFA 19 historical snapshot';existing.marketValueDate='2018/19';}
        if(shirt)existing.shirtNumber=shirt;updated++;if(!countedBefore)current++;
      }else{
        const player=E.createPlayer({name,age,nationality,position,clubId:club?.id||null,clubName:club?.name||rawClub||'Без клуба',leagueId:club?.leagueId||null,leagueName:club?.league||'',rating,height:h||undefined,weight:w||undefined,foot:foot||undefined,value:value||undefined,shirtNumber:shirt||null,source:'fifa19-2018',isYouth:age<21});
        player.fifa19Id=id;player.fifa19Version='FIFA 19';player.historicalSnapshot='2018/19';world.players.push(player);added++;
        if(club)importedByClub.set(club.id,(importedByClub.get(club.id)||0)+1);
        const k=normName(name);if(!existingByName.has(k))existingByName.set(k,[]);existingByName.get(k).push(player);
      }
      existingIds.add(id);if(!existing)current++;
    }
    // Replace generated placeholders only where the import brought a near-complete historic squad.
    const completeClubs=new Set([...importedByClub].filter(([,n])=>n>=14).map(([id])=>id));
    if(completeClubs.size)world.players=world.players.filter(p=>!(completeClubs.has(p.clubId)&&String(p.source||'').startsWith('generated')));
    world.realPlayerCount=countRealPlayers();world.generatedPlayerCount=Math.max(0,world.players.length-world.realPlayerCount);world.realPlayerTargetMet=world.realPlayerCount>=FIFA19_TARGET_REAL_PLAYERS;
    return {added,updated,skipped:skipped+skippedExisting,real:world.realPlayerCount,clubCount:completeClubs.size,atTarget:world.realPlayerTargetMet,ordered:ordered.length};
  }
  async function loadFifa19RealPlayers(){
    const btn=$('#loadFifa19PlayersBtn'),status=$('#importStatus');if(!world){toast('Сначала создай или загрузи мир');return;}if(!canImportFifa19World()){if(status)status.textContent='База FIFA 19 отражает старт сезона 2018/19. Для корректного возраста и клубов импорт доступен только в новом мире до первого сыгранного матча.';toast('Базу FIFA 19 нужно импортировать до начала сезона');return;}
    if(countRealPlayers()>=FIFA19_TARGET_REAL_PLAYERS){if(status)status.textContent=`Цель достигнута: ${countRealPlayers().toLocaleString('ru-RU')} реальных профилей уже есть в сохранении.`;return;}
    if(btn){btn.disabled=true;btn.textContent='ЗАГРУЗКА БАЗЫ…';}
    if(status)status.textContent='Подключаю историческую базу FIFA 19. Загрузка выполняется один раз; после сохранения игра останется офлайн.';
    try{
      const response=await fetch(FIFA19_CSV_URL,{cache:'force-cache'});if(!response.ok)throw new Error(`Источник вернул HTTP ${response.status}`);
      const csv=await response.text();const rows=parseFifa19CsvText(csv);if(rows.length<10000)throw new Error(`В источнике найдено только ${rows.length.toLocaleString('ru-RU')} строк; ожидается полная база FIFA 19.`);
      const result=importFifa19Rows(rows,FIFA19_TARGET_REAL_PLAYERS);
      if(!result.atTarget)throw new Error(`После проверки профилей получилось ${result.real.toLocaleString('ru-RU')} из 10 000. Подходящих строк в базе недостаточно или часть записей некорректна.`);
      prepareWorldUI();save();if(currentPage==='settings')renderSettings();if(currentPage==='players')renderPlayers();if(currentPage==='national-teams')renderNationalTeams();
      const message=`FIFA 19 · добавлено ${result.added.toLocaleString('ru-RU')} · сопоставлено с базой ${result.updated.toLocaleString('ru-RU')} · всего реальных профилей ${result.real.toLocaleString('ru-RU')}.`;if(status)status.textContent=message;toast('Цель 10 000 реальных игроков достигнута');
    }catch(err){console.error(err);const message=`Не удалось загрузить FIFA 19 автоматически: ${err.message}. Открой CSV по ссылке рядом, сохрани страницу как fifa19_kaggle.csv (Ctrl+S) и импортируй через «Импорт CSV».`;if(status)status.textContent=message;toast('Загрузка базы не завершена');}
    finally{if(btn){const total=countRealPlayers();btn.disabled=total>=FIFA19_TARGET_REAL_PLAYERS||!canImportFifa19World();btn.textContent=total>=FIFA19_TARGET_REAL_PLAYERS?'ЦЕЛЬ 10 000 ДОСТИГНУТА':!canImportFifa19World()?'ДОСТУПНО ДО СТАРТА СЕЗОНА 2018/19':'ЗАГРУЗИТЬ 10 000 РЕАЛЬНЫХ ИГРОКОВ';}}
  }
  function detectCSVKind(headers){
    const has=k=>headers.includes(k);
    if(has('id')&&has('name')&&has('age')&&has('nationality')&&has('overall')&&has('club')&&has('position'))return 'fifa19';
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
      const statsMap=new Map(),valuesMap=new Map(),transfersMap=new Map(),fifa19Rows=[];let result={added:0,updated:0,skipped:0,clubs:0,attached:0,unmatched:0,stored:0,created:0};
      const consume=part=>{
        if(kind==='fifa19')fifa19Rows.push(...part);
        else if(kind==='profiles'){const v=importTransfermarktProfiles(part);result.attached+=v.attached;result.unmatched+=v.unmatched;result.stored+=v.stored;result.created+=v.created||0;}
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
      if(kind==='fifa19'){if(!canImportFifa19World())throw new Error('База FIFA 19 относится к старту сезона 2018/19. Импортируй её в новом мире до первого сыгранного матча.');const v=importFifa19Rows(fifa19Rows,FIFA19_TARGET_REAL_PLAYERS);result.added=v.added;result.updated=v.updated;result.skipped=v.skipped;finalMsg=`FIFA 19: +${v.added} новых, ${v.updated} сопоставлено, всего ${v.real.toLocaleString('ru-RU')} реальных профилей`;
      }else if(kind==='valuations'){let updated=0,unmatched=0;valuesMap.forEach((v,id)=>{const p=playerByTransfermarktId(id);if(!p){unmatched++;return;}p.value=v.value;p.marketValueDate=v.date;p.marketValueSource='Transfermarkt historical valuation';p.historicalMarketValue={value:v.value,date:v.date,source:'Transfermarkt'};updated++;});finalMsg=`исторические стоимости: ${updated} игроков обновлено, ${unmatched} ID не сопоставлено`;
      }else if(kind==='appearances'){const imported=importHistoricalAppearanceRoster(statsMap);finalMsg=`исторические выступления: ${imported.matched} игроков сопоставлено, ${imported.created} реальных игроков добавлено, ${imported.linkedClubs} клубов получили исторические записи, ${imported.unmatched} без клуба/профиля`;
      }else if(kind==='transfers'){let matched=0,unmatched=0;transfersMap.forEach((entries,key)=>{const first=entries[0],p=playerByTransfermarktId(key,first?.name);if(!p){unmatched++;return;}p.historicalTransfers=p.historicalTransfers||[];entries.forEach(t=>{if(!p.historicalTransfers.some(x=>x.date===t.date&&x.from===t.from&&x.to===t.to))p.historicalTransfers.push(t);});matched++;});finalMsg=`исторические переходы: ${matched} игроков обновлено, ${unmatched} не найдено`;
      }else if(kind==='profiles')finalMsg=`профили Transfermarkt: ${result.created} реальных игроков добавлено, ${result.attached} существующих профилей обновлено; текущий клуб и текущая стоимость не подставлялись в 2018/19`;
      else if(kind==='clubs')finalMsg=`идентификаторы клубов Transfermarkt: ${result.clubs} записей обработано`;
      else finalMsg=`составы: +${result.added}, обновлено ${result.updated}, пропущено ${result.skipped}, клубов ${result.clubs}`;
      prepareWorldUI();save();if(!options.silent){renderDashboard();if(currentPage==='players')renderPlayers();if(currentPage==='clubs')renderClubs();if(currentPage==='settings')renderSettings();if(currentPage==='draws')renderDraws();if(currentPage==='national-teams')renderNationalTeams();if(currentPage==='coefficients')renderCoefficients();}const message=`${file.name}: ${rows.toLocaleString('ru-RU')} строк · ${finalMsg}.`;if(status)status.textContent=message;if(!options.silent)toast(message);return {success:true,kind,rows,message};
    }catch(err){if(status)status.textContent=`Не удалось импортировать ${file.name}: ${err.message}`;if(!options.silent)toast('Не удалось прочитать файл.');console.error(err);return {success:false,error:err.message};}
  }
  async function importCSVFiles(files){
    const priority=name=>{const n=String(name||'').toLowerCase();if(n.startsWith('clubs'))return 0;if(n.startsWith('players'))return 1;if(n.startsWith('appearances'))return 2;if(n.startsWith('player_valuations')||n.startsWith('valuations'))return 3;if(n.startsWith('transfers'))return 4;return 5;};
    const list=Array.from(files||[]).sort((a,b)=>priority(a.name)-priority(b.name));
    if(!list.length)return;const status=$('#importStatus');if(status)status.textContent=`Импортировано файлов: 0 / ${list.length}. Обработка идёт локально…`;let done=0;for(const file of list){await importCSVFile(file);done++;if(status)status.textContent=`Обработка файлов: ${done} / ${list.length}. Последний: ${file.name}`;}if(status)status.textContent+=` Готово · всего ${countRealPlayers()} реальных/импортированных профилей.`;
  }
  $('#csvImportInput').addEventListener('change',e=>{importCSVFiles(e.target.files);e.target.value='';});$('#quickCsvInput').addEventListener('change',e=>{importCSVFile(e.target.files[0]);e.target.value='';});$('#importQuickBtn').onclick=()=>$('#quickCsvInput').click();
  if($('#loadFifa19PlayersBtn'))$('#loadFifa19PlayersBtn').onclick=loadFifa19RealPlayers;
  $('#exportPlayersCsvBtn').onclick=()=>{if(!world){toast('Сначала создай или загрузи мир');return;}const esc=v=>'\"'+String(v??'').replace(/\"/g,'\"\"')+'\"';const head=['id','name','club_id','club_name','age','nationality','position','secondary_positions','rating','market_value_millions','strengths','weaknesses','source','injury','block_transfers'];const lines=[head.join(',')];world.players.forEach(p=>lines.push([p.id,p.name,p.clubId,p.clubName,p.age,p.nationality,p.position,(p.secondary||[]).join('|'),p.rating,p.value,(p.strengths||[]).join('|'),(p.weaknesses||[]).join('|'),p.source,p.injury||'',!!p.blockTransfers].map(esc).join(',')));const blob=new Blob(['\uFEFF'+lines.join('\r\n')],{type:'text/csv;charset=utf-8'});const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=`futsim-players-${String(world.season).replace('/','-')}.csv`;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);const n=$('#settingsSaveState');if(n)n.textContent=`Экспорт базы подготовлен · ${world.players.length.toLocaleString('ru-RU')} футболистов`;toast('CSV-база игроков подготовлена');};
  $('#exportSaveBtn').onclick=async()=>{if(!world){toast('Сначала создай или загрузи мир');return;}try{await autoSaveQueue;const blob=new Blob([JSON.stringify(world)],{type:'application/json'});const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=`futsim-obsidian-${String(world.season).replace('/','-')}.json`;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);const n=$('#settingsSaveState');if(n)n.textContent=`Экспорт подготовлен · ${world.players.length.toLocaleString('ru-RU')} игроков · ${world.clubs.length.toLocaleString('ru-RU')} клубов`;toast('Резервная копия JSON создана');}catch(err){toast('Не удалось подготовить экспорт. Проверь свободное место в браузере.');}};
  $('#saveImportInput').addEventListener('change',e=>{const f=e.target.files[0];e.target.value='';if(!f)return;const rd=new FileReader();rd.onload=ev=>{try{const parsed=JSON.parse(ev.target.result);if(!Array.isArray(parsed.players)||!Array.isArray(parsed.clubs))throw new Error('Файл должен содержать players и clubs');world=E.migrateWorld(parsed);prepareWorldUI();save();setPage('settings');renderSettings();toast('Сохранение успешно загружено');}catch(err){const n=$('#settingsSaveState');if(n)n.textContent=`Ошибка импорта: ${err.message}`;toast('Файл сохранения не распознан');}};rd.onerror=()=>toast('Не удалось прочитать выбранный файл');rd.readAsText(f);});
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
