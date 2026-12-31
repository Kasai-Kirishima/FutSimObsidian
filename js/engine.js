window.FO_ENGINE = (() => {
  const D = window.FO_DATA;
  // Per-world lookup caches stay outside saved data and are rebuilt when source arrays change.
  const managerIndexCache = new WeakMap();
  const clubIndexCache = new WeakMap();
  const playerIndexCache = new WeakMap();
  const transferIndexCache = new WeakMap();
  const simulationTokenCache = new WeakMap();
  function cancelSimulation(world){const token=world&&simulationTokenCache.get(world);if(!token)return false;token.cancelled=true;return true;}
  const rand = (min,max) => Math.floor(Math.random()*(max-min+1))+min;
  const pick = arr => arr[Math.floor(Math.random()*arr.length)];
  const clamp = (v,min,max) => Math.max(min,Math.min(max,v));
  const uid = prefix => `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2,8)}`;
  function getClubIndex(world){
    let cached=clubIndexCache.get(world);
    if(!cached||cached.source!==world.clubs||cached.length!==world.clubs.length){cached={source:world.clubs,length:world.clubs.length,byId:new Map((world.clubs||[]).map(c=>[c.id,c]))};clubIndexCache.set(world,cached);}
    return cached.byId;
  }
  function getPlayerIndex(world){
    let cached=playerIndexCache.get(world);
    if(!cached||cached.source!==world.players||cached.length!==world.players.length){cached={source:world.players,length:world.players.length,byId:new Map((world.players||[]).map(p=>[p.id,p]))};playerIndexCache.set(world,cached);}
    return cached.byId;
  }
  function getTransferIndex(world){
    let cached=transferIndexCache.get(world);
    if(!cached||cached.source!==world.transfers||cached.length!==world.transfers.length){
      const byId=new Map(),byPlayer=new Map();
      (world.transfers||[]).forEach(t=>{byId.set(t.id,t);if(!byPlayer.has(t.playerId))byPlayer.set(t.playerId,[]);byPlayer.get(t.playerId).push(t);});
      cached={source:world.transfers,length:world.transfers.length,byId,byPlayer};transferIndexCache.set(world,cached);
    }
    return cached;
  }
  function getManagerIndex(world){
    let cached=managerIndexCache.get(world);
    if(!cached||cached.source!==world.managers||cached.length!==world.managers.length){cached={source:world.managers,length:world.managers.length,byId:new Map((world.managers||[]).map(m=>[m.id,m]))};managerIndexCache.set(world,cached);}
    return cached.byId;
  }
  const initials = name => name.split(/\s+/).slice(0,2).map(s=>s[0]||'').join('').toUpperCase();
  function normalizeNameKey(name){return String(name||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9а-я]+/g,' ').trim().replace(/\s+/g,' ');}
  const ROSTER_CLUB_ID_OVERRIDES={rangers:'scottish_rangers'};
  const DUPLICATE_CLUB_ID_REMAP=Object.freeze({
    portugal2_chaves:'primeira_chaves',
    belgium2_roeselare:'belgium2_ksv-roeselare',
    brazil_fortaleza:'brazil2_fortaleza',brazil_csa:'brazil2_csa',brazil_avai:'brazil2_avai',brazil_goias:'brazil2_goias',
    chile_cobresal:'chile2_cobresal','colombia_union-magdalena':'colombia2_union-magdalena',
    'japan_oita-trinita':'japan2_oita-trinita','japan_matsumoto-yamaga':'japan2_matsumoto-yamaga',
    'china_wuhan-zall':'china2_wuhan-zall','china_shenzhen-fc':'china2_shenzhen-fc',
    'korea_seongnam-fc':'korea2_seongnam-fc','saudi2_al-wehda':'saudi_al-wehda'
  });
  function resolveRosterClub(clubs,name){
    const key=normalizeNameKey(name),override=ROSTER_CLUB_ID_OVERRIDES[key];
    if(override){const exact=(clubs||[]).find(c=>c.id===override);if(exact)return exact;}
    const canonical=(D.clubs||[]).filter(c=>normalizeNameKey(c.name)===key);
    if(canonical.length===1)return (clubs||[]).find(c=>c.id===canonical[0].id)||null;
    const matches=(clubs||[]).filter(c=>normalizeNameKey(c.name)===key);
    return matches.length===1?matches[0]:null;
  }
  function mergeDuplicateClubRecords(world){
    if(!world||!Array.isArray(world.clubs))return 0;
    const clubById=new Map(world.clubs.map(c=>[c.id,c])),remapped=new Map(),removed=new Set();
    Object.entries(DUPLICATE_CLUB_ID_REMAP).forEach(([oldId,newId])=>{
      const duplicate=clubById.get(oldId),canonical=clubById.get(newId);
      if(!duplicate||!canonical)return;
      remapped.set(oldId,newId);removed.add(oldId);
      // Do not add budgets or standings: both records represented one real club.
      canonical.budget=Math.max(Number(canonical.budget)||0,Number(duplicate.budget)||0);
      canonical.form=Number(canonical.form)||Number(duplicate.form)||65;
      canonical.morale=Number(canonical.morale)||Number(duplicate.morale)||65;
    });
    if(!remapped.size)return 0;
    const mapId=value=>typeof value==='string'?(remapped.get(value)||value):value;
    const idArrayKeys=new Set(['teamIds','participantIds','directTeamIds','drawByeIds','clubIds','participantClubIds']);
    const idFields=new Set(['id','clubId','teamId','homeClubId','awayClubId','homeTeamId','awayTeamId','winnerClubId','championClubId','runnerUpClubId','parentClubId','loanClubId','hostClubId','ownerClubId','fromClubId','toClubId','home','away','homeId','awayId','a','b','aId','bId']);
    const walk=(value,key='')=>{
      if(Array.isArray(value)){
        if(idArrayKeys.has(key))return [...new Set(value.map(mapId))];
        if(key==='drawPairs')return value.map(pair=>Array.isArray(pair)?pair.map(mapId):pair).filter(pair=>!Array.isArray(pair)||pair.length<2||pair[0]!==pair[1]);
        return value.map(item=>walk(item,key));
      }
      if(!value||typeof value!=='object')return idFields.has(key)?mapId(value):value;
      Object.keys(value).forEach(k=>{value[k]=walk(value[k],k);});
      return value;
    };
    // Repoint all live references before removing obsolete club objects.
    (world.players||[]).forEach(p=>{
      p.clubId=mapId(p.clubId);
      if(p.loan){p.loan.parentClubId=mapId(p.loan.parentClubId);p.loan.loanClubId=mapId(p.loan.loanClubId);}
    });
    (world.managers||[]).forEach(m=>{m.clubId=mapId(m.clubId);});
    (world.transfers||[]).forEach(t=>{t.fromClubId=mapId(t.fromClubId);t.toClubId=mapId(t.toClubId);});
    (world.competitions||[]).forEach(c=>walk(c));
    (world.results||[]).forEach(r=>walk(r));
    (world.drawHistory||[]).forEach(d=>walk(d));
    (world.awards||[]).forEach(a=>walk(a));
    (world.trophies||[]).forEach(t=>walk(t));
    (world.rounds&&Object.values(world.rounds)||[]).forEach(r=>walk(r));
    ['clubCoefficients','clubCoefficientHistory','clubSeasonCoefficients'].forEach(key=>{
      const source=world[key];if(!source||typeof source!=='object')return;
      Object.entries(source).forEach(([oldId,value])=>{const newId=mapId(oldId);if(newId!==oldId){source[newId]=Math.max(Number(source[newId])||0,Number(value)||0);delete source[oldId];}});
    });
    world.clubs=world.clubs.filter(c=>!removed.has(c.id));
    const nowById=new Map(world.clubs.map(c=>[c.id,c]));
    (world.players||[]).forEach(p=>{
      const current=nowById.get(p.clubId);
      if(current){p.clubName=current.name;p.leagueId=current.leagueId;p.leagueName=current.league||'';}
      if(p.loan){
        const parent=nowById.get(p.loan.parentClubId),loanClub=nowById.get(p.loan.loanClubId);
        if(parent){p.loan.parentClubName=parent.name;p.loan.parentLeagueId=parent.leagueId;p.loan.parentLeagueName=parent.league||'';}
        if(loanClub){p.loan.loanClubName=loanClub.name;}
      }
    });
    (world.transfers||[]).forEach(t=>{
      const from=nowById.get(t.fromClubId),to=nowById.get(t.toClubId);
      if(from)t.fromClub=from.name;if(to)t.toClub=to.name;
      if(t.status==='offer'&&t.fromClubId&&t.fromClubId===t.toClubId){t.status='closed';t.closeReason='После объединения клубов предложение стало переходом в тот же клуб';}
    });
    // Older saves may have assigned curated Rangers players to the Hong Kong club because
    // the old name-only index selected the last matching entry. Correct only those still
    // attached to one of the homonymous Rangers records; legitimate later transfers stay put.
    const curatedRows=[...(D.rows||[]),...(D.extraRows||[])],rowByPlayer=new Map(curatedRows.map(r=>[normalizeNameKey(r[1]),r[0]]));
    (world.players||[]).forEach(p=>{
      if(p.source!=='curated-2018')return;
      const expectedName=rowByPlayer.get(normalizeNameKey(p.name));if(!expectedName)return;
      const expected=resolveRosterClub(world.clubs,expectedName),current=nowById.get(p.clubId);
      if(!expected||!current)return;
      const homonyms=world.clubs.filter(c=>normalizeNameKey(c.name)===normalizeNameKey(expectedName));
      if(homonyms.length>1&&homonyms.some(c=>c.id===current.id)&&current.id!==expected.id){p.clubId=expected.id;p.clubName=expected.name;p.leagueId=expected.leagueId;p.leagueName=expected.league||'';}
    });
    // If a save contained two managers for the same merged club, only one remains assigned.
    const assigned=new Set();(world.managers||[]).forEach(m=>{if(!m.clubId)return;if(assigned.has(m.clubId))m.clubId=null;else assigned.add(m.clubId);});
    world._squadIndex=null;world._playerIndex=null;
    return removed.size;
  }
  function getGlobalNameSet(world){
    if(!world._globalNameSet||world._globalNameSet.sourceLength!==world.players.length){
      const set=new Set((world.players||[]).map(p=>normalizeNameKey(p.name)).filter(Boolean));
      Object.defineProperty(set,'sourceLength',{value:world.players.length,writable:true,configurable:true});
      Object.defineProperty(world,'_globalNameSet',{value:set,writable:true,configurable:true,enumerable:false});
    }
    return world._globalNameSet;
  }
  function makeUniquePlayerName(used,seed=0){
    const first=D.youthFirst||['Alex'],last=D.youthLast||['Smith'],total=first.length*last.length;
    for(let attempt=0;attempt<total+500;attempt++){
      const n=(seed+attempt*7919+Math.floor(Math.random()*total))%total;
      const name=`${first[n%first.length]} ${last[Math.floor(n/first.length)%last.length]}`;
      const key=normalizeNameKey(name);if(!used.has(key)){used.add(key);return name;}
    }
    let serial=1,name='';do{name=`${pick(first)} ${pick(last)} ${serial++}`;}while(used.has(normalizeNameKey(name))&&serial<100000);
    used.add(normalizeNameKey(name));return name;
  }

  function leagueFinanceFactor(clubOrLeague){
    const country=String(clubOrLeague?.country||'');
    const league=String(clubOrLeague?.league||clubOrLeague?.name||'').toLowerCase();
    const leagueId=String(clubOrLeague?.leagueId||clubOrLeague?.id||'');
    const region=String(clubOrLeague?.region||'Europe');
    const factors={
      'Англия':1.25,'Испания':1.12,'Германия':1.12,'Италия':1.05,'Франция':.94,
      'Нидерланды':.76,'Португалия':.68,'Россия':.62,'Турция':.56,'Бельгия':.62,
      'Шотландия':.55,'Австрия':.58,'Швейцария':.72,'Украина':.38,'Греция':.46,
      'Дания':.52,'Норвегия':.48,'Швеция':.45,'Польша':.39,'Чехия':.4,
      'Хорватия':.34,'Сербия':.27,'Румыния':.31,'Ирландия':.24,
      'Аргентина':.42,'Бразилия':.58,'Чили':.34,'Колумбия':.36,'Уругвай':.3,
      'Парагвай':.24,'Перу':.27,'США':.62,'Мексика':.57,'Коста-Рика':.22,
      'Япония':.55,'Китай':.62,'Южная Корея':.44,'Саудовская Аравия':.7,
      'Австралия':.38,'Египет':.25,'ЮАР':.29,'Марокко':.22,'Тунис':.18
    };
    let factor=factors[country]??({Europe:.62,'South America':.4,'North America':.42,Asia:.34,Africa:.2,Oceania:.28}[region]||.5);
    const tierFactors={championship:.58,seg2:.56,bund2:.6,serieb:.55,ligue2:.52,eerste:.48,leagueone:.34,leaguetwo:.25,primera_rfef:.35,portugal2:.52,belgium2:.5,scottish2:.46,austria2:.48,swiss2:.5,ukraine2:.36,brazil2:.5,argentina2:.42,japan2:.48,korea2:.45,china2:.45,saudi2:.48,southafrica2:.4,chile2:.4,colombia2:.42};
    if(tierFactors[leagueId])factor*=tierFactors[leagueId];
    else if(league.includes('championship')||league.includes('divisie')||league.includes('serie b')||league.includes('liga 2')||league.includes('2. bundesliga'))factor*=.52;
    return Math.max(.12,Math.min(1.35,factor));
  }
  function estimateValue(rating,age,meta={}){
    const r=clamp(Number(rating)||60,1,100),a=clamp(Number(age)||25,14,42);
    // Higher-end players should command genuinely elite transfer fees, not cluster in the cheap market.
    let value=.90*Math.pow(1.17,r-60);
    const ageFactor=a<18?1.48:a<21?1.44:a<24?1.30:a<28?1.16:a<30?1.05:a<32?.90:a<34?.73:a<36?.52:.32;
    // Market value is based on current level, age, position, form-independent production and club economy.
    const finance=meta.marketFactor??(meta.club?(.78+leagueFinanceFactor(meta.club)*.30):.96);
    const positionFactors={'ВРТ':.88,'ЦЗ':1.08,'ЛЗ':.98,'ПЗ':.98,'ОПЗ':1.10,'ЦП':1.04,'АПЗ':1.13,'ЛВ':1.12,'ПВ':1.12,'ФРВ':1.08,'НАП':1.16};
    const position=positionFactors[meta.position]||1;
    const apps=Number(meta.apps)||0,goals=Number(meta.goals)||0,assists=Number(meta.assists)||0;
    const performance=apps?1+Math.min(.20,(goals*.018+assists*.014)):1;
    const injury=meta.injury?.toLowerCase().includes('длитель')?.84:1;
    const elitePremium=r>=90?1.12:r>=85?1.07:r>=80?1.035:1;
    value*=ageFactor*finance*position*performance*injury*elitePremium;
    return Math.max(.01,Math.round(Math.min(320,value)*100)/100);
  }
  function estimateWeeklyWage(rating,age,clubOrLeague=null){
    const finance=leagueFinanceFactor(clubOrLeague||{country:'Англия'});
    const ageFactor=age<21?.62:age<25?.86:age<30?1:age<34?.82:.52;
    // Weekly gross salary in EUR. The curve is deliberately more conservative below elite level,
    // while top players in the richest leagues can reach six figures per week.
    const base=650*Math.pow(1.15,clamp(rating,1,100)-60)*finance*ageFactor;
    return Math.max(100,Math.round(base/50)*50);
  }
  function estimateClubBudget(club){
    const finance=leagueFinanceFactor(club);
    const power=clamp(club.power||60,38,100);
    // Give clubs sustainable room to compete for top players across all league tiers.
    const base=9.0*Math.pow(1.105,power-60)*finance;
    const prestige=power>=95?1.22:power>=90?1.15:power>=85?1.08:1;
    return Math.max(1.2,Math.min(850,Math.round(base*prestige*10)/10)); // EUR millions
  }
  function calculateTransferFee(player,buyer,seller=null){
    if(!seller||!player.clubId)return 0;
    if(Number(player.contractYears)<=0)return 0;
    const releaseClause=Math.max(0,Number(player.contractTerms?.releaseClause)||0);
    if(releaseClause>0)return Math.round((releaseClause/1_000_000)*100)/100;
    const market=Number(player.value)||estimateValue(player.rating,player.age,{position:player.position,club:seller});
    const demandByPosition={'ВРТ':.94,'ЦЗ':1.07,'ЛЗ':1.02,'ПЗ':1.02,'ОПЗ':1.06,'ЦП':1.00,'АПЗ':1.08,'ЛВ':1.08,'ПВ':1.08,'ФРВ':1.05,'НАП':1.10};
    const positionDemand=demandByPosition[player.position]||1;
    let contract=player.contractYears<=0?.02:player.contractYears===1?.68:player.contractYears===2?.86:player.contractYears===3?1.02:player.contractYears===4?1.16:1.32;
    const levelGap=(Number(buyer?.power)||65)-(Number(seller?.power)||65);
    const ambition=1+clamp(levelGap/115,-.18,.28);
    const buyerFinance=leagueFinanceFactor(buyer||{region:'Europe'});
    const sellerFinance=leagueFinanceFactor(seller||{region:'Europe'});
    const marketPull=clamp(.94+(buyerFinance-sellerFinance)*.22+(levelGap/500),.82,1.16);
    const playerInterestPremium=player.transferRequest?1.12:1;
    const performance=1+Math.min(.18,(player.stats?.goals||0)*.007+(player.stats?.assists||0)*.005);
    const randomFactor=.97+Math.random()*.08;
    const raw=market*contract*ambition*marketPull*playerInterestPremium*performance*positionDemand*randomFactor;
    const hasBudget=buyer&&buyer.budget!==undefined&&buyer.budget!==null&&buyer.budget!==''&&Number.isFinite(Number(buyer.budget));
    const budget=hasBudget?Math.max(0,Number(buyer.budget)):estimateClubBudget(buyer||{power:60,region:'Europe'});
    if(budget<.05)return 0;
    const ceiling=budget*.90;
    return Math.max(0,Math.round(Math.min(raw,ceiling)*100)/100);
  }
  const CONTRACT_TERM_DEFAULTS={signingBonus:0,appearanceBonus:0,goalBonus:0,assistBonus:0,cleanSheetBonus:0,releaseClause:0};
  function normalizeContractTermsData(input={}){
    const source=input&&typeof input==='object'?input:{};
    return Object.fromEntries(Object.keys(CONTRACT_TERM_DEFAULTS).map(key=>[key,clamp(Math.round(Number(source[key])||0),0,1_000_000_000)]));
  }
  function proposedContractTerms(wage=0){
    const w=Math.max(0,Number(wage)||0);
    return normalizeContractTermsData({signingBonus:Math.round(w*2),appearanceBonus:Math.round(w*.10),goalBonus:Math.round(w*.16),assistBonus:Math.round(w*.12),cleanSheetBonus:Math.round(w*.08)});
  }
  function contractBonusCost(player,terms=player?.contractTerms||{},stats=player?.stats||{}){
    const t=normalizeContractTermsData(terms),st=stats||{};
    return Math.max(0,(Number(st.apps)||0)*t.appearanceBonus+(Number(st.goals)||0)*t.goalBonus+(Number(st.assists)||0)*t.assistBonus+(Number(st.cleanSheets)||0)*t.cleanSheetBonus);
  }
  function applyContractTerms(player,terms){player.contractTerms=normalizeContractTermsData(terms||{});return player.contractTerms;}
  function freshStats(){return {apps:0,goals:0,assists:0,cleanSheets:0,saves:0,tackles:0,interceptions:0,blocks:0,yellow:0,red:0,playerOfMatch:0,avgRating:0,totalRating:0,minutes:0,injuries:0,teamWins:0,teamDraws:0,teamLosses:0};}
  function normalizedTraits(strengths=[],weaknesses=[]){
    const clean=(arr,source)=>[...new Set((Array.isArray(arr)?arr:[]).filter(x=>source.includes(x)))];
    const pos=clean(strengths,D.strengths),neg=clean(weaknesses,D.weaknesses);
    while(pos.length<1){const x=pick(D.strengths.filter(v=>!pos.includes(v)));if(!x)break;pos.push(x);}
    while(neg.length<2){const x=pick(D.weaknesses.filter(v=>!neg.includes(v)));if(!x)break;neg.push(x);}
    // Each positive trait costs two points; each weakness returns one point.
    // Keep the same balance rule as the player-creation form, with up to five traits of each type.
    const maxPositive=Math.min(5,Math.floor((6+neg.length)/2));
    return {strengths:pos.slice(0,Math.max(1,maxPositive)),weaknesses:neg.slice(0,5)};
  }
  function createPlayer(data={}){
    const rating=clamp(Number(data.rating)||rand(55,78),1,94), age=clamp(Number(data.age)||rand(17,29),14,42);
    const clubMeta=D.clubs.find(c=>c.id===data.clubId)||null;
    return {id:data.id||uid('p'),name:data.name||'New Player',transfermarktId:data.transfermarktId||data.player_id||null,transfermarktProfileUrl:data.transfermarktProfileUrl||'',shirtNumber:data.shirtNumber||data.shirt_number||null,marketValueDate:data.marketValueDate||null,marketValueSource:data.marketValueSource||null,historicalMarketValue:data.historicalMarketValue||null,historicalStats:data.historicalStats||null,historicalTransfers:Array.isArray(data.historicalTransfers)?data.historicalTransfers:[],age,height:Number(data.height)||rand(168,193),weight:Number(data.weight)||rand(62,91),foot:data.foot||pick(['Правая','Левая','Амбидекстер']),nationality:data.nationality||'Не указано',position:data.position||'ЦП',secondary:data.secondary||[],style:data.style||pick(D.styles[data.position||'ЦП']),clubId:data.clubId||null,clubName:data.clubName||'Без клуба',leagueId:data.leagueId||null,leagueName:data.leagueName||'',rating,baseRating:rating,value:data.value!==undefined&&data.value!==null&&data.value!==''?Number(data.value):estimateValue(rating,age,{position:data.position||'ЦП',club:clubMeta}),source:data.source||'custom',isYouth:data.isYouth??(age<21),...normalizedTraits(data.strengths,data.weaknesses),injuryHistory:Array.isArray(data.injuryHistory)?data.injuryHistory:[],injuryWeeksRemaining:Number(data.injuryWeeksRemaining)||0,blockTransfers:!!data.blockTransfers,developmentTrend:data.developmentTrend||'Стабильность',lastDevelopmentWeek:Number(data.lastDevelopmentWeek)||0,stats:{...freshStats(),...(data.stats||{})},careerStats:{...freshStats(),...(data.careerStats||{})},seniorStats:{apps:0,minutes:0,goals:0,assists:0,...(data.seniorStats||{})},youthStats:{apps:0,minutes:0,goals:0,assists:0,...(data.youthStats||{})},form:data.form||rand(55,88),morale:data.morale||rand(60,90),fatigue:data.fatigue||0,injury:data.injury||null,avatar:data.avatar||'',watching:!!data.watching,isRetired:!!data.isRetired,squadRole:data.squadRole||'Резерв',rotationHistory:Array.isArray(data.rotationHistory)?data.rotationHistory:[],contractYears:data.contractYears!==undefined?data.contractYears:rand(2,4),contractHistory:Array.isArray(data.contractHistory)?data.contractHistory:[],contractTerms:normalizeContractTermsData(data.contractTerms||{}),contractStartSeason:data.contractStartSeason||null,contractExpiredSeason:data.contractExpiredSeason||null,transferRequest:data.transferRequest||null,wage:data.wage!==undefined?Number(data.wage):estimateWeeklyWage(rating,age,clubMeta),nationalTeam:data.nationalTeam||null,createdAt:Date.now()};
  }
  function managerNameFromClub(club){
    const raw=String(club?.coach||'').trim();
    if(!raw||raw.startsWith('Тренер сезона'))return `${club?.name||'Клуб'} · главный тренер`;
    return raw.split('/')[0].trim();
  }
  function ensureManagers(world){
    world.managers=Array.isArray(world.managers)?world.managers:[];
    const profileData=D.managerProfiles||{};
    world.clubs.forEach(club=>{
      const current=world.managers.find(m=>m.id===club.managerId&&m.clubId===club.id);
      if(current){club.coach=current.name;return;}
      const name=managerNameFromClub(club);
      let manager=world.managers.find(m=>m.name===name&&(!m.clubId||m.clubId===club.id));
      const profile=profileData[name]||{};
      if(!manager){
        manager={id:uid('mgr'),name,nationality:'Не указано',birthYear:null,clubId:club.id,formation:profile.formation||club.formation||'4-2-3-1',style:profile.style||club.style||'Сбалансированный футбол',attack:profile.attack||68+rand(0,18),defence:profile.defence||68+rand(0,18),adaptability:profile.adaptability||65+rand(0,25),youth:profile.youth||65+rand(0,25),reputation:Math.max(35,Math.min(98,Math.round(club.power*.82))),source:profileData[name]?'historical-profile':'club-seed',fictional:!profileData[name]&&name.includes('главный тренер'),history:[],seasonsAtClub:0};
        world.managers.push(manager);
      }else manager.clubId=club.id;
      club.managerId=manager.id;club.coach=manager.name;
      if(manager.formation)club.formation=manager.formation;
      if(manager.style)club.style=manager.style;
    });
    // Keep a free-agent coaching market so clubs can hire established managers after a dismissal.
    const assignedNames=new Set(world.managers.map(m=>m.name));
    Object.entries(profileData).forEach(([name,profile])=>{
      if(assignedNames.has(name))return;
      world.managers.push({id:uid('mgr'),name,nationality:'Не указано',birthYear:null,clubId:null,formation:profile.formation||'4-2-3-1',style:profile.style||'Сбалансированный футбол',attack:profile.attack||78,defence:profile.defence||78,adaptability:profile.adaptability||82,youth:profile.youth||80,reputation:clamp(Math.round(((profile.attack||78)+(profile.defence||78)+(profile.adaptability||82))/3),55,98),source:'historical-profile-free-agent',fictional:false,history:[],seasonsAtClub:0});
    });
    const validClubIds=new Set(world.clubs.map(c=>c.id));
    world.managers.forEach(m=>{if(!Array.isArray(m.history))m.history=[];if(m.clubId&&!validClubIds.has(m.clubId))m.clubId=null;});
    managerIndexCache.set(world,{source:world.managers,length:world.managers.length,byId:new Map(world.managers.map(m=>[m.id,m]))});
    return world.managers;
  }
  function applyManagerInfluence(world,club){
    // Managers are initialized once per world/season; never rescan every club for each match.
    const m=getManagerIndex(world).get(club.managerId)||null;
    if(!m)return {bonus:0,manager:null};
    const bonus=((m.attack-70)*.018)+((m.defence-70)*.018)+((m.adaptability-70)*.012)+((m.youth-70)*.006);
    return {bonus,manager:m};
  }
  function updateManagersAtSeasonEnd(world){
    ensureManagers(world);const changes=[];
    D.leagues.forEach(league=>{
      const table=standings(world,league.id);if(table.length<8)return;
      const candidates=table.slice(-Math.max(1,Math.ceil(table.length*.18)));
      candidates.forEach(club=>{
        if(Math.random()>.18)return;
        const old=world.managers.find(m=>m.id===club.managerId);if(!old||old.fictional)return;
        const free=world.managers.filter(m=>!m.clubId&&!m.fictional&&m.id!==old.id).sort((a,b)=>b.reputation-a.reputation)[0];
        if(!free)return;
        old.history.unshift({clubId:club.id,club:club.name,season:world.season,leftAfter:'Увольнение после результатов сезона'});old.clubId=null;old.seasonsAtClub=0;
        free.clubId=club.id;free.seasonsAtClub=0;free.history.unshift({clubId:club.id,club:club.name,season:world.season,reason:'Назначен после смены тренера'});
        club.managerId=free.id;club.coach=free.name;club.formation=free.formation||club.formation;club.style=free.style||club.style;
        changes.push({club:club.name,old:old.name,next:free.name});
        addNews(world,'club',`${club.name} меняет главного тренера`,`${old.name} покидает клуб. Новым наставником назначен ${free.name}; ожидаются изменения схемы ${club.formation} и игрового стиля.`);
      });
    });
    world.managers.forEach(m=>{if(m.clubId)m.seasonsAtClub=(m.seasonsAtClub||0)+1;});
    return changes;
  }
  function recordDraw(world,entry){
    world.drawHistory=Array.isArray(world.drawHistory)?world.drawHistory:[];
    const record={id:entry.id||uid('draw'),season:world.season,createdAt:Date.now(),...entry};
    world.drawHistory.unshift(record);if(world.drawHistory.length>600)world.drawHistory.length=600;return record;
  }
  function shuffleDraw(items){const out=[...items];for(let i=out.length-1;i>0;i--){const j=rand(0,i);[out[i],out[j]]=[out[j],out[i]];}return out;}
  function knockoutTargetSize(teamCount){const count=Math.max(2,Number(teamCount)||2);return 2**Math.ceil(Math.log2(count));}
  function buildKnockoutPairing(teams){
    const valid=(teams||[]).filter(Boolean);if(valid.length<2)return {pairs:[],byes:valid.slice()};
    const target=knockoutTargetSize(valid.length),byeCount=Math.max(0,target-valid.length);
    // Highest-rated sides receive the required byes, so non-power-of-two brackets
    // still advance into a clean 16/8/4/2-team sequence.
    const seeded=valid.slice().sort((a,b)=>(Number(b.power)||0)-(Number(a.power)||0));
    const byes=seeded.slice(0,byeCount),remaining=shuffleDraw(seeded.slice(byeCount)),pairs=[];
    while(remaining.length>=2){const a=remaining.shift(),b=remaining.pop();pairs.push([a,b]);}
    return {pairs,byes};
  }
  function competitionDrawStage(comp){return competitionStage(comp.teamIds?.length||0);}
  function createCompetitionDraw(world,comp,label=null){
    const teams=(comp.teamIds||[]).map(id=>world.clubs.find(c=>c.id===id)).filter(Boolean);
    const {pairs,byes}=buildKnockoutPairing(teams);
    comp.drawPairs=pairs.map(([a,b])=>[a.id,b.id]);comp.drawByeIds=byes.map(t=>t.id);comp.drawRound=comp.roundNumber||0;comp.drawStage=label||competitionDrawStage(comp);
    recordDraw(world,{type:comp.qualificationOnly?'club-qualification':comp.kind==='continental'?'club-international':'club',competitionId:comp.id,competitionName:comp.name,region:comp.region||'',stage:comp.drawStage,roundNumber:comp.roundNumber||0,week:world.calendarWeek||0,pairs:pairs.map(([a,b])=>({aId:a.id,a:a.name,bId:b.id,b:b.name})),byes:byes.map(t=>({id:t.id,name:t.name})),bye:byes.length===1?{id:byes[0].id,name:byes[0].name}:null,participants:teams.map(t=>({id:t.id,name:t.name,country:t.country}))});
    return pairs;
  }
  function createScheduledCompetition(world,name,kind,region,clubs,startWeek,interval=7,deferDraw=false,maxTeams=64,allowEmpty=false){
    const ids=[...new Set((clubs||[]).map(c=>c.id))].slice(0,maxTeams);
    if(ids.length<4&&!allowEmpty)return null;
    const comp={id:uid('comp'),name,kind,region,season:world.season,teamIds:ids,participantIds:ids.slice(),roundNumber:0,nextWeek:startWeek,startWeek,interval,leg:1,firstLegs:[],matchLog:[],status:'upcoming',winnerId:null,winnerName:null,results:[],twoLegged:kind==='continental'||kind==='qualification',createdAt:Date.now(),drawPairs:null,accessModel:null};
    world.competitions.push(comp);if(!deferDraw)createCompetitionDraw(world,comp);return comp;
  }
  function createContinentalWithQualifiers(world,name,region,ranked,startWeek){
    const pool=ranked.slice(0,48);
    if(pool.length>=48){
      const direct=pool.slice(0,16),qualifiers=pool.slice(16,48);
      const main=createScheduledCompetition(world,name,'continental',region,direct,startWeek,7,true,32);
      if(main){main.status='waiting-qualification';main.directTeamIds=direct.map(c=>c.id);main.participantIds=direct.map(c=>c.id);main.hasQualification=true;main.groupStageEnabled=true;}
      const qual=createScheduledCompetition(world,`${name} · Квалификация`,'qualification',region,qualifiers,1,2,true,32);
      if(qual&&main){qual.qualificationOnly=true;qual.parentCompetitionId=main.id;qual.twoLegged=true;qual.mainCompetitionName=name;qual.coefficientEligible=true;createCompetitionDraw(world,qual,'Жеребьёвка квалификационного этапа');}
      else if(main){main.status='upcoming';createCompetitionGroupStage(world,main,startWeek-1);}
      return {main,qual};
    }
    if(pool.length>=24){
      const direct=pool.slice(0,8),qualifiers=pool.slice(8,24);
      const main=createScheduledCompetition(world,name,'continental',region,direct,startWeek,7,true,24);
      if(main){main.status='waiting-qualification';main.directTeamIds=direct.map(c=>c.id);main.participantIds=direct.map(c=>c.id);main.hasQualification=true;main.groupStageEnabled=true;}
      const qual=createScheduledCompetition(world,`${name} · Квалификация`,'qualification',region,qualifiers,1,2,true,16);
      if(qual&&main){qual.qualificationOnly=true;qual.parentCompetitionId=main.id;qual.twoLegged=true;qual.mainCompetitionName=name;qual.coefficientEligible=true;createCompetitionDraw(world,qual,'Жеребьёвка квалификационного этапа');}
      else if(main){main.status='upcoming';createCompetitionGroupStage(world,main,startWeek-1);}
      return {main,qual};
    }
    const standardSize=pool.length>=16?16:pool.length>=8?8:0;
    const participants=pool.slice(0,standardSize);
    const main=createScheduledCompetition(world,name,'continental',region,participants,startWeek,7,true,16);
    if(main){main.groupStageEnabled=true;createCompetitionGroupStage(world,main,startWeek-1);}
    return {main,qual:null};
  }
  function createDomesticCupWithQualifiers(world,name,country,ranked,startWeek){
    const pool=ranked.slice(0,24);
    if(pool.length>=24){
      const direct=pool.slice(0,8),qualifiers=pool.slice(8,24);
      const main=createScheduledCompetition(world,name,'domestic',country,direct,startWeek,7,true);
      if(main){main.status='waiting-qualification';main.directTeamIds=direct.map(c=>c.id);main.participantIds=direct.map(c=>c.id);main.hasQualification=true;}
      const qual=createScheduledCompetition(world,`${name} · Квалификация`,'qualification',country,qualifiers,1,2,true);
      if(qual&&main){qual.qualificationOnly=true;qual.parentCompetitionId=main.id;qual.twoLegged=true;qual.mainCompetitionName=name;createCompetitionDraw(world,qual,'Жеребьёвка квалификационного этапа');}
      else if(main){main.status='upcoming';createCompetitionDraw(world,main);}
      return {main,qual};
    }
    if(pool.length>=12){
      const direct=pool.slice(0,4),qualifiers=pool.slice(4,12);
      const main=createScheduledCompetition(world,name,'domestic',country,direct,startWeek,7,true);
      if(main){main.status='waiting-qualification';main.directTeamIds=direct.map(c=>c.id);main.participantIds=direct.map(c=>c.id);main.hasQualification=true;}
      const qual=createScheduledCompetition(world,`${name} · Квалификация`,'qualification',country,qualifiers,1,2,true);
      if(qual&&main){qual.qualificationOnly=true;qual.parentCompetitionId=main.id;qual.twoLegged=true;qual.mainCompetitionName=name;createCompetitionDraw(world,qual,'Жеребьёвка квалификационного этапа');}
      else if(main){main.status='upcoming';createCompetitionDraw(world,main);}
      return {main,qual};
    }
    return {main:createScheduledCompetition(world,name,'domestic',country,pool,startWeek,7,false),qual:null};
  }
  function compactCompetitionMatch(r){return {id:r.id,season:r.season,leagueId:r.leagueId,leagueName:r.leagueName,tournamentId:r.tournamentId,tournamentName:r.tournamentName,stage:r.stage,round:r.round||null,date:r.date,homeId:r.homeId||null,awayId:r.awayId||null,home:r.home,away:r.away,homeGoals:r.homeGoals,awayGoals:r.awayGoals,regulationHomeGoals:r.regulationHomeGoals??r.homeGoals,regulationAwayGoals:r.regulationAwayGoals??r.awayGoals,homeManager:r.homeManager||'',awayManager:r.awayManager||'',homeFormation:r.homeFormation||'',awayFormation:r.awayFormation||'',weather:r.weather||'',substitutionLimit:r.substitutionLimit||3,matchdayBenchSize:r.matchdayBenchSize||7,events:Array.isArray(r.events)?r.events.map(x=>({...x})):[],substitutions:Array.isArray(r.substitutions)?r.substitutions.map(compactSubstitution):[],performances:Array.isArray(r.performances)?r.performances.map(x=>({...x})):[],teamStats:r.teamStats?JSON.parse(JSON.stringify(r.teamStats)):null,bestPlayer:r.bestPlayer,bestPlayerId:r.bestPlayerId,bestPlayerRating:r.bestPlayerRating,leg:r.leg,group:r.group||null,aggregate:r.aggregate||null,extraTime:r.extraTime?{...r.extraTime}:null,penalties:r.penalties||null,penaltyWinner:r.penaltyWinner||null,penaltyWinnerId:r.penaltyWinnerId||null,winnerId:r.winnerId||null};}
  const UEFA_ACCESS_2018=['Испания','Англия','Германия','Италия','Франция','Россия','Португалия','Украина','Бельгия','Турция','Чехия','Швейцария','Нидерланды','Греция','Австрия','Хорватия','Дания','Шотландия','Беларусь','Швеция','Польша','Израиль','Кипр','Норвегия','Азербайджан','Сербия','Болгария','Румыния','Словакия','Словения','Венгрия','Казахстан','Молдова','Исландия','Грузия','Финляндия','Албания','Босния и Герцеговина','Ирландия','Литва','Латвия','Эстония','Армения','Северная Ирландия','Люксембург','Мальта','Фарерские острова','Черногория','Уэльс','Лихтенштейн'];
  function internationalAssociationRecords(world,region,rankOrder=[]){
    const lowerIds=new Set((PROMOTION_PAIRS||[]).map(x=>x[1]));
    const candidates=(D.leagues||[]).filter(l=>l.region===region&&!lowerIds.has(l.id));
    const byCountry=new Map();
    candidates.forEach(l=>{const old=byCountry.get(l.country);if(!old||l.teams.length>old.teams.length)byCountry.set(l.country,l);});
    const clubsByLeague=new Map();(world.clubs||[]).forEach(c=>{const k=c.leagueId||'';if(!clubsByLeague.has(k))clubsByLeague.set(k,[]);clubsByLeague.get(k).push(c);});
    const records=[];
    const keys=[...rankOrder,...[...byCountry.keys()].filter(x=>!rankOrder.includes(x)).sort((a,b)=>a.localeCompare(b,'ru'))];
    const currentYear=Number(String(world.season||'').slice(0,4))||2018,previousSeason=`${currentYear-1}/${String(currentYear).slice(-2)}`;
    const previousTables=world.domesticFinalTables?.[previousSeason]||{};
    keys.forEach(country=>{const league=byCountry.get(country);if(!league)return;const raw=clubsByLeague.get(league.id)||[];const index=new Map(raw.map(c=>[normalizeNameKey(c.name),c]));const historical=(league.teams||[]).map(name=>index.get(normalizeNameKey(name))).filter(Boolean);const savedIds=previousTables[league.id];const saved=savedIds?.length?savedIds.map(id=>raw.find(c=>c.id===id)).filter(Boolean):[];const ordered=saved.length?saved:historical;if(ordered.length<1)return;const included=new Set(ordered.map(c=>c.id));raw.filter(c=>!included.has(c.id)).sort((a,b)=>(b.power||0)-(a.power||0)).forEach(c=>ordered.push(c));records.push({country,league,clubs:ordered});});
    return records;
  }
  function takeAssociationClub(record,position,claimed){
    if(!record)return null;for(let i=Math.max(0,Number(position)||0);i<record.clubs.length;i++){const club=record.clubs[i];if(!claimed.has(club.id))return club;}return null;
  }
  function takeDistributed(records,slots,claimed){
    const out=[];records.forEach(r=>{const count=Number(slots[r.country])||0;let taken=0;while(taken<count){const club=takeAssociationClub(r,0,claimed);if(!club)break;claimed.add(club.id);out.push(club);taken++;}});return out;
  }
  function fillFromAssociations(records,claimed,count,startPosition=0){
    const out=[];for(let pos=startPosition;out.length<count&&pos<40;pos++){for(const rec of records){if(out.length>=count)break;const club=takeAssociationClub(rec,pos,claimed);if(club){claimed.add(club.id);out.push(club);}}}return out;
  }
  function previousDomesticCupWinner(world,country){
    const year=Number(String(world.season||'').slice(0,4))||2018,previous=`${year-1}/${String(year).slice(-2)}`;
    const trophy=(world.trophies||[]).find(t=>t.season===previous&&t.type==='domestic'&&t.winnerClubId&&world.clubs.some(c=>c.id===t.winnerClubId&&c.country===country));
    return trophy?world.clubs.find(c=>c.id===trophy.winnerClubId)||null:null;
  }
  function takeCupWinnerOrLeaguePlace(world,record,claimed){
    const cup=previousDomesticCupWinner(world,record.country);if(cup&&!claimed.has(cup.id)){claimed.add(cup.id);return cup;}
    const club=takeAssociationClub(record,0,claimed);if(club)claimed.add(club.id);return club;
  }
  function fillCupWinnersThenLeague(world,records,claimed,count,startPosition=0){
    const out=[];for(const r of records){if(out.length>=count)break;const cup=previousDomesticCupWinner(world,r.country);if(cup&&!claimed.has(cup.id)){claimed.add(cup.id);out.push(cup);}}
    if(out.length<count)out.push(...fillFromAssociations(records,claimed,count-out.length,startPosition));return out;
  }
  function createInternationalParent(world,name,region,startWeek,{direct=[],groupStage=true,twoLegged=false,requiredExternalDrops=0}={}){
    const comp=createScheduledCompetition(world,name,'continental',region,direct,startWeek,7,true,64,true);if(!comp)return null;
    comp.status='waiting-qualification';comp.directTeamIds=direct.map(c=>c.id);comp.teamIds=direct.map(c=>c.id);comp.participantIds=direct.map(c=>c.id);comp.groupStageEnabled=!!groupStage;comp.twoLegged=!!twoLegged;comp.requiredExternalDrops=Math.max(0,Number(requiredExternalDrops)||0);comp.externalDropTeamIds=[];comp.accessModel='association-slots-2018';return comp;
  }
  function activateInternationalParent(world,parent,week){
    if(!parent||parent.status!=='waiting-qualification')return false;
    const routesRemaining=Math.max(0,Number(parent.qualificationRoutesRemaining)||0);
    const externalCount=(parent.externalDropTeamIds||[]).length;
    if(routesRemaining>0||externalCount<Math.max(0,Number(parent.requiredExternalDrops)||0))return false;
    parent.teamIds=[...new Set([...(parent.directTeamIds||[]),...(parent.qualifiedRouteTeamIds||[]),...(parent.externalDropTeamIds||[])])];
    parent.participantIds=parent.teamIds.slice();parent.status='upcoming';parent.nextWeek=Math.max(Number(parent.startWeek)||4,(Number(week)||Number(world.calendarWeek)||0)+1);parent.roundNumber=0;parent.leg=1;parent.firstLegs=[];parent.drawPairs=null;
    if(parent.groupStageEnabled)createCompetitionGroupStage(world,parent,week);
    else createCompetitionDraw(world,parent,'Жеребьёвка основного этапа');
    addNews(world,'club',`${parent.name}: состав участников определён`,`В основной этап вышли ${parent.teamIds.length} клубов с учётом квалификации и переходов из других турниров.`);
    return true;
  }
  function createInternationalQualification(world,name,region,entrants,startWeek,parent,opts={}){
    const comp=createScheduledCompetition(world,name,'qualification',region,entrants,startWeek,opts.interval||2,true,64,!!opts.allowEmpty);if(!comp)return null;
    comp.qualificationOnly=true;comp.parentCompetitionId=parent?.id||null;comp.mainCompetitionName=parent?.name||'';comp.twoLegged=opts.twoLegged!==false;comp.stopAfterRound=0;comp.accessModel='association-slots-2018';comp.directTeamIds=comp.teamIds.slice();comp.qualifiedRouteTeamIds=[];comp.dropLimit=Math.max(0,Number(opts.dropLimit)||0);
    if(opts.waitingForRoute){comp.status='waiting-qualification';comp.drawPairs=null;comp.drawByeIds=[];}
    if(opts.dropTarget){comp.dropTargetCompetitionId=opts.dropTarget.id;comp.dropEligibleIds=opts.dropEligibleIds?opts.dropEligibleIds.slice():null;}
    if(opts.waitingForDrop){comp.status='waiting-qualification';comp.dropReceivable=true;comp.requiredParticipants=opts.requiredParticipants||32;comp.teamIds=entrants.map(c=>c.id);comp.participantIds=comp.teamIds.slice();}
    if(!opts.waitingForDrop&&!opts.waitingForRoute){const shuffled=shuffleDraw((comp.teamIds||[]).slice()),pairs=[];while(shuffled.length>=2){const a=shuffled.shift(),b=shuffled.pop();pairs.push([a,b]);}comp.drawPairs=pairs;comp.drawByeIds=[];comp.drawRound=0;comp.drawStage=opts.drawLabel||'Жеребьёвка квалификации';recordDraw(world,{type:'club-qualification',competitionId:comp.id,competitionName:comp.name,region:comp.region||'',stage:comp.drawStage,roundNumber:0,week:world.calendarWeek||0,pairs:pairs.map(([a,b])=>({aId:a,a:world.clubs.find(c=>c.id===a)?.name||a,bId:b,b:world.clubs.find(c=>c.id===b)?.name||b})),byes:[],participants:comp.teamIds.map(id=>{const c=world.clubs.find(x=>x.id===id);return {id,name:c?.name||id,country:c?.country||''};})});}
    if(parent){parent.qualificationId=comp.id;parent.qualificationRoutesRemaining=(Number(parent.qualificationRoutesRemaining)||0)+1;}
    return comp;
  }
  function registerInitialInternationalTickets(world,allocations){
    const seen=new Map(),entries=[];allocations.forEach(a=>{(a.clubs||[]).forEach(c=>{if(!c||seen.has(c.id))return;seen.set(c.id,a.name);entries.push({clubId:c.id,clubName:c.name,country:c.country,competitionName:a.name,route:a.route||'Национальный чемпионат'});});});
    world.internationalQualificationLedger={season:world.season,entries,transitions:[],uniqueClubCount:entries.length,duplicateStarts:0};return seen;
  }
  function receiveInternationalDrops(world,targetId,losers,fromComp,week){
    if(!targetId||!losers?.length)return;const target=(world.competitions||[]).find(c=>c.id===targetId);if(!target)return;
    const ids=losers.filter(Boolean),clubIndex=getClubIndex(world);const allowed=fromComp.dropEligibleIds?new Set(fromComp.dropEligibleIds):null;const eligible=ids.filter(id=>!allowed||allowed.has(id));if(!eligible.length)return;
    if(world.internationalQualificationLedger){eligible.forEach(id=>{const club=clubIndex.get(id);world.internationalQualificationLedger.transitions.push({clubId:id,clubName:club?.name||id,from:fromComp.name,to:target.name,season:world.season,week});});}
    if(target.dropReceivable){target.teamIds=[...new Set([...(target.teamIds||[]),...eligible])];target.participantIds=target.teamIds.slice();if(target.teamIds.length>=target.requiredParticipants&&!target.drawPairs){target.status='upcoming';target.nextWeek=week+1;createCompetitionDraw(world,target,'Жеребьёвка квалификации после перехода');}}
    else if(Number(target.requiredExternalDrops)>0){
      target.externalDropTeamIds=[...new Set([...(target.externalDropTeamIds||[]),...eligible])];
      target.teamIds=[...new Set([...(target.directTeamIds||[]),...(target.qualifiedRouteTeamIds||[]),...target.externalDropTeamIds])];target.participantIds=target.teamIds.slice();
      activateInternationalParent(world,target,week);
    }else{
      target.directTeamIds=[...new Set([...(target.directTeamIds||[]),...eligible])];target.teamIds=[...new Set([...(target.directTeamIds||[]),...(target.qualifiedRouteTeamIds||[])])];target.participantIds=target.teamIds.slice();
      if(target.status==='waiting-qualification'&&!target.qualificationId){target.status='upcoming';target.nextWeek=week+1;if(target.groupStageEnabled)createCompetitionGroupStage(world,target,week);else createCompetitionDraw(world,target,'Жеребьёвка основного этапа');}
    }
  }
  function initializeAssociationBasedCompetitions2018(world,startWeek=4){
    const allocations=[];const claimed=new Set();const mark=(name,clubs,route)=>{const fresh=[...new Map((clubs||[]).filter(Boolean).map(c=>[c.id,c])).values()];if(fresh.length)allocations.push({name,clubs:fresh,route});return fresh;};
    const eu=internationalAssociationRecords(world,'Europe',UEFA_ACCESS_2018);
    if((Number(String(world.season||'').slice(0,4))||2018)>2018){initCountryCoefficients(world);const rank=new Map(UEFA_ACCESS_2018.map((c,i)=>[c,i]));eu.sort((a,b)=>(Number(world.countryCoefficients?.[b.country]?.current)||0)-(Number(world.countryCoefficients?.[a.country]?.current)||0)||(rank.get(a.country)??999)-(rank.get(b.country)??999));}
    const uclSlots={'Испания':4,'Англия':4,'Германия':4,'Италия':4,'Франция':2,'Россия':2,'Португалия':1,'Украина':1,'Бельгия':1,'Турция':1,'Чехия':1};
    const uclDirectList=takeDistributed(eu,uclSlots,claimed);
    // In 2018/19 the UCL holder's vacancy went to the Czech champion and the UEL holder's vacancy to France's third place.
    const franceRecord=eu.find(r=>r.country==='Франция'),franceThird=takeAssociationClub(franceRecord,2,claimed);if(franceThird){claimed.add(franceThird.id);uclDirectList.push(franceThird);}
    const uclDirect=mark('UEFA Champions League',uclDirectList,'Прямое место по таблице / вакантное место держателя титула');
    // UEFA 2018/19: a compact simulation of the final access rounds. The earlier qualifying rounds are not shown in full.
    const uclChampQual=eu.slice(11,19).map(r=>takeAssociationClub(r,0,claimed)).filter(Boolean);uclChampQual.forEach(c=>claimed.add(c.id));
    const leaguePathCountries=[['Франция',3],['Россия',2],['Португалия',1],['Украина',1],['Бельгия',1],['Турция',1],['Чехия',1],['Швейцария',1]];
    const uclLeagueQ3=leaguePathCountries.map(([country,pos])=>{const r=eu.find(x=>x.country===country);const c=takeAssociationClub(r,pos,claimed);if(c)claimed.add(c.id);return c;}).filter(Boolean);
    const ucl=createInternationalParent(world,'UEFA Champions League','Europe',startWeek,{direct:uclDirect,groupStage:true});
    const uelDirect=[];
    eu.slice(0,5).forEach(r=>{const cupOrLeague=takeCupWinnerOrLeaguePlace(world,r,claimed);if(cupOrLeague)uelDirect.push(cupOrLeague);const nextLeague=takeAssociationClub(r,0,claimed);if(nextLeague){claimed.add(nextLeague.id);uelDirect.push(nextLeague);}});
    eu.slice(5,12).forEach(r=>{const c=takeCupWinnerOrLeaguePlace(world,r,claimed);if(c)uelDirect.push(c);});
    const uel=createInternationalParent(world,'UEFA Europa League','Europe',startWeek+6,{direct:uelDirect,groupStage:true});
    if(uel&&ucl)uel.crossDropSourceId=ucl.id;
    // Four champions-path play-off losers and six league-path third-round / play-off losers move to the UEL group stage.
    createInternationalQualification(world,'UEFA Champions League · Плей-офф · путь чемпионов','Europe',uclChampQual,startWeek,ucl,{dropTarget:uel,drawLabel:'Плей-офф · путь чемпионов'});
    const uclLeaguePlayoff=createInternationalQualification(world,'UEFA Champions League · Плей-офф · путь лиг','Europe',[],startWeek+4,ucl,{allowEmpty:true,waitingForRoute:true,dropTarget:uel,drawLabel:'Плей-офф · путь лиг'});
    createInternationalQualification(world,'UEFA Champions League · Третий раунд · путь лиг','Europe',uclLeagueQ3,startWeek+2,uclLeaguePlayoff,{dropTarget:uel,drawLabel:'Третий раунд · путь лиг'});
    const uelChampQual=fillFromAssociations(eu,claimed,16,0),uelLeagueQual=fillFromAssociations(eu,claimed,26,0);
    createInternationalQualification(world,'UEFA Europa League · Квалификация · путь чемпионов','Europe',uelChampQual,startWeek+6,uel,{drawLabel:'Квалификация · путь чемпионов'});
    createInternationalQualification(world,'UEFA Europa League · Квалификация · путь лиг','Europe',uelLeagueQual,startWeek+6,uel,{drawLabel:'Квалификация · путь лиг'});
    mark('UEFA Champions League',uclChampQual,'Плей-офф · путь чемпионов');
    mark('UEFA Champions League',uclLeagueQ3,'Третий раунд / плей-офф · путь лиг');
    mark('UEFA Europa League',uelDirect.concat(uelChampQual,uelLeagueQual),'17 прямых мест / две квалификационные ветки');
    // The Conference League starts in 2021/22, not in the 2018/19 season.
    if((Number(String(world.season||'').slice(0,4))||2018)>=2021){
      const conference=fillFromAssociations(eu,claimed,32,0);const cMain=createInternationalParent(world,'UEFA Conference League','Europe',startWeek+6,{direct:conference.slice(0,8),groupStage:true});
      if(cMain){const cQual=conference.slice(8);createInternationalQualification(world,'UEFA Conference League · Квалификация','Europe',cQual,startWeek+6,cMain);mark('UEFA Conference League',conference,'Следующие места национальных лиг');}
    }
    // CONMEBOL 2019: Libertadores has three preliminary phases (6 -> 16 -> 8 -> 4 group places).
    // Sudamericana starts with 44 association qualifiers; 22 winners join 10 Libertadores transfers.
    const saOrder=['Аргентина','Бразилия','Боливия','Чили','Колумбия','Эквадор','Парагвай','Перу','Уругвай','Венесуэла'];
    const sa=internationalAssociationRecords(world,'South America',saOrder);
    const libPhase1Slots={'Боливия':1,'Эквадор':1,'Парагвай':1,'Перу':1,'Уругвай':1,'Венесуэла':1};
    const libPhase1Teams=takeDistributed(sa,libPhase1Slots,claimed);
    const libPhase2Slots={'Аргентина':2,'Бразилия':3,'Боливия':1,'Чили':1,'Колумбия':1,'Эквадор':1,'Парагвай':1,'Перу':1,'Уругвай':1,'Венесуэла':1};
    const libPhase2Direct=takeDistributed(sa,libPhase2Slots,claimed);
    const libDirect=fillFromAssociations(sa,claimed,28,0);
    const lib=createInternationalParent(world,'Copa Libertadores','South America',startWeek+6,{direct:libDirect,groupStage:true});
    const libPhase3=createInternationalQualification(world,'Copa Libertadores · Fase 3','South America',[],startWeek+4,lib,{allowEmpty:true,waitingForRoute:true,dropLimit:2});
    const libPhase2=createInternationalQualification(world,'Copa Libertadores · Fase 2','South America',libPhase2Direct,startWeek+2,libPhase3,{waitingForRoute:true});
    createInternationalQualification(world,'Copa Libertadores · Fase 1','South America',libPhase1Teams,startWeek,libPhase2);

    const sudSlots={'Аргентина':6,'Бразилия':6,'Боливия':4,'Чили':4,'Колумбия':4,'Эквадор':4,'Парагвай':4,'Перу':4,'Уругвай':4,'Венесуэла':4};
    const sudFirstPhaseTeams=takeDistributed(sa,sudSlots,claimed);
    const sud=createInternationalParent(world,'Copa Sudamericana','South America',startWeek+9,{direct:[],groupStage:false,requiredExternalDrops:10});
    const sudFirstPhase=createInternationalQualification(world,'Copa Sudamericana · Primera fase','South America',sudFirstPhaseTeams,startWeek+3,sud,{drawLabel:'Primera fase · 44 клубов'});
    if(lib){lib.externalDropTargetCompetitionId=sud?.id||null;}
    if(libPhase3&&sud){libPhase3.dropTargetCompetitionId=sud.id;}
    mark('Copa Libertadores',libDirect.concat(libPhase2Direct,libPhase1Teams),'Квоты ассоциаций · три предварительные фазы');
    mark('Copa Sudamericana',sudFirstPhaseTeams,'Национальные квоты · Primera fase');
    // CAF: 32-team Champions League qualification. All 16 losers enter the Confederation Cup play-off.
    const afr=internationalAssociationRecords(world,'Africa',['Египет','Марокко','Тунис','Алжир','ЮАР','Нигерия','Гана','ДР Конго','Судан','Замбия','Ангола','Танзания','Кения','Кот-д\'Ивуар']);
    const cafClTeams=fillFromAssociations(afr,claimed,32,0),cafCl=createInternationalParent(world,'CAF Champions League','Africa',startWeek+2,{direct:[],groupStage:true});
    const cafCcTeams=fillCupWinnersThenLeague(world,afr,claimed,16,1),cafCc=createInternationalParent(world,'CAF Confederation Cup','Africa',startWeek+4,{direct:[],groupStage:true});
    if(cafCl){createInternationalQualification(world,'CAF Champions League · Раунд 1','Africa',cafClTeams,startWeek+2,cafCl,{dropTarget:null});}
    if(cafCc){createInternationalQualification(world,'CAF Confederation Cup · Раунд 1','Africa',cafCcTeams,startWeek+4,cafCc,{waitingForDrop:true,requiredParticipants:32});}
    // Attach Champions League qualifier losers to the Confederation Cup qualifying play-off.
    const cafClQual=world.competitions.find(c=>c.name==='CAF Champions League · Раунд 1'&&c.season===world.season);
    if(cafClQual&&cafCc){cafClQual.dropTargetCompetitionId=world.competitions.find(c=>c.name==='CAF Confederation Cup · Раунд 1'&&c.season===world.season)?.id||null;}
    mark('CAF Champions League',cafClTeams,'Чемпионат страны / квалификация');mark('CAF Confederation Cup',cafCcTeams,'Национальная лига / кубок');
    // AFC: two ACL qualifying paths; losses from the lower-ranked path move to the AFC Cup.
    const afc=internationalAssociationRecords(world,'Asia',['Япония','Южная Корея','Саудовская Аравия','Иран','Китай','Австралия','ОАЭ','Катар','Узбекистан','Ирак','Таиланд','Малайзия','Индия','Индонезия','Вьетнам']);
    const aclDirect=fillFromAssociations(afc,claimed,24,0),aclHigh=fillFromAssociations(afc,claimed,8,1),aclLow=fillFromAssociations(afc,claimed,8,2);
    const acl=createInternationalParent(world,'AFC Champions League','Asia',startWeek+2,{direct:aclDirect,groupStage:true});
    if(acl){createInternationalQualification(world,'AFC Champions League · Квалификация верхнего пути','Asia',aclHigh,startWeek+2,acl);createInternationalQualification(world,'AFC Champions League · Квалификация нижнего пути','Asia',aclLow,startWeek+2,acl,{dropTarget:null});}
    const afcCupDirect=fillCupWinnersThenLeague(world,afc,claimed,12,3),afcCup=createInternationalParent(world,'AFC Cup','Asia',startWeek+4,{direct:afcCupDirect,groupStage:true});
    const aclLowQ=world.competitions.find(c=>c.name==='AFC Champions League · Квалификация нижнего пути'&&c.season===world.season);if(aclLowQ&&afcCup)aclLowQ.dropTargetCompetitionId=afcCup.id;
    mark('AFC Champions League',aclDirect.concat(aclHigh,aclLow),'Места ассоциаций / квалификация');mark('AFC Cup',afcCupDirect,'Следующие места ассоциаций');
    // CONCACAF 2019: two distinct knockout competitions; no shared starting entries.
    const conc=internationalAssociationRecords(world,'North America',['Мексика','США','Коста-Рика','Гондурас','Панама','Гватемала','Сальвадор','Канада','Ямайка','Тринидад и Тобаго']);
    const ccl=fillFromAssociations(conc,claimed,16,0),league=fillCupWinnersThenLeague(world,conc,claimed,16,1);
    const cclComp=createScheduledCompetition(world,'CONCACAF Champions League','continental','North America',ccl,startWeek+2,7,false,32);
    const concLeague=createScheduledCompetition(world,'CONCACAF League','continental','North America',league,startWeek+4,7,false,32);
    if(cclComp) cclComp.accessModel='association-slots-2018';if(concLeague)concLeague.accessModel='association-slots-2018';mark('CONCACAF Champions League',ccl,'Национальная лига');mark('CONCACAF League',league,'Следующие места ассоциаций');
    // OFC: 16 clubs drawn from national champions and next eligible league places.
    const ofc=internationalAssociationRecords(world,'Oceania',['Новая Зеландия','Фиджи','Новая Каледония','Таити','Соломоновы Острова','Вануату','Папуа — Новая Гвинея']);
    const ofcTeams=fillFromAssociations(ofc,claimed,16,0);const ofcComp=createScheduledCompetition(world,'OFC Champions League','continental','Oceania',ofcTeams,startWeek+3,7,true,32);
    if(ofcComp){ofcComp.groupStageEnabled=true;createCompetitionGroupStage(world,ofcComp,startWeek+2);ofcComp.accessModel='association-slots-2018';}mark('OFC Champions League',ofcTeams,'Чемпионаты ассоциаций');
    registerInitialInternationalTickets(world,allocations);
    return world.competitions;
  }

  function initializeSeasonCompetitions(world,reset=false){
    if(!world.competitions)world.competitions=[];world.drawHistory=Array.isArray(world.drawHistory)?world.drawHistory:[];
    if(!reset&&world.competitions.some(c=>c.season===world.season))return world.competitions;
    if(reset){world.competitions=world.competitions.filter(c=>c.season!==world.season);world.drawHistory=world.drawHistory.filter(d=>d.season!==world.season);}
    const topByCountry=new Map();D.leagues.forEach(l=>{const old=topByCountry.get(l.country);if(!old||l.teams.length>old.teams.length)topByCountry.set(l.country,l);});
    let domesticIndex=0;
    (D.cups||[]).forEach(row=>{const [name,country]=row;const all=world.clubs.filter(c=>c.country===country).sort((a,b)=>(b.power+(world.countryCoefficients?.[country]?.current||0)*.04)-(a.power+(world.countryCoefficients?.[country]?.current||0)*.04));if(all.length>=4){createDomesticCupWithQualifiers(world,name,country,all,8+(domesticIndex%5));domesticIndex++;}});
    const seasonStart=Number(String(world.season||'').slice(0,4))||2018;
    if(seasonStart>=2024){
      const regional=(region)=>world.clubs.filter(c=>c.region===region).sort((a,b)=>{const ca=world.countryCoefficients?.[a.country]?.current||0,cb=world.countryCoefficients?.[b.country]?.current||0;return (b.power+cb*.16)-(a.power+ca*.16);});
      const eu=regional('Europe');const ucl=createScheduledCompetition(world,'UEFA Champions League','continental','Europe',eu.slice(0,36),4,1,true,36);if(ucl){ucl.status='league-phase';ucl.leaguePhase=true;ucl.twoLegged=true;if(!createUclLeagueFixtures(ucl)){world.competitions=world.competitions.filter(c=>c.id!==ucl.id);createContinentalWithQualifiers(world,'UEFA Champions League','Europe',eu.slice(0,48),4);}}
      createContinentalWithQualifiers(world,'UEFA Europa League','Europe',eu.slice(48,96),5);createContinentalWithQualifiers(world,'UEFA Conference League','Europe',eu.slice(96,144),6);
      createContinentalWithQualifiers(world,'Copa Libertadores','South America',regional('South America').slice(0,48),7);createContinentalWithQualifiers(world,'CONCACAF Champions Cup','North America',regional('North America').slice(0,48),8);createContinentalWithQualifiers(world,'CAF Champions League','Africa',regional('Africa').slice(0,48),9);createContinentalWithQualifiers(world,'AFC Champions League','Asia',regional('Asia').slice(0,48),10);createContinentalWithQualifiers(world,'OFC Champions League','Oceania',regional('Oceania').slice(0,32),11);
    }else initializeAssociationBasedCompetitions2018(world,4);
    return world.competitions;
  }
  function competitionStage(teamCount){const target=knockoutTargetSize(teamCount);return target>=32?'1/16 финала':target>=16?'1/8 финала':target>=8?'Четвертьфинал':target>=4?'Полуфинал':'Финал';}
  function createCompetitionGroupStage(world,comp,week){
    const clubIndex=getClubIndex(world),teams=(comp.teamIds||[]).map(id=>clubIndex.get(id)).filter(Boolean);
    const groupCount=Math.floor(teams.length/4);if(groupCount<2)return false;
    const sorted=teams.slice().sort((a,b)=>(b.power||0)-(a.power||0));
    const pots=Array.from({length:4},(_,i)=>shuffleDraw(sorted.slice(i*groupCount,(i+1)*groupCount)));
    const groups=Array.from({length:groupCount},(_,i)=>({name:String.fromCharCode(65+i),teamIds:[],table:[]}));
    groups.forEach((g,gi)=>pots.forEach(pot=>{const team=pot[gi];if(team){g.teamIds.push(team.id);g.table.push({id:team.id,name:team.name,played:0,wins:0,draws:0,losses:0,gf:0,ga:0,gd:0,points:0});}}));
    const rounds=Array.from({length:6},()=>[]);
    groups.forEach(g=>makeFixtures(g.teamIds).forEach((fixtures,ri)=>fixtures.forEach(f=>rounds[ri].push({...f,group:g.name}))));
    comp.groupStageGroups=groups;comp.groupFixtures=rounds;comp.groupRound=0;comp.status='group-stage';comp.nextWeek=(Number(week)||Number(world.calendarWeek)||0)+1;comp.roundNumber=0;comp.leg=1;comp.firstLegs=[];comp.drawPairs=null;
    const draw=recordDraw(world,{type:'club-groups',competitionId:comp.id,competitionName:comp.name,region:comp.region||'',stage:'Жеребьёвка группового этапа',week:world.calendarWeek||0,format:`${groups.length} групп · по 4 клуба · первые места выходят в плей-офф`,groups:groups.map(g=>({name:g.name,teams:g.teamIds.map(id=>{const c=clubIndex.get(id);return {id:c.id,name:c.name,power:c.power};})})),participants:teams.map(t=>({id:t.id,name:t.name,country:t.country}))});
    comp.groupDrawId=draw.id;return true;
  }
  function createUclLeagueFixtures(comp){
    const ids=(comp.teamIds||[]).slice();
    if(ids.length!==36)return false;
    comp.leaguePhaseParticipants=ids.slice();
    const played=new Set(),homeCounts=new Map(ids.map(id=>[id,0])),rounds=[];
    for(let round=0;round<8;round++){
      let pairs=null;
      for(let attempt=0;attempt<500&&!pairs;attempt++){
        const order=shuffleDraw(ids),candidate=[],seenThisRound=new Set();let valid=true;
        for(let i=0;i<order.length;i+=2){
          const a=order[i],b=order[i+1],key=[a,b].sort().join('|');
          if(!a||!b||played.has(key)||seenThisRound.has(key)){valid=false;break;}
          candidate.push([a,b]);seenThisRound.add(key);
        }
        if(valid)pairs=candidate;
      }
      if(!pairs)return false;
      const fixtures=pairs.map(([a,b],index)=>{
        const ah=homeCounts.get(a)||0,bh=homeCounts.get(b)||0;
        const home=ah<bh?a:bh<ah?b:(Math.random()<.5?a:b),away=home===a?b:a;
        homeCounts.set(home,(homeCounts.get(home)||0)+1);played.add([a,b].sort().join('|'));
        return {home,away,round:round+1};
      });
      rounds.push(fixtures);
    }
    comp.leagueFixtures=rounds;comp.leagueRound=0;
    comp.leagueTable=ids.map(id=>({id,played:0,wins:0,draws:0,losses:0,gf:0,ga:0,gd:0,points:0}));
    return true;
  }
  function simulateUclLeagueRound(world,comp,week,opts,playersByClub,coefficientEntrants){
    const fixtures=comp.leagueFixtures?.[comp.leagueRound]||[],clubIndex=getClubIndex(world),played=[];
    fixtures.forEach(f=>{
      const result=simulateMatch(world,{home:f.home,away:f.away,tournamentId:comp.id,tournamentName:comp.name,stage:'League phase',round:f.round},{...opts,_playersByClub:playersByClub});
      if(!result)return;
      recordCompetitionCoefficient(world,comp,result,coefficientEntrants);
      comp.results.unshift(result.id);comp.matchLog=comp.matchLog||[];comp.matchLog.unshift(compactCompetitionMatch(result));played.push(result);
      const h=comp.leagueTable.find(x=>x.id===f.home),a=comp.leagueTable.find(x=>x.id===f.away);if(!h||!a)return;
      h.played++;a.played++;h.gf+=result.homeGoals;h.ga+=result.awayGoals;a.gf+=result.awayGoals;a.ga+=result.homeGoals;
      if(result.homeGoals>result.awayGoals){h.wins++;h.points+=3;a.losses++;}
      else if(result.awayGoals>result.homeGoals){a.wins++;a.points+=3;h.losses++;}
      else{h.draws++;a.draws++;h.points++;a.points++;}
      h.gd=h.gf-h.ga;a.gd=a.gf-a.ga;
    });
    comp.leagueRound=(comp.leagueRound||0)+1;comp.nextWeek=week+1;
    if(comp.leagueRound>=8){
      const table=comp.leagueTable.slice().sort((a,b)=>b.points-a.points||b.gd-a.gd||b.gf-a.gf||(clubIndex.get(b.id)?.power||0)-(clubIndex.get(a.id)?.power||0));
      comp.leaguePhaseTable=table.map((x,i)=>({...x,place:i+1,name:clubIndex.get(x.id)?.name||'—'}));
      const direct=table.slice(0,8).map(x=>x.id),seeded=table.slice(8,16),unseeded=table.slice(16,24);
      const playoffPairs=[];
      for(let i=0;i<8;i++){
        const high=seeded[i],low=unseeded[7-i];if(high&&low)playoffPairs.push([low.id,high.id]);
      }
      comp.directTeamIds=direct;comp.teamIds=playoffPairs.flat();comp.participantIds=comp.teamIds.slice();
      comp.drawPairs=playoffPairs;comp.drawByeIds=[];comp.drawRound=0;comp.roundNumber=0;comp.leg=1;comp.firstLegs=[];comp.twoLegged=true;comp.playoffPhase=true;comp.status='upcoming';comp.nextWeek=week+2;
      const pairRows=playoffPairs.map(([low,high])=>({aId:low,a:clubIndex.get(low)?.name||'—',bId:high,b:clubIndex.get(high)?.name||'—'}));
      recordDraw(world,{type:'club-international',competitionId:comp.id,competitionName:comp.name,region:'Europe',stage:'Жеребьёвка стыковых матчей за выход в 1/8 финала',format:'Места 9–16 против мест 17–24 · два матча · ответная игра у сеяной команды',pairs:pairRows,participants:table.slice(8,24).map(x=>({id:x.id,name:clubIndex.get(x.id)?.name||'—',country:clubIndex.get(x.id)?.country||''}))});
      recordDraw(world,{type:'club-international',competitionId:comp.id,competitionName:comp.name,region:'Europe',stage:'Итоговая таблица League phase',format:'36 клубов · 8 матчей на команду · места 1–8 выходят в 1/8 финала · места 9–24 играют стыковые матчи',groups:[{name:'League phase',teams:table.map(x=>({id:x.id,name:clubIndex.get(x.id)?.name||'—',power:clubIndex.get(x.id)?.power||0}))}],tables:[{name:'League phase',table:comp.leaguePhaseTable.map(x=>({place:x.place,name:x.name,played:x.played,wins:x.wins,draws:x.draws,losses:x.losses,gf:x.gf,ga:x.ga,gd:x.gd,points:x.points}))}],participants:table.map(x=>({id:x.id,name:clubIndex.get(x.id)?.name||'—',country:clubIndex.get(x.id)?.country||''}))});
      comp.leaguePhaseComplete=true;
    }
    return played;
  }
  function completeCompetitionGroupStage(world,comp,week){
    const clubIndex=getClubIndex(world),groups=comp.groupStageGroups||[];
    groups.forEach(g=>{g.table.sort((a,b)=>b.points-a.points||b.gd-a.gd||b.gf-a.gf||(clubIndex.get(b.id)?.power||0)-(clubIndex.get(a.id)?.power||0));g.table.forEach((r,i)=>r.place=i+1);});
    const groupDraw=(world.drawHistory||[]).find(d=>d.id===comp.groupDrawId);if(groupDraw)groupDraw.tables=groups.map(g=>({name:g.name,table:g.table.map(x=>({...x}))}));
    let qualified=groups.flatMap(g=>g.table.slice(0,2).map(x=>x.id));
    if(groups.length===6&&qualified.length===12){const third=groups.map(g=>g.table[2]).filter(Boolean).sort((a,b)=>b.points-a.points||b.gd-a.gd||b.gf-a.gf);qualified.push(...third.slice(0,4).map(x=>x.id));}
    if(comp.crossDropSourceId){const source=(world.competitions||[]).find(c=>c.id===comp.crossDropSourceId);const third=(source?.groupStageGroups||[]).map(g=>g.table?.find(x=>x.place===3)||g.table?.[2]).filter(Boolean).sort((a,b)=>b.points-a.points||b.gd-a.gd||b.gf-a.gf);qualified.push(...third.slice(0,8).map(x=>x.id));comp.crossDropTeamIds=third.slice(0,8).map(x=>x.id);}
    if(comp.externalDropTargetCompetitionId){const third=groups.map(g=>g.table?.find(x=>x.place===3)||g.table?.[2]).filter(Boolean).sort((a,b)=>b.points-a.points||b.gd-a.gd||b.gf-a.gf).slice(0,8);comp.externalDropTeamIds=third.map(x=>x.id);receiveInternationalDrops(world,comp.externalDropTargetCompetitionId,comp.externalDropTeamIds,{id:comp.id,name:`${comp.name} · Групповой этап`},week);}
    comp.teamIds=[...new Set(qualified)];comp.participantIds=comp.teamIds.slice();comp.status='upcoming';comp.groupStageComplete=true;comp.groupCompletedWeek=week;comp.groupRound=6;comp.nextWeek=week+comp.interval;comp.roundNumber=0;comp.leg=1;comp.firstLegs=[];comp.drawPairs=null;comp.drawByeIds=[];
    if(comp.teamIds.length<=1)completeCompetition(world,comp,comp.teamIds[0]);else createCompetitionDraw(world,comp,competitionStage(comp.teamIds.length));
  }
  function simulateCompetitionGroupRound(world,comp,week,opts,playersByClub,coefficientEntrants){
    const fixtures=comp.groupFixtures?.[comp.groupRound]||[],clubIndex=getClubIndex(world),played=[];
    fixtures.forEach(f=>{
      const result=simulateMatch(world,{home:f.home,away:f.away,tournamentId:comp.id,tournamentName:comp.name,stage:'Групповой этап',group:f.group},{...opts,_playersByClub:playersByClub});if(!result)return;
      result.group=f.group;recordCompetitionCoefficient(world,comp,result,coefficientEntrants);comp.results.unshift(result.id);comp.matchLog=comp.matchLog||[];comp.matchLog.unshift(compactCompetitionMatch(result));played.push(result);
      const group=comp.groupStageGroups.find(g=>g.name===f.group);if(!group)return;const h=group.table.find(x=>x.id===f.home),a=group.table.find(x=>x.id===f.away);if(!h||!a)return;
      h.played++;a.played++;h.gf+=result.homeGoals;h.ga+=result.awayGoals;a.gf+=result.awayGoals;a.ga+=result.homeGoals;
      if(result.homeGoals>result.awayGoals){h.wins++;h.points+=3;a.losses++;}else if(result.awayGoals>result.homeGoals){a.wins++;a.points+=3;h.losses++;}else{h.draws++;a.draws++;h.points++;a.points++;}
      h.gd=h.gf-h.ga;a.gd=a.gf-a.ga;
    });
    comp.groupRound=(comp.groupRound||0)+1;comp.nextWeek=week+1;
    if(comp.groupRound>=6)completeCompetitionGroupStage(world,comp,week);
    return played;
  }
  function pairCompetitionTeams(world,ids,comp=null){
    const valid=(ids||[]).map(id=>world.clubs.find(c=>c.id===id)).filter(Boolean);
    if(comp&&Array.isArray(comp.drawPairs)&&comp.drawRound===(comp.roundNumber||0)&&comp.drawPairs.length){
      const pairs=comp.drawPairs.map(pair=>pair.map(id=>world.clubs.find(c=>c.id===id)).filter(Boolean)).filter(pair=>pair.length===2);
      if(pairs.length)return pairs.map(([a,b])=>({a,b}));
    }
    const {pairs,byes}=buildKnockoutPairing(valid);
    if(comp){comp.drawPairs=pairs.map(([a,b])=>[a.id,b.id]);comp.drawByeIds=byes.map(t=>t.id);comp.drawRound=comp.roundNumber||0;comp.drawStage=competitionDrawStage(comp);recordDraw(world,{type:comp.qualificationOnly?'club-qualification':comp.kind==='continental'?'club-international':'club',competitionId:comp.id,competitionName:comp.name,region:comp.region||'',stage:comp.drawStage,roundNumber:comp.roundNumber||0,week:world.calendarWeek||0,pairs:pairs.map(([a,b])=>({aId:a.id,a:a.name,bId:b.id,b:b.name})),byes:byes.map(t=>({id:t.id,name:t.name})),bye:byes.length===1?{id:byes[0].id,name:byes[0].name}:null,participants:valid.map(t=>({id:t.id,name:t.name,country:t.country}))});}
    return pairs.map(([a,b])=>({a,b}));
  }
  function addPlayerTrophy(player,entry){
    if(!player)return;
    if(!Array.isArray(player.trophies))player.trophies=[];
    const key=`${entry.season}|${entry.name}|${entry.category||'award'}`;
    if(player.trophies.some(x=>`${x.season}|${x.name}|${x.category||'award'}`===key))return;
    player.trophies.unshift({...entry,id:entry.id||uid('ptrophy')});
    if(player.trophies.length>80)player.trophies.length=80;
  }
  function awardClubPlayers(world,club,name,category='leagues'){
    if(!club)return 0;
    let count=0;
    const squad=getSquadIndex(world).get(club.id)||[];
    for(const p of squad){
      if(p.isRetired)continue;
      addPlayerTrophy(p,{name,winner:club.name,season:world.season,category,kind:'club'});count++;
    }
    return count;
  }
  function completeCompetition(world,comp,winnerId){
    if(comp.qualificationOnly){
      comp.status='completed';comp.completedAt=Date.now();comp.qualifiedTeamIds=[];
      const parent=(world.competitions||[]).find(c=>c.id===comp.parentCompetitionId);
      if(parent){const winners=(comp.qualifiedTeamIds||[]);parent.teamIds=[...new Set([...(parent.directTeamIds||[]),...winners])];parent.participantIds=parent.teamIds.slice();parent.status='upcoming';parent.nextWeek=Math.max(Number(parent.startWeek)||4,(Number(comp.completedWeek)||world.calendarWeek||0)+1);parent.roundNumber=0;parent.leg=1;parent.firstLegs=[];createCompetitionDraw(world,parent,'Жеребьёвка основного этапа');addNews(world,'club',`${parent.name}: завершена квалификация`,`В основной этап вышли ${winners.length} клубов из квалификации. Всего участников: ${parent.teamIds.length}.`);}
      return;
    }
    const winner=world.clubs.find(c=>c.id===winnerId);comp.status='completed';comp.winnerId=winnerId;comp.winnerName=winner?.name||'—';comp.completedAt=Date.now();
    if(winner){const category=comp.kind==='domestic'?'cups':'international-clubs';world.trophies.unshift({id:uid('trophy'),name:comp.name,winner:winner.name,winnerClubId:winner.id,season:world.season,type:comp.kind,category});world.awards.unshift({id:uid('award'),type:'Победитель турнира',winner:winner.name,winnerClubId:winner.id,detail:comp.name,season:world.season,competitionId:comp.id,competitionName:comp.name,category});awardClubPlayers(world,winner,comp.name,category);
      const region=comp.region||winner.region;world.clubCoefficients[winner.id]=(world.clubCoefficients[winner.id]||0)+(comp.name.includes('Champions League')||comp.name==='Copa Libertadores'?4:2.5);
      if(comp.kind==='continental'&&region){const country=winner.country;world.countryCoefficients[country]=world.countryCoefficients[country]||{current:0,region};world.countryCoefficients[country].current=Number(((world.countryCoefficients[country].current||0)+2.2).toFixed(3));}
      addNews(world,'club',`${winner.name} выиграл ${comp.name}`,`${winner.name} стал победителем ${comp.name} в сезоне ${world.season}.`);
    }
  }
  function completeQualification(world,comp,winners,week,losers=[]){
    comp.status='completed';comp.completedAt=Date.now();comp.completedWeek=week;comp.qualifiedTeamIds=winners.slice();comp.eliminatedTeamIds=losers.slice();
    const parent=(world.competitions||[]).find(c=>c.id===comp.parentCompetitionId);
    if(parent){
      parent.qualifiedRouteTeamIds=[...new Set([...(parent.qualifiedRouteTeamIds||[]),...winners])];
      parent.qualificationRoutesRemaining=Math.max(0,(Number(parent.qualificationRoutesRemaining)||1)-1);
      parent.teamIds=[...new Set([...(parent.directTeamIds||[]),...parent.qualifiedRouteTeamIds])];parent.participantIds=parent.teamIds.slice();
      if(parent.qualificationRoutesRemaining===0){activateInternationalParent(world,parent,week);}
      else parent.status='waiting-qualification';
    }
    if(comp.dropTargetCompetitionId){
      let dropLosers=losers.slice();
      if(Number(comp.dropLimit)>0&&dropLosers.length>Number(comp.dropLimit)){
        const stats=new Map();(comp.matchLog||[]).forEach(m=>{if(!m.homeId||!m.awayId)return;for(const [id,gf,ga] of [[m.homeId,Number(m.homeGoals)||0,Number(m.awayGoals)||0],[m.awayId,Number(m.awayGoals)||0,Number(m.homeGoals)||0]]){const st=stats.get(id)||{gf:0,ga:0};st.gf+=gf;st.ga+=ga;stats.set(id,st);}});
        dropLosers=dropLosers.sort((a,b)=>{const A=stats.get(a)||{gf:0,ga:0},B=stats.get(b)||{gf:0,ga:0};return (B.gf-B.ga)-(A.gf-A.ga)||B.gf-A.gf||(getClubIndex(world).get(b)?.power||0)-(getClubIndex(world).get(a)?.power||0);}).slice(0,Number(comp.dropLimit));
      }
      receiveInternationalDrops(world,comp.dropTargetCompetitionId,dropLosers,comp,week);
    }
  }
  function recordCompetitionCoefficient(world,comp,result,entrantCounts){
    if(!comp||!(comp.kind==='continental'||comp.coefficientEligible)||comp.qualificationOnly===false&&comp.kind==='qualification')return;
    const clubIndex=getClubIndex(world);
    const home=clubIndex.get(result.homeId),away=clubIndex.get(result.awayId);if(!home||!away)return;
    const hg=Number(result.homeGoals)||0,ag=Number(result.awayGoals)||0;
    const homePoints=hg>ag?2:hg===ag?1:0,awayPoints=ag>hg?2:ag===hg?1:0;
    world.clubCoefficients[home.id]=(Number(world.clubCoefficients[home.id])||0)+homePoints*.28;
    world.clubCoefficients[away.id]=(Number(world.clubCoefficients[away.id])||0)+awayPoints*.28;
    const homeDenom=Math.max(1,entrantCounts?.get(home.country)||1),awayDenom=Math.max(1,entrantCounts?.get(away.country)||1);
    const h=world.countryCoefficients[home.country]||(world.countryCoefficients[home.country]={current:0,history:[],region:home.region});
    const a=world.countryCoefficients[away.country]||(world.countryCoefficients[away.country]={current:0,history:[],region:away.region});
    h.current=Number(((Number(h.current)||0)+homePoints/homeDenom).toFixed(3));
    a.current=Number(((Number(a.current)||0)+awayPoints/awayDenom).toFixed(3));
  }
  function buildCoefficientEntrantCounts(world){
    const byCountry=new Map(),ids=new Set();
    (world.competitions||[]).filter(c=>c.kind==='continental'||c.coefficientEligible).forEach(c=>(c.teamIds||[]).forEach(id=>ids.add(id)));
    const clubIndex=getClubIndex(world);
    ids.forEach(id=>{const c=clubIndex.get(id);if(!c)return;byCountry.set(c.country,(byCountry.get(c.country)||0)+1);});
    return byCountry;
  }
  function finalizeCoefficientSeason(world){
    initCountryCoefficients(world);if(world.coefficientHistorySeason===world.season)return;
    Object.entries(world.countryCoefficients).forEach(([country,c])=>{c.history=Array.isArray(c.history)?c.history:[];c.history.unshift({season:world.season,coefficient:Number((Number(c.current)||0).toFixed(3))});c.history=c.history.slice(0,5);});
    world.clubCoefficientHistory=world.clubCoefficientHistory||{};
    world.clubs.forEach(club=>{const key=club.id,arr=world.clubCoefficientHistory[key]||[];arr.unshift({season:world.season,coefficient:Number((Number(world.clubCoefficients[key])||0).toFixed(3))});world.clubCoefficientHistory[key]=arr.slice(0,5);});
    world.coefficientHistorySeason=world.season;return true;
  }
  function simulateExtraTime(result,home,away){
    const homePower=Number(home?.power)||60,awayPower=Number(away?.power)||60;
    const hRate=clamp(.20+(homePower-awayPower)/150,.06,.42),aRate=clamp(.20+(awayPower-homePower)/150,.06,.42);
    const goals=rate=>Math.random()<rate?(Math.random()<.08?2:1):0;
    const hg=goals(hRate),ag=goals(aRate);
    result.extraTime={homeGoals:hg,awayGoals:ag};
    result.homeGoals=Number(result.homeGoals||0)+hg;result.awayGoals=Number(result.awayGoals||0)+ag;
    if(hg)result.events.push({minute:rand(91,120),text:`Дополнительное время: гол ${home.name}`,type:'goal',team:'home'});
    if(ag)result.events.push({minute:rand(91,120),text:`Дополнительное время: гол ${away.name}`,type:'goal',team:'away'});
    result.events.sort((a,b)=>(a.minute||0)-(b.minute||0));
    return result;
  }
  function simulatePenaltyShootout(home,away){
    const delta=(Number(home?.power)||60)-(Number(away?.power)||60);
    const homeChance=clamp(.75+delta/350,.66,.83),awayChance=clamp(.75-delta/350,.66,.83);
    let h=0,a=0,hk=0,ak=0;
    for(let i=0;i<5;i++){hk++;ak++;if(Math.random()<homeChance)h++;if(Math.random()<awayChance)a++;}
    let sudden=0;
    while(h===a&&sudden<20){hk++;ak++;if(Math.random()<homeChance)h++;if(Math.random()<awayChance)a++;sudden++;}
    if(h===a){if(Math.random()<homeChance)h++;else a++;}
    return {score:`${h}:${a}`,home:h,away:a,winnerId:h>a?home.id:away.id,winnerName:h>a?home.name:away.name,kicks:Math.max(hk,ak)};
  }
  function decideSingleMatchWinner(result,home,away){
    if(Number(result.homeGoals)===Number(result.awayGoals))simulateExtraTime(result,home,away);
    if(Number(result.homeGoals)===Number(result.awayGoals)){
      const shootout=simulatePenaltyShootout(home,away);result.penalties=shootout.score;result.penaltyWinner=shootout.winnerName;result.penaltyWinnerId=shootout.winnerId;result.winnerId=shootout.winnerId;
    }else result.winnerId=Number(result.homeGoals)>Number(result.awayGoals)?home.id:away.id;
    return result.winnerId;
  }
  function simulateScheduledCompetitions(world,week,opts,playersByClub){
    if((world.competitions||[]).some(c=>c.kind==='continental'||c.coefficientEligible))initCountryCoefficients(world);
    const played=[],coefficientEntrants=buildCoefficientEntrantCounts(world);
    for(const comp of world.competitions||[]){
      if(comp.status==='completed'||comp.status==='waiting-qualification'||week<comp.nextWeek)continue;
      if(comp.status==='group-stage'){
        played.push(...simulateCompetitionGroupRound(world,comp,week,opts,playersByClub,coefficientEntrants));
        continue;
      }
      if(comp.status==='league-phase'){
        played.push(...simulateUclLeagueRound(world,comp,week,opts,playersByClub,coefficientEntrants));
        continue;
      }
      const stage=comp.playoffPhase?'Стыковые матчи за выход в 1/8 финала':(comp.qualificationOnly?'Раунд квалификации':competitionStage(comp.teamIds.length));
      const pairs=pairCompetitionTeams(world,comp.teamIds,comp);
      if(!pairs.length){comp.status='completed';continue;}
      const finalRound=comp.teamIds.length===2;
      const useLegs=comp.twoLegged&&!finalRound;
      if(useLegs&&comp.leg===1){
        comp.firstLegs=[];
        pairs.forEach(pair=>{
          const fixture={home:pair.a.id,away:pair.b.id,tournamentId:comp.id,tournamentName:comp.name,stage,leg:1};
          const result=simulateMatch(world,fixture,{...opts,_playersByClub:playersByClub});if(!result)return;
          recordCompetitionCoefficient(world,comp,result,coefficientEntrants);comp.firstLegs.push({a:pair.a.id,b:pair.b.id,aGoals:result.homeGoals,bGoals:result.awayGoals,homeLegResultId:result.id});comp.results.unshift(result.id);comp.matchLog=comp.matchLog||[];comp.matchLog.unshift(compactCompetitionMatch(result));played.push(result);
        });
        comp.leg=2;comp.nextWeek=week+2;
      }else{
        const winners=[...(comp.drawByeIds||[])],losers=[];
        pairs.forEach(pair=>{
          let winnerId=null;
          if(useLegs&&comp.leg===2){
            const first=comp.firstLegs.find(x=>x.a===pair.a.id&&x.b===pair.b.id);if(!first)return;
            const fixture={home:pair.b.id,away:pair.a.id,tournamentId:comp.id,tournamentName:comp.name,stage,leg:2};
            const result=simulateMatch(world,fixture,{...opts,_playersByClub:playersByClub});if(!result)return;
            result.leg=2;result.stage=stage;
            let aTotal=first.aGoals+result.awayGoals,bTotal=first.bGoals+result.homeGoals;
            if(aTotal===bTotal){simulateExtraTime(result,pair.b,pair.a);aTotal=first.aGoals+result.awayGoals;bTotal=first.bGoals+result.homeGoals;}
            result.aggregate=`${aTotal}:${bTotal}`;
            if(aTotal===bTotal){const shootout=simulatePenaltyShootout(pair.b,pair.a);result.penalties=shootout.score;result.penaltyWinner=shootout.winnerName;result.penaltyWinnerId=shootout.winnerId;winnerId=shootout.winnerId;}
            else winnerId=aTotal>bTotal?pair.a.id:pair.b.id;
            result.winnerId=winnerId;recordCompetitionCoefficient(world,comp,result,coefficientEntrants);comp.results.unshift(result.id);comp.matchLog=comp.matchLog||[];comp.matchLog.unshift(compactCompetitionMatch(result));played.push(result);
          }else{
            const fixture={home:pair.a.id,away:pair.b.id,tournamentId:comp.id,tournamentName:comp.name,stage,leg:1};
            const result=simulateMatch(world,fixture,{...opts,_playersByClub:playersByClub});if(!result)return;
            winnerId=decideSingleMatchWinner(result,pair.a,pair.b);recordCompetitionCoefficient(world,comp,result,coefficientEntrants);comp.results.unshift(result.id);comp.matchLog=comp.matchLog||[];comp.matchLog.unshift(compactCompetitionMatch(result));played.push(result);
          }
          if(winnerId){winners.push(winnerId);losers.push(winnerId===pair.a.id?pair.b.id:pair.a.id);}
        });
        if(comp.qualificationOnly){if(comp.stopAfterRound===undefined||comp.stopAfterRound===comp.roundNumber){completeQualification(world,comp,winners,week,losers);continue;}}
        if(comp.playoffPhase){
          comp.teamIds=[...(comp.directTeamIds||[]),...winners];comp.participantIds=comp.teamIds.slice();comp.playoffPhase=false;comp.roundNumber=0;comp.leg=1;comp.firstLegs=[];comp.drawPairs=null;comp.drawByeIds=[];comp.twoLegged=true;
          if(comp.teamIds.length<=1)completeCompetition(world,comp,comp.teamIds[0]);
          else {comp.nextWeek=week+comp.interval;createCompetitionDraw(world,comp,'Жеребьёвка 1/8 финала');}
          continue;
        }
        comp.teamIds=winners;comp.roundNumber++;comp.leg=1;comp.firstLegs=[];comp.drawPairs=null;comp.drawByeIds=[];
        if(comp.teamIds.length<=1){completeCompetition(world,comp,comp.teamIds[0]);}
        else {comp.nextWeek=week+comp.interval;createCompetitionDraw(world,comp,competitionStage(comp.teamIds.length));}
      }
    }
    return played;
  }
  function generateRequestedLoanOffers(world,player){
    const window=world.transferWindow,parent=getClubIndex(world).get(player?.clubId),request=player?.loanRequest;
    if(!window||window.status!=='open'||!parent||!player||player.isRetired||player.blockTransfers||player.loan||request?.status!=='pending')return [];
    world.transfers=world.transfers||[];dedupeTransferOffers(world);
    const activeOffers=world.transfers.filter(t=>t.playerId===player.id&&t.status==='offer'&&t.type==='loan'&&t.season===world.season&&t.windowPhase===window.phase);
    if(activeOffers.length>=3)return activeOffers.slice(0,3);
    const existingTargets=new Set(activeOffers.map(t=>t.toClubId));
    const equivalents=player.position==='ВРТ'?['ВРТ']:['ЦЗ','ЛЗ','ПЗ'].includes(player.position)?['ЦЗ','ЛЗ','ПЗ']:['ОПЗ','ЦП','АПЗ'].includes(player.position)?['ОПЗ','ЦП','АПЗ']:['ЛВ','ПВ','ФРВ','НАП'];
    const squadIndex=getSquadIndex(world),clubOfferLoad=new Map();
    world.transfers.filter(t=>t.status==='offer'&&t.season===world.season&&t.windowPhase===window.phase).forEach(t=>clubOfferLoad.set(t.toClubId,(clubOfferLoad.get(t.toClubId)||0)+1));
    const candidates=world.clubs.filter(c=>c.id!==parent.id&&!existingTargets.has(c.id)&&(clubOfferLoad.get(c.id)||0)<14).map(club=>{
      const squad=(squadIndex.get(club.id)||[]).filter(p=>!p.isRetired),positions=new Map(),groups=new Map([['GK',[]],['DEF',[]],['MID',[]],['ATT',[]]]);
      squad.forEach(p=>{positions.set(p.position,(positions.get(p.position)||0)+1);groups.get(playerPositionGroup(p.position)).push(p);});
      const info={size:squad.length,positions,groups};
      if(info.size>targetSquadSize(club)+2)return null;
      const need=clubPositionNeed(player,club,info,equivalents),gap=(Number(club.power)||55)-(Number(player.rating)||50);
      if(gap < -22 || gap > 15 || need.score<-.25)return null;
      const budget=Math.max(0,Number(club.budget??estimateClubBudget(club))||0),annualWage=estimateWeeklyWage(player.rating,player.age,club)*52/1_000_000;
      if(budget<Math.max(.05,annualWage*.18))return null;
      const sameCountry=club.country===parent.country,sameRegion=club.region===parent.region,nationalityFit=countryKey(player.nationality)===countryKey(club.country);
      const preferredCountry=request.mode==='custom'?String(request.preferredCountry||''):'';
      const preferredLeagueId=request.mode==='custom'?String(request.preferredLeagueId||''):'';
      if(preferredCountry&&countryKey(club.country)!==countryKey(preferredCountry))return null;
      if(preferredLeagueId&&String(club.leagueId||'')!==preferredLeagueId)return null;
      const score=request.mode==='random'?Math.random()*10:need.score*1.7+playerFitForClubStyle(player,club)+(sameCountry?.20:sameRegion?.08:0)+(nationalityFit?.18:0)-Math.abs(gap-1)*.055+leagueFinanceFactor(club)*.25-(clubOfferLoad.get(club.id)||0)*.30+Math.random()*.30;
      return {club,need,score};
    }).filter(Boolean).sort((a,b)=>b.score-a.score);
    const duration=clamp(Math.round(Number(request.loanSeasons)||0),0,2),share=clamp(Number.isFinite(Number(request.wageShare))?Number(request.wageShare):.60,0,1),returnYear=seasonStartYear(world.season)+duration;
    const rolePref=['Основа','Ротация','Резерв','Молодёжь'].includes(request.role)?request.role:null,created=[];
    for(const item of candidates){
      if(created.length>=3-activeOffers.length)break;
      const {club,need,score}=item,randomMode=request.mode==='random';
      const offerDuration=randomMode?rand(0,2):duration,offerShare=randomMode?pick([0,.25,.5,.6,.75,1]):share,offerFee=randomMode?Math.round(rand(0,Math.max(0.05,Number(player.value)||.5))*.05)*.05:Math.max(0,Number(request.loanFee)||0),offerBuyOption=randomMode?Math.random()<.18:!!request.buyOption,offerBuyFee=offerBuyOption?(randomMode?Math.max(.1,Number((Number(player.value)||1)*(rand(65,110)/100)).toFixed(2)):Math.max(0,Number(request.buyOptionFee)||0)):0;
      const offerReturnYear=seasonStartYear(world.season)+offerDuration,weekly=Math.round(estimateWeeklyWage(player.rating,player.age,parent)*offerShare/50)*50;
      const role= randomMode? (player.age<21?pick(['Молодёжь','Ротация','Резерв']):pick(['Основа','Ротация','Резерв'])) : (rolePref==='Молодёжь'&&player.age>=21?'Ротация':rolePref||suggestedTransferRole(player,club,need));
      const offer={id:uid('t'),playerId:player.id,playerName:player.name,fromClubId:parent.id,fromClub:parent.name,toClubId:club.id,toClub:club.name,fee:offerFee,wage:weekly,wageShare:offerShare,years:offerDuration+1,loanSeasons:offerDuration,returnSeasonYear:offerReturnYear,returnWeek:34,buyOption:offerBuyOption,buyOptionFee:offerBuyFee,buyOptionWage:Number(player.wage)||weekly,buyOptionYears:3,role,type:'loan',isLoan:true,contractTerms:normalizeContractTermsData({}),reason:randomMode?'Случайное предложение аренды':'Клуб подобрал вариант аренды по запросу футболиста',status:'offer',rating:player.rating,age:player.age,marketValue:player.value,contractYearsLeft:player.contractYears||0,windowPhase:window.phase,season:world.season,clubPower:club.power||0,playerInterest:Number(score.toFixed(2)),requestedByClubLoanRequest:true};
      world.transfers.unshift(offer);created.push(offer);existingTargets.add(club.id);clubOfferLoad.set(club.id,(clubOfferLoad.get(club.id)||0)+1);
    }
    request.lastScannedSeason=world.season;request.lastScannedPhase=window.phase;request.lastScannedWeek=Number(world.calendarWeek)||0;
    request.offersCreated=(Number(request.offersCreated)||0)+created.length;
    if(created.length)addNews(world,'transfer',`Клуб подобрал аренду для ${player.name}`,`После запроса футболиста поступило предложений: ${created.length}. Их можно обсудить в разделе контрактов.`,{playerId:player.id});
    return created;
  }
  function processPendingClubLoanRequests(world){
    const window=world.transferWindow;if(!window||window.status!=='open')return 0;
    let created=0,week=Number(world.calendarWeek)||0;
    (world.players||[]).forEach(p=>{
      const r=p.loanRequest;if(r?.status!=='pending')return;
      const sameWindow=r.lastScannedSeason===world.season&&r.lastScannedPhase===window.phase;
      const due=!sameWindow||week-Number(r.lastScannedWeek??-10)>=2;
      const active=world.transfers.filter(t=>t.playerId===p.id&&t.status==='offer'&&t.type==='loan'&&t.season===world.season&&t.windowPhase===window.phase&&t.requestedByClubLoanRequest).length;
      if(due&&active<3)created+=generateRequestedLoanOffers(world,p).length;
    });
    if(created)window.offersCreated=(Number(window.offersCreated)||0)+created;
    return created;
  }
  function requestClubLoan(world,playerId,options={}){
    const player=getPlayerIndex(world).get(playerId),parent=player&&getClubIndex(world).get(player.clubId);
    if(!player||player.isRetired)return {ok:false,reason:'Футболист недоступен для аренды'};
    if(player.loan)return {ok:false,reason:'Футболист уже находится в аренде'};
    if(player.blockTransfers)return {ok:false,reason:'Футболист запретил переходы'};
    if(!parent)return {ok:false,reason:'У футболиста нет клуба, который может оформить аренду'};
    if(player.loanRequest?.status==='pending')return {ok:false,reason:'Запрос на поиск аренды уже отправлен'};
    const mode=options.mode==='random'?'random':'custom';
    const request={status:'pending',mode,preferredCountry:mode==='custom'?String(options.preferredCountry||''):'',preferredLeagueId:mode==='custom'?String(options.preferredLeagueId||''): '',requestedSeason:world.season,requestedWeek:Number(world.calendarWeek)||0,loanSeasons:clamp(Math.round(Number(options.loanSeasons)||0),0,2),wageShare:clamp(Number.isFinite(Number(options.wageShare))?Number(options.wageShare):.60,0,1),loanFee:Math.max(0,Number(options.loanFee)||0),buyOption:!!options.buyOption,buyOptionFee:Math.max(0,Number(options.buyOptionFee)||0),role:['Основа','Ротация','Резерв','Молодёжь'].includes(options.role)?options.role:null,offersCreated:0};
    player.loanRequest=request;
    const offers=world.transferWindow?.status==='open'?generateRequestedLoanOffers(world,player):[];
    addNews(world,'transfer',`${player.name} попросил ${parent.name} найти клуб для аренды`,world.transferWindow?.status==='open'?(offers.length?`Клуб начал поиск команды. Уже поступило предложений: ${offers.length}.`:'Запрос принят; подходящие варианты будут искаться до закрытия окна.'):'Запрос зарегистрирован и будет обработан при открытии следующего трансферного окна.',{playerId:player.id});
    return {ok:true,offers,queued:world.transferWindow?.status!=='open'};
  }
  function cancelClubLoanRequest(world,playerId){
    const player=getPlayerIndex(world).get(playerId);if(!player?.loanRequest||player.loanRequest.status!=='pending')return {ok:false,reason:'Активного запроса на аренду нет'};
    player.loanRequest.status='cancelled';player.loanRequest.cancelledAtWeek=Number(world.calendarWeek)||0;
    (world.transfers||[]).filter(t=>t.playerId===player.id&&t.requestedByClubLoanRequest&&t.status==='offer').forEach(t=>{t.status='closed';t.closeReason='Запрос на поиск аренды отменён футболистом';});
    addNews(world,'transfer',`${player.name} отменил запрос на аренду`,'Поиск клуба для аренды остановлен.',{playerId:player.id});
    return {ok:true};
  }
  function openTransferWindow(world,phase='summer'){
    world.transferWindow={phase,status:'open',openedAtWeek:world.calendarWeek||0,season:world.season,offersCreated:0};
    const offers=generateSeasonTransfers(world),requested=[];
    (world.players||[]).filter(p=>p.loanRequest?.status==='pending').forEach(p=>requested.push(...generateRequestedLoanOffers(world,p)));
    world.transferWindow.offersCreated=offers.length+requested.length;
    addNews(world,'transfer',phase==='summer'?'Открыто летнее трансферное окно':'Открыто зимнее трансферное окно',`Клубы получили возможность вести переговоры и подписывать игроков. Предложений: ${world.transferWindow.offersCreated}.`);
    return [...offers,...requested];
  }
  function closeTransferWindow(world,automatic=true){
    const window=world.transferWindow;if(!window||window.status!=='open')return {closed:false,completed:[]};
    const active=world.transfers.filter(t=>t.status==='offer'&&t.windowPhase===window.phase&&t.season===world.season);
    const byPlayer=new Map();active.forEach(t=>{if(!byPlayer.has(t.playerId))byPlayer.set(t.playerId,[]);byPlayer.get(t.playerId).push(t);});
    const completed=[],playerIndex=getPlayerIndex(world),clubIndex=getClubIndex(world);
    if(automatic){for(const offers of byPlayer.values()){
      const p=playerIndex.get(offers[0]?.playerId);if(!p||p.blockTransfers||p.isRetired)continue;
      const apps=Number(p.stats?.apps)||0,minutes=Number(p.stats?.minutes)||0,week=Number(world.calendarWeek)||0;
      let chance=window.phase==='winter'?.10:.14;
      if(!p.clubId)chance+=.22;
      if(p.rating>=90)chance+=.08;else if(p.rating>=85)chance+=.05;
      if(apps<Math.max(3,Math.floor(week*.42)))chance+=.08;
      if(minutes<Math.max(240,week*36))chance+=.05;
      if((p.contractYears||0)<=1)chance+=.05;
      if((p.morale||70)<49)chance+=.07;
      if(p.transferRequest)chance+=.20;
      const currentClub=clubIndex.get(p.clubId),currentPower=Number(currentClub?.power)||60;
      const bestPower=Math.max(...offers.map(x=>Number(x.clubPower)||0));
      const bestGap=bestPower-currentPower;if(bestGap>=15)chance+=.20;else if(bestGap>=8)chance+=.11;else if(bestGap<=-15)chance-=.22;else if(bestGap<=-8)chance-=.12;
      chance=clamp(chance,.04,.88);if(Math.random()>chance)continue;
      const ranked=offers.slice().sort((a,b)=>{
        const score=x=>{const buyerPower=Number(x.clubPower)||60,gap=buyerPower-currentPower;const upward=clamp(gap/12,-3,4);const wage=Math.log2(Math.max(1,Number(x.wage)||1)/Math.max(1,Number(p.wage)||1))*2.2;const role=x.role==='Основа'?3:x.role==='Ротация'?1:0;return buyerPower*.18+upward+wage+role+(Number(x.playerInterest)||0)*.5;};
        return score(b)-score(a);
      });
      for(const choice of ranked){if(acceptTransfer(world,choice.id)){completed.push(choice);break;}}
    }}
    active.forEach(t=>{if(t.status==='offer'){t.status='closed';t.closeReason='Трансферное окно закрыто';}});
    window.status='closed';window.closedAtWeek=world.calendarWeek||0;window.completed=completed.length;
    world.transferWindowsLog=world.transferWindowsLog||[];world.transferWindowsLog.unshift({season:world.season,phase:window.phase,completed:completed.map(t=>({playerName:t.playerName,fromClub:t.fromClub,toClub:t.toClub,fee:t.fee})),closedAtWeek:window.closedAtWeek});
    addNews(world,'transfer',`${window.phase==='summer'?'Летнее':'Зимнее'} трансферное окно закрыто`,`Завершено сделок: ${completed.length}. Оставшиеся предложения закрыты.`);
    return {closed:true,completed};
  }
  function updateTransferWindowCalendar(world,week){
    if(week===4&&world.transferWindow?.phase==='summer'&&world.transferWindow.status==='open')closeTransferWindow(world,true);
    if(week===19){if(world.transferWindow?.status==='open')closeTransferWindow(world,true);openTransferWindow(world,'winter');}
    if(week===22&&world.transferWindow?.phase==='winter'&&world.transferWindow.status==='open')closeTransferWindow(world,true);
  }
  const STARTING_LOAN_SPECS=[
    ['James Rodriguez','Real Madrid','Испания','Bayern Munich','Германия',false,0,'Ротация'],
    ['Mateo Kovacic','Real Madrid','Испания','Chelsea','Англия',false,0,'Ротация'],
    ['Achraf Hakimi','Real Madrid','Испания','Borussia Dortmund','Германия',false,0,'Ротация'],
    ['Paco Alcacer','Barcelona','Испания','Borussia Dortmund','Германия',true,23,'Основа'],
    ['Andre Gomes','Barcelona','Испания','Everton','Англия',false,0,'Ротация'],
    ['Tammy Abraham','Chelsea','Англия','Aston Villa','Англия',false,0,'Основа'],
    ['Harry Wilson','Liverpool','Англия','Derby County','Англия',false,0,'Основа'],
    ['Mason Mount','Chelsea','Англия','Derby County','Англия',false,0,'Основа'],
    ['Andre Silva','AC Milan','Италия','Sevilla','Испания',true,35,'Основа'],
    ['Sergio Rico','Sevilla','Испания','Fulham','Англия',false,0,'Ротация'],
    ['David Ospina','Arsenal','Англия','Napoli','Италия',true,3.5,'Ротация'],
    ['Raul Jimenez','Benfica','Португалия','Wolverhampton','Англия',true,32.5,'Основа'],
    ['Ionut Radu','Inter','Италия','Genoa','Италия',false,0,'Ротация'],
    ['Leander Dendoncker','Anderlecht','Бельгия','Wolverhampton','Англия',false,0,'Ротация'],
    ['Kurt Zouma','Chelsea','Англия','Everton','Англия',false,0,'Основа'],
    ['Victor Camarasa','Real Betis','Испания','Cardiff City','Англия',false,0,'Основа']
  ];
  function applyStartingLoans(world){
    const clubFor=(name,country)=>world.clubs.find(c=>c.name===name&&countryKey(c.country)===countryKey(country));
    let moved=0;
    STARTING_LOAN_SPECS.forEach(([playerName,parentName,parentCountry,loanName,loanCountry,buyOption,buyOptionFee,role])=>{
      const p=world.players.find(x=>normalizeNameKey(x.name)===normalizeNameKey(playerName));
      const parent=clubFor(parentName,parentCountry),destination=clubFor(loanName,loanCountry);
      if(!p||!parent||!destination||p.isRetired||p.loan)return;
      const parentWage=Math.max(100,estimateWeeklyWage(p.rating,p.age,parent)),share=.60;
      p.loan={parentClubId:parent.id,parentClubName:parent.name,parentLeagueId:parent.leagueId,parentLeagueName:parent.league,parentWage,parentRole:p.squadRole||'Ротация',parentRoleManual:!!p.squadRoleManual,parentSeasonsAtClub:Number(p.seasonsAtClub)||0,parentContractYears:Number(p.contractYears)||0,loanClubId:destination.id,loanClubName:destination.name,startedSeason:world.season,startedSeasonYear:seasonStartYear(world.season),returnSeasonYear:seasonStartYear(world.season),returnWeek:34,loanSeasons:0,wageShare:share,loanClubWageShare:share,loanFee:0,buyOption:!!buyOption,buyOptionFee:buyOption?Number(buyOptionFee)||0:0,buyOptionWage:parentWage,buyOptionYears:3,buyOptionRole:role};
      p.loanHistory=Array.isArray(p.loanHistory)?p.loanHistory:[];
      p.loanHistory.unshift({season:world.season,startedSeason:world.season,from:parent.name,to:destination.name,fee:0,until:seasonLabelFromYear(seasonStartYear(world.season)),wageShare:share,buyOption:!!buyOption,buyOptionFee:buyOption?Number(buyOptionFee)||0:0});
      p.clubId=destination.id;p.clubName=destination.name;p.leagueId=destination.leagueId;p.leagueName=destination.league;
      p.wage=Math.round(parentWage*share/50)*50;p.squadRole=role;p.squadRoleManual=true;p.isYouth=Number(p.age)<21;
      moved++;
    });
    if(moved){world._squadIndex=null;world._playerIndex=null;world.clubs.forEach(c=>updateSquadRoles(world,c.id));}
    return moved;
  }
  function buildInitialWorld(){
    const clubs=D.clubs.map(c=>({...c,budget:estimateClubBudget(c),financeFactor:leagueFinanceFactor(c),form:clamp(c.form+rand(-7,7),40,95),morale:clamp(c.morale+rand(-6,6),42,96)}));
    const players=[];
    const playersByClub=new Map(clubs.map(c=>[c.id,[]]));
    const realRows=[...(D.rows||[]),...(D.extraRows||[])],realSeen=new Set(),usedNames=new Set();
    for(const r of realRows){
      const club=resolveRosterClub(clubs,r[0]);if(!club)continue;
      const nameKey=normalizeNameKey(r[1]);if(!nameKey||realSeen.has(nameKey))continue;
      realSeen.add(nameKey);usedNames.add(nameKey);
      const p=createPlayer({name:r[1],position:r[2],nationality:r[3],age:r[4],rating:r[5],height:r[6],weight:r[7],clubId:club.id,clubName:club.name,leagueId:club.leagueId,leagueName:club.league,source:'curated-2018',isYouth:r[4]<21,style:pick(D.styles[r[2]]),strengths:[pick(D.strengths)],weaknesses:[]});
      players.push(p);playersByClub.get(club.id).push(p);
    }
    players.forEach(p=>{p.nationality=canonicalNationality(p.nationality);});
    const world={season:'2018/19',seasonNumber:1,calendarWeek:0,rounds:{},results:[],transfers:[],news:[],awards:[],trophies:[],clubs,players,careerPlayerId:null,activeMode:'simulation',lastSimulation:null,history:[],retiredPlayers:[],countryCoefficients:{},clubCoefficients:{},continentalHistory:[],drawHistory:[],competitions:[],managers:[],transferWindow:null,transferWindowsLog:[],createdAt:Date.now(),dataVersion:41,globalWorldSeasonComplete:false};
    // Ensure one balanced squad per club in a single indexed pass. This avoids repeatedly
    // filtering the entire 40k-player world while constructing the initial database.
    ensureWorldSquads(world);
    const clubIndex=new Map(clubs.map(c=>[c.id,c]));
    world.players.forEach(p=>{const club=clubIndex.get(p.clubId);if(!p.historicalMarketValue){p.value=estimateValue(p.rating,p.age,{position:p.position,club,apps:0});}p.wage=estimateWeeklyWage(p.rating,p.age,club);});
    applyStartingLoans(world);
    ensureManagers(world);initializeSeasonCompetitions(world,true);openTransferWindow(world,'summer');
    return world;
  }
  const ROSTER_POSITIONS=['ВРТ','ВРТ','ЦЗ','ЦЗ','ЦЗ','ЦЗ','ЛЗ','ПЗ','ЛЗ','ПЗ','ОПЗ','ОПЗ','ЦП','ЦП','ЦП','АПЗ','ЛВ','ПВ','ФРВ','НАП','НАП','ФРВ','ЛВ','ПВ'];
  function targetSquadSize(club){
    const id=String(club?.leagueId||'');
    if(/leagueone|leaguetwo|primera_rfef|portugal2|belgium2|scottish2|austria2|swiss2|ukraine2|brazil2|argentina2|japan2|korea2|china2|saudi2|southafrica2/.test(id))return 20;
    if(/championship|seg2|bund2|serieb|ligue2|eerste/.test(id))return 21;
    return 23;
  }
  function updateSquadRoles(world,clubId){
    // Use the existing per-club index instead of scanning every player for every club.
    const squad=(getSquadIndex(world).get(clubId)||[]).filter(p=>!p.isRetired).sort((a,b)=>(b.rating+(Number(b.form||70)-70)*.035-Number(b.fatigue||0)*.025)-(a.rating+(Number(a.form||70)-70)*.035-Number(a.fatigue||0)*.025));
    squad.forEach((p,i)=>{
      p.isYouth=Number(p.age)<21;
      if(p.age>=21&&p.squadRole==='Молодёжь'){p.squadRole='Ротация';p.squadRoleManual=false;}
      if(!p.squadRoleManual){
        if(p.age<21&&i>=17)p.squadRole='Молодёжь';
        else if(i<11)p.squadRole='Основа';
        else if(i<18)p.squadRole='Ротация';
        else p.squadRole='Резерв';
      }
      if(!Array.isArray(p.rotationHistory))p.rotationHistory=[];
    });
    return squad.length;
  }
  function getSquadIndex(world){
    if(!world._squadIndex||world._squadIndex.sourceLength!==world.players.length){const index=new Map();for(const p of world.players){if(!index.has(p.clubId))index.set(p.clubId,[]);index.get(p.clubId).push(p);}index.sourceLength=world.players.length;Object.defineProperty(world,'_squadIndex',{value:index,writable:true,configurable:true,enumerable:false});}
    return world._squadIndex;
  }
  function ensureSquad(world,clubId){
    const club=getClubIndex(world).get(clubId);if(!club)return [];
    const index=getSquadIndex(world);let squad=(index.get(clubId)||[]).filter(p=>!p.isRetired);
    const target=targetSquadSize(club),seen=new Set(squad.map(p=>normalizeNameKey(p.name))),globalNames=getGlobalNameSet(world);
    let attempt=0;
    while(squad.length<target&&attempt<target*10){
      const slot=squad.length,idx=(slot*17+world.players.length*7+attempt*13)%90000;
      const pos=ROSTER_POSITIONS[slot%ROSTER_POSITIONS.length];
      const name=makeUniquePlayerName(globalNames,idx+attempt*3571);attempt++;
      if(seen.has(normalizeNameKey(name)))continue;
      const youth=slot>=target-5,age=youth?rand(16,20):slot>=15?rand(18,27):rand(21,32);
      const rating=clamp(club.power-rand(youth?20:slot>=15?14:10,youth?32:slot>=15?27:23),40,84);
      const p=createPlayer({name,position:pos,nationality:pickGeneratedNationality(club),age,rating,clubId,clubName:club.name,leagueId:club.leagueId,leagueName:club.league,source:youth?'generated-academy':'generated-rotation',isYouth:youth,style:pick(D.styles[pos]),strengths:[pick(D.strengths)],weaknesses:[pick(D.weaknesses)]});
      p.value=estimateValue(p.rating,p.age,{position:p.position,club});p.wage=estimateWeeklyWage(p.rating,p.age,club);
      world.players.push(p);squad.push(p);if(!index.has(clubId))index.set(clubId,[]);index.get(clubId).push(p);seen.add(normalizeNameKey(name));index.sourceLength=world.players.length;globalNames.sourceLength=world.players.length;
    }
    // Recompute ordinary roles even when legacy/default role fields exist. Previously
    // freshly generated players arrived with 'Резерв' and skipped this assignment.
    updateSquadRoles(world,clubId);
    return squad;
  }
  function ensureWorldSquads(world){world._squadIndex=null;const index=getSquadIndex(world);for(const c of world.clubs)ensureSquad(world,c.id);return world.players.length;}
  function makeFixtures(clubIds){
    let teams=[...clubIds]; if(teams.length%2)teams.push(null);
    const n=teams.length, rounds=[]; let arr=[...teams];
    for(let r=0;r<n-1;r++){
      const fixtures=[];
      for(let i=0;i<n/2;i++){
        const a=arr[i],b=arr[n-1-i]; if(a&&b)fixtures.push({home:r%2?b:a,away:r%2?a:b,played:false});
      }
      rounds.push(fixtures); arr=[arr[0],arr[n-1],...arr.slice(1,n-1)];
    }
    const returnLeg=rounds.map(r=>r.map(m=>({home:m.away,away:m.home,played:false})));
    return rounds.concat(returnLeg);
  }
  function selectStartingXI(roster,opts={}){
    const selectionScore=p=>p.rating+(Number(p.form||70)-70)*.075+(Number(p.morale||70)-70)*.018-Number(p.fatigue||0)*(opts.fatigue?.19:.07)-((p.rotationHistory||[]).slice(-4).filter(Boolean).length)*(opts.rotation===false?0:8.5)+(p.age<22?.15:0)-(p.age>33?.45:0);
    const available=roster.filter(p=>!p.injury&&!p.isRetired).slice().sort((a,b)=>selectionScore(b)-selectionScore(a));
    const slots=[['ВРТ'],['ЦЗ'],['ЦЗ'],['ЛЗ','ЦЗ'],['ПЗ','ЦЗ'],['ОПЗ','ЦП'],['ЦП','ОПЗ'],['ЦП','АПЗ'],['ЛВ','ПВ','ФРВ'],['ПВ','ЛВ','АПЗ'],['НАП','ФРВ','ЛВ','ПВ']];
    const xi=[];
    slots.forEach(group=>{const candidate=available.find(p=>!xi.includes(p)&&group.includes(p.position));if(candidate)xi.push(candidate);});
    for(const p of available){if(xi.length>=11)break;if(!xi.includes(p))xi.push(p);}
    return xi.slice(0,11);
  }
  function teamPower(world,club,opts){
    const roster=opts._playersByClub?.get(club.id)||world.players.filter(p=>p.clubId===club.id);
    const squad=selectStartingXI(roster,opts);
    const average=squad.length?squad.reduce((s,p)=>s+p.rating+(Number(p.form||70)-70)*.055-Number(p.fatigue||0)*.035+(p.strengths?.length||0)*.28-(p.weaknesses?.length||0)*.24,0)/squad.length:club.power-7;
    const playerFatigue=opts.fatigue&&squad.length?squad.reduce((s,p)=>s+(p.fatigue||0),0)/squad.length:0;
    const playerMorale=squad.length?squad.reduce((s,p)=>s+((p.morale||70)-70),0)/squad.length:0;
    const fatigue=opts.fatigue?club.fatigue*.22+playerFatigue*.07:0;
    const morale=(club.morale-70)*.09+playerMorale*.025, form=(club.form-70)*.12;
    const managerInfo=applyManagerInfluence(world,club);
    let tactic=managerInfo.bonus;
    if(opts.tactics){
      const style=String(club.style||'').toLowerCase();
      if(style.includes('прессинг'))tactic+=1.15;
      if(style.includes('контроль')||style.includes('позицион'))tactic+=1.05;
      if(style.includes('оборона')||style.includes('компакт'))tactic+=.8;
      if(style.includes('переход'))tactic+=.7;
      if(String(club.formation).includes('4-3-3'))tactic+=.35;
      if(managerInfo.manager){const profile=managerInfo.manager;tactic+=((profile.attack-75)+(profile.adaptability-75))*.012;if(profile.formation&&profile.formation===club.formation)tactic+=.28;}
    }
    return {value:average*.68+club.power*.32+morale+form-fatigue+tactic,squad,manager:managerInfo.manager};
  }
  function poissonLike(lambda){let sum=0;for(let i=0;i<5;i++)sum+=Math.random();return clamp(Math.floor(lambda+sum-2.5),0,6)}
  function chooseWeighted(squad,positionSet){
    const filtered=squad.filter(p=>positionSet.includes(p.position));
    const pool=filtered.length?filtered:squad;
    const weights={'ВРТ':.01,'ЦЗ':.20,'ЛЗ':.32,'ПЗ':.32,'ОПЗ':.75,'ЦП':1.15,'АПЗ':1.8,'ЛВ':2.6,'ПВ':2.6,'ФРВ':3.2,'НАП':4.2};
    const total=pool.reduce((sum,p)=>sum+(weights[p.position]||.5),0);
    let roll=Math.random()*total;
    for(const p of pool){roll-=weights[p.position]||.5;if(roll<=0)return p;}
    return pool[pool.length-1];
  }
  const MAX_MATCH_HISTORY=15000;
  function addMatchResult(world,result){
    if(!Array.isArray(world.results))world.results=[];
    world.results.push(result);
    // Trim in occasional batches rather than shifting a 15k-element array for every match.
    if(world.results.length>MAX_MATCH_HISTORY+1000)world.results.splice(0,world.results.length-MAX_MATCH_HISTORY);
    world.resultsOrder='chronological';
  }
  function compactSubstitution(sub){
    const out= sub.out&&typeof sub.out==='object'?sub.out:null;
    const incoming=sub.incoming&&typeof sub.incoming==='object'?sub.incoming:null;
    return {minute:Number(sub.minute)||0,outId:sub.outId||out?.id||null,outName:sub.outName||out?.name||String(sub.out||'—'),inId:sub.inId||incoming?.id||null,inName:sub.inName||incoming?.name||String(sub.incoming||'—'),team:sub.team||'',clubId:sub.clubId||null,clubName:sub.clubName||''};
  }
  function simulateMatch(world,fixture,opts={}){
    const clubIndex=getClubIndex(world);
    const home=clubIndex.get(fixture.home),away=clubIndex.get(fixture.away); if(!home||!away)return null;
    ensureSquad(world,home.id);ensureSquad(world,away.id);
    const homeRoster=opts._playersByClub?.get(home.id)||world.players.filter(p=>p.clubId===home.id);
    const awayRoster=opts._playersByClub?.get(away.id)||world.players.filter(p=>p.clubId===away.id);
    const hp=teamPower(world,home,opts),ap=teamPower(world,away,opts);
    const weather=opts.weather?pick(['Ясно','Облачно','Небольшой дождь','Сильный ветер','Мокрый газон','Прохладно']):'Стандартные условия';
    const weatherPenalty=opts.weather&&['Сильный ветер','Мокрый газон','Небольшой дождь'].includes(weather)?rand(0,2):0;
    const chaos=opts.chaos==='low'?.72:opts.chaos==='high'?1.35:1;
    const homeXG=clamp(1.27+(hp.value-ap.value)/18+.18-weatherPenalty*.08+(Math.random()-.5)*chaos,.18,3.4), awayXG=clamp(1.13+(ap.value-hp.value)/18-weatherPenalty*.1+(Math.random()-.5)*chaos,.15,3.2);
    const hg=poissonLike(homeXG),ag=poissonLike(awayXG);
    const events=[];
    const makeSide=(club,roster,starting,side)=>{
      const active=starting.slice(),availableBench=roster.filter(p=>!p.injury&&!p.isRetired&&!active.includes(p)).sort((a,b)=>(b.rating-(b.fatigue||0)*.06)-(a.rating-(a.fatigue||0)*.06));
      // Historical rule profile: 2018/19 uses three changes and seven named substitutes.
      // From the 2020/21 game season onward the world uses the five-change / nine-substitute model.
      const seasonStart=Number(String(world.season||'2018').slice(0,4))||2018;
      const subLimit=seasonStart>=2020?5:3;
      const benchLimit=seasonStart>=2020?9:7;
      const bench=availableBench.slice(0,benchLimit);
      const minutes=new Map(starting.map(p=>[p,90]));
      const matchStats=new Map();
      const subs=[];
      let subCount=bench.length?rand(1,Math.min(subLimit,bench.length)):0;
      if(Math.random()<.22)subCount=Math.max(0,subCount-1);
      for(let i=0;i<subCount;i++){
        const candidates=active.filter(p=>!subs.some(x=>x.outId===p.id));
        if(!candidates.length||!bench.length)break;
        const out=candidates.slice().sort((a,b)=>((b.fatigue||0)*.7+(70-b.rating)*.2)-((a.fatigue||0)*.7+(70-a.rating)*.2))[0];
        const preferred=bench.filter(p=>p.position===out.position);
        const subPool=preferred.length?preferred:bench;
        const incoming=subPool[0];bench.splice(bench.indexOf(incoming),1);
        const minute=[54,61,68,74,80,84][Math.min(i,5)]+rand(-3,4);
        minutes.set(out,minute);minutes.set(incoming,90-minute);active.splice(active.indexOf(out),1);active.push(incoming);
        subs.push(compactSubstitution({minute,out,incoming,team:side,clubId:club.id,clubName:club.name}));
        events.push({minute,text:`Замена ${club.name}: ${out.name} → ${incoming.name}`,type:'substitution',team:side});
      }
      // Track recent starts so managers rotate the squad rather than field the same XI every week.
      const startingIds=new Set(starting.map(p=>p.id));
      roster.forEach(p=>{p.rotationHistory=[...(p.rotationHistory||[]).slice(-3),startingIds.has(p.id)];});
      // Give all starters and substitutes appearance minutes, fatigue and a match rating.
      for(const [p,min] of minutes.entries()){
        if(min<=0)continue;
        p.stats.apps++;p.stats.minutes+=min;p.lastAppearanceSeason=world.season;p.lastAppearanceWeek=Number(world.calendarWeek)||0;const squadKey=(Number(p.age)<21&&p.squadRole==='Молодёжь')?'youthStats':'seniorStats';p[squadKey]=p[squadKey]||{apps:0,minutes:0,goals:0,assists:0};p[squadKey].apps++;p[squadKey].minutes+=min;
        matchStats.set(p,{goals:0,assists:0,saves:0,tackles:0,interceptions:0,blocks:0,yellow:0,red:0,minutes:min,side});
        p.lastMatchRating=6.0+(p.rating-70)*.018+(side==='home'?.08:0)+(min<35?-.2:0)+Math.random()*.65;
        p.form=clamp(p.form+rand(-3,4),35,99);
        if(opts.fatigue)p.fatigue=clamp((p.fatigue||0)+Math.round(min/90*rand(8,12)),0,100);
      }
      return {active,minutes,subs,all:[...minutes.keys()],matchStats,subLimit,benchSize:benchLimit};
    };
    const homeSide=makeSide(home,homeRoster,hp.squad,'home'),awaySide=makeSide(away,awayRoster,ap.squad,'away');
    const homeSquad=homeSide.active,awaySquad=awaySide.active;
    const matchStats=new Map([...homeSide.matchStats,...awaySide.matchStats]);
    const doGoals=(teamSquad,count,teamName)=>{
      for(let i=0;i<count;i++){
        const scorer=chooseWeighted(teamSquad,['НАП','ФРВ','ЛВ','ПВ','АПЗ','ЦП']);
        const assistsPool=teamSquad.filter(p=>p.id!==scorer.id);
        const assister=Math.random()<.72&&assistsPool.length?pick(assistsPool):null;
        scorer.stats.goals++;const scorerSplit=(Number(scorer.age)<21&&scorer.squadRole==='Молодёжь')?'youthStats':'seniorStats';scorer[scorerSplit]=scorer[scorerSplit]||{apps:0,minutes:0,goals:0,assists:0};scorer[scorerSplit].goals++;if(assister){assister.stats.assists++;const assistSplit=(Number(assister.age)<21&&assister.squadRole==='Молодёжь')?'youthStats':'seniorStats';assister[assistSplit]=assister[assistSplit]||{apps:0,minutes:0,goals:0,assists:0};assister[assistSplit].assists++;}
        if(matchStats.has(scorer))matchStats.get(scorer).goals++;if(assister&&matchStats.has(assister))matchStats.get(assister).assists++;
        events.push({minute:rand(3,90),text:`${scorer.name} (${teamName})${assister?` · пас ${assister.name}`:''}`,type:'goal'});
      }
    };
    doGoals(homeSquad,hg,home.name);doGoals(awaySquad,ag,away.name);
    if(ag===0){const keeper=homeSide.all.find(p=>p.position==='ВРТ');if(keeper){keeper.stats.cleanSheets++;if(matchStats.has(keeper))matchStats.get(keeper).cleanSheet=true;}}
    if(hg===0){const keeper=awaySide.all.find(p=>p.position==='ВРТ');if(keeper){keeper.stats.cleanSheets++;if(matchStats.has(keeper))matchStats.get(keeper).cleanSheet=true;}}
    // Defensive and goalkeeper contributions are simulated independently from goals.
    for(const [p,st] of matchStats){
      if(p.position==='ВРТ'){st.saves=rand(1,Math.max(2,Math.round((st.side==='home'?awayXG:homeXG)*2.2+1)));p.stats.saves=(p.stats.saves||0)+st.saves;}
      else {st.tackles=rand(0,4)+(p.position==='ЦЗ'||p.position==='ОПЗ'?rand(0,2):0);st.interceptions=rand(0,3)+(p.position==='ЦЗ'||p.position==='ОПЗ'?1:0);st.blocks=p.position==='ЦЗ'?rand(0,2):rand(0,1);p.stats.tackles=(p.stats.tackles||0)+st.tackles;p.stats.interceptions=(p.stats.interceptions||0)+st.interceptions;p.stats.blocks=(p.stats.blocks||0)+st.blocks;}
    }
    if(Math.random()<.34){const cardSide=pick([homeSide,awaySide]),p=pick(cardSide.active);if(p){p.stats.yellow++;if(matchStats.has(p))matchStats.get(p).yellow++;events.push({minute:rand(8,88),text:`Жёлтая карточка · ${p.name}`,type:'yellow'});}}
    if(Math.random()<.035){const cardSide=pick([homeSide,awaySide]),p=pick(cardSide.active);if(p){p.stats.red++;if(matchStats.has(p))matchStats.get(p).red++;events.push({minute:rand(25,88),text:`Удаление · ${p.name}`,type:'red'});}}
    const isTournament=!!fixture.tournamentId;
    const homePossession=clamp(Math.round(50+(hp.value-ap.value)*1.25+rand(-7,7)),30,70),awayPossession=100-homePossession;
    const makeTeamStats=(xg,goals,possession)=>{
      const shots=Math.max(goals,Math.round(xg*3.15+rand(3,6)));
      const shotsOnTarget=Math.min(shots,Math.max(goals,Math.round(xg*1.55+rand(1,3))));
      return {xg:Number(xg.toFixed(2)),shots,shotsOnTarget,possession,corners:clamp(Math.round(xg*2.1+rand(1,5)),0,14),fouls:rand(7,17),offsides:rand(0,4),passes:Math.round(300+possession*3.1+rand(-28,28)),passAccuracy:rand(76,94)};
    };
    const teamStats={home:makeTeamStats(homeXG,hg,homePossession),away:makeTeamStats(awayXG,ag,awayPossession)};
    const result={id:uid('m'),date:`${world.season} · ${isTournament?`Неделя ${world.calendarWeek||0}`:`Тур ${(world.rounds[home.leagueId]?.played||0)+1}`}`,season:world.season,leagueId:isTournament?`tournament_${fixture.tournamentId}`:home.leagueId,leagueName:isTournament?fixture.tournamentName:home.league,tournamentId:fixture.tournamentId||null,tournamentName:fixture.tournamentName||null,stage:fixture.stage||null,round:fixture.round||null,leg:fixture.leg||null,homeId:home.id,awayId:away.id,home:home.name,away:away.name,homeManager:hp.manager?.name||home.coach||'—',awayManager:ap.manager?.name||away.coach||'—',homeFormation:home.formation,awayFormation:away.formation,homeGoals:hg,awayGoals:ag,regulationHomeGoals:hg,regulationAwayGoals:ag,weather,teamStats,events:events.sort((a,b)=>a.minute-b.minute),substitutions:[...homeSide.subs,...awaySide.subs],substitutionLimit:homeSide.subLimit,matchdayBenchSize:homeSide.benchSize,bestPlayer:null};
    const all=homeSide.all.concat(awaySide.all);
    const matchScore=(p)=>{const st=matchStats.get(p)||{},won=(st.side==='home'?hg>ag:ag>hg),lost=(st.side==='home'?hg<ag:ag<hg);let impact=(p.lastMatchRating||6)+st.goals*1.18+st.assists*.78+(p.position==='ВРТ'?Math.min(.42,st.saves*.075):0)+(st.cleanSheet&&p.position==='ВРТ'?.24:0)+st.tackles*.05+st.interceptions*.065+st.blocks*.085+(won?.28:lost?-.24:0)-st.yellow*.24-st.red*1.65;
      if((p.position==='ЦЗ'||p.position==='ОПЗ')&&st.tackles+st.interceptions>=5)impact+=.24;return clamp(impact,4,10);};
    const grades=new Map();
    all.forEach(p=>{const grade=matchScore(p);grades.set(p,grade);p.lastMatchRating=Number(grade.toFixed(2));p.stats.totalRating+=grade;p.stats.avgRating=p.stats.totalRating/Math.max(1,p.stats.apps);});
    const bestEntry=[...grades.entries()].sort((a,b)=>b[1]-a[1])[0],best=bestEntry?.[0];
    if(best){result.bestPlayer=best.name;result.bestPlayerId=best.id;result.bestPlayerRating=Number(bestEntry[1].toFixed(2));best.stats.playerOfMatch=(best.stats.playerOfMatch||0)+1;}
    result.performances=all.map(p=>({playerId:p.id,name:p.name,clubId:p.clubId,clubName:p.clubName,position:p.position,rating:Number(grades.get(p).toFixed(2)),...(matchStats.get(p)||{})})).sort((a,b)=>b.rating-a.rating);
    if(!isTournament){
      if(hg>ag){home.wins++;home.points+=3;away.losses++;home.form=clamp(home.form+3,40,99);away.form=clamp(away.form-2,35,95);homeSide.all.forEach(p=>p.stats.teamWins=(p.stats.teamWins||0)+1);awaySide.all.forEach(p=>p.stats.teamLosses=(p.stats.teamLosses||0)+1);}
      else if(ag>hg){away.wins++;away.points+=3;home.losses++;away.form=clamp(away.form+3,40,99);home.form=clamp(home.form-2,35,95);awaySide.all.forEach(p=>p.stats.teamWins=(p.stats.teamWins||0)+1);homeSide.all.forEach(p=>p.stats.teamLosses=(p.stats.teamLosses||0)+1);}
      else{home.draws++;away.draws++;home.points++;away.points++;homeSide.all.forEach(p=>p.stats.teamDraws=(p.stats.teamDraws||0)+1);awaySide.all.forEach(p=>p.stats.teamDraws=(p.stats.teamDraws||0)+1);}
      home.played++;away.played++;home.gf+=hg;home.ga+=ag;away.gf+=ag;away.ga+=hg;
    }else{result.competitionRound=fixture.stage;result.competitionLeg=fixture.leg||1;}

    if(opts.fatigue){home.fatigue=clamp(home.fatigue+rand(2,5),0,100);away.fatigue=clamp(away.fatigue+rand(2,5),0,100);homeRoster.concat(awayRoster).filter(p=>!homeSide.all.includes(p)&&!awaySide.all.includes(p)).forEach(p=>p.fatigue=clamp((p.fatigue||0)-rand(3,7),0,100));}
    const averageFatigue=opts.fatigue&&all.length?all.reduce((sum,p)=>sum+(Number(p.fatigue)||0),0)/all.length:0;
    if(Math.random()<(opts.fatigue?.038:.012)*(1+averageFatigue/115)*(opts.chaos==='high'?1.2:opts.chaos==='low'?.8:1)){const candidates=all.filter(x=>!x.injury);const p=pick(candidates);if(p){const injury=pick(['Небольшое растяжение','Мышечное повреждение','Ушиб','Повреждение связок']);const weeks=rand(1,injury.includes('связок')?8:4);p.injury=injury;p.injuryWeeksRemaining=weeks;p.injuryHistory=Array.isArray(p.injuryHistory)?p.injuryHistory:[];p.injuryHistory.unshift({season:world.season,week:world.calendarWeek||0,description:injury,weeks,occurredAt:Date.now()});if(p.injuryHistory.length>30)p.injuryHistory.length=30;p.stats.injuries++;if(p.clubId===home.id)home.injuries++;else away.injuries++;events.push({minute:rand(15,85),text:`Повреждение: ${p.name} · ${injury} (примерно ${weeks} нед.)`,type:'injury'});}}
    if(Math.random()<.12){home.morale=clamp(home.morale+rand(-4,4),40,99);away.morale=clamp(away.morale+rand(-4,4),40,99);}
    addMatchResult(world,result);
    return result;
  }
  function resetLeagueSeason(world,leagueId){
    const c=world.clubs.filter(x=>x.leagueId===leagueId); c.forEach(x=>Object.assign(x,{played:0,wins:0,draws:0,losses:0,gf:0,ga:0,points:0,fatigue:0,injuries:0}));
    const fixtures=makeFixtures(c.map(x=>x.id));world.rounds[leagueId]={fixtures,played:0,total:fixtures.length};
  }
  function ensureLeague(world,leagueId){if(!world.rounds[leagueId])resetLeagueSeason(world,leagueId);return world.rounds[leagueId];}
  function simulateRound(world,leagueId,opts={}){
    const season=ensureLeague(world,leagueId); if(season.played>=season.fixtures.length)return [];
    const round=season.fixtures[season.played];
    if(!opts._playersByClub){
      const ids=new Set(round.flatMap(f=>[f.home,f.away]));ids.forEach(id=>ensureSquad(world,id));
      const map=new Map([...ids].map(id=>[id,[]]));world.players.forEach(p=>{const list=map.get(p.clubId);if(list)list.push(p);});opts={...opts,_playersByClub:map};
    }
    const out=round.map(f=>simulateMatch(world,f,opts)).filter(Boolean);season.played++;
    if(opts.fatigue&&!opts.deferRecovery){const playedIds=new Set(out.flatMap(m=>(m.performances||[]).map(x=>x.playerId)));world.players.filter(p=>p.leagueId===leagueId).forEach(p=>{p.fatigue=clamp(p.fatigue-(playedIds.has(p.id)?rand(2,4):rand(8,14)),0,100);});}return out;
  }
  function buildRoundOptions(world,round,opts={}){
    if(opts._playersByClub)return opts;
    const ids=new Set(round.flatMap(f=>[f.home,f.away]));ids.forEach(id=>ensureSquad(world,id));
    const map=new Map([...ids].map(id=>[id,[]]));
    world.players.forEach(p=>{const list=map.get(p.clubId);if(list)list.push(p);});
    return {...opts,_playersByClub:map};
  }
  function simulateFixturesInBatches(world,fixtures,opts={},batchSize=16){
    return new Promise(resolve=>{
      const results=[];let cursor=0;
      const runBatch=()=>{
        const end=Math.min(fixtures.length,cursor+batchSize);
        for(;cursor<end;cursor++){const result=simulateMatch(world,fixtures[cursor],opts);if(result)results.push(result);}
        if(cursor<fixtures.length)setTimeout(runBatch,0);else resolve(results);
      };
      runBatch();
    });
  }
  async function simulateRoundAsync(world,leagueId,opts={},batchSize=16){
    const season=ensureLeague(world,leagueId);if(season.played>=season.fixtures.length)return [];
    const round=season.fixtures[season.played];
    const roundOpts=buildRoundOptions(world,round,opts);
    const out=await simulateFixturesInBatches(world,round,roundOpts,batchSize);
    season.played++;
    if(opts.fatigue&&!opts.deferRecovery){const playedIds=new Set(out.flatMap(m=>(m.performances||[]).map(x=>x.playerId)));world.players.filter(p=>p.leagueId===leagueId).forEach(p=>{p.fatigue=clamp(p.fatigue-(playedIds.has(p.id)?rand(2,4):rand(8,14)),0,100);});}
    return out;
  }
  function simulateToEnd(world,leagueId,depth,opts={},onStep){
    const season=ensureLeague(world,leagueId),baseMax=depth==='round'?1:depth==='half'?Math.ceil(season.total/2):season.total;const requested=Number(opts.stopAfterRound)||0;const max=requested>season.played?Math.min(season.total-season.played,requested-season.played):baseMax;const runs=Math.max(0,Math.min(max,season.total-season.played));let completed=0;
    const token={cancelled:false};simulationTokenCache.set(world,token);
    return new Promise((resolve,reject)=>{
      const finish=result=>{if(simulationTokenCache.get(world)===token)simulationTokenCache.delete(world);resolve(result);};
      const step=async()=>{
        try{
          if(token.cancelled){finish({cancelled:true,completed,total:runs,seasonComplete:season.played>=season.total});return;}
          if(completed>=runs){
            const stoppedBySelection=requested>0&&season.played>=requested&&season.played<season.total;
            if(depth==='half'&&!stoppedBySelection&&world.calendarWeek>=8&&world.calendarWeek<=25&&world.transferWindow?.phase!=='winter'){
              if(world.transferWindow?.status==='open')closeTransferWindow(world,true);
              openTransferWindow(world,'winter');
            }else if(depth==='half'&&!stoppedBySelection&&world.calendarWeek>=8&&world.calendarWeek<=25&&world.transferWindow?.phase==='winter'&&world.transferWindow.status!=='open')openTransferWindow(world,'winter');
            finish({completed,seasonComplete:season.played>=season.total,transferWindow:world.transferWindow,stoppedBySelection});return;
          }
          const matches=await simulateRoundAsync(world,leagueId,opts);completed++;world.calendarWeek=(Number(world.calendarWeek)||0)+1;processCareerWeek(world);
          updateTransferWindowCalendar(world,world.calendarWeek);
          if(world.transferWindow?.status==='open')generateSeasonTransfers(world);
          if(onStep)onStep({completed,total:runs,matches,round:season.played,transferWindow:world.transferWindow});
          setTimeout(step,depth==='season'?16:40);
        }catch(error){if(simulationTokenCache.get(world)===token)simulationTokenCache.delete(world);reject(error);}
      };step();
    });
  }
  function retirePlayer(world,p,reason='Личное решение завершить карьеру'){
    if(!p||p.isRetired)return false;const former=world.clubs.find(c=>c.id===p.clubId);p.isRetired=true;p.retiredAt=world.season;p.retiredSeasonStats={...(p.stats||{})};p.stats=freshStats();p.formerClub=former?.name||p.clubName||'Без клуба';p.clubId=null;p.clubName='Завершил карьеру';p.leagueId=null;p.leagueName='';p.contractYears=0;p.wage=0;p.value=0;p.marketValueSource='Завершил карьеру';p.marketValueDate=world.season;p.retirementReason=reason;p.retiredMidSeason=true;
    world.transfers=(world.transfers||[]).filter(t=>{if(t.playerId===p.id&&t.status==='offer'){t.status='closed';t.closeReason='Игрок завершил карьеру';}return true;});
    const totals=(p.pastSeasons||[]).reduce((a,x)=>({apps:a.apps+(x.apps||0),goals:a.goals+(x.goals||0),assists:a.assists+(x.assists||0)}),{apps:0,goals:0,assists:0});totals.apps+=p.stats?.apps||0;totals.goals+=p.stats?.goals||0;totals.assists+=p.stats?.assists||0;
    world.retiredPlayers=world.retiredPlayers||[];world.retiredPlayers.unshift({playerId:p.id,name:p.name,age:p.age,rating:p.rating,formerClub:p.formerClub,season:world.season,careerApps:totals.apps,careerGoals:totals.goals,careerAssists:totals.assists});
    addNews(world,'player',`${p.name} завершил карьеру`,`${p.name} завершил выступления в возрасте ${p.age} лет. Последний клуб: ${p.formerClub}. Причина: ${reason}.`,{playerId:p.id});return true;
  }

  function resumeCareer(world,playerId,clubId=null){
    const p=getPlayerIndex(world).get(playerId);if(!p||!p.isRetired)return false;
    const club=clubId?getClubIndex(world).get(clubId):null;p.isRetired=false;p.retiredMidSeason=false;p.retirementReason=null;p.clubId=club?.id||null;p.clubName=club?.name||'Свободный агент';p.leagueId=club?.leagueId||null;p.leagueName=club?.league||'';p.contractYears=club?1:0;p.wage=club?estimateWeeklyWage(p.rating,p.age,club):0;p.value=estimateValue(p.rating,p.age,{position:p.position,club});p.marketValueSource='Расчётная игровая оценка';p.marketValueDate=world.season;p.stats=freshStats();p.fatigue=0;p.injury=null;p.injuryWeeksRemaining=0;p.squadRole=club?'Ротация':'Резерв';world.retiredPlayers=(world.retiredPlayers||[]).filter(x=>x.playerId!==p.id);if(club)updateSquadRoles(world,club.id);addNews(world,'player',`${p.name} возобновил карьеру`,club?`Футболист вернулся в ${club.name}.`:'Футболист вернулся в статусе свободного агента.',{playerId:p.id});return true;
  }
  function seasonStartYear(season){const match=String(season||'').match(/^(\d{4})/);return match?Number(match[1]):0;}
  function seasonLabelFromYear(year){return `${year}/${String(year+1).slice(-2)}`;}
  function processLoanReturns(world,force=false){
    let returned=0;
    (world.players||[]).forEach(p=>{
      const loan=p.loan;if(!loan)return;
      const week=Number(world.calendarWeek)||0,currentYear=seasonStartYear(world.season),targetYear=Number(loan.returnSeasonYear)||seasonStartYear(loan.startedSeason)||currentYear;
      const scheduled=currentYear>targetYear||(currentYear===targetYear&&week>=Number(loan.returnWeek||34));
      const contractEnding=force&&Number(p.contractYears||0)<=1;
      if(!loan.returnRequested&&!scheduled&&!contractEnding)return;
      const temporaryClub=p.clubId,parent=getClubIndex(world).get(loan.parentClubId);
      p.clubId=parent?.id||null;p.clubName=parent?.name||loan.parentClubName||'Свободный агент';p.leagueId=parent?.leagueId||loan.parentLeagueId||null;p.leagueName=parent?.league||loan.parentLeagueName||'';
      p.wage=Number(loan.parentWage)||p.wage;p.squadRole=loan.parentRole||'Ротация';p.squadRoleManual=!!loan.parentRoleManual;p.seasonsAtClub=Number(loan.parentSeasonsAtClub)||0;
      const history=(p.loanHistory||[]).find(x=>x.startedSeason===loan.startedSeason&&x.to===loan.loanClubName)||p.loanHistory?.[0];
      if(history){history.returnedSeason=world.season;history.endedEarly=!!loan.returnRequested;history.returnReason=loan.returnRequested?'Досрочный возврат':contractEnding?'Окончание контракта':'Срок аренды истёк';}
      delete p.loan;
      if(world._squadIndex instanceof Map){const from=world._squadIndex.get(temporaryClub)||[];const at=from.indexOf(p);if(at>=0)from.splice(at,1);if(p.clubId){if(!world._squadIndex.has(p.clubId))world._squadIndex.set(p.clubId,[]);world._squadIndex.get(p.clubId).push(p);}}
      const reason=loan.returnRequested?'по запросу футболиста':contractEnding?'из-за окончания контракта':'по завершении срока';
      addNews(world,'transfer',`${p.name} вернулся из аренды`,`${p.name} завершил аренду ${reason} и вернулся в ${p.clubName}.`,{playerId:p.id});returned++;
    });
    if(returned){world._squadIndex=null;world.clubs.forEach(c=>updateSquadRoles(world,c.id));}
    return returned;
  }
  function requestLoanReturn(world,playerId){
    const player=(world.players||[]).find(p=>p.id===playerId);if(!player?.loan)return {ok:false,reason:'У футболиста нет действующей аренды'};
    if(player.loan.returnRequested)return {ok:false,reason:'Запрос на досрочный возврат уже отправлен'};
    player.loan.returnRequested=true;player.loan.returnRequestedAtWeek=Number(world.calendarWeek)||0;
    addNews(world,'transfer',`${player.name} запросил досрочное возвращение`,`${player.name} попросил завершить аренду в ${player.loan.loanClubName} и вернуться в ${player.loan.parentClubName}.`,{playerId:player.id});
    return {ok:true};
  }
  function exerciseLoanBuyOption(world,playerId){
    const player=(world.players||[]).find(p=>p.id===playerId),loan=player?.loan;
    if(!player||!loan||!loan.buyOption||!(Number(loan.buyOptionFee)>0))return {ok:false,reason:'В соглашении нет опции выкупа'};
    const buyer=getClubIndex(world).get(loan.loanClubId),seller=getClubIndex(world).get(loan.parentClubId),fee=Number(loan.buyOptionFee)||0;
    if(!buyer||player.clubId!==buyer.id)return {ok:false,reason:'Клуб-арендатор больше не найден'};
    const budget=Number(buyer.budget??estimateClubBudget(buyer));if(budget<fee)return {ok:false,reason:'У клуба недостаточно средств для выкупа'};
    buyer.budget=Math.max(0,budget-fee);if(seller)seller.budget=(Number(seller.budget??estimateClubBudget(seller))||0)+fee;
    const parentName=loan.parentClubName||seller?.name||'Исходный клуб';
    player.transferHistory=Array.isArray(player.transferHistory)?player.transferHistory:[];
    player.transferHistory.unshift({date:`${world.season} · выкуп после аренды`,from:parentName,to:buyer.name,fee,season:world.season,phase:world.transferWindow?.phase||'summer',kind:'loan-buyout'});
    player.wage=Math.max(100,Number(loan.buyOptionWage)||Number(loan.parentWage)||player.wage||100);
    player.contractYears=clamp(Math.round(Number(loan.buyOptionYears)||3),1,5);player.contractStartSeason=world.season;player.contractExpiredSeason=null;
    player.squadRole=loan.buyOptionRole||player.squadRole||'Ротация';player.squadRoleManual=true;
    player.contractHistory=Array.isArray(player.contractHistory)?player.contractHistory:[];
    player.contractHistory.unshift({season:world.season,club:buyer.name,years:player.contractYears,wage:player.wage,role:player.squadRole,kind:'loan-buyout',contractTerms:{...(player.contractTerms||{})}});
    const previousLoanClub=loan.loanClubName;delete player.loan;
    updateSquadRoles(world,buyer.id);if(seller)updateSquadRoles(world,seller.id);
    addNews(world,'transfer',`${player.name} перешёл в ${buyer.name}`,`${buyer.name} активировал опцию выкупа после аренды из ${parentName} за ${valueLabel(fee)}.`,{playerId:player.id});
    return {ok:true,fee,from:parentName,to:previousLoanClub};
  }
  function processCareerWeek(world){
    const week=Number(world.calendarWeek)||0,marker=`${world.season}:${week}`;if(world.careerWeekMarker===marker)return;world.careerWeekMarker=marker;if(world.transferWindow?.status==='open')processPendingClubLoanRequests(world);if(week>=34||(world.players||[]).some(p=>p.loan?.returnRequested))processLoanReturns(world);
    world.players.forEach(p=>{if(p.isRetired)return;
      if(p.injury&&p.injuryWeeksRemaining>0){p.injuryWeeksRemaining--;if(p.injuryWeeksRemaining<=0){const old=p.injury;p.injury=null;p.injuryWeeksRemaining=0;addNews(world,'player',`${p.name} вернулся после повреждения`,`${p.name} восстановился после повреждения: ${old}.`,{playerId:p.id});}}
      if(week>0&&week%4===0){
        const apps=Number(p.stats?.apps)||0,minutes=Number(p.stats?.minutes)||0,avg=Number(p.stats?.avgRating)||6.3,age=p.age,club=world.clubs.find(c=>c.id===p.clubId);
        const weeks=Math.max(1,week),appearanceRate=apps/weeks,minuteRate=minutes/(weeks*90),activeRate=clamp(Math.max(appearanceRate/.48,minuteRate/.34),0,1);
        const poorForm=avg<6.15,excellentForm=avg>=7.45,highForm=avg>=7.1,currentForm=Number(p.form||65);
        // OVR grows from actual development only: age, minutes, form, morale,
        // performance and the competitive level of the player's club. There is
        // deliberately no potential attribute or individual hidden ceiling.
        const ageCurve=age<=17?.108:age<=19?.088:age<=21?.062:age<=23?.043:age<=25?.026:age<=27?.012:0;
        const performanceBoost=avg>=7.75?.062:avg>=7.40?.040:avg>=7.10?.022:avg>=6.85?.010:avg<6.15?-.064:0;
        const formBoost=currentForm>=84?.024:currentForm>=76?.012:currentForm<48?-.045:0;
        const moraleBoost=(Number(p.morale||65)-65)/1900;
        const clubEnvironment=club?clamp(.92+(Number(club.power||60)-60)*.0017+(leagueFinanceFactor(club)-.5)*.11,.82,1.14):.84;
        const ratingFactor=p.rating>=93?.055:p.rating>=91?.14:p.rating>=88?.32:p.rating>=85?.56:p.rating>=80?.78:1;
        let delta=0;
        const developmentChance=(ageCurve+performanceBoost+formBoost+moraleBoost)*activeRate*ratingFactor*clubEnvironment;
        if(age<=27&&p.rating<94&&activeRate>=.38&&avg>=6.78&&Math.random()<clamp(developmentChance,0,.105))delta=1;
        const declineChance=age>=40?.24:age>=38?.16:age>=36?.105:age>=34?.068:age>=32?.038:age>=30?.018:age>=28&&poorForm&&activeRate>=.30?.032:age>=25&&age<=31&&activeRate<.16?.028:0;
        const declineMultiplier=(poorForm?1.58:1)*(activeRate<.20?1.42:1)*(Number(p.fatigue||0)>75?1.12:1)*(Number(p.form||65)<42?1.14:1);
        if(delta===0&&declineChance&&Math.random()<clamp(declineChance*declineMultiplier,0,.34))delta=-1;
        if(delta){p.rating=clamp(p.rating+delta,35,94);p.baseRating=p.rating;p.developmentTrend=delta>0?'Рост':'Спад';p.lastDevelopmentWeek=week;if(club)p.value=estimateValue(p.rating,p.age,{position:p.position,club,apps,goals:p.stats.goals,assists:p.stats.assists});}
        else p.developmentTrend='Стабильность';
      }
      // Career endings can occur in any calendar month, not only in the season rollover.
      let chance=.00008; // very rare early retirement is possible at any age
      if(p.age>=32&&p.rating<50)chance=Math.max(chance,.00035);
      if(p.age>=34)chance=Math.max(chance,.0012);
      if(p.age>=36)chance=Math.max(chance,.0035);
      if(p.age>=38)chance=Math.max(chance,.009);
      if(p.age>=40)chance=Math.max(chance,.025);
      if(p.age>=42)chance=.075;
      if(chance&&Math.random()<chance)retirePlayer(world,p,p.age>=38?'Игрок принял решение завершить карьеру':'Игрок решил завершить карьеру досрочно');
    });
  }
  function simulateWorldToEnd(world,depth,opts={},onStep){
    world.calendarWeek=Number(world.calendarWeek)||0;
    ensureManagers(world);
    if(!Array.isArray(world.competitions)||!world.competitions.some(c=>c.season===world.season))initializeSeasonCompetitions(world,true);
    const maxLeagueWeeks=Math.max(38,...D.leagues.map(l=>ensureLeague(world,l.id).total||38));const baseTargetWeek=depth==='round'?Math.min(maxLeagueWeeks,world.calendarWeek+1):depth==='half'?Math.min(maxLeagueWeeks,world.calendarWeek+Math.ceil(maxLeagueWeeks/2)):maxLeagueWeeks;const requestedStopWeek=Number(opts.stopAtWeek)||0;const hasStopSelection=requestedStopWeek>world.calendarWeek;const targetWeek=hasStopSelection?Math.min(maxLeagueWeeks,requestedStopWeek):baseTargetWeek;
    const totalSteps=Math.max(0,targetWeek-world.calendarWeek),stoppedBySelection=hasStopSelection&&targetWeek<maxLeagueWeeks;
    world.clubs.forEach(c=>ensureSquad(world,c.id));
    const playersByClub=new Map(world.clubs.map(c=>[c.id,[]]));
    world.players.forEach(p=>{const list=playersByClub.get(p.clubId);if(list)list.push(p);});
    const worldOpts={...opts,_playersByClub:playersByClub,deferRecovery:true};
    getClubIndex(world);getManagerIndex(world);
    let completed=0;
    const token={cancelled:false};simulationTokenCache.set(world,token);
    return new Promise((resolve,reject)=>{
      const finish=result=>{if(simulationTokenCache.get(world)===token)simulationTokenCache.delete(world);resolve(result);};
      const step=async()=>{
        try{
          if(token.cancelled){finish({cancelled:true,completed,total:totalSteps,seasonComplete:worldSeasonComplete(world),calendarWeek:world.calendarWeek});return;}
          if(completed>=totalSteps){
            const seasonComplete=worldSeasonComplete(world);
            if(depth==='half'&&!stoppedBySelection&&world.calendarWeek>=8&&world.calendarWeek<=25&&world.transferWindow?.phase!=='winter'){
              if(world.transferWindow?.status==='open')closeTransferWindow(world,true);
              openTransferWindow(world,'winter');
            }else if(depth==='half'&&!stoppedBySelection&&world.calendarWeek>=8&&world.calendarWeek<=25&&world.transferWindow?.phase==='winter'&&world.transferWindow.status!=='open')openTransferWindow(world,'winter');
            finish({completed,seasonComplete,calendarWeek:world.calendarWeek,transferWindow:world.transferWindow,stoppedBySelection:stoppedBySelection&&!seasonComplete&&world.calendarWeek>=requestedStopWeek});return;
          }
          world.calendarWeek++;
          processCareerWeek(world);
          const matches=[],leagueRounds=[];
          // Each round is split into small batches, allowing the browser to paint and accept input.
          for(const league of D.leagues){
            const season=ensureLeague(world,league.id);
            if(season.played<season.total){
              const out=await simulateRoundAsync(world,league.id,worldOpts,14);
              matches.push(...out);leagueRounds.push({leagueId:league.id,league:league.name,round:season.played,count:out.length});
            }
          }
          const tournamentMatches=simulateScheduledCompetitions(world,world.calendarWeek,worldOpts,playersByClub);
          matches.push(...tournamentMatches);
          updateTransferWindowCalendar(world,world.calendarWeek);
          if(world.transferWindow?.status==='open'&&world.calendarWeek%2===0)generateSeasonTransfers(world);
          // Automatic transfers close in weeks 4 and 22; refresh the fast roster map afterwards.
          if(world.calendarWeek===4||world.calendarWeek===22){
            playersByClub.clear();world.clubs.forEach(c=>playersByClub.set(c.id,[]));
            world.players.forEach(p=>{const list=playersByClub.get(p.clubId);if(list)list.push(p);});
          }
          if(opts.fatigue)world.players.forEach(p=>{const played=(Number(p.lastAppearanceWeek)||0)===Number(world.calendarWeek);p.fatigue=clamp((p.fatigue||0)-(played?rand(1,3):rand(8,14)),0,100);});
          completed++;
          if(onStep)onStep({completed,total:totalSteps,matches,leagueRounds,round:completed,calendarWeek:world.calendarWeek,tournamentMatches:tournamentMatches.length,transferWindow:world.transferWindow});
          setTimeout(step,depth==='round'?40:16);
        }catch(error){if(simulationTokenCache.get(world)===token)simulationTokenCache.delete(world);reject(error);}
      };
      step();
    });
  }
  function worldSeasonComplete(world){
    const leaguesDone=D.leagues.every(l=>{const s=world.rounds[l.id];return s&&s.total>0&&s.played>=s.total;});
    const compsDone=(world.competitions||[]).filter(c=>c.season===world.season).every(c=>c.status==='completed');
    return leaguesDone&&compsDone;
  }
  function standings(world,leagueId){return world.clubs.filter(c=>c.leagueId===leagueId).slice().sort((a,b)=>b.points-a.points||(b.gf-b.ga)-(a.gf-a.ga)||b.gf-a.gf||a.name.localeCompare(b.name));}
  function playerLeaders(world,leagueId,metric){
    const isKeeper=p=>['ВРТ','ВРАТАРЬ','GK','GOALKEEPER'].includes(String(p.position||'').trim().toUpperCase());
    let ps=world.players.filter(p=>(!leagueId||p.leagueId===leagueId)&&(metric!=='keepers'||isKeeper(p)));
    const map={scorers:(a,b)=>b.stats.goals-a.stats.goals,assists:(a,b)=>b.stats.assists-a.stats.assists,ratings:(a,b)=>(b.stats.avgRating||0)-(a.stats.avgRating||0),keepers:(a,b)=>(b.stats.cleanSheets-a.stats.cleanSheets)||((b.stats.avgRating||0)-(a.stats.avgRating||0))};
    ps.sort(map[metric]||map.scorers);return ps.filter(p=>p.stats.apps>0).slice(0,50);
  }
  function addNews(world,category,title,text,extra={}){
    const body=`${title||''} ${text||''}`.toLowerCase();
    const inferredType=extra.type||(category==='transfer'&&/аренд/.test(body)?'loan':category==='transfer'?'transfer':category==='youth'?'youth':/поврежден|травм|восстановил/.test(body)?'injury':/контракт|соглашен/.test(body)?'contract':/выиграл|победител|чемпион|финал|турнир|матч/.test(body)?'result':/академ|молод|юношеск/.test(body)?'academy':category==='social'?'social':category);
    const autoTags=[];
    const tagRules=[['Трансферы',/трансфер|переход|аренд|свободн/.test(body)],['Контракты',/контракт|соглашен|зарплат/.test(body)],['Сборные',/сборн|национальн/.test(body)],['Молодёжь',/молод|юнош|u17|u19|u20|u21|u23/.test(body)],['Травмы',/поврежден|травм|восстановил/.test(body)],['Турниры',/турнир|чемпион|кубок|лига|финал/.test(body)],['Клубы',category==='club'],['Матчи',/матч|побед|счёт|счет/.test(body)]];
    tagRules.forEach(([label,match])=>{if(match)autoTags.push(label);});
    const row={id:uid('n'),category,title,text,time:new Date().toLocaleString('ru-RU',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'}),createdAt:Date.now(),likes:rand(34,240),comments:rand(4,38),season:world.season,type:inferredType,importance:extra.importance||(/чемпион|победител|травм|трансфер/.test(body)?'high':'normal'),tags:[...new Set([...autoTags,...(Array.isArray(extra.tags)?extra.tags:[])])],...extra};
    if(!row.region&&row.playerId){const related=world.players.find(p=>p.id===row.playerId);if(related)row.region=nationalRegionFor(related.nationality);}
    if(!row.region&&row.clubId){const club=world.clubs.find(c=>c.id===row.clubId);if(club)row.region=nationalRegionFor(club.country);}
    world.news=Array.isArray(world.news)?world.news:[];world.news.unshift(row);if(world.news.length>300)world.news.length=300;return row;
  }
  function transferOfferKey(t){return `${t.season||''}|${t.windowPhase||''}|${t.playerId||''}|${t.toClubId||''}`;}
  function dedupeTransferOffers(world){
    const seen=new Set();
    for(const t of world.transfers||[]){
      if(t.status!=='offer')continue;
      const key=transferOfferKey(t);
      if(seen.has(key)){t.status='closed';t.closeReason='Дубликат предложения';}
      else seen.add(key);
    }
  }
  function countryKey(value){
    const raw=String(value||'').trim();
    const localized=D.nationalityAliases?.[raw]||raw;
    return normalizeNameKey(localized);
  }
  function playerPositionGroup(position){
    if(position==='ВРТ')return 'GK';
    if(['ЦЗ','ЛЗ','ПЗ'].includes(position))return 'DEF';
    if(['ОПЗ','ЦП','АПЗ'].includes(position))return 'MID';
    return 'ATT';
  }
  function playerFitForClubStyle(player,club){
    const style=String(club?.style||'').toLowerCase();
    const strengths=(player.strengths||[]).map(x=>String(x).toLowerCase());
    const weaknesses=(player.weaknesses||[]).map(x=>String(x).toLowerCase());
    const profiles=[
      {keys:['прессинг','гегенпрессинг','интенсив','высокий прессинг'],good:['выносливость','скорость','ускорение','рабочая дисциплина','отбор','перехваты','командная игра'],bad:['низкая выносливость','недостаток скорости','слабая концентрация']},
      {keys:['владение','контроль мяча','позицион','короткий пас','комбинац'],good:['короткий пас','первое касание','видение поля','длинный пас','командная игра','хладнокровие'],bad:['слабый пас','плохое первое касание','ошибки под прессингом']},
      {keys:['контратак','быстрые переходы','вертикаль','быстрые фланги'],good:['скорость','ускорение','дриблинг','завершение атак','первое касание'],bad:['недостаток скорости','плохое завершение']},
      {keys:['оборона','компакт','средний блок','силовые дуэли'],good:['отбор','перехваты','позиционная игра','сила','игра головой','командная игра'],bad:['плохой выбор позиции','слабая игра головой','низкая физическая мощь']},
      {keys:['фланг','ширина','перегруз'],good:['скорость','ускорение','дриблинг','короткий пас','первое касание'],bad:['недостаток скорости','плохое первое касание']}
    ];
    let score=0;
    profiles.forEach(profile=>{if(profile.keys.some(k=>style.includes(k))){score+=strengths.filter(x=>profile.good.some(k=>x.includes(k))).length*.20;score-=weaknesses.filter(x=>profile.bad.some(k=>x.includes(k))).length*.23;}});
    const group=playerPositionGroup(player.position);
    if(group==='GK'&&['игра на выходах','реакция','лидерство'].some(k=>strengths.some(x=>x.includes(k))))score+=.20;
    if(group==='DEF'&&['отбор','перехваты','позиционная игра'].some(k=>strengths.some(x=>x.includes(k))))score+=.18;
    if(group==='MID'&&['видение поля','короткий пас','выносливость'].some(k=>strengths.some(x=>x.includes(k))))score+=.18;
    if(group==='ATT'&&['завершение атак','скорость','дриблинг'].some(k=>strengths.some(x=>x.includes(k))))score+=.18;
    return clamp(score,-1.1,1.25);
  }
  function clubPositionNeed(player,club,info,positionsEquivalent){
    const group=playerPositionGroup(player.position),groupPlayers=info?.groups?.get(group)||[];
    const depth=(positionsEquivalent||[player.position]).reduce((n,pos)=>n+(info?.positions?.get(pos)||0),0);
    const target=group==='GK'?3:group==='DEF'?7:group==='MID'?7:6;
    const quality=groupPlayers.length?groupPlayers.map(p=>Number(p.rating)||0).sort((a,b)=>b-a).slice(0,Math.min(4,groupPlayers.length)).reduce((n,x)=>n+x,0)/Math.min(4,groupPlayers.length):0;
    const shortage=clamp((target-depth)*.62,-2.4,3.2);
    const qualityGap=groupPlayers.length?clamp(((Number(club.power)||60)-quality-5)/7,-.5,2.1):2.1;
    return {depth,groupDepth:groupPlayers.length,quality,score:clamp(shortage+qualityGap,-2.8,4.8)};
  }
  function suggestedTransferRole(player,club,need){
    const pRating=Number(player.rating)||50,cPower=Number(club.power)||55;
    if(player.age<=20&&need.score>.8&&pRating<=cPower+1)return 'Молодёжь';
    if(need.depth<=(player.position==='ВРТ'?1:2)&&pRating>=cPower-6)return 'Основа';
    if(need.score>=1.35&&pRating>=cPower-8)return 'Основа';
    if(need.score<-.4||pRating<cPower-12)return 'Ротация';
    return 'Ротация';
  }
  function generateSeasonTransfers(world,leagueId){
    if(world.transferWindow&&world.transferWindow.status!=='open')return [];
    world.transfers=world.transfers||[];dedupeTransferOffers(world);
    const phase=world.transferWindow?.phase||'summer',season=world.season,week=Number(world.calendarWeek)||0;
    const currentOffers=world.transfers.filter(t=>t.status==='offer'&&t.windowPhase===phase&&t.season===season);
    const existing=new Set(currentOffers.map(transferOfferKey));
    const offeredPlayers=new Map(),clubOfferLoad=new Map();currentOffers.forEach(t=>{offeredPlayers.set(t.playerId,(offeredPlayers.get(t.playerId)||0)+1);clubOfferLoad.set(t.toClubId,(clubOfferLoad.get(t.toClubId)||0)+1);});
    const clubOfferCap=clamp(Math.ceil((world.players.length/Math.max(1,world.clubs.length))*.50),10,15);
    const clubIndex=getClubIndex(world),squadIndex=getSquadIndex(world),clubSquadInfo=new Map();
    world.clubs.forEach(c=>{
      const squad=(squadIndex.get(c.id)||[]).filter(p=>!p.isRetired);
      const positions=new Map(),groups=new Map([['GK',[]],['DEF',[]],['MID',[]],['ATT',[]]]);
      squad.forEach(p=>{positions.set(p.position,(positions.get(p.position)||0)+1);groups.get(playerPositionGroup(p.position)).push(p);});
      clubSquadInfo.set(c.id,{size:squad.length,positions,groups});
    });
    // Keep transfer-market search bounded: evaluate a representative set of clubs
    // in the player's power band instead of rescanning every club for every player.
    const clubPowerSorted=world.clubs.slice().sort((a,b)=>(Number(a.power)||60)-(Number(b.power)||60));
    const lowerPowerBound=value=>{let lo=0,hi=clubPowerSorted.length;while(lo<hi){const mid=(lo+hi)>>1;if((Number(clubPowerSorted[mid].power)||60)<value)lo=mid+1;else hi=mid;}return lo;};
    const upperPowerBound=value=>{let lo=0,hi=clubPowerSorted.length;while(lo<hi){const mid=(lo+hi)>>1;if((Number(clubPowerSorted[mid].power)||60)<=value)lo=mid+1;else hi=mid;}return lo;};
    const proactivePlayers=new Set(),marketInterestedPlayers=new Set();
    const pool=world.players.filter(p=>{
      if(!p.clubId||p.age<18||p.age>=39||p.isRetired||p.blockTransfers||p.loan||offeredPlayers.has(p.id)|| (leagueId&&p.leagueId!==leagueId))return false;
      const apps=Number(p.stats?.apps)||0,minutes=Number(p.stats?.minutes)||0,rating=Number(p.rating)||40;
      const lowPlayingTime=week>=2&&(apps<Math.max(2,week*.34)||minutes<week*27);
      const expiring=(Number(p.contractYears)||0)<=1;
      const unhappy=(Number(p.morale)||70)<54;
      const youthStalled=p.age<=23&&week>=2&&minutes<week*24;
      const seasonsAtClub=Number(p.seasonsAtClub)||0;
      const longStay=seasonsAtClub>=3&&Math.random()<clamp((seasonsAtClub-2)*.10,.12,.58);
      // A normal transfer market must include players who are neither unhappy nor
      // out of contract. The probability scales with level, age and squad role.
      let marketRate=rating>=90?.20:rating>=86?.17:rating>=82?.145:rating>=78?.12:rating>=72?.09:rating>=66?.065:rating>=60?.045:.026;
      if(p.age<20)marketRate*=.78;else if(p.age>=33)marketRate*=.62;else if(p.age>=29)marketRate*=.86;
      if(p.squadRole==='Резерв')marketRate*=1.35;else if(p.squadRole==='Молодёжь')marketRate*=1.12;
      // At the opening of the window use the full market sample; later weekly
      // scans discover additional players as squad needs and playing time change.
      const scanRate=week===0?marketRate:Math.min(.04,marketRate*.22);
      const marketInterest=Math.random()<scanRate;
      const proactive=week===0&&rating>=82&&p.age<=32&&Math.random()<(rating>=90?.24:rating>=86?.18:.12);
      if(proactive||longStay||marketInterest){proactivePlayers.add(p.id);if(marketInterest)marketInterestedPlayers.add(p.id);}
      return !!p.transferRequest||expiring||unhappy||lowPlayingTime||youthStalled||proactive||longStay||marketInterest;
    });
    // Broaden the candidate pool across divisions while still prioritising stronger
    // players and clear reasons for a move. The market remains club-budget aware.
    const sample=pool.map(p=>({p,priority:(p.rating>=90?90:p.rating>=86?68:p.rating>=82?48:p.rating>=78?25:p.rating>=70?12:0)+(p.transferRequest?32:0)+(Number(p.contractYears)<=1?15:0)+(Number(p.seasonsAtClub||0)>=3?8:0)+(p.squadRole==='Резерв'?6:0)+Math.random()*34}))
      .sort((a,b)=>b.priority-a.priority).slice(0,Math.min(900,pool.length)).map(x=>x.p),offers=[];
    const positionsEquivalent=pos=>pos==='ВРТ'?['ВРТ']:['ЦЗ','ЛЗ','ПЗ'].includes(pos)?['ЦЗ','ЛЗ','ПЗ']:['ОПЗ','ЦП','АПЗ'].includes(pos)?['ОПЗ','ЦП','АПЗ']:['ЛВ','ПВ','ФРВ','НАП'].includes(pos)?['ЛВ','ПВ','ФРВ','НАП']:[pos];
    sample.forEach(p=>{
      const current=clubIndex.get(p.clubId);if(!current)return;
      const apps=Number(p.stats?.apps)||0,minutes=Number(p.stats?.minutes)||0;
      const lowPlayingTime=week>=5&&(apps<Math.max(2,week*.34)||minutes<week*27);
      const wantsMove=!!p.transferRequest||p.contractYears<=1||(p.morale||70)<49||lowPlayingTime||proactivePlayers.has(p.id);
      const currentReputation=Number(current.reputation||current.power||60);
      const minPower=p.rating>=90?p.rating-20:p.rating>=86?p.rating-17:p.rating>=80?p.rating-14:p.rating>=72?p.rating-18:p.rating-22;
      const maxPower=p.rating>=90?p.rating+14:p.rating>=86?p.rating+13:p.rating>=80?p.rating+10:p.rating>=72?p.rating+12:p.rating+14;
      const candidates=[];
      const rangeStart=lowerPowerBound(minPower),rangeEnd=upperPowerBound(maxPower),rangeSize=Math.max(0,rangeEnd-rangeStart);
      const clubStride=Math.max(1,Math.ceil(rangeSize/110));
      for(let ci=rangeStart;ci<rangeEnd;ci+=clubStride){
        const club=clubPowerSorted[ci];if(club.id===p.clubId)continue;
        const power=Number(club.power)||60;
        if(Math.abs(power-(Number(current.power)||60))>(p.rating>=90?32:p.rating>=86?29:p.rating>=78?27:34))continue;
        if(p.age>=33&&power-p.rating>5&&p.rating<86)continue;
        if(p.age>=30&&p.age<33&&power-p.rating>11&&p.rating<83)continue;
        if(p.age<21&&power-p.rating>18&&currentReputation>power+12)continue;
        const info=clubSquadInfo.get(club.id)||{size:0,positions:new Map(),groups:new Map()};
        if(info.size>targetSquadSize(club)+2)continue;
        const equivalent=positionsEquivalent(p.position),need=clubPositionNeed(p,club,info,equivalent);
        if(need.score< -1.25&&p.rating<power+5)continue;
        const depth=need.depth;
        if(depth>=(p.position==='ВРТ'?4:9)&&p.rating<power+1&&power<=(Number(current.power)||60)+8)continue;
        if(p.rating>=87&&leagueFinanceFactor(club)<.48)continue;
        if(p.rating>=82&&leagueFinanceFactor(club)<.30)continue;
        if((clubOfferLoad.get(club.id)||0)>=clubOfferCap)continue;
        candidates.push(club);
      }
      const ranked=candidates.map(club=>{
        const fee=calculateTransferFee(p,club,current),budget=Math.max(0,Number(club.budget??estimateClubBudget(club))||0);
        if(fee>Math.min(budget*.88,Math.max(0,(Number(p.value)||0)*1.24)))return null;
        const wage=estimateWeeklyWage(p.rating,p.age,club);
        const info=clubSquadInfo.get(club.id)||{positions:new Map(),groups:new Map()};
        const equivalent=positionsEquivalent(p.position),need=clubPositionNeed(p,club,info,equivalent);
        const sameCountry=club.country===current.country,sameRegion=club.region===current.region;
        const nationalityFit=countryKey(p.nationality)===countryKey(club.country);
        const upward=(Number(club.reputation||club.power)||60)-currentReputation;
        const budgetStrength=Math.min(2.5,Math.log1p(budget)/Math.log(80));
        const styleFit=playerFitForClubStyle(p,club);
        const loadPenalty=(clubOfferLoad.get(club.id)||0)*.48;
        const nationalFit=(sameCountry?.22:sameRegion?.10:0)+(nationalityFit?.24:0);
        const interest=upward*.07+(Number(club.power)-p.rating)*.012+need.score*1.12+styleFit+nationalFit+(wantsMove?1.75:0)+(p.age<23&&upward>8?.35:0)+(Number(p.seasonsAtClub||0)>=5?.55:0)+budgetStrength*.55+leagueFinanceFactor(club)*.85-fee/Math.max(1,budget)*.75-loadPenalty+Math.random()*.45;
        return {club,fee,wage,interest,depth:need.depth,need};
      }).filter(Boolean).sort((a,b)=>b.interest-a.interest);
      let added=0;
      const offerLimit=p.transferRequest?5:p.rating>=90?4:p.rating>=82?3:p.rating>=68?2:1;
      for(const item of ranked){
        if(added>=offerLimit)break;
        const {club,fee,wage,interest,need}=item,key=`${season}|${phase}|${p.id}|${club.id}`;
        if(existing.has(key)||(clubOfferLoad.get(club.id)||0)>=clubOfferCap)continue;
        const role=suggestedTransferRole(p,club,need||{depth:0,score:0});
        const reason=p.transferRequest?'Игрок запросил переход':p.contractYears<=1?'Скорое окончание контракта':(p.morale||70)<54?'Недовольство ролью в команде':lowPlayingTime?'Недостаток игрового времени':Number(p.seasonsAtClub||0)>=3?'Интерес к новому этапу карьеры':marketInterestedPlayers.has(p.id)?'Интерес клубов к игроку':'Возможность усилить состав';
        offers.push({id:uid('t'),playerId:p.id,playerName:p.name,fromClubId:p.clubId,fromClub:current.name,toClubId:club.id,toClub:club.name,fee,wage:Math.round(wage/50)*50,years:p.age<21?rand(3,5):p.age<25?rand(3,5):p.age<29?rand(3,4):p.age<33?rand(2,3):rand(1,2),role,contractTerms:proposedContractTerms(wage),reason,status:'offer',rating:p.rating,age:p.age,marketValue:p.value,contractYearsLeft:p.contractYears||0,windowPhase:phase,season,clubPower:club.power,playerInterest:Number(interest.toFixed(2)),createdWeek:week});
        existing.add(key);clubOfferLoad.set(club.id,(clubOfferLoad.get(club.id)||0)+1);added++;
      }
    });
    // Loan market: young players with little first-team football are sent to clubs
    // that actually have room and a suitable level at the player's position.
    if(world.transferWindow&&(world.transferWindow.loanScanWeek==null||week-Number(world.transferWindow.loanScanWeek)>=2)){
      // Re-scan the loan market during a long window, and use the age flag rather
      // than squadRole: in older databases many under-21 players were labelled reserve.
      world.transferWindow.loanScanWeek=week;
      const loanPool=world.players.filter(p=>p.clubId&&!p.isRetired&&!p.blockTransfers&&!p.loan&&p.age>=17&&p.age<=23)
        .map(p=>({p,apps:Number(p.stats?.apps)||0,minutes:Number(p.stats?.minutes)||0}))
        .filter(x=>week<5?(x.p.age<=20&&['Молодёжь','Резерв'].includes(x.p.squadRole)):(x.minutes<Math.max(360,week*42)||x.apps<Math.max(5,week*.28)))
        .sort((a,b)=>(a.minutes-b.minutes)+(a.p.age-b.p.age)*2).slice(0,180);
      const maxLoanOffers=Math.min(42,Math.max(14,Math.ceil(loanPool.length*.20))); let loanAdded=0;
      loanPool.forEach(({p})=>{
        if(loanAdded>=maxLoanOffers)return;
        const parent=clubIndex.get(p.clubId);if(!parent)return;
        const equivalents=positionsEquivalent(p.position);
        const targets=world.clubs.filter(club=>club.id!==p.clubId&&(clubOfferLoad.get(club.id)||0)<clubOfferCap+3)
          .map(club=>{
            const info=clubSquadInfo.get(club.id)||{size:0,positions:new Map(),groups:new Map()};
            if(info.size>targetSquadSize(club)+2)return null;
            const need=clubPositionNeed(p,club,info,equivalents),gap=(Number(club.power)||55)-(Number(p.rating)||50);
            if(gap < -22 || gap > 15 || need.score<-.25)return null;
            const sameCountry=club.country===parent.country,sameRegion=club.region===parent.region;
            const nationalityFit=countryKey(p.nationality)===countryKey(club.country);
            const styleFit=playerFitForClubStyle(p,club);
            const score=need.score*1.65+styleFit+(sameCountry?.20:sameRegion?.08:0)+(nationalityFit?.18:0)-Math.abs(gap-1)*.055+leagueFinanceFactor(club)*.25-(clubOfferLoad.get(club.id)||0)*.25+Math.random()*.35;
            return {club,need,score};
          }).filter(Boolean).sort((a,b)=>b.score-a.score);
        const target=targets[0];if(!target)return;
        const club=target.club,key=`${season}|${phase}|${p.id}|${club.id}`;if(existing.has(key))return;
        const share=.60,wage=Math.round((Number(p.wage)||estimateWeeklyWage(p.rating,p.age,parent))*share/50)*50;
        const role=suggestedTransferRole(p,club,target.need);
        offers.push({id:uid('t'),playerId:p.id,playerName:p.name,fromClubId:parent.id,fromClub:parent.name,toClubId:club.id,toClub:club.name,fee:0,wage,wageShare:share,years:1,type:'loan',isLoan:true,role,contractTerms:proposedContractTerms(wage),reason:'Аренда для получения регулярной игровой практики',status:'offer',rating:p.rating,age:p.age,marketValue:p.value,contractYearsLeft:p.contractYears||0,windowPhase:phase,season,clubPower:club.power,playerInterest:Number(target.score.toFixed(2)),createdWeek:week});
        existing.add(key);clubOfferLoad.set(club.id,(clubOfferLoad.get(club.id)||0)+1);loanAdded++;
      });
    }
    // Scan the free-agent market once per window. Elite free agents are included and
    // several financially suitable clubs can compete for the same player.
    if(world.transferWindow&&!world.transferWindow.freeAgentScanDone){
      world.transferWindow.freeAgentScanDone=true;
      const freeAgents=world.players.filter(p=>!p.clubId&&!p.isRetired&&!p.blockTransfers&&p.age<39&&(Number(p.contractYears)||0)<=0)
        .sort((a,b)=>b.rating-a.rating || (Number(b.age)||0)-(Number(a.age)||0));
      const targetCount=Math.min(64,Math.max(18,Math.ceil(freeAgents.length*.22)));
      const clubLoad=new Map();
      world.transfers.filter(t=>t.status==='offer'&&t.season===season&&t.windowPhase===phase).forEach(t=>clubLoad.set(t.toClubId,(clubLoad.get(t.toClubId)||0)+1));
      freeAgents.slice(0,targetCount).forEach(fa=>{
        const wageBase=estimateWeeklyWage(fa.rating,fa.age,null);
        const eligible=world.clubs.map(club=>{
          const budget=Math.max(0,Number(club.budget??estimateClubBudget(club))||0);
          const power=Number(club.power)||55, gap=Math.abs(power-fa.rating);
          const annualWage=estimateWeeklyWage(fa.rating,fa.age,club)*52/1_000_000;
          if(gap>(fa.rating>=88?25:fa.rating>=82?21:18)||budget<Math.max(.5,annualWage*1.35)||leagueFinanceFactor(club)<(fa.rating>=88?.38:.20))return null;
          const info=clubSquadInfo.get(club.id)||{size:0,positions:new Map(),groups:new Map()};
          if(info.size>targetSquadSize(club)+2||(clubOfferLoad.get(club.id)||0)>=clubOfferCap+2)return null;
          const equivalent=fa.position==='ВРТ'?['ВРТ']:['ЦЗ','ЛЗ','ПЗ'].includes(fa.position)?['ЦЗ','ЛЗ','ПЗ']:['ОПЗ','ЦП','АПЗ'].includes(fa.position)?['ОПЗ','ЦП','АПЗ']:['ЛВ','ПВ','ФРВ','НАП'];
          const need=clubPositionNeed(fa,club,info,equivalent),styleFit=playerFitForClubStyle(fa,club);
          if(need.score<-.9&&fa.rating<club.power+4)return null;
          const nationalityFit=countryKey(fa.nationality)===countryKey(club.country);
          const loadPenalty=(clubOfferLoad.get(club.id)||0)*1.55;
          const score=-(gap*.62)+Math.log1p(budget)*1.05+leagueFinanceFactor(club)*6+(Number(club.reputation||club.power||55))*.025+need.score*1.4+styleFit+(nationalityFit?.28:0)-loadPenalty+Math.random()*1.3;
          return {club,budget,annualWage,score,need};
        }).filter(Boolean).sort((a,b)=>b.score-a.score);
        const limit=fa.rating>=90?5:fa.rating>=85?4:fa.rating>=75?3:2;
        let count=0;
        for(const item of eligible){
          if(count>=limit)break;
          const {club,budget,need}=item,key=`${season}|${phase}|${fa.id}|${club.id}`;
          if(existing.has(key)||(clubOfferLoad.get(club.id)||0)>=clubOfferCap+2)continue;
          const wage=Math.round(estimateWeeklyWage(fa.rating,fa.age,club)/50)*50;
          const years=fa.age>=35?rand(1,2):fa.age>=31?rand(1,3):rand(2,4);
          const role=suggestedTransferRole(fa,club,need||{depth:0,score:0});
          offers.push({id:uid('t'),playerId:fa.id,playerName:fa.name,fromClubId:null,fromClub:'Свободный агент',toClubId:club.id,toClub:club.name,fee:0,wage,years,role,contractTerms:proposedContractTerms(wage),reason:'Подписание свободного агента',status:'offer',rating:fa.rating,age:fa.age,marketValue:fa.value,contractYearsLeft:0,windowPhase:phase,season,clubPower:club.power,playerInterest:Number(item.score.toFixed(2)),createdWeek:week});
          existing.add(key);clubLoad.set(club.id,(clubLoad.get(club.id)||0)+1);clubOfferLoad.set(club.id,(clubOfferLoad.get(club.id)||0)+1);count++;
        }
      });
    }
    world.transfers.unshift(...offers);world.transferWindow.offersCreated=(world.transferWindow.offersCreated||0)+offers.length;return offers;
  }
  function acceptTransfer(world,transferId){
    const t=getTransferIndex(world).byId.get(transferId);if(!t||t.status!=='offer')return false;
    const window=world.transferWindow;
    if(!window||window.status!=='open'||t.season!==world.season||t.windowPhase!==window.phase){t.status='closed';t.closeReason='Трансферное окно закрыто';return false;}
    const p=getPlayerIndex(world).get(t.playerId),club=getClubIndex(world).get(t.toClubId),seller=getClubIndex(world).get(t.fromClubId);
    if(!p||!club||p.isRetired||p.blockTransfers||p.clubId!==t.fromClubId||club.id===p.clubId||p.loan){t.status='closed';t.closeReason='Состав игрока или клуб изменился';return false;}
    const buyerSquad=(getSquadIndex(world).get(club.id)||[]).filter(x=>!x.isRetired);
    if(buyerSquad.length>=targetSquadSize(club)+2){t.status='closed';t.closeReason='В клубе нет места в составе';return false;}
    if(t.type!=='loan'&&seller){
      const sellerSquad=(getSquadIndex(world).get(seller.id)||[]).filter(x=>!x.isRetired);
      const group=playerPositionGroup(p.position),groupCount=sellerSquad.filter(x=>playerPositionGroup(x.position)===group).length;
      const minGroup=group==='GK'?2:group==='DEF'?4:3;
      if(sellerSquad.length<=18||groupCount<=minGroup){t.status='closed';t.closeReason='Клубу необходимо сохранить минимальный состав';return false;}
    }
    const oldClubId=p.clubId;
    p.loanRequest=null;
    if(t.type==='loan'){
      if(!seller||!seller.id){t.closeReason='Для аренды необходим клуб-владелец';t.status='closed';return false;}
      const fee=Math.max(0,Number(t.fee)||0),share=clamp(Number.isFinite(Number(t.wageShare))?Number(t.wageShare):.60,0,1);
      const budget=Number(club.budget??estimateClubBudget(club));if(budget<fee){t.closeReason='Недостаточно средств для оформления аренды';return false;}
      club.budget=Math.max(0,budget-fee);
      if(fee>0)seller.budget=(seller.budget??estimateClubBudget(seller))+fee;
      const parentWage=Math.max(100,Number(p.wage)||Number(t.wage)||100),duration=clamp(Math.round(Number(t.loanSeasons)||0),0,2);
      const returnSeasonYear=Number(t.returnSeasonYear)||seasonStartYear(world.season)+duration;
      p.loanHistory=Array.isArray(p.loanHistory)?p.loanHistory:[];
      p.loan={parentClubId:seller.id,parentClubName:seller.name,parentLeagueId:seller.leagueId,parentLeagueName:seller.league,parentWage,parentRole:p.squadRole||'Ротация',parentRoleManual:!!p.squadRoleManual,parentSeasonsAtClub:Number(p.seasonsAtClub)||0,parentContractYears:Number(p.contractYears)||0,loanClubId:club.id,loanClubName:club.name,startedSeason:world.season,startedSeasonYear:seasonStartYear(world.season),returnSeasonYear,returnWeek:Number(t.returnWeek)||34,loanSeasons:duration,wageShare:share,loanClubWageShare:share,loanFee:fee,buyOption:!!t.buyOption,buyOptionFee:Math.max(0,Number(t.buyOptionFee)||0),buyOptionWage:Math.max(100,Number(t.buyOptionWage)||parentWage),buyOptionYears:clamp(Math.round(Number(t.buyOptionYears)||3),1,5),buyOptionRole:t.role||'Ротация'};
      p.loanHistory.unshift({season:world.season,startedSeason:world.season,from:seller.name,to:club.name,fee,until:seasonLabelFromYear(returnSeasonYear),wageShare:share,buyOption:!!t.buyOption,buyOptionFee:Math.max(0,Number(t.buyOptionFee)||0)});
      p.clubId=club.id;p.clubName=club.name;p.leagueId=club.leagueId;p.leagueName=club.league;p.wage=Math.round(parentWage*share/50)*50;
      p.squadRole=p.age<21&&t.role==='Молодёжь'?'Молодёжь':(['Основа','Ротация','Резерв'].includes(t.role)?t.role:'Ротация');p.squadRoleManual=true;p.fatigue=0;
      if(world._squadIndex instanceof Map){const oldList=world._squadIndex.get(oldClubId)||[];const at=oldList.indexOf(p);if(at>=0)oldList.splice(at,1);if(!world._squadIndex.has(club.id))world._squadIndex.set(club.id,[]);world._squadIndex.get(club.id).push(p);}
      updateSquadRoles(world,club.id);updateSquadRoles(world,seller.id);
      t.status='completed';t.completedAt=Date.now();t.actualFee=fee;t.isLoan=true;
      (getTransferIndex(world).byPlayer.get(p.id)||[]).forEach(x=>{if(x.id!==t.id&&x.status==='offer'){x.status='closed';x.closeReason='Игрок выбрал другое предложение';}});
      addNews(world,'transfer',`${p.name} отправляется в аренду в ${club.name}`,`Аренда из ${seller.name} действует до ${seasonLabelFromYear(returnSeasonYear)}. Доля зарплаты клуба-арендатора — ${Math.round(share*100)}%.${t.buyOption?` Предусмотрена опция выкупа за ${valueLabel(t.buyOptionFee||0)}.`:''}`,{playerId:p.id});return true;
    }
    const fee=Math.max(0,Number(t.fee)||0),terms=normalizeContractTermsData(t.contractTerms||proposedContractTerms(t.wage));
    const signingCost=terms.signingBonus/1_000_000,totalCost=fee+signingCost;
    if((club.budget??estimateClubBudget(club))<totalCost){t.closeReason='Недостаточно средств на трансфер и условия контракта';return false;}
    club.budget=Math.max(0,(club.budget??estimateClubBudget(club))-totalCost);
    if(seller&&fee>0)seller.budget=(seller.budget??estimateClubBudget(seller))+fee;
    p.transferHistory=Array.isArray(p.transferHistory)?p.transferHistory:[];
    const phase=window.phase;
    p.transferHistory.unshift({date:`${world.season} · ${phase==='winter'?'зима':'лето'}`,from:seller?.name||'Без клуба',to:club.name,fee,season:world.season,phase});
    p.clubId=club.id;p.clubName=club.name;p.leagueId=club.leagueId;p.leagueName=club.league;p.wage=t.wage;p.contractYears=t.years;p.contractStartSeason=world.season;p.contractExpiredSeason=null;applyContractTerms(p,terms);p.fatigue=0;p.injury=null;
    p.squadRole=p.age<21&&t.role==='Молодёжь'?'Молодёжь':(['Основа','Ротация','Резерв'].includes(t.role)?t.role:(club.power>=p.rating+6?'Ротация':club.power<=p.rating-8?'Основа':'Ротация'));p.squadRoleManual=true;
    p.contractHistory=Array.isArray(p.contractHistory)?p.contractHistory:[];p.contractHistory.unshift({season:world.season,club:club.name,years:t.years,wage:t.wage,role:p.squadRole,kind:'transfer',contractTerms:{...terms}});
    if(world._squadIndex instanceof Map){const oldList=world._squadIndex.get(oldClubId)||[];const at=oldList.indexOf(p);if(at>=0)oldList.splice(at,1);if(!world._squadIndex.has(club.id))world._squadIndex.set(club.id,[]);world._squadIndex.get(club.id).push(p);}
    p.value=estimateValue(p.rating,p.age,{position:p.position,club});
    p.squadRole=p.squadRole||'Ротация';
    updateSquadRoles(world,club.id);if(seller)updateSquadRoles(world,seller.id);
    t.status='completed';t.completedAt=Date.now();t.actualFee=fee;
    (getTransferIndex(world).byPlayer.get(p.id)||[]).forEach(x=>{if(x.id!==t.id&&x.status==='offer'){x.status='closed';x.closeReason='Игрок уже перешёл в другой клуб';}});
    addNews(world,'transfer',`${p.name} переходит в ${club.name}`,`Стороны согласовали трансфер за ${valueLabel(fee)}. Контракт рассчитан на ${t.years} года, зарплата — €${Math.round(t.wage).toLocaleString('ru-RU')} в неделю.`,{playerId:p.id});return true;
  }
  function generateOffersForPlayer(world,player){
    const current=world.clubs.find(c=>c.id===player.clubId);
    if(player.isRetired||player.blockTransfers||player.loan)return [];
    const budgetOf=c=>Math.max(.25,Number(c.budget??estimateClubBudget(c))||.25);
    const rated=Number(player.rating)||50,releaseClause=Math.max(0,Number(player.contractTerms?.releaseClause)||0);
    const maxGap=rated>=90?34:rated>=85?30:24;
    const squadInfo=new Map(world.clubs.map(c=>[c.id,{positions:new Map(),groups:new Map([['GK',[]],['DEF',[]],['MID',[]],['ATT',[]]])}]));
    world.players.forEach(x=>{if(!x.clubId||x.isRetired)return;const info=squadInfo.get(x.clubId);if(!info)return;info.positions.set(x.position,(info.positions.get(x.position)||0)+1);info.groups.get(playerPositionGroup(x.position)).push(x);});
    const ordered=world.clubs.filter(c=>!current||c.id!==current.id).map(club=>{
      const budget=budgetOf(club),distance=Math.abs((Number(club.power)||60)-rated);
      const fee=calculateTransferFee(player,club,current),wage=estimateWeeklyWage(rated,player.age,club);
      const wageLoad=wage*52/1_000_000;
      const affordable=budget>=Math.max(fee,releaseClause/1_000_000)+wageLoad*.45;
      const finance=leagueFinanceFactor(club),reputation=Number(club.reputation||club.power||60);
      const info=squadInfo.get(club.id)||{positions:new Map(),groups:new Map()};
      const equivalents=player.position==='ВРТ'?['ВРТ']:['ЦЗ','ЛЗ','ПЗ'].includes(player.position)?['ЦЗ','ЛЗ','ПЗ']:['ОПЗ','ЦП','АПЗ'].includes(player.position)?['ОПЗ','ЦП','АПЗ']:['ЛВ','ПВ','ФРВ','НАП'];
      const need=clubPositionNeed(player,club,info,equivalents),styleFit=playerFitForClubStyle(player,club);
      const sameCountry=current&&club.country===current.country,sameRegion=current&&club.region===current.region;
      const load=(world.transfers||[]).filter(t=>t.status==='offer'&&t.toClubId===club.id&&t.windowPhase===world.transferWindow?.phase&&t.season===world.season).length;
      const roleCap=(Number(club.power)||60)>=88?11:(Number(club.power)||60)>=78?9:7;
      const nationalityFit=countryKey(player.nationality)===countryKey(club.country);
      const score=distance*.56-Math.log1p(budget)*1.05-finance*5-reputation*.018-need.score*1.75-styleFit-(sameCountry?.28:sameRegion?.12:0)-(nationalityFit?.20:0)+load*1.65+Math.random()*.8;
      return {club,distance,budget,fee,wage,score,affordable,need,load,roleCap};
    }).filter(x=>x.distance<=maxGap&&x.affordable&&x.load<x.roleCap&&(x.need.score>-1.75||x.distance<=12)&&(rated<90||leagueFinanceFactor(x.club)>=.24)).sort((a,b)=>a.score-b.score);
    const shortlist=ordered.slice(0,rated>=90?12:rated>=85?11:10);
    const offers=shortlist.map(({club,budget,fee:rawFee,wage,need})=>{
      if(releaseClause>0&&budget<releaseClause/1_000_000)return null;
      const fee=player.contractYears<=0?0:releaseClause>0?rawFee:Math.min(rawFee||0,Math.max(.02,Math.round(budget*.90*100)/100));
      const role=suggestedTransferRole(player,club,need||{depth:0,score:0});      const reason=player.age<21?'План развития молодого футболиста':club.power>rated+8?'Усиление основного состава':fee===0?'Возможность подписания без трансферной компенсации':'Усиление состава';
      const years=player.age<21?rand(3,5):player.age<25?rand(3,5):player.age<29?rand(3,4):player.age<33?rand(2,3):rand(1,2);
      return {id:uid('offer'),clubId:club.id,clubName:club.name,league:club.league,fee,wage,years,role,reason,offerType:'permanent',type:'permanent'};
    }).filter(Boolean);
    const apps=Number(player.stats?.apps)||0,minutes=Number(player.stats?.minutes)||0;
    if(player.age<=23&&(apps<12||minutes<1350)){
      const loanTarget=ordered.find(({club,distance})=>distance<=17&&club.power>=player.rating-12&&club.power<=player.rating+9&&budgetOf(club)>.05);
      if(loanTarget&&!offers.some(o=>o.clubId===loanTarget.club.id)){
        const club=loanTarget.club,share=.55,wage=Math.round((Number(player.wage)||estimateWeeklyWage(player.rating,player.age,current)) * share/50)*50;
        offers.push({id:uid('offer'),clubId:club.id,clubName:club.name,league:club.league,fee:0,wage,years:1,role:club.power>=player.rating?'Ротация':'Основа',reason:'Аренда для получения игровой практики',offerType:'loan',type:'loan',wageShare:share});
      }
    }
    return offers;
  }
  function requestPlayerContractOffers(world,playerId){
    const player=world.players.find(p=>p.id===playerId);if(!player||player.isRetired||player.blockTransfers||player.loan)return [];
    const window=world.transferWindow;if(!window||window.status!=='open')return [];
    world.transfers=world.transfers||[];dedupeTransferOffers(world);
    const current=world.transfers.filter(t=>t.playerId===player.id&&t.status==='offer'&&t.windowPhase===window.phase&&t.season===world.season);
    const existingIds=new Set(current.map(t=>t.toClubId));
    if(current.length>=6)return current;
    const options=generateOffersForPlayer(world,player).filter(o=>!existingIds.has(o.clubId)).slice(0,6-current.length);
    options.forEach(o=>{const club=world.clubs.find(c=>c.id===o.clubId);world.transfers.unshift({id:uid('t'),playerId:player.id,playerName:player.name,fromClubId:player.clubId,fromClub:player.clubName||'Без клуба',toClubId:o.clubId,toClub:o.clubName,fee:o.fee,wage:o.wage,years:o.years,type:o.type||'permanent',wageShare:o.wageShare||null,contractTerms:proposedContractTerms(o.wage),reason:o.reason,status:'offer',rating:player.rating,age:player.age,marketValue:player.value,windowPhase:window.phase,season:world.season,clubPower:club?.power||0,role:o.role});});
    return world.transfers.filter(t=>t.playerId===player.id&&t.status==='offer'&&t.windowPhase===window.phase&&t.season===world.season);
  }

  function requestTransferToClub(world,playerId,targetClubId){
    const player=world.players.find(p=>p.id===playerId),buyer=world.clubs.find(c=>c.id===targetClubId);
    const window=world.transferWindow;
    if(!player||player.isRetired)return {ok:false,reason:'Футболист недоступен для трансфера'};
    if(player.loan)return {ok:false,reason:'Сначала заверши действующую аренду или запроси досрочный возврат'};
    if(player.blockTransfers)return {ok:false,reason:'Футболист запретил переходы'};
    if(!buyer)return {ok:false,reason:'Клуб не найден'};
    if(player.clubId===buyer.id)return {ok:false,reason:'Футболист уже выступает за этот клуб'};
    if(!window||window.status!=='open')return {ok:false,reason:'Запросить переход можно только во время трансферного окна'};
    world.transfers=world.transfers||[];dedupeTransferOffers(world);
    const duplicate=world.transfers.find(t=>t.playerId===player.id&&t.toClubId===buyer.id&&t.season===world.season&&t.windowPhase===window.phase);
    if(duplicate)return {ok:false,reason:'У этого клуба уже есть активное предложение'};
    const seller=world.clubs.find(c=>c.id===player.clubId)||null;
    const powerGap=Math.abs((buyer.power||60)-(player.rating||60));
    if(powerGap>34)return {ok:false,reason:'Уровень клуба слишком сильно отличается от уровня футболиста'};
    const budget=Math.max(0,Number(buyer.budget??estimateClubBudget(buyer))||0);
    const releaseClause=Math.max(0,Number(player.contractTerms?.releaseClause)||0);
    if(player.clubId&&releaseClause>0&&budget<releaseClause/1_000_000)return {ok:false,reason:'У клуба недостаточно средств для выплаты прописанных отступных'};
    const rawFee=calculateTransferFee(player,buyer,seller);
    const fee=player.clubId?(releaseClause>0?rawFee:Math.max(0,Math.min(rawFee,budget*.94))):0;
    if(fee>budget)return {ok:false,reason:'У клуба недостаточно средств на трансфер'};
    const wage=estimateWeeklyWage(player.rating,player.age,buyer);
    const role=buyer.power>=player.rating+7?'Ротация':buyer.power<=player.rating-9?'Основа':(player.age<21?'Молодёжь':'Ротация');
    const offer={id:uid('t'),playerId:player.id,playerName:player.name,fromClubId:player.clubId||null,fromClub:player.clubName||'Без клуба',toClubId:buyer.id,toClub:buyer.name,fee,wage,years:3,role,contractTerms:proposedContractTerms(wage),reason:'Запрос футболиста на переход',status:'offer',rating:player.rating,age:player.age,marketValue:player.value,contractYearsLeft:player.contractYears||0,windowPhase:window.phase,season:world.season,clubPower:buyer.power||0,requestedByUser:true};
    world.transfers.unshift(offer);window.offersCreated=(window.offersCreated||0)+1;
    addNews(world,'transfer',`${player.name} запросил переход в ${buyer.name}`,`Футболист обратился к клубу с запросом о переходе. Стороны могут согласовать сделку в ${window.phase==='winter'?'зимнее':'летнее'} окно.`,{playerId:player.id});
    return {ok:true,offer};
  }
  function requestLoanToClub(world,playerId,targetClubId,options={}){
    const player=(world.players||[]).find(p=>p.id===playerId),buyer=getClubIndex(world).get(targetClubId),seller=player&&getClubIndex(world).get(player.clubId);
    const window=world.transferWindow;
    if(!player||player.isRetired)return {ok:false,reason:'Футболист недоступен для аренды'};
    if(player.loan)return {ok:false,reason:'Футболист уже находится в аренде'};
    if(player.blockTransfers)return {ok:false,reason:'Футболист запретил переходы'};
    if(player.loanRequest?.status==='pending')return {ok:false,reason:'Сначала отмени запрос текущему клубу на поиск аренды'};
    if(!seller)return {ok:false,reason:'Для аренды нужен действующий клуб-владелец'};
    if(!buyer)return {ok:false,reason:'Клуб не найден'};
    if(seller.id===buyer.id)return {ok:false,reason:'Нельзя отправить футболиста в аренду в свой клуб'};
    if(!window||window.status!=='open')return {ok:false,reason:'Запросить аренду можно только во время трансферного окна'};
    world.transfers=world.transfers||[];dedupeTransferOffers(world);
    const duplicate=world.transfers.find(t=>t.playerId===player.id&&t.toClubId===buyer.id&&t.season===world.season&&t.windowPhase===window.phase&&t.status==='offer');
    if(duplicate)return {ok:false,reason:'У этого клуба уже есть активный запрос или предложение'};
    const powerGap=Math.abs((Number(buyer.power)||60)-(Number(player.rating)||60));
    if(powerGap>28)return {ok:false,reason:'Уровень выбранного клуба слишком сильно отличается от уровня футболиста'};
    const loanSeasons=clamp(Math.round(Number(options.loanSeasons)||0),0,2);
    const wageShare=clamp(Number.isFinite(Number(options.wageShare))?Number(options.wageShare):.60,0,1);
    const loanFeeEuro=clamp(Number(options.loanFeeEuro)||0,0,1_000_000_000);
    const loanFee=loanFeeEuro/1_000_000;
    const buyOption=!!options.buyOption;
    const buyOptionFeeEuro=buyOption?clamp(Number(options.buyOptionFeeEuro)||0,0,1_000_000_000):0;
    const buyOptionFee=buyOptionFeeEuro/1_000_000;
    const budget=Math.max(0,Number(buyer.budget??estimateClubBudget(buyer))||0);
    if(loanFee>budget)return {ok:false,reason:'У клуба недостаточно средств для оплаты аренды'};
    if(buyOption&&buyOptionFee<=0)return {ok:false,reason:'Укажи сумму опции выкупа'};
    const returnSeasonYear=seasonStartYear(world.season)+loanSeasons;
    const parentWage=Math.max(100,Number(player.wage)||estimateWeeklyWage(player.rating,player.age,seller));
    const loanWage=Math.round(parentWage*wageShare/50)*50;
    const role=['Основа','Ротация','Резерв','Молодёжь'].includes(options.role)?options.role:(buyer.power>=player.rating+7?'Ротация':buyer.power<=player.rating-9?'Основа':player.age<21?'Молодёжь':'Ротация');
    const offer={id:uid('t'),playerId:player.id,playerName:player.name,fromClubId:seller.id,fromClub:seller.name,toClubId:buyer.id,toClub:buyer.name,fee:loanFee,wage:loanWage,wageShare,years:loanSeasons+1,loanSeasons,returnSeasonYear,returnWeek:34,buyOption,buyOptionFee,buyOptionFeeEuro,buyOptionWage:parentWage,buyOptionYears:3,role,type:'loan',isLoan:true,contractTerms:normalizeContractTermsData({}),reason:'Запрос игрока на аренду',status:'offer',rating:player.rating,age:player.age,marketValue:player.value,contractYearsLeft:player.contractYears||0,windowPhase:window.phase,season:world.season,clubPower:buyer.power||0,requestedByUser:true};
    world.transfers.unshift(offer);window.offersCreated=(window.offersCreated||0)+1;
    addNews(world,'transfer',`${player.name} запросил аренду в ${buyer.name}`,`Клуб получил запрос на аренду из ${seller.name}. Предлагаемый срок: ${loanSeasons===0?'до конца сезона':`${loanSeasons} сезон(а)`}; доля зарплаты клуба-арендатора — ${Math.round(wageShare*100)}%.`,{playerId:player.id});
    return {ok:true,offer};
  }
  function negotiateLoanOffer(world,transferId,proposal={}){
    const offer=(world.transfers||[]).find(t=>t.id===transferId&&t.status==='offer'&&t.type==='loan');
    if(!offer)return {status:'rejected',message:'Предложение аренды больше не действует'};
    const player=(world.players||[]).find(p=>p.id===offer.playerId),club=getClubIndex(world).get(offer.toClubId);
    if(!player||!club||player.loan)return {status:'rejected',message:'Футболист или клуб больше недоступен'};
    const loanSeasons=clamp(Math.round(Number(proposal.loanSeasons)||0),0,2),wageShare=clamp(Number.isFinite(Number(proposal.wageShare))?Number(proposal.wageShare):.60,0,1);
    const feeEuro=clamp(Number(proposal.loanFeeEuro)||0,0,1_000_000_000),fee=feeEuro/1_000_000;
    const buyOption=!!proposal.buyOption,buyOptionFeeEuro=buyOption?clamp(Number(proposal.buyOptionFeeEuro)||0,0,1_000_000_000):0,buyOptionFee=buyOptionFeeEuro/1_000_000;
    const budget=Math.max(0,Number(club.budget??estimateClubBudget(club))||0);
    if(fee>budget)return {status:'rejected',message:'Клуб не располагает средствами для оплаты аренды'};
    if(buyOption&&buyOptionFee<=0)return {status:'rejected',message:'Укажи сумму опции выкупа'};
    offer.loanSeasons=loanSeasons;offer.returnSeasonYear=seasonStartYear(world.season)+loanSeasons;offer.returnWeek=34;offer.wageShare=wageShare;
    offer.fee=fee;offer.wage=Math.round((Number(player.wage)||100)*wageShare/50)*50;offer.buyOption=buyOption;offer.buyOptionFee=buyOptionFee;offer.buyOptionFeeEuro=buyOptionFeeEuro;
    if(['Основа','Ротация','Резерв','Молодёжь'].includes(proposal.role))offer.role=player.age<21||proposal.role!=='Молодёжь'?proposal.role:'Ротация';
    offer.negotiatedAt=Date.now();offer.loanTermsNegotiated=true;
    return {status:'accepted',message:'Условия аренды обновлены. Теперь можно принять аренду.',offer};
  }
  function negotiatePlayerContract(world,playerId,proposal={}){
    const player=world.players.find(p=>p.id===playerId),club=player&&world.clubs.find(c=>c.id===player.clubId);
    if(!player||!club||player.isRetired)return {status:'rejected',message:'Сейчас нельзя вести переговоры по контракту'};
    const years=clamp(Math.round(Number(proposal.years)||3),1,5);
    const requestedRole=['Основа','Ротация','Резерв','Молодёжь'].includes(proposal.role)?proposal.role:(player.squadRole||'Ротация');const role=player.age<21?requestedRole:(requestedRole==='Молодёжь'?'Ротация':requestedRole);
    const currentWage=Math.max(100,Number(player.wage)||estimateWeeklyWage(player.rating,player.age,club));
    const requestedWage=Math.max(100,Math.round((Number(proposal.wage)||currentWage)/50)*50);
    const requestedTerms=normalizeContractTermsData(proposal);
    const expected=estimateWeeklyWage(player.rating,player.age,club);
    const finance=clamp((Number(club.budget??estimateClubBudget(club))||.1)/(estimateClubBudget(club)||.1),.72,1.42);
    const performance=clamp(.94+(Number(player.morale||65)-65)*.002+(Number(player.stats?.avgRating||6.5)-6.5)*.035,.82,1.16);
    const squadFit=role==='Основа'&&player.rating<(club.power||60)-9?.88:role==='Резерв'&&player.rating>(club.power||60)+5?1.04:1;
    const maxAccepted=Math.max(currentWage*1.06,Math.round(expected*finance*performance*squadFit/50)*50);
    const bonusLoad=requestedTerms.signingBonus/Math.max(52,years*52)+requestedTerms.appearanceBonus*.10+requestedTerms.goalBonus*.16+requestedTerms.assistBonus*.12+requestedTerms.cleanSheetBonus*.08;
    const maxBonusLoad=maxAccepted*.28;
    const accept=(w,y,r,terms)=>{
      const t=normalizeContractTermsData(terms);
      const signingCost=t.signingBonus/1_000_000,budget=Number(club.budget??estimateClubBudget(club));
      if(signingCost>budget)return false;
      club.budget=Math.max(0,budget-signingCost);
      player.contractHistory=Array.isArray(player.contractHistory)?player.contractHistory:[];
      player.contractHistory.unshift({season:world.season,club:club.name,years:y,wage:w,role:r,kind:'renewal',contractTerms:{...t}});
      player.contractYears=y;player.contractStartSeason=world.season;player.contractExpiredSeason=null;player.wage=w;player.squadRole=r;player.squadRoleManual=true;applyContractTerms(player,t);
      player.contractNegotiation={status:'accepted',updatedAt:Date.now(),years:y,wage:w,role:r,contractTerms:{...t}};
      addNews(world,'player',`${player.name} подписал новый контракт с ${club.name}`,`Срок соглашения — ${y} года, зарплата — €${w.toLocaleString('ru-RU')} в неделю${t.signingBonus?`, подписной бонус — €${t.signingBonus.toLocaleString('ru-RU')}`:''}.`,{playerId:player.id});
      return true;
    };
    if(requestedWage<=maxAccepted&&bonusLoad<=maxBonusLoad){
      if(!accept(requestedWage,years,role,requestedTerms))return {status:'rejected',message:'Клуб не может выплатить такой подписной бонус из текущего бюджета.'};
      return {status:'accepted',wage:requestedWage,years,role,contractTerms:requestedTerms,message:'Клуб согласился на предложенные условия. Новый контракт подписан.'};
    }
    if(requestedWage<=maxAccepted*1.42&&bonusLoad<=maxBonusLoad*1.8){
      const counterWage=Math.max(currentWage,Math.round(maxAccepted/50)*50);
      const counterTerms={...requestedTerms,signingBonus:Math.min(requestedTerms.signingBonus,Math.round(counterWage*3)),appearanceBonus:Math.min(requestedTerms.appearanceBonus,Math.round(counterWage*.08)),goalBonus:Math.min(requestedTerms.goalBonus,Math.round(counterWage*.12)),assistBonus:Math.min(requestedTerms.assistBonus,Math.round(counterWage*.09)),cleanSheetBonus:Math.min(requestedTerms.cleanSheetBonus,Math.round(counterWage*.06))};
      player.contractNegotiation={status:'counter',counterOffer:{wage:counterWage,years:Math.min(5,Math.max(years,player.contractYears||1)),role,...counterTerms},requested:{wage:requestedWage,years,role,...requestedTerms},updatedAt:Date.now()};
      return {status:'counter',wage:counterWage,years:player.contractNegotiation.counterOffer.years,role,contractTerms:counterTerms,message:`Клуб выдвинул встречный вариант: €${counterWage.toLocaleString('ru-RU')} в неделю и более скромные бонусы.`};
    }
    player.contractNegotiation={status:'rejected',requested:{wage:requestedWage,years,role,...requestedTerms},updatedAt:Date.now()};
    return {status:'rejected',message:'Клуб отклонил запрос: общая стоимость зарплаты и бонусов слишком высока для его бюджета или роли футболиста.'};
  }
  function acceptContractCounterOffer(world,playerId){
    const player=world.players.find(p=>p.id===playerId),pending=player?.contractNegotiation;
    if(!player||!pending||pending.status!=='counter'||!pending.counterOffer)return false;
    const club=world.clubs.find(c=>c.id===player.clubId);if(!club)return false;
    const offer=pending.counterOffer;if(player.age>=21&&offer.role==='Молодёжь')offer.role='Ротация';const terms=normalizeContractTermsData(offer),signingCost=terms.signingBonus/1_000_000,budget=Number(club.budget??estimateClubBudget(club));
    if(signingCost>budget)return false;club.budget=Math.max(0,budget-signingCost);
    player.contractHistory=Array.isArray(player.contractHistory)?player.contractHistory:[];
    player.contractHistory.unshift({season:world.season,club:club.name,years:offer.years,wage:offer.wage,role:offer.role,kind:'renewal-counter',contractTerms:{...terms}});
    player.contractYears=offer.years;player.contractStartSeason=world.season;player.contractExpiredSeason=null;player.wage=offer.wage;player.squadRole=offer.role;player.squadRoleManual=true;applyContractTerms(player,terms);
    player.contractNegotiation={status:'accepted',updatedAt:Date.now(),years:offer.years,wage:offer.wage,role:offer.role,contractTerms:{...terms},counterAccepted:true};
    addNews(world,'player',`${player.name} согласился на новый контракт с ${club.name}`,`Клуб предложил €${offer.wage.toLocaleString('ru-RU')} в неделю на ${offer.years} года.`,{playerId:player.id});
    return true;
  }
  function negotiateTransferOffer(world,transferId,proposal={}){
    const offer=world.transfers.find(t=>t.id===transferId&&t.status==='offer');
    if(!offer)return {status:'rejected',message:'Предложение больше не действует'};
    const wage=Math.max(100,Math.round((Number(proposal.wage)||offer.wage||100)/50)*50);
    const years=clamp(Math.round(Number(proposal.years)||offer.years||3),1,5);
    const buyer=world.clubs.find(c=>c.id===offer.toClubId);if(!buyer)return {status:'rejected',message:'Клуб больше не найден'};
    const ceiling=Math.max(Number(offer.wage)||100,Math.round((Number(offer.wage)||100)*(buyer.power>=85?1.3:buyer.power>=70?1.22:1.15)/50)*50);
    const targetPlayer=world.players.find(p=>p.id===offer.playerId);const requestedRole=['Основа','Ротация','Резерв','Молодёжь'].includes(proposal.role)?proposal.role:(offer.role||'Ротация');const role=targetPlayer?.age<21?requestedRole:(requestedRole==='Молодёжь'?'Ротация':requestedRole);
    const terms=normalizeContractTermsData(proposal),bonusLoad=terms.signingBonus/Math.max(52,years*52)+terms.appearanceBonus*.10+terms.goalBonus*.16+terms.assistBonus*.12+terms.cleanSheetBonus*.08;
    const bonusCeiling=ceiling*.25;
    if(wage<=ceiling&&bonusLoad<=bonusCeiling){offer.wage=wage;offer.years=years;offer.role=role;offer.contractTerms=terms;offer.playerNegotiatedTerms=true;offer.negotiatedAt=Date.now();return {status:'accepted',wage,years,contractTerms:terms,message:'Клуб принял новые условия личного контракта. Теперь можно завершить переход.'};}
    if(wage<=ceiling*1.45&&bonusLoad<=bonusCeiling*1.8){const counter=Math.round(ceiling/50)*50;const counterTerms={...terms,signingBonus:Math.min(terms.signingBonus,counter*3),appearanceBonus:Math.min(terms.appearanceBonus,Math.round(counter*.08)),goalBonus:Math.min(terms.goalBonus,Math.round(counter*.12)),assistBonus:Math.min(terms.assistBonus,Math.round(counter*.09)),cleanSheetBonus:Math.min(terms.cleanSheetBonus,Math.round(counter*.06))};offer.counterTerms={wage:counter,years:Math.min(5,Math.max(years,offer.years||2)),role,contractTerms:counterTerms};return {status:'counter',wage:counter,years:offer.counterTerms.years,contractTerms:counterTerms,message:`Клуб готов предложить €${counter.toLocaleString('ru-RU')} в неделю с уменьшенными бонусами.`};}
    return {status:'rejected',message:'Клуб не согласен на такую общую стоимость контракта. Попробуй снизить зарплату или бонусы.'};
  }
  function acceptTransferCounterTerms(world,transferId){
    const offer=world.transfers.find(t=>t.id===transferId&&t.status==='offer');if(!offer||!offer.counterTerms)return false;
    offer.wage=offer.counterTerms.wage;offer.years=offer.counterTerms.years;if(offer.counterTerms.role)offer.role=offer.counterTerms.role;const player=world.players.find(p=>p.id===offer.playerId);if(player?.age>=21&&offer.role==='Молодёжь')offer.role='Ротация';offer.contractTerms=normalizeContractTermsData(offer.counterTerms.contractTerms||{});offer.playerNegotiatedTerms=true;offer.negotiatedAt=Date.now();delete offer.counterTerms;return true;
  }

  function finishSeason(world,leagueId){
    const table=standings(world,leagueId),top=table[0],scored=playerLeaders(world,leagueId,'scorers'),assisted=playerLeaders(world,leagueId,'assists'),rated=playerLeaders(world,leagueId,'ratings');
    const playerOfMatch=world.players.filter(p=>p.leagueId===leagueId&&!p.isRetired&&(p.stats.playerOfMatch||0)>0).sort((a,b)=>(b.stats.playerOfMatch||0)-(a.stats.playerOfMatch||0))[0];
    const winners=[
      {type:'Чемпион лиги',winner:top?.name||'—',detail:world.clubs.find(c=>c.id===top?.id)?.league||'',winnerClubId:top?.id,category:'leagues'},
      {type:'Лучший бомбардир',winner:scored[0]?.name||'—',playerId:scored[0]?.id,detail:`${scored[0]?.stats.goals||0} голов`,category:'leagues'},
      {type:'Лучший ассистент',winner:assisted[0]?.name||'—',playerId:assisted[0]?.id,detail:`${assisted[0]?.stats.assists||0} ассистов`,category:'leagues'},
      {type:'Игрок сезона',winner:rated[0]?.name||'—',playerId:rated[0]?.id,detail:`Средняя оценка ${(rated[0]?.stats.avgRating||0).toFixed(2)}`,category:'leagues'},
      {type:'Игрок матча',winner:playerOfMatch?.name||'—',playerId:playerOfMatch?.id,detail:`Лучший игрок в ${playerOfMatch?.stats.playerOfMatch||0} матчах`,category:'leagues'}
    ];
    const records=winners.map(x=>({...x,id:uid('a'),leagueId,season:world.season}));
    world.awards.unshift(...records);
    const leagueName=world.clubs.find(c=>c.id===top?.id)?.league||'League';
    world.trophies.unshift({id:uid('cup'),name:leagueName,winner:top?.name||'—',winnerClubId:top?.id,season:world.season,type:'league',category:'leagues'});
    const winnerClub=world.clubs.find(c=>c.id===top?.id);if(winnerClub)awardClubPlayers(world,winnerClub,leagueName,'leagues');
    records.filter(a=>a.playerId).forEach(a=>{const p=world.players.find(x=>x.id===a.playerId);addPlayerTrophy(p,{name:a.type,season:world.season,category:'leagues',detail:a.detail,kind:'individual'});});
    addNews(world,'club',`${top?.name||'Клуб'} завершает сезон чемпионом`,`${leagueName}: итоговая таблица определила чемпиона сезона ${world.season}.`);
    const seasonRounds=world.rounds?.[leagueId]?.total||38;const minApps=Math.max(12,Math.ceil(seasonRounds*.42));const candidates=world.players.filter(p=>p.leagueId===leagueId&&p.stats.apps>=minApps&&!p.isRetired).sort((a,b)=>(b.stats.avgRating||0)-(a.stats.avgRating||0));
    const teamOfSeason=[],teamPlayers=[];
    ['ВРТ','ПЗ','ЦЗ','ЦЗ','ЛЗ','ОПЗ','ЦП','АПЗ','ПВ','ЛВ','НАП'].forEach(pos=>{const p=candidates.find(x=>x.position===pos&&!teamPlayers.some(y=>y.id===x.id));if(p){teamPlayers.push(p);teamOfSeason.push(p.name);}});
    const teamAward={id:uid('a'),type:'Команда сезона',winner:teamOfSeason.join(' · ')||'Пока нет данных',detail:'Символическая сборная по средней оценке',leagueId,season:world.season,category:'leagues',playerIds:teamPlayers.map(p=>p.id)};
    world.awards.unshift(teamAward);
    teamPlayers.forEach(p=>addPlayerTrophy(p,{name:'Команда сезона',season:world.season,category:'leagues',detail:leagueName,kind:'individual'}));
    return {table,winners,teamOfSeason,teamPlayers};
  }
  function generateBeastAwards(world){
    world.beastHistory=Array.isArray(world.beastHistory)?world.beastHistory:[];
    const existing=world.beastHistory.find(x=>x.season===world.season);if(existing)return existing;
    const leagueWeeks=Math.max(30,...D.leagues.map(l=>world.rounds?.[l.id]?.total||38));
    // A strong partial season can qualify: fewer appearances are required, but minutes and performance still matter.
    const minApps=Math.max(6,Math.ceil(leagueWeeks*.18)),minMinutes=360;
    initCountryCoefficients(world);
    const placeByClub=new Map(),clubLeagueSizes=new Map(),clubById=getClubIndex(world);
    const leagueStrengthScore=club=>{const base=clamp((leagueFinanceFactor(club||{})-.12)/1.23*100,0,100);const coefficient=Number(world.countryCoefficients?.[club?.country]?.current)||0;const coefficientScore=coefficient>0?clamp(coefficient/25*100,0,100):base;return clamp(base*.68+coefficientScore*.32,0,100);};
    const clubPointsRate=new Map(),clubTrophyPoints=new Map(),clubAchievements=new Map();
    D.leagues.forEach(l=>{
      const table=standings(world,l.id);clubLeagueSizes.set(l.id,Math.max(1,table.length));
      table.forEach((club,index)=>{
        placeByClub.set(club.id,index);
        const games=Math.max(1,Number(club.played)||0);
        clubPointsRate.set(club.id,clamp((Number(club.points)||0)/(games*3)*100,0,100));
      });
    });
    (world.trophies||[]).filter(t=>t.season===world.season&&t.winnerClubId).forEach(t=>{
      const points=t.category==='international-clubs'?48:t.category==='leagues'?34:t.category==='cups'?24:16;
      clubTrophyPoints.set(t.winnerClubId,Math.min(100,(clubTrophyPoints.get(t.winnerClubId)||0)+points));
      if(!clubAchievements.has(t.winnerClubId))clubAchievements.set(t.winnerClubId,[]);
      clubAchievements.get(t.winnerClubId).push(t.name||'Трофей');
    });
    const scoreProduction=(p,st,apps)=>{
      const g=Number(st.goals)||0,a=Number(st.assists)||0,cs=Number(st.cleanSheets)||0;
      const t=Number(st.tackles)||0,inter=Number(st.interceptions)||0,blocks=Number(st.blocks)||0;
      // Goalkeepers remain eligible for the overall award, but their production
      // is normalized to the same 0-100 scale as outfield roles. Saves and clean
      // sheets matter without automatically outweighing goals, assists or field play.
      if(p.position==='ВРТ')return clamp(
        Math.min(22,Math.max(0,((Number(st.avgRating)||6.2)-6.3)*18))+
        Math.min(18,(cs/apps)*45)+Math.min(14,((Number(st.saves)||0)/apps)*1.6)+
        Math.min(10,((Number(st.playerOfMatch)||0)/apps)*45)+
        Math.min(10,((Number(st.teamWins)||0)/apps)*15)+
        Math.min(6,Math.max(0,(Number(p.rating)||70)-70)*.25),0,100);
      if(['ЦЗ','ЛЗ','ПЗ'].includes(p.position))return clamp(
        Math.min(24,(cs/apps)*72)+Math.min(24,(t/apps)*5.2)+Math.min(22,(inter/apps)*5.5)+
        Math.min(12,(blocks/apps)*4.5)+Math.min(18,g*1.15+a*1.05),0,100);
      if(['ОПЗ','ЦП','АПЗ'].includes(p.position))return clamp(
        Math.min(43,g*2.15+a*2.65)+Math.min(22,(t/apps)*5.1)+
        Math.min(20,(inter/apps)*5.2)+Math.min(15,(blocks/apps)*3.5),0,100);
      return clamp(Math.min(72,g*2.55+a*2.15)+Math.min(18,(Number(st.playerOfMatch)||0)/apps*42)+
        Math.min(10,Math.max(0,(Number(st.avgRating)||6.2)-6.8)*15),0,100);
    };
    const eligible=[];
    for(const p of world.players){
      const st=p.stats,apps=Number(st?.apps)||0,minutes=Number(st?.minutes)||0,avg=Number(st?.avgRating)||6.2;
      if(p.isRetired||!st||apps<minApps||minutes<minMinutes||avg<6.35)continue;
      const winRate=(Number(st.teamWins)||0)/Math.max(1,apps),drawRate=(Number(st.teamDraws)||0)/Math.max(1,apps);
      const club=clubById.get(p.clubId)||null;
      // A modest keeper calibration prevents inflated simulated save grades from dominating;
      // keepers remain fully eligible in the same overall ballot.
      const awardAverage=p.position==='ВРТ'?6.35+(avg-6.35)*.78:avg;
      const formScore=clamp((awardAverage-5.35)*30,0,100)*.78+clamp((Number(p.form||65)-45)*1.8,0,100)*.12+clamp(minutes/(leagueWeeks*90)*100,0,100)*.10;
      // Competition strength blends the established league tier with the country's
      // actual continental coefficient, so results on stronger stages matter more.
      const leagueScore=leagueStrengthScore(club);
      const clubPlace=placeByClub.get(p.clubId)??Math.floor((clubLeagueSizes.get(p.leagueId)||20)*.55);
      const leagueSize=clubLeagueSizes.get(p.leagueId)||20;
      const placementScore=clamp((1-clubPlace/Math.max(1,leagueSize-1))*100,0,100);
      const pointsScore=clubPointsRate.get(p.clubId)||0;
      const trophyScore=clubTrophyPoints.get(p.clubId)||0;
      const achievementScore=clamp(placementScore*.58+pointsScore*.12+trophyScore*.30,0,100);
      const teamScore=clamp(winRate*38+drawRate*10+placementScore*.25+pointsScore*.17+trophyScore*.20,0,100);
      const playingTimeScore=clamp(minutes/(leagueWeeks*90)*100,0,100);
      const productionScore=scoreProduction(p,st,apps);
      // Individual impact matters most, but league quality and actual club achievements now have meaningful weight.
      const score=productionScore*.27+formScore*.18+teamScore*.21+leagueScore*.17+achievementScore*.13+playingTimeScore*.04;
      const components={production:productionScore,team:teamScore,form:formScore,league:leagueScore,achievement:achievementScore,playingTime:playingTimeScore};
      const ordered=Object.entries(components).sort((a,b)=>b[1]-a[1]).slice(0,3);
      const achievements=clubAchievements.get(p.clubId)||[];
      const reason=`Главные факторы: ${ordered.map(([k,v])=>({production:'личный вклад',team:'результаты команды',form:'оценки и стабильность',league:'сила лиги',achievement:'достижения клуба',playingTime:'сыгранное время'}[k]+' '+Math.round(v)+' / 100')).join('; ')}${achievements.length?`. Трофеи клуба: ${[...new Set(achievements)].join(', ')}.`:'.'} Итог учитывает позицию и уровень соревнования.`;
      eligible.push({p,st,apps,goals:Number(st.goals)||0,assists:Number(st.assists)||0,avg,score,components,reason,leagueScore,achievements});
    }
    const labels={best_player:'Лучший игрок мира',best_goalkeeper:'Лучший вратарь мира',best_forward:'Лучший нападающий мира',best_defender:'Лучший защитник мира',best_midfielder:'Лучший полузащитник мира',best_young:'Лучший молодой игрок мира'};
    const positions={best_goalkeeper:new Set(['ВРТ']),best_defender:new Set(['ЦЗ','ПЗ','ЛЗ']),best_midfielder:new Set(['ОПЗ','ЦП','АПЗ']),best_forward:new Set(['НАП','ФРВ','ЛВ','ПВ'])};
    const keys=Object.keys(labels),top=Object.fromEntries(keys.map(k=>[k,[]]));
    const addTop=(key,row,value)=>{
      const list=top[key];let lo=0,hi=list.length;
      while(lo<hi){const mid=(lo+hi)>>1;if(list[mid].score>=value)lo=mid+1;else hi=mid;}
      if(lo>=30)return;list.splice(lo,0,{...row,score:value});if(list.length>30)list.pop();
    };
    for(const row of eligible){
      const {p,st,score}=row;
      // The overall ranking is position-neutral: keepers and outfield players
      // compete together using their calibrated role-aware production score.
      addTop('best_player',row,score);
      if(positions.best_goalkeeper.has(p.position)){
        const apps=Math.max(1,row.apps),minutes=Number(st.minutes)||0;
        const keeperParts={
          performance:Math.min(30,Math.max(0,((Number(st.avgRating)||6.2)-6.15)*22)),
          cleanSheets:Math.min(25,((Number(st.cleanSheets)||0)/apps)*60),
          saves:Math.min(18,((Number(st.saves)||0)/apps)*2.5),
          team:Math.min(16,((Number(st.teamWins)||0)/apps)*20),
          playingTime:clamp(minutes/(leagueWeeks*90)*100,0,100)*.05,
          playerOfMatch:Math.min(12,((Number(st.playerOfMatch)||0)/apps)*60)
        };
        const keeperScore=clamp(Object.values(keeperParts).reduce((sum,value)=>sum+value,0),0,100);
        const keeperRow={...row,components:keeperParts,reason:'Отдельная оценка вратаря учитывает качество игры, сухие матчи, сейвы, победы, награды игрока матча и игровое время.'};
        addTop('best_goalkeeper',keeperRow,keeperScore);
      }
      if(positions.best_defender.has(p.position))addTop('best_defender',row,score);
      if(positions.best_midfielder.has(p.position))addTop('best_midfielder',row,score);
      if(positions.best_forward.has(p.position))addTop('best_forward',row,score);
      if(p.age<=21)addTop('best_young',row,score+Math.max(0,22-p.age)*.12);
    }
    const entries=list=>list.map(({p,score,components,reason,leagueScore})=>({rank:0,playerId:p.id,name:p.name,nationality:p.nationality||'Не указано',clubName:p.clubName||'Без клуба',clubId:p.clubId||null,leagueName:p.leagueName||'',position:p.position,age:p.age,rating:p.rating,average:Number(p.stats.avgRating||0),goals:p.stats.goals||0,assists:p.stats.assists||0,cleanSheets:p.stats.cleanSheets||0,saves:p.stats.saves||0,apps:p.stats.apps||0,minutes:p.stats.minutes||0,playerOfMatch:p.stats.playerOfMatch||0,score:Number(score.toFixed(3)),leagueStrength:Number((leagueScore||0).toFixed(1)),achievements:(world.trophies||[]).filter(t=>t.season===world.season&&t.winnerClubId===p.clubId).map(t=>t.name),components:Object.fromEntries(Object.entries(components||{}).map(([k,v])=>[k,Number(v.toFixed(1))])),reason}));
    const categories={};keys.forEach(key=>{categories[key]={label:labels[key],minimumApps:minApps,minimumMinutes:minMinutes,entries:entries(top[key]).map((x,i)=>({...x,rank:i+1}))};});
    const candidates=eligible.slice().sort((a,b)=>b.score-a.score).map(x=>x.p),lineup=[],teamPlayers=[],used=new Set();
    const bestKeeper=top.best_goalkeeper[0]?.p;
    if(bestKeeper){used.add(bestKeeper.id);teamPlayers.push(bestKeeper);lineup.push({playerId:bestKeeper.id,name:bestKeeper.name,nationality:bestKeeper.nationality||'Не указано',clubName:bestKeeper.clubName||'—',clubId:bestKeeper.clubId||null,position:'ВРТ',average:Number(bestKeeper.stats.avgRating||0),apps:bestKeeper.stats.apps||0,rating:bestKeeper.rating,leagueStrength:Number(leagueStrengthScore(clubById.get(bestKeeper.clubId)||{league:bestKeeper.leagueName,leagueId:bestKeeper.leagueId}).toFixed(1)),achievements:(world.trophies||[]).filter(t=>t.season===world.season&&t.winnerClubId===bestKeeper.clubId).map(t=>t.name)});}
    ['ПЗ','ЦЗ','ЦЗ','ЛЗ','ОПЗ','ЦП','АПЗ','ПВ','ЛВ','НАП'].forEach(pos=>{const p=candidates.find(x=>x.position===pos&&!used.has(x.id));if(p){used.add(p.id);teamPlayers.push(p);lineup.push({playerId:p.id,name:p.name,nationality:p.nationality||'Не указано',clubName:p.clubName||'—',clubId:p.clubId||null,position:pos,average:Number(p.stats.avgRating||0),apps:p.stats.apps||0,rating:p.rating,leagueStrength:Number(leagueStrengthScore(clubById.get(p.clubId)||{league:p.leagueName,leagueId:p.leagueId}).toFixed(1)),achievements:(world.trophies||[]).filter(t=>t.season===world.season&&t.winnerClubId===p.clubId).map(t=>t.name)});}});
    categories.team_of_season={label:'Команда сезона',entries:lineup};
    // Determine the best club by league placement, points rate, league strength and trophies.
    const clubScores=[];
    for(const league of D.leagues){
      const table=standings(world,league.id),size=Math.max(1,table.length);
      table.forEach((club,index)=>{
        const games=Math.max(1,Number(club.played)||0),placeScore=(1-index/size)*100,pointsScore=clamp((Number(club.points)||0)/(games*3)*100,0,100);
        const strength=leagueStrengthScore(club);
        const trophies=(world.trophies||[]).filter(t=>t.season===world.season&&t.winnerClubId===club.id).length;
        const continental=(world.trophies||[]).some(t=>t.season===world.season&&t.winnerClubId===club.id&&t.category==='international-clubs');
        const score=placeScore*.48+pointsScore*.22+strength*.15+Math.min(100,trophies*22+(continental?24:0))*.15;
        clubScores.push({club,score,place:index+1,size,pointsScore,strength,trophies});
        const previous=Number(club.reputation||club.power||55);
        club.reputation=clamp(previous*.72+score*.28,20,100);
        club.status=club.reputation>=90?'Мировая элита':club.reputation>=78?'Элитный клуб':club.reputation>=65?'Сильный клуб':club.reputation>=50?'Стабильный клуб':'Развивающийся клуб';
      });
    }
    clubScores.sort((a,b)=>b.score-a.score);
    const bestClub=clubScores[0];
    if(bestClub){
      const award={id:uid('a'),type:'Лучший клуб сезона',winner:bestClub.club.name,winnerClubId:bestClub.club.id,detail:`Итоговый балл ${bestClub.score.toFixed(1)} · ${bestClub.place}-е место в ${bestClub.club.league||'чемпионате'}`,season:world.season,category:'leagues'};
      world.awards.unshift(award);
      world.trophies.unshift({id:uid('cup'),name:'Лучший клуб сезона',winner:bestClub.club.name,winnerClubId:bestClub.club.id,season:world.season,type:'league',category:'leagues'});
    }
    const record={season:world.season,minimumApps:minApps,minimumMinutes:minMinutes,categories,createdAt:Date.now(),bestClub:bestClub?{clubId:bestClub.club.id,name:bestClub.club.name,score:Number(bestClub.score.toFixed(2)),reason:'Оценены место в лиге, очки за матч, сила чемпионата и выигранные трофеи.'}:null};
    world.beastHistory.unshift(record);if(world.beastHistory.length>20)world.beastHistory.length=20;
    const playerIndex=getPlayerIndex(world);
    Object.entries(categories).forEach(([key,data])=>{
      const topEntry=data.entries[0];if(!topEntry)return;
      const player=playerIndex.get(topEntry.playerId);
      world.awards.unshift({id:uid('beast'),type:data.label,winner:topEntry.name,playerId:topEntry.playerId,detail:`THE BEST · ${topEntry.reason}`,season:world.season,category:'leagues'});
      if(key!=='team_of_season')addPlayerTrophy(player,{name:data.label,season:world.season,category:'the-beast',detail:'THE BEST · мировая награда',kind:'individual'});
      else data.entries.forEach(entry=>addPlayerTrophy(playerIndex.get(entry.playerId),{name:'Команда мира · THE BEST',season:world.season,category:'the-beast',detail:'Мировая символическая сборная',kind:'individual'}));
    });
    return record;
  }
  function settleClubFinances(world){
    const season=world.season;if(world.financeSettledSeason===season)return world.financeHistory?.[0]||null;
    const payroll=new Map(world.clubs.map(c=>[c.id,0])),performanceBonusCosts=new Map(world.clubs.map(c=>[c.id,0]));
    world.players.forEach(p=>{
      if(p.isRetired)return;
      if(p.clubId){const list=payroll.get(p.clubId);if(list!==undefined){payroll.set(p.clubId,list+(Number(p.wage)||0)*52/1_000_000);const bonus=contractBonusCost(p,p.contractTerms,p.stats||{});performanceBonusCosts.set(p.clubId,(performanceBonusCosts.get(p.clubId)||0)+bonus/1_000_000);}}
      if(p.loan?.parentClubId){const parentPayroll=payroll.get(p.loan.parentClubId),parentShare=1-clamp(Number.isFinite(Number(p.loan.wageShare))?Number(p.loan.wageShare):.60,0,1),parentWage=Number(p.loan.parentWage)||0;if(parentPayroll!==undefined&&parentShare>0)payroll.set(p.loan.parentClubId,parentPayroll+parentWage*parentShare*52/1_000_000);}
    });
    const placements=new Map();D.leagues.forEach(l=>standings(world,l.id).forEach((c,i)=>placements.set(c.id,{place:i+1,total:Math.max(1,world.clubs.filter(x=>x.leagueId===l.id).length)})));
    const reports=[];
    world.clubs.forEach(club=>{
      const finance=leagueFinanceFactor(club),power=Number(club.power)||60,pos=placements.get(club.id),placeFactor=pos?Math.max(0,(pos.total-pos.place+1)/pos.total):.5;
      const broadcast=(11+power*.12)*finance;
      const sporting=(5+15*placeFactor)*finance;
      const sponsorship=(power*.09)*finance;
      const trophies=(world.trophies||[]).filter(t=>t.season===season&&t.winnerClubId===club.id).length;
      const continental=(world.trophies||[]).some(t=>t.season===season&&t.winnerClubId===club.id&&t.category==='international-clubs')?6.5*finance:0;
      const prize=trophies*1.8*finance+continental;
      const wages=payroll.get(club.id)||0,bonuses=performanceBonusCosts.get(club.id)||0;
      const income=broadcast+sporting+sponsorship+prize;
      const opening=Number(club.budget)||estimateClubBudget(club),closing=clamp(opening+income-wages-bonuses,.8,1000);
      club.budget=Number(closing.toFixed(2));club.lastFinance={season,opening:Number(opening.toFixed(2)),income:Number(income.toFixed(2)),wages:Number(wages.toFixed(2)),performanceBonuses:Number(bonuses.toFixed(2)),closing:club.budget};
      reports.push({clubId:club.id,club:club.name,...club.lastFinance});
    });
    world.financeHistory=Array.isArray(world.financeHistory)?world.financeHistory:[];
    const record={season,clubs:reports,createdAt:Date.now()};world.financeHistory.unshift(record);world.financeHistory=world.financeHistory.slice(0,8);world.financeSettledSeason=season;return record;
  }
  function processContractAtSeasonEnd(world,p,seasonStats){
    if(!p.clubId||p.isRetired)return;
    const club=world.clubs.find(c=>c.id===p.clubId);if(!club)return;
    const before=Math.max(0,Number(p.contractYears)||0);
    if(before>1){p.contractYears=before-1;return;}
    const apps=Number(seasonStats?.apps)||0,avg=Number(seasonStats?.avgRating)||6.25,power=Number(club.power)||60;
    let chance=.54;
    if(p.rating>=power-4)chance+=.17;else if(p.rating<power-14)chance-=.13;
    if(apps>=16)chance+=.13;else if(apps<6)chance-=.18;
    if(avg>=7.15)chance+=.08;else if(avg<6.15)chance-=.16;
    if(p.age<=28)chance+=.07;else if(p.age>=34)chance-=.20;
    if((p.morale||65)>=76)chance+=.04;else if((p.morale||65)<48)chance-=.15;
    const tenure=Number(p.seasonsAtClub||0);if(tenure>=5)chance-=.045;if(tenure>=8)chance-=.075;
    const wagePressure=(Number(p.wage)||0)*52/1_000_000/Math.max(.5,Number(club.budget)||estimateClubBudget(club));
    if(wagePressure>.30)chance-=.20;else if(wagePressure<.08)chance+=.03;
    chance=clamp(chance,.12,.96);
    if(Math.random()<chance){
      const years=rand(2,3),formFactor=avg>=7.25?1.08:avg<6.25?.96:1;
      const wage=Math.max(100,Math.round((Number(p.wage)||estimateWeeklyWage(p.rating,p.age,club))*formFactor/50)*50);
      const terms={...normalizeContractTermsData(p.contractTerms||{}),signingBonus:0};
      p.contractYears=years;p.wage=wage;p.contractStartSeason=world.season;p.contractExpiredSeason=null;applyContractTerms(p,terms);
      p.contractHistory=Array.isArray(p.contractHistory)?p.contractHistory:[];p.contractHistory.unshift({season:world.season,club:club.name,years,wage,role:p.squadRole||'Ротация',kind:'ai-renewal',contractTerms:{...terms}});
      addNews(world,'player',`${club.name} продлил контракт с ${p.name}`,`Клуб автоматически договорился с футболистом о новом соглашении на ${years} года.`,{playerId:p.id});
      return;
    }
    p.formerClub=club.name;p.contractExpiredSeason=world.season;p.clubId=null;p.clubName='Свободный агент';p.leagueId=null;p.leagueName='';p.contractYears=0;p.wage=0;p.squadRole='Резерв';p.squadRoleManual=false;p.transferRequest=null;
    addNews(world,'transfer',`${p.name} стал свободным агентом`,`Срок соглашения с ${club.name} истёк. Футболист может подписать контракт с новым клубом.`,{playerId:p.id});
  }
  function ageSeason(world){
    processLoanReturns(world,true);
    // Preserve each completed domestic table for next season's international access list.
    world.domesticFinalTables=world.domesticFinalTables||{};const savedTables={};
    (D.leagues||[]).forEach(league=>{const table=standings(world,league.id);if(table.length)savedTables[league.id]=table.map(row=>row.id);});
    world.domesticFinalTables[world.season]=savedTables;
    const tableSeasons=Object.keys(world.domesticFinalTables).sort();while(tableSeasons.length>6){delete world.domesticFinalTables[tableSeasons.shift()];}
    world.retiredPlayers=world.retiredPlayers||[];
    world.players.forEach(p=>{
      if(p.isRetired)return;
      p.pastSeasons=p.pastSeasons||[];
      const seasonStats={...(p.stats||freshStats())};
      const senior={apps:0,minutes:0,goals:0,assists:0,...(p.seniorStats||{})};
      const youth={apps:0,minutes:0,goals:0,assists:0,...(p.youthStats||{})};
      p.pastSeasons.push({season:world.season,...seasonStats,seniorStats:senior,youthStats:youth});
      if(p.pastSeasons.length>30)p.pastSeasons.shift();
      p.careerStats=p.careerStats||freshStats();
      Object.keys(freshStats()).forEach(k=>{p.careerStats[k]=(Number(p.careerStats[k])||0)+(Number(seasonStats[k])||0);});
      p.careerSeniorStats=p.careerSeniorStats||{apps:0,minutes:0,goals:0,assists:0};
      p.careerYouthStats=p.careerYouthStats||{apps:0,minutes:0,goals:0,assists:0};
      ['apps','minutes','goals','assists'].forEach(k=>{
        p.careerSeniorStats[k]=(Number(p.careerSeniorStats[k])||0)+(Number(senior[k])||0);
        p.careerYouthStats[k]=(Number(p.careerYouthStats[k])||0)+(Number(youth[k])||0);
      });
      p.seasonsAtClub=Number(p.seasonsAtClub||0)+(p.clubId?1:0);p.fatigue=0;p.injuryWeeksRemaining=Math.max(0,(p.injuryWeeksRemaining||0)-8);if(p.injuryWeeksRemaining<=0)p.injury=null;p.form=clamp(p.form+rand(-8,8),40,98);if(p.loan){if(Number(p.contractYears||0)<=1){p.loan.returnRequested=true;processLoanReturns(world,true);}else p.contractYears=Math.max(0,Number(p.contractYears||0)-1);}if(!p.loan)processContractAtSeasonEnd(world,p,seasonStats);p.age=Math.min(42,p.age+1);p.isYouth=p.age<21;
      const seasonApps=Number(seasonStats.apps)||0,seasonMinutes=Number(seasonStats.minutes)||0,seasonAvg=Number(seasonStats.avgRating)||6.3;
      const regular=seasonApps>=12&&seasonMinutes>=850;
      const currentClub=world.clubs.find(x=>x.id===p.clubId);
      const developmentEnvironment=currentClub?clamp(.92+(Number(currentClub.power||60)-60)*.0017+(leagueFinanceFactor(currentClub)-.5)*.11,.82,1.14):.84;
      const ratingFactor=p.rating>=93?.06:p.rating>=91?.14:p.rating>=88?.30:p.rating>=85?.52:p.rating>=80?.76:1;
      let growthChance=p.age<=18?.105:p.age<=20?.080:p.age<=23?.050:p.age<=25?.026:p.age<=27?.010:0;
      if(seasonAvg>=7.80)growthChance+=.050;else if(seasonAvg>=7.45)growthChance+=.032;else if(seasonAvg>=7.15)growthChance+=.016;else if(seasonAvg<6.20)growthChance-=.060;
      if(regular&&seasonMinutes>=1500)growthChance+=.018;else if(seasonMinutes<500)growthChance-=.035;
      growthChance*=ratingFactor*developmentEnvironment;
      if(regular&&p.age<=27&&p.rating<94&&Math.random()<clamp(growthChance,0,.14))p.rating=clamp(p.rating+1,1,94);
      else if((p.age>=25&&seasonAvg<6.20&&seasonMinutes>=600&&Math.random()<.24)||(p.age>=28&&seasonMinutes<650&&Math.random()<.30)||(p.age>=31&&Math.random()<(p.age>=39?.90:p.age>=36?.68:p.age>=34?.50:.30)))p.rating=clamp(p.rating-rand(1,2),1,94);
      // 95 OVR is reserved for a true all-time career: repeated elite seasons,
      // major honours and top-level competition. No potential value is used.
      const eliteSeasonCount=(p.pastSeasons||[]).filter(s=>(Number(s.apps)||0)>=24&&(Number(s.minutes)||0)>=1900&&(Number(s.avgRating)||0)>=7.45).length;
      const recentSeasons=new Set([world.season,...(p.pastSeasons||[]).slice(-5).map(s=>s.season)]);
      const trophySeasons=new Set((world.trophies||[]).filter(t=>t.winnerClubId===p.clubId&&recentSeasons.has(t.season)).map(t=>t.season));
      const hasContinentalHonour=(world.trophies||[]).some(t=>t.winnerClubId===p.clubId&&recentSeasons.has(t.season)&&t.category==='international-clubs');
      const allTimeLegend=p.rating>=94&&p.age<=31&&eliteSeasonCount>=4&&seasonApps>=25&&seasonMinutes>=2200&&seasonAvg>=7.80&&trophySeasons.size>=2&&hasContinentalHonour&&currentClub&&leagueFinanceFactor(currentClub)>=.65;
      if(allTimeLegend&&Math.random()<.10)p.rating=95;
      const retireChance=p.age>=42?.95:p.age>=40?.3:p.age>=38?.12:p.age>=36&&p.rating<57?.05:0;
      if(Math.random()<retireChance)retirePlayer(world,p,p.age>=38?'Игрок принял решение завершить карьеру':'Решение завершить профессиональную карьеру');
      p.baseRating=p.rating;const c=world.clubs.find(x=>x.id===p.clubId);p.value=p.isRetired?0:estimateValue(p.rating,p.age,{position:p.position,club:c,apps:seasonStats.apps,goals:seasonStats.goals,assists:seasonStats.assists});if(p.isRetired)p.wage=0;else if(!Number.isFinite(Number(p.wage))||Number(p.wage)<=0)p.wage=estimateWeeklyWage(p.rating,p.age,c);p.marketValueSource=p.isRetired?'Завершил карьеру':'Игровая оценка после обновления сезона';p.marketValueDate=world.season;
      p.stats=freshStats();p.seniorStats={apps:0,minutes:0,goals:0,assists:0};p.youthStats={apps:0,minutes:0,goals:0,assists:0};
    });
    world.clubs.forEach(c=>{c.form=rand(58,87);c.morale=rand(60,88);});
    world._squadIndex=null;world._playerIndex=null;world.clubs.forEach(c=>updateSquadRoles(world,c.id));
    updateManagersAtSeasonEnd(world);
    const y=Number(world.season.slice(0,4))+1;world.season=`${y}/${String(y+1).slice(-2)}`;world.seasonNumber++;world.calendarWeek=0;
    world.competitions=world.competitions||[];initializeSeasonCompetitions(world,true);openTransferWindow(world,'summer');
  }
  function migrateWorld(world){
    if(!world||!Array.isArray(world.clubs)||!Array.isArray(world.players))return buildInitialWorld();
    const previousDataVersion=Number(world.dataVersion)||0;
    // Preserve whether the finalization pipeline actually completed. Completed fixtures alone
    // are not enough: older saves may have stopped while generating The Best awards.
    const wasGlobalSeasonFinalized=world.globalWorldSeasonComplete===true;
    const known=new Set(world.clubs.map(c=>c.id));
    D.clubs.filter(c=>!known.has(c.id)).forEach(c=>{
      const club={...c,budget:estimateClubBudget(c),financeFactor:leagueFinanceFactor(c),form:c.form||rand(58,86),morale:c.morale||rand(60,88),fatigue:0,injuries:0,played:0,wins:0,draws:0,losses:0,gf:0,ga:0,points:0};
      world.clubs.push(club);
      const positions=['ВРТ','ЦЗ','ЦЗ','ЛЗ','ПЗ','ОПЗ','ЦП','ЦП','АПЗ','ЛВ','ПВ','ФРВ','НАП','ЦЗ'];
      const count=rand(6,9);
      for(let i=0;i<count;i++){
        const pos=positions[i%positions.length],age=rand(17,28),rating=clamp(club.power-rand(8,21),44,82);
        const p=createPlayer({name:`${pick(D.youthFirst)} ${pick(D.youthLast)}`,position:pos,nationality:pickGeneratedNationality(club),age,rating,clubId:club.id,clubName:club.name,leagueId:club.leagueId,leagueName:club.league,source:'generated-global-roster',isYouth:age<21,style:pick(D.styles[pos])});
        p.value=estimateValue(p.rating,p.age,{position:p.position,club});p.wage=estimateWeeklyWage(p.rating,p.age,club);world.players.push(p);
      }
    });
    if(previousDataVersion<36)mergeDuplicateClubRecords(world);
    if(previousDataVersion<37)ensureWorldSquads(world);
    world.clubs.forEach(c=>{
      if(previousDataVersion<15||!Number.isFinite(c.budget))c.budget=estimateClubBudget(c);
      else if(previousDataVersion<23)c.budget=clamp(Number(c.budget||estimateClubBudget(c))*1.55,.8,850);
      c.financeFactor=leagueFinanceFactor(c);
    });
    world.players.forEach(p=>{if(p.nationality)p.nationality=canonicalNationality(p.nationality);if(!Array.isArray(p.rotationHistory))p.rotationHistory=[];if(!Array.isArray(p.contractHistory))p.contractHistory=[];if(!Object.prototype.hasOwnProperty.call(p,'transferRequest'))p.transferRequest=null;p.isYouth=Number(p.age)<21;if(!Number.isFinite(Number(p.seasonsAtClub)))p.seasonsAtClub=p.clubId?1:0;if(p.age>=21&&p.squadRole==='Молодёжь'){p.squadRole='Ротация';p.squadRoleManual=false;}const ratingLimit=previousDataVersion<33?94:95;p.rating=clamp(Number(p.rating)||40,1,ratingLimit);p.baseRating=clamp(Number(p.baseRating??p.rating)||40,1,ratingLimit);});
    if(Number(world.dataVersion||0)<5)ensureWorldSquads(world);
    // v1.6.22: merge newly curated 2018/19 real players into existing saves without
    // duplicating anyone already present (including players who have since moved clubs).
    if(previousDataVersion<17){
      const knownNames=new Set((world.players||[]).map(p=>normalizeNameKey(p.name)).filter(Boolean));
      const curatedRows=[...(D.rows||[]),...(D.extraRows||[])];
      curatedRows.forEach(r=>{
        const key=normalizeNameKey(r[1]);
        if(!key||knownNames.has(key))return;
        const club=resolveRosterClub(world.clubs,r[0]);if(!club)return;
        const p=createPlayer({name:r[1],position:r[2],nationality:r[3],age:r[4],rating:r[5],height:r[6],weight:r[7],clubId:club.id,clubName:club.name,leagueId:club.leagueId,leagueName:club.league,source:'curated-2018',isYouth:r[4]<21,style:pick(D.styles[r[2]]),strengths:[pick(D.strengths)],weaknesses:[]});
        p.value=estimateValue(p.rating,p.age,{position:p.position,club});
        p.wage=estimateWeeklyWage(p.rating,p.age,club);
        world.players.push(p);knownNames.add(key);
      });
    }
    world.clubs.forEach(c=>updateSquadRoles(world,c.id));
    world.players.forEach(p=>{
      const c=world.clubs.find(x=>x.id===p.clubId);
      ['fifaId','fifaOverall','fifaPotential','fifaValue','fifaWage','fifaSource'].forEach(k=>{if(k in p)delete p[k];});
      if(String(p.source||'').toLowerCase()==='fifa19')p.source='historical-import';
      if(/fifa/i.test(String(p.marketValueSource||'')))p.marketValueSource='Игровая оценка';
      if(p.isRetired){p.value=0;p.wage=0;p.marketValueSource='Завершил карьеру';}
      else if(!p.historicalMarketValue&&!String(p.marketValueSource||'').toLowerCase().includes('transfermarkt')){
        p.value=estimateValue(p.rating,p.age,{position:p.position,club:c,apps:p.stats?.apps,goals:p.stats?.goals,assists:p.stats?.assists});
      }
      if(!p.isRetired&&(!Number.isFinite(Number(p.wage))||Number(p.wage)<=0))p.wage=estimateWeeklyWage(p.rating,p.age,c);
    });
    world.rounds=world.rounds||{};world.results=world.results||[];if(world.resultsOrder!=='chronological'){world.results.reverse();world.resultsOrder='chronological';}world.results.forEach(r=>{if(Array.isArray(r.substitutions))r.substitutions=r.substitutions.map(compactSubstitution);});const fullMatchById=new Map(world.results.map(r=>[r.id,r]));world.competitions=(world.competitions||[]).map(c=>({...c,matchLog:(Array.isArray(c.matchLog)?c.matchLog:world.results.filter(r=>r.tournamentId===c.id)).map(m=>compactCompetitionMatch(fullMatchById.get(m.id)||m))}));world.transfers=world.transfers||[];world.news=world.news||[];world.awards=world.awards||[];world.trophies=world.trophies||[];world.beastHistory=world.beastHistory||[];world.transfers.forEach(t=>{if(!t.type)t.type='permanent';if(t.status==='completed'&&!t.actualFee&&Number.isFinite(Number(t.fee)))t.actualFee=Number(t.fee);if(t.status==='offer'&&!t.contractTerms)t.contractTerms=proposedContractTerms(t.wage);});
    const completedSeen=new Set();world.transfers=world.transfers.filter(t=>{if(t.status!=='completed')return true;const key=[t.playerId,t.fromClubId||t.fromClub,t.toClubId||t.toClub,t.season,t.windowPhase||t.phase].join('|');if(completedSeen.has(key))return false;completedSeen.add(key);return true;});dedupeTransferOffers(world);world.retiredPlayers=world.retiredPlayers||[];world.countryCoefficients=world.countryCoefficients||{};world.clubCoefficients=world.clubCoefficients||{};world.continentalHistory=world.continentalHistory||[];world.nationalTournamentHistory=world.nationalTournamentHistory||[];world.competitions=world.competitions||[];world.managers=world.managers||[];world.transferWindowsLog=world.transferWindowsLog||[];world.calendarWeek=Number(world.calendarWeek)||0;
    ensureManagers(world);if(!world.competitions.some(c=>c.season===world.season))initializeSeasonCompetitions(world,true);
    if(!world.transferWindow)world.transferWindow={phase:'summer',status:'open',openedAtWeek:0,season:world.season};
    world.players.forEach(p=>{if(previousDataVersion<24&&String(p.source||'').startsWith('generated')&&Number(p.rating)>88){p.rating=88;p.baseRating=Math.min(Number(p.baseRating)||88,88);p.value=estimateValue(p.rating,p.age,{position:p.position,club:world.clubs.find(c=>c.id===p.clubId)});}delete p.potential;delete p.fifaPotential;p.injuryHistory=Array.isArray(p.injuryHistory)?p.injuryHistory:[];p.injuryWeeksRemaining=Number(p.injuryWeeksRemaining)||0;p.blockTransfers=!!p.blockTransfers;p.developmentTrend=p.developmentTrend||'Стабильность';if(!Number.isFinite(Number(p.contractYears)))p.contractYears=1;if(previousDataVersion<19&&p.clubId&&Number(p.contractYears)<=0)p.contractYears=1;p.contractTerms=normalizeContractTermsData(p.contractTerms||{});p.contractStartSeason=p.contractStartSeason||null;p.contractExpiredSeason=p.contractExpiredSeason||null;const tr=normalizedTraits(p.strengths,p.weaknesses);p.strengths=tr.strengths;p.weaknesses=tr.weaknesses;p.stats={...freshStats(),...(p.stats||{})};p.careerStats={...freshStats(),...(p.careerStats||{})};p.seniorStats={apps:0,minutes:0,goals:0,assists:0,...(p.seniorStats||{})};p.youthStats={apps:0,minutes:0,goals:0,assists:0,...(p.youthStats||{})};});
    // Deduplicate synthetic player names globally in older saves; curated real names are left intact.
    const usedGeneratedNames=new Set((world.players||[]).filter(p=>!String(p.source||'').startsWith('generated-')).map(p=>normalizeNameKey(p.name)));
    (world.players||[]).forEach((p,i)=>{if(!p||!String(p.source||'').startsWith('generated-'))return;const key=normalizeNameKey(p.name);if(usedGeneratedNames.has(key)){p.name=makeUniquePlayerName(usedGeneratedNames,i*3253+world.players.length*19);}else usedGeneratedNames.add(key);});
    world.drawHistory=Array.isArray(world.drawHistory)?world.drawHistory:[];
    const drawExists=(competitionId,stage)=>world.drawHistory.some(d=>d.competitionId===competitionId&&d.stage===stage);
    (world.competitions||[]).filter(c=>c.season===world.season).forEach(c=>{
      const log=Array.isArray(c.matchLog)?c.matchLog:world.results.filter(r=>r.tournamentId===c.id).map(compactCompetitionMatch),byStage=new Map();
      log.forEach(m=>{const stage=m.stage||m.competitionRound||'Плей-офф';if(!byStage.has(stage))byStage.set(stage,[]);byStage.get(stage).push(m);});
      byStage.forEach((matches,stage)=>{if(drawExists(c.id,`Жеребьёвка · ${stage}`)||drawExists(c.id,stage))return;const seen=new Set(),pairs=[];matches.forEach(m=>{const k=[m.home,m.away].sort().join('|');if(!seen.has(k)){seen.add(k);pairs.push({a:m.home,b:m.away});}});if(pairs.length)recordDraw(world,{type:stage==='Групповой этап'?'club-groups':c.qualificationOnly?'club-qualification':'club',competitionId:c.id,competitionName:c.name,region:c.region||'',stage:`Жеребьёвка · ${stage}`,pairs:stage==='Групповой этап'?[]:pairs,participants:[...new Set(matches.flatMap(m=>[m.home,m.away]))].map(name=>({name})),groups:stage==='Групповой этап'?(c.groupStageGroups||[]).map(g=>({name:g.name,teams:(g.teamIds||[]).map(id=>({id,name:getClubIndex(world).get(id)?.name||id}))})):[]});});
      if((c.groupStageGroups||[]).length&&!drawExists(c.id,'Жеребьёвка группового этапа')){
        const groups=(c.groupStageGroups||[]).map(g=>({name:g.name,teams:(g.teamIds||[]).map(id=>({id,name:getClubIndex(world).get(id)?.name||id,power:getClubIndex(world).get(id)?.power||0}))}));
        const tables=(c.groupStageGroups||[]).map(g=>({name:g.name,table:(g.table||[]).map(x=>({...x}))}));
        recordDraw(world,{type:'club-groups',competitionId:c.id,competitionName:c.name,region:c.region||'',stage:'Жеребьёвка группового этапа',week:c.startWeek||0,format:`${groups.length} групп · групповой этап`,groups,tables,participants:groups.flatMap(g=>g.teams)});
      }
      if(c.status!=='completed'&&c.status!=='waiting-qualification'&&c.status!=='group-stage'&&Array.isArray(c.drawPairs)&&c.drawPairs.length&&!drawExists(c.id,competitionStage(c.teamIds?.length||0)))createCompetitionDraw(world,c,'Жеребьёвка текущего раунда');
    });
    (world.nationalTournamentHistory||[]).forEach(record=>(record.outcomes||[]).forEach(outcome=>{(outcome.rounds||[]).forEach((r,i)=>{const type=r.stage==='Групповой этап'?'national-groups':'national-final';const stage=`Жеребьёвка · ${r.stage}`;if(world.drawHistory.some(d=>d.competitionName===outcome.name&&d.season===record.season&&d.stage===stage))return;const pairs=(r.drawnPairs||[]).map(([a,b])=>({a,b}));const groups=(r.groups||[]).map(g=>({name:g.name,teams:(g.table||[]).map(t=>({name:t.name}))}));const tables=(r.groups||[]).map(g=>({name:g.name,table:(g.table||[]).map(t=>({...t}))}));recordDraw(world,{type,competitionName:outcome.name,region:outcome.region||'Мир',stage,roundNumber:i,pairs,groups,tables,participants:(outcome.teams||[]).map(name=>({name}))});});}));
    if(previousDataVersion<18)world.beastRevealState={season:world.season,category:'best_player',revealed:0};
    // Older THE BEST records could show a maxed-out team influence score for nearly everyone.
    // Normalize saved historical breakdowns too, so existing careers do not retain the old 100/100 display.
    (world.beastHistory||[]).forEach(record=>Object.values(record.categories||{}).forEach(category=>(category.entries||[]).forEach(entry=>{
      if(entry.components&&Number.isFinite(Number(entry.components.team)))entry.components.team=Math.min(92,Number(entry.components.team));
      if(entry.reason)entry.reason=entry.reason.replace(/влияние на команду\s+(\d+(?:\.\d+)?)\s*\/\s*100/gi,(_m,value)=>`влияние на команду ${Math.min(92,Number(value))} / 100`);
    })));
    (world.awards||[]).forEach(award=>{if(award.detail)award.detail=String(award.detail).replace(/влияние на команду\s+(\d+(?:\.\d+)?)\s*\/\s*100/gi,(_m,value)=>`влияние на команду ${Math.min(92,Number(value))} / 100`);});
    world.clubs.forEach(c=>{if(!Number.isFinite(Number(c.reputation)))c.reputation=Number(c.power)||55;if(!c.status)c.status=c.reputation>=90?'Мировая элита':c.reputation>=78?'Элитный клуб':c.reputation>=65?'Сильный клуб':c.reputation>=50?'Стабильный клуб':'Развивающийся клуб';});
    world.globalWorldSeasonComplete=wasGlobalSeasonFinalized&&worldSeasonComplete(world);
    if(previousDataVersion<33&&world.globalWorldSeasonComplete){
      world.beastHistory=(world.beastHistory||[]).filter(record=>record.season!==world.season);
      world.awards=(world.awards||[]).filter(award=>!(award.season===world.season&&/THE BEST/i.test(String(award.detail||''))));
      world.players.forEach(player=>{player.trophies=(player.trophies||[]).filter(trophy=>!(trophy.season===world.season&&trophy.category==='the-beast'));});
      generateBeastAwards(world);
      world.beastRevealState={season:world.season,category:'best_player',revealed:0};
    }
    if(previousDataVersion<30){
      // Rebuild only untouched active knockout draws. Never rewrite a tie after its first leg.
      (world.competitions||[]).forEach(c=>{
        if(c.status==='completed'||c.status==='group-stage'||c.status==='league-phase'||c.status==='waiting-qualification')return;
        if(Number(c.leg||1)!==1||(c.firstLegs||[]).length)return;
        if((c.teamIds||[]).length<2)return;
        const stage=competitionStage(c.teamIds.length);
        const {pairs,byes}=buildKnockoutPairing((c.teamIds||[]).map(id=>getClubIndex(world).get(id)).filter(Boolean));
        c.drawPairs=pairs.map(([a,b])=>[a.id,b.id]);c.drawByeIds=byes.map(t=>t.id);c.drawRound=c.roundNumber||0;c.drawStage=stage;
        const history=(world.drawHistory||[]).find(d=>d.competitionId===c.id&&d.roundNumber===(c.roundNumber||0));
        if(history){history.stage=stage;history.pairs=pairs.map(([a,b])=>({aId:a.id,a:a.name,bId:b.id,b:b.name}));history.byes=byes.map(t=>({id:t.id,name:t.name}));history.bye=byes.length===1?{id:byes[0].id,name:byes[0].name}:null;}
      });
    }
    (world.players||[]).forEach(player=>{delete player.potential;delete player.fifaPotential;});
    if(previousDataVersion<41){
      const currentSeasonComps=(world.competitions||[]).filter(c=>c.season===world.season);
      const internationalRegions=new Set(['Europe','South America','Africa','Asia','North America','Oceania']);
      const isInternational=c=>c?.accessModel==='association-slots-2018'||(internationalRegions.has(c?.region)&&(c?.kind==='continental'||c?.kind==='qualification'||c?.qualificationOnly))||/UEFA Champions League|UEFA Europa League|UEFA Conference League|Copa Libertadores|Copa Sudamericana|CAF Champions League|CAF Confederation Cup|AFC Champions League|AFC Cup|CONCACAF Champions League|CONCACAF League|CONCACAF Champions Cup|OFC Champions League/i.test(String(c?.name||''));
      const internationalComps=currentSeasonComps.filter(isInternational),internationalIds=new Set(internationalComps.map(c=>c.id));
      const internationalPlayed=internationalComps.some(c=>(c.matchLog||[]).length>0||(world.results||[]).some(r=>r.tournamentId===c.id));
      const seasonYear=Number(String(world.season||'').slice(0,4))||2018;
      if(!internationalPlayed&&seasonYear<2024){
        world.competitions=(world.competitions||[]).filter(c=>!internationalIds.has(c.id));
        world.drawHistory=(world.drawHistory||[]).filter(d=>!internationalIds.has(d.competitionId)&&!isInternational({name:d.competitionName}));
        initializeAssociationBasedCompetitions2018(world,Math.max(4,(Number(world.calendarWeek)||0)+1));
        world.internationalQualificationUpdate='Международные квалификации обновлены. Внутренние турниры и результаты сохранены.';
      }else if(internationalPlayed){
        world.internationalQualificationUpdate='Новая схема квалификаций начнёт действовать со следующего сезона, чтобы не менять уже сыгранные международные матчи.';
      }
    }
    world.dataVersion=41;
    return world;
  }
  const PROMOTION_PAIRS=[
    ['epl','championship'],['championship','leagueone'],['leagueone','leaguetwo'],['laliga','seg2'],['seg2','primera_rfef'],['bundesliga','bund2'],['seriea','serieb'],['ligue1','ligue2'],['eredivisie','eerste'],['primeira','portugal2'],['belgian','belgium2'],['scottish','scottish2'],['austria','austria2'],['swiss','swiss2'],['ukraine','ukraine2'],['brazil','brazil2'],['argentina','argentina2'],['chile','chile2'],['colombia','colombia2'],['japan','japan2'],['korea','korea2'],['china','china2'],['saudi','saudi2'],['southafrica','southafrica2']
  ];
  function applyPromotions(world,scope='world'){
    const plans=[],tables=new Map();
    PROMOTION_PAIRS.forEach(([upperId,lowerId])=>{
      if(scope!=='world'&&![upperId,lowerId].includes(scope))return;
      const up=world.rounds[upperId],lo=world.rounds[lowerId],pairKey=`${upperId}:${lowerId}`;
      if(!up||!lo||up.played<up.total||lo.played<lo.total)return;
      if((up._movementAppliedPairs||[]).includes(pairKey)||(lo._movementAppliedPairs||[]).includes(pairKey))return;
      if(!tables.has(upperId))tables.set(upperId,standings(world,upperId));
      if(!tables.has(lowerId))tables.set(lowerId,standings(world,lowerId));
      const upper=tables.get(upperId),lower=tables.get(lowerId);if(upper.length<4||lower.length<3)return;
      const targetUpper=D.leagues.find(x=>x.id===upperId),targetLower=D.leagues.find(x=>x.id===lowerId);if(!targetUpper||!targetLower)return;
      const downCount=Math.min(3,upper.length-2),upCount=Math.min(3,lower.length-1);
      const relegated=upper.slice(-downCount),promoted=lower.slice(0,upCount);
      plans.push({upperId,lowerId,pairKey,targetUpper,targetLower,relegated,promoted});
    });
    const moved=[];
    // Apply the entire movement plan only after every table has been read, preventing a club
    // from being promoted or relegated twice in the same transition year.
    plans.forEach(plan=>{
      plan.relegated.forEach(c=>moveClub(world,c,plan.targetLower));
      plan.promoted.forEach(c=>moveClub(world,c,plan.targetUpper));
      const up=world.rounds[plan.upperId],lo=world.rounds[plan.lowerId];
      up._movementAppliedPairs=[...new Set([...(up._movementAppliedPairs||[]),plan.pairKey])];
      lo._movementAppliedPairs=[...new Set([...(lo._movementAppliedPairs||[]),plan.pairKey])];
      const log={season:world.season,upper:plan.targetUpper.name,lower:plan.targetLower.name,promoted:plan.promoted.map(c=>c.name),relegated:plan.relegated.map(c=>c.name)};
      world.history=world.history||[];world.history.unshift({type:'promotion-relegation',...log});moved.push(log);
      addNews(world,'club',`Повышение и вылет: ${plan.targetUpper.country}`,`${plan.promoted.map(c=>c.name).join(', ')} выходят в ${plan.targetUpper.name}. ${plan.relegated.map(c=>c.name).join(', ')} покидают высший дивизион.`);
    });
    return moved;
  }
  function moveClub(world,club,targetLeague){
    if(!club||!targetLeague)return;club.leagueId=targetLeague.id;club.league=targetLeague.name;club.country=targetLeague.country;club.region=targetLeague.region;
    club.points=0;club.played=0;club.wins=0;club.draws=0;club.losses=0;club.gf=0;club.ga=0;
    world.players.filter(p=>p.clubId===club.id).forEach(p=>{p.leagueId=targetLeague.id;p.leagueName=targetLeague.name;});
  }
  const NATIONAL_REGION_DATA={"Европа":["Англия","Испания","Франция","Германия","Италия","Португалия","Нидерланды","Бельгия","Россия","Украина","Сербия","Хорватия","Швеция","Уэльс","Шотландия","Ирландия","Дания","Норвегия","Турция","Греция","Швейцария","Австрия","Польша","Чехия","Словакия","Словения","Босния и Герцеговина","Болгария","Румыния","Исландия","Албания","Андорра","Армения","Азербайджан","Беларусь","Кипр","Эстония","Фарерские острова","Финляндия","Грузия","Гибралтар","Венгрия","Израиль","Казахстан","Косово","Латвия","Лихтенштейн","Литва","Люксембург","Мальта","Молдова","Черногория","Македония","Северная Ирландия","Сан-Марино"],"Азия":["Афганистан","Австралия","Бахрейн","Бангладеш","Бутан","Бруней","Камбоджа","Китай","Тайвань","Гуам","Гонконг","Индия","Индонезия","Иран","Ирак","Япония","Иордания","КНДР","Южная Корея","Кувейт","Кыргызстан","Лаос","Ливан","Макао","Малайзия","Мальдивы","Монголия","Мьянма","Непал","Оман","Пакистан","Палестина","Филиппины","Катар","Саудовская Аравия","Сингапур","Шри-Ланка","Сирия","Таджикистан","Таиланд","Восточный Тимор","Туркменистан","ОАЭ","Узбекистан","Вьетнам","Йемен"],"Африка":["Алжир","Ангола","Бенин","Ботсвана","Буркина-Фасо","Бурунди","Камерун","Кабо-Верде","Центральноафриканская Республика","Чад","Коморы","Конго","ДР Конго","Кот-д’Ивуар","Джибути","Египет","Экваториальная Гвинея","Эритрея","Свазиленд","Эфиопия","Габон","Гамбия","Гана","Гвинея","Гвинея-Бисау","Кения","Лесото","Либерия","Ливия","Мадагаскар","Малави","Мали","Мавритания","Маврикий","Марокко","Мозамбик","Намибия","Нигер","Нигерия","Руанда","Сан-Томе и Принсипи","Сенегал","Сейшелы","Сьерра-Леоне","Сомали","ЮАР","Южный Судан","Судан","Танзания","Того","Тунис","Уганда","Замбия","Зимбабве"],"Северная Америка":["Ангилья","Антигуа и Барбуда","Аруба","Багамы","Барбадос","Белиз","Бермуды","Британские Виргинские острова","Канада","Каймановы острова","Коста-Рика","Куба","Кюрасао","Доминика","Доминиканская Республика","Сальвадор","Гренада","Гватемала","Гайана","Гаити","Гондурас","Ямайка","Мексика","Монтсеррат","Никарагуа","Панама","Пуэрто-Рико","Сент-Китс и Невис","Сент-Люсия","Сент-Винсент и Гренадины","Суринам","Тринидад и Тобаго","Острова Теркс и Кайкос","Американские Виргинские острова","США"],"Южная Америка":["Аргентина","Боливия","Бразилия","Чили","Колумбия","Эквадор","Парагвай","Перу","Уругвай","Венесуэла"],"Океания":["Американское Самоа","Острова Кука","Фиджи","Новая Каледония","Новая Зеландия","Папуа — Новая Гвинея","Самоа","Соломоновы Острова","Таити","Тонга","Вануату"]};
  const NATIONAL_REGIONS=Object.fromEntries(Object.entries(NATIONAL_REGION_DATA).map(([name,countries])=>[name,new Set(countries)]));
  const NATIONAL_REGION_BY_COUNTRY=new Map(Object.entries(NATIONAL_REGION_DATA).flatMap(([region,countries])=>countries.map(country=>[country,region])));
  function canonicalNationality(nation){const raw=String(nation||'').trim();const localized=D.nationalityAliases?.[raw]||raw;const aliases={'Босния':'Босния и Герцеговина','ЦАР':'Центральноафриканская Республика','Республика Конго':'Конго'};return aliases[localized]||localized;}
  function nationalRegionFor(nation){return NATIONAL_REGION_BY_COUNTRY.get(canonicalNationality(nation))||'Мир';}
  function pickGeneratedNationality(club){
    const country=canonicalNationality(club?.country||'');
    const region=nationalRegionFor(country);
    const regional=NATIONAL_REGION_DATA[region]||[];
    const all=D.nationalities||Object.values(NATIONAL_REGION_DATA).flat();
    if(country&&all.includes(country)&&Math.random()<.58)return country;
    if(regional.length&&Math.random()<.30)return pick(regional);
    return pick(all);
  }
  const NATIONAL_SQUAD_GROUPS=[
    {group:'GK',quota:3,positions:['ВРТ']},
    {group:'DEF',quota:7,positions:['ЦЗ','ЛЗ','ПЗ']},
    {group:'MID',quota:7,positions:['ОПЗ','ЦП','АПЗ']},
    {group:'ATT',quota:6,positions:['ЛВ','ПВ','ФРВ','НАП']}
  ];
  function ensureNationalTeamPlayers(world,nation,ageRange=null,target=23,countryPool=null){
    world.players=Array.isArray(world.players)?world.players:[];
    const fullPool=countryPool||world.players.filter(p=>!p.isRetired&&canonicalNationality(p.nationality)===nation);
    const inBand=p=>!p.isRetired&&canonicalNationality(p.nationality)===nation&&(ageRange?(Number(p.age)>=ageRange.min&&Number(p.age)<=ageRange.max):Number(p.age)>=18);
    let pool=fullPool.filter(inBand);
    const groupCount=group=>pool.filter(p=>playerPositionGroup(p.position)===group).length;
    const used=getGlobalNameSet(world);
    const seniorPool=fullPool.filter(p=>!p.isRetired);
    const seniorAverage=seniorPool.length?seniorPool.reduce((sum,p)=>sum+Number(p.rating||0),0)/seniorPool.length:56;
    const bandMin=ageRange?ageRange.min:18,bandMax=ageRange?ageRange.max:32;
    let seed=world.players.length+Array.from(nation).reduce((sum,ch)=>sum+ch.charCodeAt(0),0);
    const createFiller=(position,group)=>{
      const name=makeUniquePlayerName(used,seed++*3571);
      const age=rand(bandMin,bandMax);
      const rating=clamp(Math.round(seniorAverage-(ageRange?4:0)+rand(-9,4)),42,Math.min(76,seniorAverage+3));
      const p=createPlayer({name,position,nationality:nation,age,rating,clubId:null,clubName:'Без клуба',leagueId:null,leagueName:'',source:'generated-national-team',isYouth:!!ageRange,style:pick(D.styles[position]||['Универсальный']),strengths:[pick(D.strengths)],weaknesses:[pick(D.weaknesses)],contractYears:0,wage:0});
      p.nationalTeamGenerated=true;p.nationalTeamOnly=true;p.nationalTeamPoolBand=ageRange?.id||'senior';p.nationalTeamGroup=group||playerPositionGroup(position);p.value=estimateValue(p.rating,p.age,{position:p.position});p.wage=0;
      world.players.push(p);pool.push(p);fullPool.push(p);used.sourceLength=world.players.length;
    };
    // Guarantee role coverage, not merely 23 names. This prevents youth and senior squads
    // from appearing with no goalkeeper or a severely unbalanced line-up.
    NATIONAL_SQUAD_GROUPS.forEach(def=>{
      const existing=groupCount(def.group);
      for(let i=existing;i<def.quota;i++)createFiller(pick(def.positions),def.group);
    });
    while(pool.length<target){
      const deficits=NATIONAL_SQUAD_GROUPS.map(def=>({...def,deficit:def.quota-groupCount(def.group)})).filter(x=>x.deficit>0).sort((a,b)=>b.deficit-a.deficit);
      const def=deficits[0]||pick(NATIONAL_SQUAD_GROUPS);
      createFiller(pick(def.positions),def.group);
    }
    if(world.players.length!==world._nationalPlayersLength){world._playerIndex=null;world._squadIndex=null;world._nationalPlayersLength=world.players.length;}
    return pool;
  }
  function buildNationalTeamRecord(world,nation,ageRange=null,countryPool=null){
    const members=ensureNationalTeamPlayers(world,nation,ageRange,23,countryPool||null);
    const score=p=>Number(p.rating||0)+(Number(p.stats?.avgRating||0)*.3)+(Number(p.form||70)-70)*.035;
    const sorted=members.slice().sort((a,b)=>score(b)-score(a)),roster=[];
    NATIONAL_SQUAD_GROUPS.forEach(def=>{
      sorted.filter(p=>playerPositionGroup(p.position)===def.group).slice(0,def.quota).forEach(p=>{if(!roster.includes(p))roster.push(p);});
    });
    sorted.forEach(p=>{if(roster.length<23&&!roster.includes(p))roster.push(p);});
    const avg=arr=>arr.length?arr.reduce((sum,p)=>sum+Number(p.rating||0),0)/arr.length:0;
    const gk=roster.filter(p=>p.position==='ВРТ'),def=roster.filter(p=>['ЦЗ','ЛЗ','ПЗ'].includes(p.position)),mid=roster.filter(p=>['ОПЗ','ЦП','АПЗ'].includes(p.position)),att=roster.filter(p=>['ЛВ','ПВ','ФРВ','НАП'].includes(p.position));
    return {name:nation,region:nationalRegionFor(nation),power:Number(avg(roster).toFixed(1)),squad:roster,members:roster,depth:roster.length,poolDepth:members.length,ageBand:ageRange?.id||'Взрослая',goalkeeping:Number(avg(gk).toFixed(1)),defence:Number(avg(def).toFixed(1)),midfield:Number(avg(mid).toFixed(1)),attack:Number(avg(att).toFixed(1)),goalkeepers:gk.length,clubCount:new Set(roster.map(p=>p.clubId).filter(Boolean)).size,generatedCount:roster.filter(p=>p.nationalTeamGenerated).length};
  }
  function nationalTeam(world,nation,ageRange=null){
    if(!world||!nation)return null;
    const canonical=canonicalNationality(nation);
    const pool=(world.players||[]).filter(p=>!p.isRetired&&p.nationality&&canonicalNationality(p.nationality)===canonical);
    return buildNationalTeamRecord(world,canonical,ageRange,pool);
  }
  function nationalTeamPreviews(world,region=null,ageRange=null){
    const byNation=new Map();
    for(const p of world?.players||[]){if(p.isRetired||!p.nationality||p.nationality==='Не указано')continue;const nation=canonicalNationality(p.nationality);if(!byNation.has(nation))byNation.set(nation,[]);byNation.get(nation).push(p);}
    const names=[...new Set([...(D.nationalities||[]).map(canonicalNationality),...byNation.keys()])];
    return names.filter(nation=>!region||region==='Мир'||nationalRegionFor(nation)===region).map(nation=>{
      const pool=(byNation.get(nation)||[]).filter(p=>!ageRange?(Number(p.age)>=18):(Number(p.age)>=ageRange.min&&Number(p.age)<=ageRange.max));
      const top=pool.slice().sort((a,b)=>Number(b.rating||0)-Number(a.rating||0)).slice(0,23);
      const power=top.length?top.reduce((sum,p)=>sum+Number(p.rating||0),0)/top.length:0;
      return {name:nation,region:nationalRegionFor(nation),power:Number(power.toFixed(1)),depth:23,poolDepth:pool.length,generatedCount:pool.filter(p=>p.nationalTeamGenerated).length,availablePlayers:pool.length};
    }).sort((a,b)=>b.power-a.power||a.name.localeCompare(b.name,'ru'));
  }
  function nationalTeams(world,region=null,ageRange=null){
    return nationalTeamPreviews(world,region,ageRange).map(t=>buildNationalTeamRecord(world,t.name,ageRange,(world.players||[]).filter(p=>!p.isRetired&&p.nationality&&canonicalNationality(p.nationality)===t.name)));
  }
  function initCountryCoefficients(world){
    world.countryCoefficients=world.countryCoefficients||{};
    const map=new Map();world.clubs.forEach(c=>{if(!map.has(c.country))map.set(c.country,[]);map.get(c.country).push(c);});
    map.forEach((clubs,country)=>{if(!world.countryCoefficients[country]){const avg=clubs.reduce((s,c)=>s+c.power,0)/clubs.length;world.countryCoefficients[country]={current:Number((8+avg*.18).toFixed(3)),history:[],region:clubs[0]?.region||'Europe'};}});
    world.clubCoefficients=world.clubCoefficients||{};world.clubs.forEach(c=>{if(!Number.isFinite(world.clubCoefficients[c.id]))world.clubCoefficients[c.id]=Number((c.power/8).toFixed(3));});
  }
  function coefficientTable(world){initCountryCoefficients(world);return Object.entries(world.countryCoefficients).map(([country,v])=>({country,region:v.region||'—',coefficient:Number(v.current)||0,history:v.history||[]})).sort((a,b)=>b.coefficient-a.coefficient);}
  function clubCoefficientTable(world){initCountryCoefficients(world);return (world.clubs||[]).map(c=>({clubId:c.id,name:c.name,country:c.country,league:c.league,region:c.region,coefficient:Number(world.clubCoefficients[c.id])||0,power:c.power})).sort((a,b)=>b.coefficient-a.coefficient||b.power-a.power); }
  function runContinentalCompetitions(world){
    initCountryCoefficients(world);world.continentalHistory=world.continentalHistory||[];
    const lowerIds=new Set(PROMOTION_PAIRS.map(x=>x[1]));
    const topLeagues=D.leagues.filter(l=>!lowerIds.has(l.id));
    const tournamentDefs=[
      ['Europe','UEFA Champions League',0],['Europe','UEFA Europa League',16],['Europe','UEFA Conference League',32],
      ['South America','Copa Libertadores',0],['South America','Copa Sudamericana',16],
      ['North America','CONCACAF Champions Cup',0],['North America','CONCACAF Central American Cup',16],
      ['Africa','CAF Champions League',0],['Africa','CAF Confederation Cup',16],
      ['Asia','AFC Champions League Elite',0],['Asia','AFC Champions League Two',16],
      ['Oceania','OFC Champions League',0]
    ];
    const outcomes=[];
    tournamentDefs.forEach(([region,tournamentName,offset])=>{
      const leagues=topLeagues.filter(l=>l.region===region),ranked=[];
      leagues.forEach(l=>{const table=standings(world,l.id);table.slice(0,2).forEach((c,index)=>ranked.push({club:c,place:index+1,league:l}));});
      const cc=world.countryCoefficients;
      ranked.sort((a,b)=>a.place-b.place||(cc[b.club.country]?.current||0)-(cc[a.club.country]?.current||0)||b.club.power-a.club.power);
      const participants=ranked.slice(offset,offset+16);
      if(participants.length<4)return;
      const participantsList=participants.map(x=>x.club),rounds=[];
      let current=participants.map(x=>({club:x.club,name:x.club.name,power:x.club.power,league:x.league,members:world.players.filter(p=>p.clubId===x.club.id&&!p.isRetired)}));
      while(current.length>1){const next=[],matches=[],stage=current.length>16?'Round of 32':current.length>8?'Round of 16':current.length>4?'Quarter-final':current.length>2?'Semi-final':'Final';
        for(let i=0;i<current.length;i+=2){const a=current[i],b=current[i+1];if(!b){next.push(a);continue;}const strengthA=a.power+rand(-7,7),strengthB=b.power+rand(-7,7);let ga=poissonLike(clamp(1.25+(strengthA-strengthB)/23,.2,3)),gb=poissonLike(clamp(1.05+(strengthB-strengthA)/23,.2,3));let winner=ga===gb?(Math.random()<strengthA/(strengthA+strengthB)?a:b):(ga>gb?a:b);if(ga===gb){if(winner===a)ga++;else gb++;}
          const participantsPlayers=a.members.concat(b.members),best=participantsPlayers.length?participantsPlayers.slice().sort((x,y)=>(y.stats.avgRating||y.rating)-(x.stats.avgRating||x.rating))[0]:null;
          const result={id:uid('continental'),season:world.season,leagueId:`continental_${region}_${offset}`,leagueName:tournamentName,tournamentName,stage,home:a.name,away:b.name,homeGoals:ga,awayGoals:gb,bestPlayer:best?.name||'—'};addMatchResult(world,result);matches.push(result);next.push(winner);
          const ca=a.club.country,cb=b.club.country;cc[ca].current+=(ga>gb?2:ga===gb?1:0);cc[cb].current+=(gb>ga?2:ga===gb?1:0);
          world.clubCoefficients[a.club.id]=(world.clubCoefficients[a.club.id]||0)+(ga>gb?2:ga===gb?1:0);world.clubCoefficients[b.club.id]=(world.clubCoefficients[b.club.id]||0)+(gb>ga?2:ga===gb?1:0);
        }rounds.push({stage,matches});current=next;
      }
      const winner=current[0],winnerObj=winner.club,allPlayers=participantsList.flatMap(c=>world.players.filter(p=>p.clubId===c.id&&!p.isRetired));
      const bestPlayer=allPlayers.sort((a,b)=>(b.stats.avgRating||b.rating)-(a.stats.avgRating||a.rating))[0];
      cc[winnerObj.country].current+=2.5;world.clubCoefficients[winnerObj.id]=(world.clubCoefficients[winnerObj.id]||0)+2.5;
      world.trophies.unshift({id:uid('continental_trophy'),name:tournamentName,winner:winnerObj.name,winnerClubId:winnerObj.id,season:world.season,type:'continental',category:'international-clubs'});awardClubPlayers(world,winnerObj,tournamentName,'international-clubs');
      world.awards.unshift({id:uid('continental_award'),type:'Континентальный чемпион',winner:winnerObj.name,winnerClubId:winnerObj.id,detail:tournamentName,season:world.season,category:'international-clubs'});
      if(bestPlayer){world.awards.unshift({id:uid('continental_award'),type:'Лучший игрок турнира',winner:bestPlayer.name,playerId:bestPlayer.id,detail:`${tournamentName} · ${bestPlayer.rating} OVR`,season:world.season,category:'international-clubs'});addPlayerTrophy(bestPlayer,{name:'Лучший игрок турнира',season:world.season,category:'international-clubs',detail:tournamentName,kind:'individual'});}
      outcomes.push({name:tournamentName,winner:winnerObj.name,region,participants:participantsList.map(c=>c.name),rounds,clubId:winnerObj.id});
      addNews(world,'club',`${winnerObj.name} выиграл ${tournamentName}`,`${winnerObj.name} стал победителем международного клубного турнира сезона ${world.season}.`);
    });
    // Intercontinental club world cup: champions from the regional competitions.
    const continentalChampions=outcomes.map(x=>world.clubs.find(c=>c.id===x.clubId)).filter(Boolean);
    if(continentalChampions.length>=4){let current=continentalChampions.map(c=>({club:c,name:c.name,power:c.power}));while(current.length>1){const next=[];for(let i=0;i<current.length;i+=2){const a=current[i],b=current[i+1];if(!b){next.push(a);continue;}let ga=poissonLike(clamp(1.2+(a.power-b.power)/24,.2,3)),gb=poissonLike(clamp(1.1+(b.power-a.power)/24,.2,3));let winner=ga===gb?(Math.random()<.5?a:b):(ga>gb?a:b);if(ga===gb){if(winner===a)ga++;else gb++;}addMatchResult(world,{id:uid('clubworld'),season:world.season,leagueId:'club_world_cup',leagueName:'Club World Cup',tournamentName:'Club World Cup',stage:current.length===2?'Final':'Knockout',home:a.name,away:b.name,homeGoals:ga,awayGoals:gb,bestPlayer:'—'});next.push(winner);}current=next;}
      const winner=current[0].club;world.trophies.unshift({id:uid('clubworld_trophy'),name:'Club World Cup',winner:winner.name,winnerClubId:winner.id,season:world.season,type:'club-world',category:'international-clubs'});awardClubPlayers(world,winner,'Club World Cup','international-clubs');world.awards.unshift({id:uid('clubworld_award'),type:'Победитель турнира',winner:winner.name,winnerClubId:winner.id,detail:'Club World Cup · Межконтинентальный финал',season:world.season,category:'international-clubs'});world.clubCoefficients[winner.id]=(world.clubCoefficients[winner.id]||0)+3;outcomes.push({name:'Club World Cup',winner:winner.name,region:'Мир',participants:continentalChampions.map(c=>c.name),clubId:winner.id});addNews(world,'club',`${winner.name} выиграл клубный чемпионат мира`,`${winner.name} стал межконтинентальным чемпионом сезона ${world.season}.`);
    }
    Object.entries(world.countryCoefficients).forEach(([country,c])=>{c.history=c.history||[];c.history.unshift({season:world.season,coefficient:Number(c.current.toFixed(3))});c.history=c.history.slice(0,5);c.current=Number((c.history.reduce((s,x)=>s+x.coefficient,0)/c.history.length).toFixed(3));});
    world.continentalHistory.unshift({season:world.season,outcomes:outcomes.map(x=>({name:x.name,winner:x.winner,region:x.region}))});world.continentalHistory=world.continentalHistory.slice(0,20);
    if(world.results.length>MAX_MATCH_HISTORY)world.results=world.results.slice(-MAX_MATCH_HISTORY);world.resultsOrder='chronological';
    return outcomes;
  }
  function simulateNationalTournament(world,name,region,maxTeams=16,ageRange=null){
    const youth=!!ageRange,ageBand=ageRange?.id||null,drawPrefix=youth?'national-youth':'national';
    const allTeams=nationalTeams(world,region,ageRange);if(allTeams.length<4)return null;
    const requested=Math.min(maxTeams,allTeams.length);
    let finalTeams=allTeams.slice(0,requested),qualification=null;
    const qualifierLimit=Math.min(allTeams.length,requested*2),qualifierCount=Math.floor(qualifierLimit/4)*4;
    const groupParticipants=allTeams.slice(0,qualifierCount);
    if(groupParticipants.length>requested&&groupParticipants.length>=8){
      const count=Math.floor(groupParticipants.length/4)*4,participants=groupParticipants.slice(0,count),groups=Array.from({length:count/4},(_,i)=>({name:String.fromCharCode(65+i),teams:[]}));
      const pots=[];for(let i=0;i<4;i++)pots.push(shuffleDraw(participants.slice(i*groups.length,(i+1)*groups.length)));
      groups.forEach((g,gi)=>pots.forEach(pot=>{if(pot[gi])g.teams.push(pot[gi]);}));
      recordDraw(world,{type:youth?'national-youth-qualification':'national-qualification',competitionName:`${name} · Квалификация`,region:region||'Мир',stage:'Жеребьёвка квалификационных групп',format:'Группы по 4 сборные · первые две проходят дальше',groups:groups.map(g=>({name:g.name,teams:g.teams.map(t=>({name:t.name,power:t.power}))})),participants:participants.map(t=>({name:t.name,power:t.power}))});
      const groupResults=[];groups.forEach(group=>{
        const table=group.teams.map(t=>({team:t,played:0,wins:0,draws:0,losses:0,gf:0,ga:0,gd:0,points:0}));const get=n=>table.find(x=>x.team.name===n);
        for(let i=0;i<group.teams.length;i++)for(let j=i+1;j<group.teams.length;j++){
          const a=group.teams[i],b=group.teams[j];const ga=poissonLike(clamp(1.25+(a.power-b.power)/24,.15,3.0)),gb=poissonLike(clamp(1.15+(b.power-a.power)/24,.15,3.0));const ar=get(a.name),br=get(b.name);
          ar.played++;br.played++;ar.gf+=ga;ar.ga+=gb;br.gf+=gb;br.ga+=ga;if(ga>gb){ar.wins++;ar.points+=3;br.losses++;}else if(gb>ga){br.wins++;br.points+=3;ar.losses++;}else{ar.draws++;br.draws++;ar.points++;br.points++;}
          const match={id:uid('national_qual'),season:world.season,leagueId:`national_${name}_qual`,leagueName:`${name} · Квалификация`,tournamentId:null,tournamentName:`${name} · Квалификация`,stage:`Квалификация · Группа ${group.name}`,home:a.name,away:b.name,homeGoals:ga,awayGoals:gb,nationalTeams:true,youthNational:youth,ageBand,competitionCategory:youth?'national-youth':'national',group:group.name};addMatchResult(world,match);groupResults.push(match);
        }
        table.forEach(x=>x.gd=x.gf-x.ga);table.sort((a,b)=>b.points-a.points||b.gd-a.gd||b.gf-a.gf||b.team.power-a.team.power);
        group.table=table.map((x,i)=>({place:i+1,name:x.team.name,power:x.team.power,played:x.played,wins:x.wins,draws:x.draws,losses:x.losses,gf:x.gf,ga:x.ga,gd:x.gd,points:x.points}));
      });
      const qualifiers=groups.flatMap(g=>g.teams.slice().sort((a,b)=>{const aa=g.table.find(x=>x.name===a.name),bb=g.table.find(x=>x.name===b.name);return aa.place-bb.place;}).slice(0,2));
      finalTeams=qualifiers.slice(0,requested);if(finalTeams.length<requested){const rest=groups.flatMap(g=>g.table.filter(x=>x.place>2).map(x=>({team:g.teams.find(t=>t.name===x.name),...x}))).filter(x=>x.team&&!finalTeams.includes(x.team)).sort((a,b)=>b.points-a.points||b.gd-a.gd||b.gf-a.gf||b.team.power-a.team.power);finalTeams.push(...rest.slice(0,requested-finalTeams.length).map(x=>x.team));}if(finalTeams.length<requested){const rest=allTeams.filter(t=>!finalTeams.includes(t)).sort((a,b)=>b.power-a.power);finalTeams.push(...rest.slice(0,requested-finalTeams.length));}
      qualification={groups:groups.map(g=>({name:g.name,teams:g.teams.map(t=>t.name),table:g.table})),matches:groupResults.length,qualified:finalTeams.map(t=>t.name)};
    }
    // Final tournament group stage: 4 teams per group, then knockout.
    const seeded=finalTeams.slice().sort((a,b)=>b.power-a.power),groupCount=Math.floor(seeded.length/4);
    const groupPots=Array.from({length:4},(_,i)=>shuffleDraw(seeded.slice(i*groupCount,(i+1)*groupCount)));
    const finalGroups=Array.from({length:groupCount},(_,i)=>({name:String.fromCharCode(65+i),teams:[],table:[]}));
    finalGroups.forEach((g,gi)=>groupPots.forEach(pot=>{if(pot[gi]){const team=pot[gi];g.teams.push(team);g.table.push({team,played:0,wins:0,draws:0,losses:0,gf:0,ga:0,gd:0,points:0});}}));
    const groupDraw=recordDraw(world,{type:youth?'national-youth-groups':'national-groups',competitionName:name,region:region||'Мир',ageBand,stage:'Жеребьёвка группового этапа',format:`${groupCount} групп по 4 сборные`,groups:finalGroups.map(g=>({name:g.name,teams:g.teams.map(t=>({name:t.name,power:t.power}))})),participants:finalTeams.map(t=>({name:t.name,power:t.power}))});
    const groupMatches=[];
    finalGroups.forEach(group=>{
      for(let i=0;i<group.teams.length;i++)for(let j=i+1;j<group.teams.length;j++){
        const a=group.teams[i],b=group.teams[j],ga=poissonLike(clamp(1.25+(a.power-b.power)/24,.15,3.1)),gb=poissonLike(clamp(1.15+(b.power-a.power)/24,.15,3.1));
        const ar=group.table.find(x=>x.team===a),br=group.table.find(x=>x.team===b);ar.played++;br.played++;ar.gf+=ga;ar.ga+=gb;br.gf+=gb;br.ga+=ga;
        if(ga>gb){ar.wins++;ar.points+=3;br.losses++;}else if(gb>ga){br.wins++;br.points+=3;ar.losses++;}else{ar.draws++;br.draws++;ar.points++;br.points++;}
        const match={id:uid('national_group'),season:world.season,leagueId:`national_${name}`,leagueName:name,tournamentName:name,stage:'Групповой этап',group:group.name,home:a.name,away:b.name,homeGoals:ga,awayGoals:gb,nationalTeams:true,youthNational:youth,ageBand,competitionCategory:youth?'national-youth':'national'};addMatchResult(world,match);groupMatches.push(match);
      }
      group.table.forEach(x=>x.gd=x.gf-x.ga);group.table.sort((a,b)=>b.points-a.points||b.gd-a.gd||b.gf-a.gf||b.team.power-a.team.power);
    });
    const groupTables=finalGroups.map(g=>({name:g.name,table:g.table.map((x,i)=>({place:i+1,name:x.team.name,played:x.played,wins:x.wins,draws:x.draws,losses:x.losses,gf:x.gf,ga:x.ga,gd:x.gd,points:x.points}))}));groupDraw.tables=groupTables;
    const qualified=finalGroups.flatMap(g=>g.table.slice(0,2).map(x=>x.team));
    if(finalGroups.length===6&&qualified.length===12){const third=finalGroups.map(g=>g.table[2]).filter(Boolean).sort((a,b)=>b.points-a.points||b.gd-a.gd||b.gf-a.gf);qualified.push(...third.slice(0,4).map(x=>x.team));}
    let current=shuffleDraw(qualified),rounds=[{stage:'Групповой этап',matches:groupMatches,groups:groupTables}],
      stageName=n=>n>=32?'1/16 финала':n>=16?'1/8 финала':n>=8?'Четвертьфинал':n>=4?'Полуфинал':'Финал';
    while(current.length>1){const stage=stageName(current.length),pairs=[];for(let i=0;i<Math.floor(current.length/2);i++)pairs.push([current[i],current[current.length-1-i]]);
      recordDraw(world,{type:youth?'national-youth-final':'national-final',competitionName:name,region:region||'Мир',ageBand,stage:`Жеребьёвка · ${stage}`,roundNumber:rounds.length-1,format:'Жеребьёвка плей-офф',pairs:pairs.map(([a,b])=>({a:a.name,b:b.name,aPower:a.power,bPower:b.power})),participants:current.map(t=>({name:t.name,power:t.power}))});
      const next=[],matches=[];pairs.forEach(([a,b])=>{const sa=a.power+rand(-7,7),sb=b.power+rand(-7,7);let ga=poissonLike(clamp(1.25+(sa-sb)/22,.15,3.2)),gb=poissonLike(clamp(1.1+(sb-sa)/22,.15,3.2));let extraTime=null,penalties=null,penaltyWinner=null,events=[],winner=null;
        if(ga===gb){const eh=Math.random()<clamp(.20+(sa-sb)/150,.06,.42)?1:0,eb=Math.random()<clamp(.20+(sb-sa)/150,.06,.42)?1:0;extraTime={homeGoals:eh,awayGoals:eb};ga+=eh;gb+=eb;if(eh)events.push({minute:105,text:`Дополнительное время: гол ${a.name}`,type:'goal'});if(eb)events.push({minute:113,text:`Дополнительное время: гол ${b.name}`,type:'goal'});}
        if(ga===gb){const hc=clamp(.75+(sa-sb)/350,.66,.83),ac=clamp(.75-(sa-sb)/350,.66,.83);let hp=0,ap=0;for(let k=0;k<5;k++){if(Math.random()<hc)hp++;if(Math.random()<ac)ap++;}let sudden=0;while(hp===ap&&sudden<20){if(Math.random()<hc)hp++;if(Math.random()<ac)ap++;sudden++;}if(hp===ap){if(Math.random()<hc)hp++;else ap++;}penalties=`${hp}:${ap}`;winner=hp>ap?a:b;penaltyWinner=winner.name;events.push({minute:120,text:`Серия пенальти: ${a.name} ${penalties} ${b.name}`,type:'penalty'});
        }else winner=ga>gb?a:b;
        const topPlayers=a.members.concat(b.members).sort((x,y)=>(y.rating+(y.stats.avgRating||0))-(x.rating+(x.stats.avgRating||0)));const best=topPlayers[0];const result={id:uid('national_match'),season:world.season,leagueId:`national_${name}`,leagueName:name,tournamentName:name,stage,home:a.name,away:b.name,homeGoals:ga,awayGoals:gb,extraTime,penalties,penaltyWinner,penaltyWinnerId:penaltyWinner?winner?.id:null,winnerId:winner?.id||null,bestPlayer:best?.name||'—',bestPlayerId:best?.id||null,nationalTeams:true,youthNational:youth,ageBand,competitionCategory:youth?'national-youth':'national',events};addMatchResult(world,result);matches.push(result);next.push(winner);
      });
      if(current.length%2)next.push(current[Math.floor(current.length/2)]);
      rounds.push({stage,matches,drawnPairs:pairs.map(([a,b])=>[a.name,b.name])});current=next;
    }
    const winner=current[0],all=finalTeams.flatMap(t=>t.members),bestPlayer=all.sort((a,b)=>(b.stats.avgRating||b.rating)-(a.stats.avgRating||a.rating))[0];
    const awardCategory=youth?'national-youth':'national';
    world.trophies.unshift({id:uid('national_trophy'),name,winner:winner.name,season:world.season,type:youth?'national-youth':'national',category:awardCategory,ageBand});
    (winner.members||[]).forEach(p=>addPlayerTrophy(p,{name,winner:winner.name,season:world.season,category:awardCategory,kind:youth?'national-youth':'national'}));
    world.awards.unshift({id:uid('national_award'),type:'Победитель турнира',winner:winner.name,detail:name,season:world.season,category:awardCategory,ageBand});
    if(bestPlayer){world.awards.unshift({id:uid('national_award'),type:'Лучший игрок турнира',winner:bestPlayer.name,playerId:bestPlayer.id,detail:`${name} · ${bestPlayer.rating} OVR`,season:world.season,category:awardCategory,ageBand});addPlayerTrophy(bestPlayer,{name:'Лучший игрок турнира',season:world.season,category:awardCategory,detail:name,kind:'individual'});}
    addNews(world,youth?'youth':'national',`${winner.name} выиграла ${name}`,`Сборная ${winner.name} стала победителем международного турнира. В финальной части участвовали ${finalTeams.length} сборных.`,{type:youth?'youth-tournament':'national-tournament',region:region||'Мир',ageBand,tags:youth?['Молодёжь','Сборные','Турниры']:['Сборные','Турниры'],importance:'high'});
    return {name,winner:winner.name,region,ageBand,category:awardCategory,teams:finalTeams.map(t=>t.name),qualification,rounds};
  }
  function runNationalTournaments(world){
    const endYear=Number(String(world.season).slice(0,4))+1;if(!Number.isFinite(endYear))return [];
    world.nationalTournamentHistory=world.nationalTournamentHistory||[];
    const already=world.nationalTournamentsGeneratedForSeason===world.season;if(already)return [];
    const schedule=[];
    if(endYear>=2022&&(endYear-2022)%4===0)schedule.push({name:`Чемпионат мира ${endYear}`,region:null,size:32});
    if(endYear>=2019&&(endYear-2019)%2===0)schedule.push({name:`UEFA Nations League ${endYear}`,region:'Европа',size:16});
    if(endYear>=2020&&endYear%4===0)schedule.push({name:`UEFA Euro ${endYear}`,region:'Европа',size:24});
    if(endYear>=2019&&(endYear-2019)%2===0)schedule.push({name:`Africa Cup of Nations ${endYear}`,region:'Африка',size:16});
    if([2019,2021,2024,2028,2032].includes(endYear))schedule.push({name:`Copa América ${endYear}`,region:'Южная Америка',size:16});
    if([2019,2023,2027,2031].includes(endYear))schedule.push({name:`AFC Asian Cup ${endYear}`,region:'Азия',size:16});
    if(endYear>=2019&&(endYear-2019)%2===0)schedule.push({name:`CONCACAF Gold Cup ${endYear}`,region:'Северная Америка',size:16});
    if([2020,2024,2028,2032].includes(endYear))schedule.push({name:`OFC Nations Cup ${endYear}`,region:'Океания',size:8});
    // International youth calendar: global finals plus confederation championships.
    // Tournament squads are selected strictly by age band; missing places are generated as
    // explicitly synthetic national-team players and never counted as real profiles.
    if(endYear>=2019&&(endYear-2019)%2===0){{
      schedule.push(
        {name:`FIFA U-20 World Cup ${endYear}`,region:null,size:32,ageRange:{id:'U20',min:17,max:20}},
        {name:`FIFA U-17 World Cup ${endYear}`,region:null,size:24,ageRange:{id:'U17',min:15,max:17}},
        {name:`UEFA U-21 EURO ${endYear}`,region:'Европа',size:16,ageRange:{id:'U21',min:18,max:21}},
        {name:`CAF U-20 Africa Cup of Nations ${endYear}`,region:'Африка',size:12,ageRange:{id:'U20',min:17,max:20}},
        {name:`AFC U-20 Asian Cup ${endYear}`,region:'Азия',size:16,ageRange:{id:'U20',min:17,max:20}},
        {name:`CONCACAF U-20 Championship ${endYear}`,region:'Северная Америка',size:16,ageRange:{id:'U20',min:17,max:20}},
        {name:`CONMEBOL U-20 Championship ${endYear}`,region:'Южная Америка',size:8,ageRange:{id:'U20',min:17,max:20}},
        {name:`OFC U-19 Championship ${endYear}`,region:'Океания',size:8,ageRange:{id:'U19',min:16,max:19}}
      );
    }}
    schedule.push({name:`UEFA U-19 EURO ${endYear}`,region:'Европа',size:8,ageRange:{id:'U19',min:16,max:19}});
    if(endYear>=2020&&endYear%4===0)schedule.push({name:`Olympic Football Tournament U-23 ${endYear}`,region:null,size:16,ageRange:{id:'U23',min:19,max:23}});
    const outcomes=schedule.map(x=>simulateNationalTournament(world,x.name,x.region,x.size,x.ageRange||null)).filter(Boolean);
    world.nationalTournamentsGeneratedForSeason=world.season;
    world.nationalTournamentHistory.unshift({season:world.season,endYear,outcomes:outcomes.map(x=>({name:x.name,winner:x.winner,region:x.region,ageBand:x.ageBand||null,category:x.category||'national',teams:x.teams||[],qualification:x.qualification||null,rounds:x.rounds||[]}))});
    world.nationalTournamentHistory=world.nationalTournamentHistory.slice(0,20);
    return outcomes;
  }
  function rejectTransfer(world,transferId){const t=world.transfers.find(x=>x.id===transferId);if(!t||t.status!=='offer')return false;t.status='closed';t.closeReason='Отклонено пользователем';world.transfers.filter(x=>x.playerId===t.playerId&&x.id!==t.id&&x.status==='offer').forEach(x=>{x.status='closed';});return true;}
  function valueLabel(v){if(v>=1000)return `€${(v/1000).toFixed(2)} млрд`;if(v>=1)return `€${v.toFixed(1)} млн`;return `€${Math.round(v*1000)} тыс.`}
  return {rand,pick,clamp,uid,cancelSimulation,initials,estimateValue,estimateWeeklyWage,estimateClubBudget,calculateTransferFee,leagueFinanceFactor,migrateWorld,worldSeasonComplete,simulateWorldToEnd,freshStats,createPlayer,buildInitialWorld,ensureSquad,ensureWorldSquads,updateSquadRoles,makeFixtures,simulateMatch,simulateRound,simulateToEnd,ensureLeague,resetLeagueSeason,standings,playerLeaders,addNews,generateSeasonTransfers,openTransferWindow,closeTransferWindow,requestPlayerContractOffers,requestTransferToClub,negotiatePlayerContract,acceptContractCounterOffer,negotiateTransferOffer,negotiateLoanOffer,acceptTransferCounterTerms,acceptTransfer,requestLoanToClub,requestClubLoan,cancelClubLoanRequest,requestLoanReturn,exerciseLoanBuyOption,retirePlayer,resumeCareer,processCareerWeek,rejectTransfer,generateOffersForPlayer,finishSeason,generateBeastAwards,settleClubFinances,ageSeason,applyPromotions,runContinentalCompetitions,runNationalTournaments,simulateNationalTournament,initializeSeasonCompetitions,ensureManagers,updateManagersAtSeasonEnd,addMatchResult,coefficientTable,clubCoefficientTable,nationalTeams,nationalTeam,nationalTeamPreviews,nationalRegionFor,initCountryCoefficients,finalizeCoefficientSeason,recordDraw,createCompetitionDraw,simulateScheduledCompetitions,PROMOTION_PAIRS,valueLabel};
})();
