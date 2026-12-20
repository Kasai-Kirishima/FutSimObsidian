window.FO_ENGINE = (() => {
  const D = window.FO_DATA;
  const rand = (min,max) => Math.floor(Math.random()*(max-min+1))+min;
  const pick = arr => arr[Math.floor(Math.random()*arr.length)];
  const clamp = (v,min,max) => Math.max(min,Math.min(max,v));
  const uid = prefix => `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2,8)}`;
  const initials = name => name.split(/\s+/).slice(0,2).map(s=>s[0]||'').join('').toUpperCase();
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
    let value=.25*Math.pow(1.20,r-60);
    const ageFactor=a<18?1.42:a<21?1.34:a<24?1.22:a<28?1.12:a<30?1:a<32?.82:a<34?.62:a<36?.43:.28;
    const potential=Number(meta.potential)||r;
    const prospectFactor=1+Math.min(.32,Math.max(0,potential-r)*.018);
    const finance=meta.marketFactor??(meta.club?(.58+leagueFinanceFactor(meta.club)*.42):.9);
    const position=meta.position==='ВРТ'?.91:['НАП','ФРВ','ЛВ','ПВ','АПЗ'].includes(meta.position)?1.06:1;
    const apps=Number(meta.apps)||0,goals=Number(meta.goals)||0,assists=Number(meta.assists)||0;
    const performance=apps?1+Math.min(.18,(goals*.018+assists*.012)):1;
    const injury=meta.injury?.toLowerCase().includes('длитель')?.86:1;
    value*=ageFactor*prospectFactor*finance*position*performance*injury;
    return Math.max(.015,Math.round(Math.min(400,value)*100)/100);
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
    const base=.11*Math.pow(1.10,clamp(club.power||60,40,100)-60)*finance*100;
    return Math.max(.25,Math.min(450,Math.round(base*10)/10)); // EUR millions; transfer budget, not club turnover
  }
  function calculateTransferFee(player,buyer,seller=null){
    if(!seller||!player.clubId||Number(player.contractYears)<=0)return 0;
    const market=Number(player.value)||estimateValue(player.rating,player.age,{potential:player.potential,position:player.position,club:seller});
    let contract=player.contractYears<=0?.04:player.contractYears===1?.48:player.contractYears===2?.78:player.contractYears>=5?1.16:1.02;
    const ambition=1+Math.max(-.12,Math.min(.23,((buyer?.power||65)-(seller?.power||65))/150));
    const prospect=player.age<23&&player.potential>=player.rating+8?1.12:1;
    const performance=1+Math.min(.14,(player.stats?.goals||0)*.006+(player.stats?.assists||0)*.004);
    const randomFactor=.94+Math.random()*.12;
    const raw=market*contract*ambition*prospect*performance*randomFactor;
    const hasBudget=buyer&&buyer.budget!==undefined&&buyer.budget!==null&&buyer.budget!==''&&Number.isFinite(Number(buyer.budget));
    const budget=hasBudget?Math.max(0,Number(buyer.budget)):estimateClubBudget(buyer||{power:60,region:'Europe'});
    if(budget<.05)return 0;
    const ceiling=budget*.62;
    return Math.max(0,Math.round(Math.min(raw,ceiling)*100)/100);
  }
  function freshStats(){return {apps:0,goals:0,assists:0,cleanSheets:0,yellow:0,red:0,playerOfMatch:0,avgRating:0,totalRating:0,minutes:0,injuries:0};}
  function createPlayer(data={}){
    const rating=clamp(Number(data.rating)||rand(55,78),1,100), age=clamp(Number(data.age)||rand(17,29),14,42);
    const clubMeta=D.clubs.find(c=>c.id===data.clubId)||null;
    return {id:data.id||uid('p'),name:data.name||'New Player',transfermarktId:data.transfermarktId||data.player_id||null,shirtNumber:data.shirtNumber||data.shirt_number||null,marketValueDate:data.marketValueDate||null,marketValueSource:data.marketValueSource||null,historicalMarketValue:data.historicalMarketValue||null,historicalStats:data.historicalStats||null,age,height:Number(data.height)||rand(168,193),weight:Number(data.weight)||rand(62,91),foot:data.foot||pick(['Правая','Левая','Амбидекстер']),nationality:data.nationality||'Не указано',position:data.position||'ЦП',secondary:data.secondary||[],style:data.style||pick(D.styles[data.position||'ЦП']),clubId:data.clubId||null,clubName:data.clubName||'Без клуба',leagueId:data.leagueId||null,leagueName:data.leagueName||'',rating,baseRating:rating,potential:clamp(Number(data.potential)||rating+rand(0,18)-(age>24?Math.floor((age-24)*1.6):0),rating,100),value:data.value!==undefined&&data.value!==null&&data.value!==''?Number(data.value):estimateValue(rating,age,{potential:data.potential,position:data.position||'ЦП',club:clubMeta}),source:data.source||'custom',isYouth:data.isYouth??(age<21),strengths:data.strengths||[],weaknesses:data.weaknesses||[],stats:{...freshStats(),...(data.stats||{})},form:data.form||rand(55,88),morale:data.morale||rand(60,90),fatigue:data.fatigue||0,injury:data.injury||null,avatar:data.avatar||'',watching:!!data.watching,isRetired:!!data.isRetired,squadRole:data.squadRole||'Резерв',rotationHistory:Array.isArray(data.rotationHistory)?data.rotationHistory:[],contractYears:data.contractYears!==undefined?data.contractYears:rand(1,4),wage:data.wage!==undefined?Number(data.wage):estimateWeeklyWage(rating,age,clubMeta),nationalTeam:data.nationalTeam||null,createdAt:Date.now()};
  }
  function buildInitialWorld(){
    const clubs=D.clubs.map(c=>({...c,budget:estimateClubBudget(c),financeFactor:leagueFinanceFactor(c),form:clamp(c.form+rand(-7,7),40,95),morale:clamp(c.morale+rand(-6,6),42,96)}));
    const players=[];
    D.rows.forEach(r=>{
      const club=clubs.find(c=>c.name===r[0]); if(!club)return;
      const p=createPlayer({name:r[1],position:r[2],nationality:r[3],age:r[4],rating:r[5],height:r[6],weight:r[7],clubId:club.id,clubName:club.name,leagueId:club.leagueId,leagueName:club.league,source:'curated-2018',potential:Math.min(99,r[5]+rand(1,10)),isYouth:r[4]<21,style:pick(D.styles[r[2]]),strengths:[pick(D.strengths),pick(D.strengths)],weaknesses:[]});
      players.push(p);
    });
    // Add a compact synthetic academy layer to every club. Synthetic records are visibly tagged in the UI.
    clubs.forEach((club,ci)=>{
      const known=players.filter(p=>p.clubId===club.id).length;
      const toAdd=Math.max(4,7-known);
      for(let i=0;i<toAdd;i++){
        const pos=D.youthPositions[(i+ci)%D.youthPositions.length];
        const age=rand(16,21), first=D.youthFirst[(ci*3+i*5)%D.youthFirst.length], last=D.youthLast[(ci*7+i*3)%D.youthLast.length];
        const rating=clamp(club.power-rand(13,29),48,76);
        players.push(createPlayer({name:`${first} ${last}`,position:pos,nationality:pick(D.nationalities),age,rating,potential:clamp(rating+rand(10,24),rating,94),clubId:club.id,clubName:club.name,leagueId:club.leagueId,leagueName:club.league,source:'generated-academy',isYouth:true,style:pick(D.styles[pos]),strengths:[pick(D.strengths)],weaknesses:[pick(D.weaknesses)]}));
      }
    });
    const world={season:'2018/19',seasonNumber:1,rounds:{},results:[],transfers:[],news:[],awards:[],trophies:[],clubs,players,careerPlayerId:null,activeMode:null,lastSimulation:null,history:[],retiredPlayers:[],countryCoefficients:{},clubCoefficients:{},continentalHistory:[],createdAt:Date.now(),dataVersion:5,globalWorldSeasonComplete:false};
    // Every club has a proper senior squad, a rotation group and youth players.
    ensureWorldSquads(world);
    world.players.forEach(p=>{const club=clubs.find(c=>c.id===p.clubId);if(!p.historicalMarketValue){p.value=estimateValue(p.rating,p.age,{potential:p.potential,position:p.position,club,apps:0});}p.wage=estimateWeeklyWage(p.rating,p.age,club);});
    return world;
  }
  const ROSTER_POSITIONS=['ВРТ','ВРТ','ЦЗ','ЦЗ','ЦЗ','ЦЗ','ЛЗ','ЛЗ','ПЗ','ПЗ','ОПЗ','ОПЗ','ЦП','ЦП','ЦП','АПЗ','ЛВ','ЛВ','ПВ','ПВ','ФРВ','НАП','НАП','НАП'];
  function targetSquadSize(club){
    const id=String(club?.leagueId||'');
    if(/leagueone|leaguetwo|primera_rfef|portugal2|belgium2|scottish2|austria2|swiss2|ukraine2|brazil2|argentina2|japan2|korea2|china2|saudi2|southafrica2/.test(id))return 22;
    if(/championship|seg2|bund2|serieb|ligue2|eerste/.test(id))return 23;
    return 25;
  }
  function updateSquadRoles(world,clubId){
    const squad=world.players.filter(p=>p.clubId===clubId&&!p.isRetired).sort((a,b)=>(b.rating+(b.potential-b.rating)*.08)-(a.rating+(a.potential-a.rating)*.08));
    squad.forEach((p,i)=>{
      if(p.age<20&&i>=17)p.squadRole='Молодёжь';
      else if(i<11)p.squadRole='Основа';
      else if(i<18)p.squadRole='Ротация';
      else p.squadRole='Резерв';
      if(!Array.isArray(p.rotationHistory))p.rotationHistory=[];
    });
    return squad.length;
  }
  function ensureSquad(world,clubId){
    const club=world.clubs.find(c=>c.id===clubId);if(!club)return [];
    let squad=world.players.filter(p=>p.clubId===clubId&&!p.isRetired);
    const target=targetSquadSize(club),seen=new Set(squad.map(p=>String(p.name).toLowerCase()));
    let attempt=0;
    while(squad.length<target&&attempt<target*10){
      const slot=squad.length,idx=(slot*17+world.players.length*7+attempt*13)%900;
      const pos=ROSTER_POSITIONS[slot%ROSTER_POSITIONS.length];
      const name=`${D.youthFirst[idx%D.youthFirst.length]} ${D.youthLast[Math.floor(idx/D.youthFirst.length)%D.youthLast.length]}`;attempt++;
      if(seen.has(name.toLowerCase()))continue;
      const youth=slot>=target-5,age=youth?rand(16,20):slot>=15?rand(18,27):rand(21,32);
      const rating=clamp(club.power-rand(youth?17:slot>=15?11:6,youth?29:slot>=15?24:20),40,86);
      const p=createPlayer({name,position:pos,nationality:pick(D.nationalities),age,rating,potential:clamp(rating+rand(youth?12:2,youth?25:17),rating,96),clubId,clubName:club.name,leagueId:club.leagueId,leagueName:club.league,source:youth?'generated-academy':'generated-rotation',isYouth:youth,style:pick(D.styles[pos]),strengths:[pick(D.strengths)],weaknesses:[pick(D.weaknesses)]});
      p.value=estimateValue(p.rating,p.age,{potential:p.potential,position:p.position,club});p.wage=estimateWeeklyWage(p.rating,p.age,club);
      world.players.push(p);squad.push(p);seen.add(name.toLowerCase());
    }
    updateSquadRoles(world,clubId);
    return squad;
  }
  function ensureWorldSquads(world){world.clubs.forEach(c=>ensureSquad(world,c.id));return world.players.length;}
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
    const selectionScore=p=>p.rating+(Number(p.form||70)-70)*.035+(Number(p.morale||70)-70)*.012-Number(p.fatigue||0)*(opts.fatigue?.12:.045)-((p.rotationHistory||[]).slice(-4).filter(Boolean).length)*(opts.rotation===false?0:2.25)+(p.age<22?.2:0)-(p.age>33?.35:0);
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
    const average=squad.length?squad.reduce((s,p)=>s+p.rating+(p.strengths?.length||0)*.28-(p.weaknesses?.length||0)*.24,0)/squad.length:club.power-7;
    const playerFatigue=opts.fatigue&&squad.length?squad.reduce((s,p)=>s+(p.fatigue||0),0)/squad.length:0;
    const playerMorale=squad.length?squad.reduce((s,p)=>s+((p.morale||70)-70),0)/squad.length:0;
    const fatigue=opts.fatigue?club.fatigue*.22+playerFatigue*.07:0;
    const morale=(club.morale-70)*.09+playerMorale*.025, form=(club.form-70)*.12;
    let tactic=0;
    if(opts.tactics){
      const style=String(club.style||'').toLowerCase();
      if(style.includes('прессинг'))tactic+=1.15;
      if(style.includes('контроль')||style.includes('позицион'))tactic+=1.05;
      if(style.includes('оборона')||style.includes('компакт'))tactic+=.8;
      if(style.includes('переход'))tactic+=.7;
      if(String(club.formation).includes('4-3-3'))tactic+=.35;
    }
    return {value:average*.68+club.power*.32+morale+form-fatigue+tactic,squad};
  }
  function poissonLike(lambda){let sum=0;for(let i=0;i<5;i++)sum+=Math.random();return clamp(Math.floor(lambda+sum-2.5),0,6)}
  function chooseWeighted(squad,positionSet){
    const filtered=squad.filter(p=>positionSet.includes(p.position));
    return pick(filtered.length?filtered:squad);
  }
  function simulateMatch(world,fixture,opts={}){
    const home=world.clubs.find(c=>c.id===fixture.home),away=world.clubs.find(c=>c.id===fixture.away); if(!home||!away)return null;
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
      const subs=[];
      let subCount=bench.length?rand(1,Math.min(subLimit,bench.length)):0;
      if(Math.random()<.22)subCount=Math.max(0,subCount-1);
      for(let i=0;i<subCount;i++){
        const candidates=active.filter(p=>!subs.some(x=>x.out===p));
        if(!candidates.length||!bench.length)break;
        const out=candidates.slice().sort((a,b)=>((b.fatigue||0)*.7+(70-b.rating)*.2)-((a.fatigue||0)*.7+(70-a.rating)*.2))[0];
        const preferred=bench.filter(p=>p.position===out.position);
        const subPool=preferred.length?preferred:bench;
        const incoming=subPool[0];bench.splice(bench.indexOf(incoming),1);
        const minute=[54,61,68,74,80,84][Math.min(i,5)]+rand(-3,4);
        minutes.set(out,minute);minutes.set(incoming,90-minute);active.splice(active.indexOf(out),1);active.push(incoming);
        subs.push({minute,out,incoming,team:side,clubId:club.id,clubName:club.name});
        events.push({minute,text:`Замена ${club.name}: ${out.name} → ${incoming.name}`,type:'substitution',team:side});
      }
      // Track recent starts so managers rotate the squad rather than field the same XI every week.
      const startingIds=new Set(starting.map(p=>p.id));
      roster.forEach(p=>{p.rotationHistory=[...(p.rotationHistory||[]).slice(-3),startingIds.has(p.id)];});
      // Give all starters and substitutes appearance minutes, fatigue and a match rating.
      for(const [p,min] of minutes.entries()){
        if(min<=0)continue;
        p.stats.apps++;p.stats.minutes+=min;
        const grade=clamp(rand(58,82)/10+(p.rating-70)*.018+(side==='home'?.1:0)+(min<35?-.15:0),4.5,9.7);
        p.stats.totalRating+=grade;p.stats.avgRating=p.stats.totalRating/p.stats.apps;p.lastMatchRating=grade;
        p.form=clamp(p.form+rand(-3,4),35,99);
        if(opts.fatigue)p.fatigue=clamp((p.fatigue||0)+Math.round(min/90*rand(4,9)),0,100);
      }
      return {active,minutes,subs,all:[...minutes.keys()],subLimit,benchSize:benchLimit};
    };
    const homeSide=makeSide(home,homeRoster,hp.squad,'home'),awaySide=makeSide(away,awayRoster,ap.squad,'away');
    const homeSquad=homeSide.active,awaySquad=awaySide.active;
    const doGoals=(teamSquad,count,teamName)=>{
      for(let i=0;i<count;i++){
        const scorer=chooseWeighted(teamSquad,['НАП','ФРВ','ЛВ','ПВ','АПЗ','ЦП']);
        const assistsPool=teamSquad.filter(p=>p.id!==scorer.id);
        const assister=Math.random()<.72&&assistsPool.length?pick(assistsPool):null;
        scorer.stats.goals++;if(assister)assister.stats.assists++;
        events.push({minute:rand(3,90),text:`${scorer.name} (${teamName})${assister?` · пас ${assister.name}`:''}`,type:'goal'});
      }
    };
    doGoals(homeSquad,hg,home.name);doGoals(awaySquad,ag,away.name);
    if(ag===0){const keeper=homeSide.all.find(p=>p.position==='ВРТ');if(keeper)keeper.stats.cleanSheets++;}
    if(hg===0){const keeper=awaySide.all.find(p=>p.position==='ВРТ');if(keeper)keeper.stats.cleanSheets++;}
    if(Math.random()<.34){const cardSide=pick([homeSide,awaySide]),p=pick(cardSide.active);if(p){p.stats.yellow++;events.push({minute:rand(8,88),text:`Жёлтая карточка · ${p.name}`,type:'yellow'});}}
    if(Math.random()<.035){const cardSide=pick([homeSide,awaySide]),p=pick(cardSide.active);if(p){p.stats.red++;events.push({minute:rand(25,88),text:`Удаление · ${p.name}`,type:'red'});}}
    const result={id:uid('m'),date:`${world.season} · Тур ${(world.rounds[home.leagueId]?.played||0)+1}`,season:world.season,leagueId:home.leagueId,leagueName:home.league,homeId:home.id,awayId:away.id,home:home.name,away:away.name,homeGoals:hg,awayGoals:ag,weather,events:events.sort((a,b)=>a.minute-b.minute),substitutions:[...homeSide.subs,...awaySide.subs],substitutionLimit:homeSide.subLimit,matchdayBenchSize:homeSide.benchSize,bestPlayer:null};
    const all=homeSide.all.concat(awaySide.all);const best=all.slice().sort((a,b)=>(b.lastMatchRating||0)-(a.lastMatchRating||0))[0];
    if(best){result.bestPlayer=best.name;best.stats.playerOfMatch=(best.stats.playerOfMatch||0)+1;}
    if(hg>ag){home.wins++;home.points+=3;away.losses++;home.form=clamp(home.form+3,40,99);away.form=clamp(away.form-2,35,95);}
    else if(ag>hg){away.wins++;away.points+=3;home.losses++;away.form=clamp(away.form+3,40,99);home.form=clamp(home.form-2,35,95);}
    else{home.draws++;away.draws++;home.points++;away.points++;}
    home.played++;away.played++;home.gf+=hg;home.ga+=ag;away.gf+=ag;away.ga+=hg;
    if(opts.fatigue){home.fatigue=clamp(home.fatigue+rand(5,10),0,100);away.fatigue=clamp(away.fatigue+rand(5,10),0,100);homeRoster.concat(awayRoster).filter(p=>!homeSide.all.includes(p)&&!awaySide.all.includes(p)).forEach(p=>p.fatigue=clamp((p.fatigue||0)+rand(1,3),0,100));}
    if(Math.random()<(opts.fatigue?.035:.015)*(opts.chaos==='high'?1.35:opts.chaos==='low'?.72:1)){const p=pick(all);p.injury=pick(['Лёгкое повреждение','Мышечный дискомфорт','Ушиб']);p.stats.injuries++;if(p.clubId===home.id)home.injuries++;else away.injuries++;}
    if(Math.random()<.12){home.morale=clamp(home.morale+rand(-4,4),40,99);away.morale=clamp(away.morale+rand(-4,4),40,99);}
    world.results.unshift(result);if(world.results.length>500)world.results.length=500;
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
    if(opts.fatigue&&!opts.deferRecovery)world.players.filter(p=>p.leagueId===leagueId).forEach(p=>{p.fatigue=clamp(p.fatigue-rand(1,3),0,100);if(p.injury&&Math.random()<.18)p.injury=null;});return out;
  }
  function simulateToEnd(world,leagueId,depth,opts={},onStep){
    const season=ensureLeague(world,leagueId),max=depth==='round'?1:depth==='half'?Math.ceil(season.total/2):season.total;const runs=Math.max(0,Math.min(max,season.total-season.played));let completed=0;
    return new Promise(resolve=>{
      const step=()=>{
        if(completed>=runs){resolve({completed,seasonComplete:season.played>=season.total});return;}
        const matches=simulateRound(world,leagueId,opts);completed++;
        if(onStep)onStep({completed,total:runs,matches,round:season.played});
        setTimeout(step,depth==='season'?16:80);
      };step();
    });
  }
  function simulateWorldToEnd(world,depth,opts={},onStep){
    const targets={};let totalSteps=0;
    D.leagues.forEach(l=>{
      const season=ensureLeague(world,l.id);
      const remaining=Math.max(0,season.total-season.played);
      const requested=depth==='round'?1:depth==='half'?Math.ceil(season.total/2):remaining;
      targets[l.id]=Math.min(season.total,season.played+Math.min(remaining,requested));
      totalSteps=Math.max(totalSteps,targets[l.id]-season.played);
    });
    world.clubs.forEach(c=>ensureSquad(world,c.id));
    const playersByClub=new Map(world.clubs.map(c=>[c.id,[]]));
    world.players.forEach(p=>{const list=playersByClub.get(p.clubId);if(list)list.push(p);});
    const worldOpts={...opts,_playersByClub:playersByClub,deferRecovery:true};
    let completed=0;
    return new Promise(resolve=>{
      const step=()=>{
        if(completed>=totalSteps){
          const seasonComplete=D.leagues.every(l=>{const s=world.rounds[l.id];return s&&s.played>=s.total;});
          resolve({completed,seasonComplete});return;
        }
        const matches=[],leagueRounds=[];
        D.leagues.forEach(l=>{
          const season=ensureLeague(world,l.id);
          if(season.played<targets[l.id]){
            const out=simulateRound(world,l.id,worldOpts);
            matches.push(...out);leagueRounds.push({leagueId:l.id,league:l.name,round:season.played,count:out.length});
          }
        });
        if(opts.fatigue)world.players.forEach(p=>{p.fatigue=clamp((p.fatigue||0)-rand(1,3),0,100);if(p.injury&&Math.random()<.14)p.injury=null;});
        completed++;
        if(onStep)onStep({completed,total:totalSteps,matches,leagueRounds,round:completed});
        setTimeout(step,depth==='round'?60:20);
      };
      step();
    });
  }
  function worldSeasonComplete(world){return D.leagues.every(l=>{const s=world.rounds[l.id];return s&&s.total>0&&s.played>=s.total;});}
  function standings(world,leagueId){return world.clubs.filter(c=>c.leagueId===leagueId).slice().sort((a,b)=>b.points-a.points||(b.gf-b.ga)-(a.gf-a.ga)||b.gf-a.gf||a.name.localeCompare(b.name));}
  function playerLeaders(world,leagueId,metric){
    let ps=world.players.filter(p=>(!leagueId||p.leagueId===leagueId));
    const map={scorers:(a,b)=>b.stats.goals-a.stats.goals,assists:(a,b)=>b.stats.assists-a.stats.assists,ratings:(a,b)=>(b.stats.avgRating||0)-(a.stats.avgRating||0),keepers:(a,b)=>b.stats.cleanSheets-a.stats.cleanSheets};
    ps=ps.sort(map[metric]||map.scorers);return ps.filter(p=>p.stats.apps>0).slice(0,50);
  }
  function addNews(world,category,title,text,extra={}){
    const row={id:uid('n'),category,title,text,time:new Date().toLocaleString('ru-RU',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'}),createdAt:Date.now(),likes:rand(34,240),comments:rand(4,38),...extra};world.news.unshift(row);if(world.news.length>200)world.news.length=200;return row;
  }
  function generateSeasonTransfers(world,leagueId){
    const pool=world.players.filter(p=>p.clubId&&p.age<40&&(!leagueId||p.leagueId===leagueId)&&(p.stats.apps>0||p.source==='custom'||p.rating>=78));
    const shuffled=pool.slice().sort(()=>Math.random()-.5);
    const sample=shuffled.slice(0,Math.min(20,Math.max(4,Math.ceil(shuffled.length*.22))));
    const offers=[];
    sample.forEach(p=>{
      const current=world.clubs.find(c=>c.id===p.clubId);if(!current)return;
      const candidates=world.clubs.filter(c=>c.id!==p.clubId&&c.power>=p.rating-17&&c.power<=p.rating+18)
        .map(c=>({club:c,fee:calculateTransferFee(p,c,current)}))
        .filter(x=>x.fee===0?p.contractYears<=0:x.fee<=Math.max(0,(x.club.budget??estimateClubBudget(x.club))*.62))
        .sort((a,b)=>b.club.power-a.club.power).slice(0,3);
      candidates.forEach(({club,fee})=>{
        const wage=estimateWeeklyWage(p.rating,p.age,club)*(.9+Math.random()*.18);
        offers.push({id:uid('t'),playerId:p.id,playerName:p.name,fromClubId:p.clubId,fromClub:current.name,toClubId:club.id,toClub:club.name,fee,wage:Math.round(wage/50)*50,years:rand(2,4),reason:club.power>current.power+8?'Усиление стартового состава':p.isYouth?'Инвестиция в молодого игрока':'Глубина состава и конкуренция',status:'offer',rating:p.rating,age:p.age,marketValue:p.value,contractYearsLeft:p.contractYears||0});
      });
    });
    world.transfers.unshift(...offers);return offers;
  }
  function acceptTransfer(world,transferId){
    const t=world.transfers.find(x=>x.id===transferId);if(!t||t.status!=='offer')return false;
    const p=world.players.find(x=>x.id===t.playerId),club=world.clubs.find(x=>x.id===t.toClubId),seller=world.clubs.find(x=>x.id===t.fromClubId);
    if(!p||!club)return false;
    const fee=Number(t.fee)||0;
    if((club.budget??estimateClubBudget(club))<fee){t.status='closed';t.closeReason='Недостаточно средств';return false;}
    club.budget=Math.max(0,(club.budget??estimateClubBudget(club))-fee);
    if(seller&&fee>0)seller.budget=(seller.budget??estimateClubBudget(seller))+fee;
    p.clubId=club.id;p.clubName=club.name;p.leagueId=club.leagueId;p.leagueName=club.league;p.wage=t.wage;p.contractYears=t.years;p.fatigue=0;p.injury=null;
    p.value=estimateValue(p.rating,p.age,{potential:p.potential,position:p.position,club});
    t.status='completed';t.completedAt=Date.now();
    world.transfers.filter(x=>x.playerId===p.id&&x.id!==t.id&&x.status==='offer').forEach(x=>{x.status='closed';});
    addNews(world,'transfer',`${p.name} переходит в ${club.name}`,`Стороны согласовали трансфер за ${valueLabel(fee)}. Контракт рассчитан на ${t.years} года, зарплата — €${Math.round(t.wage).toLocaleString('ru-RU')} в неделю.`,{playerId:p.id});return true;
  }
  function generateOffersForPlayer(world,player){
    const current=world.clubs.find(c=>c.id===player.clubId);
    const candidates=world.clubs.filter(c=>!current||c.id!==current.id)
      .filter(c=>c.power>player.rating-22&&c.power<player.rating+20)
      .map(c=>({club:c,fee:calculateTransferFee(player,c,current)}))
      .filter(x=>x.fee===0?player.contractYears<=0:x.fee<=Math.max(0,(x.club.budget??estimateClubBudget(x.club))*.62))
      .sort(()=>Math.random()-.5).slice(0,4);
    return candidates.map(({club,fee})=>({id:uid('offer'),clubId:club.id,clubName:club.name,league:club.league,fee,wage:estimateWeeklyWage(player.rating,player.age,club),years:rand(1,4),role:club.power>player.rating+5?'Ротация и конкуренция':'Важная роль в составе',reason:club.power>player.rating+10?'Клуб ищет усиление основного состава':player.isYouth?'План развития молодого футболиста':'Усиление глубины состава'}));
  }
  function finishSeason(world,leagueId){
    const table=standings(world,leagueId),top=table[0];const scored=playerLeaders(world,leagueId,'scorers'),assisted=playerLeaders(world,leagueId,'assists'),rated=playerLeaders(world,leagueId,'ratings');
    const playerOfMatch=world.players.filter(p=>p.leagueId===leagueId&&!p.isRetired&&(p.stats.playerOfMatch||0)>0).sort((a,b)=>(b.stats.playerOfMatch||0)-(a.stats.playerOfMatch||0))[0];
    const winners=[{type:'Чемпион лиги',winner:top?.name||'—',detail:world.clubs.find(c=>c.id===top?.id)?.league||''},{type:'Лучший бомбардир',winner:scored[0]?.name||'—',detail:`${scored[0]?.stats.goals||0} голов`},{type:'Лучший ассистент',winner:assisted[0]?.name||'—',detail:`${assisted[0]?.stats.assists||0} ассистов`},{type:'Игрок сезона',winner:rated[0]?.name||'—',detail:`Средняя оценка ${(rated[0]?.stats.avgRating||0).toFixed(2)}`},{type:'Игрок матча',winner:playerOfMatch?.name||'—',detail:`Лучший игрок в ${playerOfMatch?.stats.playerOfMatch||0} матчах` }];
    world.awards.unshift(...winners.map(x=>({...x,id:uid('a'),leagueId,season:world.season})));world.trophies.unshift({id:uid('cup'),name:world.clubs.find(c=>c.id===top?.id)?.league||'League',winner:top?.name||'—',season:world.season,type:'league'});
    generateSeasonTransfers(world,leagueId);addNews(world,'club',`${top?.name||'Клуб'} завершает сезон чемпионом`,`${world.clubs.find(c=>c.id===top?.id)?.league||'Лига'}: итоговая таблица определила чемпиона сезона ${world.season}.`);
    const teamOfSeason=[];const candidates=world.players.filter(p=>p.leagueId===leagueId&&p.stats.apps>0).sort((a,b)=>(b.stats.avgRating||0)-(a.stats.avgRating||0));
    ['ВРТ','ПЗ','ЦЗ','ЦЗ','ЛЗ','ОПЗ','ЦП','АПЗ','ПВ','ЛВ','НАП'].forEach(pos=>{const p=candidates.find(x=>x.position===pos&&!teamOfSeason.includes(x.name));if(p)teamOfSeason.push(p.name);});
    world.awards.unshift({id:uid('a'),type:'Команда сезона',winner:teamOfSeason.join(' · ')||'Пока нет данных',detail:'Символическая сборная по средней оценке',leagueId,season:world.season});
    return {table,winners,teamOfSeason};
  }
  function ageSeason(world){
    world.retiredPlayers=world.retiredPlayers||[];
    world.players.forEach(p=>{
      if(p.isRetired)return;
      p.pastSeasons=p.pastSeasons||[];p.pastSeasons.push({season:world.season,...p.stats});p.age=Math.min(42,p.age+1);p.fatigue=0;p.injury=null;p.form=clamp(p.form+rand(-8,8),40,98);p.contractYears=Math.max(0,(p.contractYears||0)-1);
      if(p.age<27&&p.rating<p.potential&&Math.random()<.55)p.rating=clamp(p.rating+rand(0,2),1,100);
      if(p.age>31&&Math.random()<.45)p.rating=clamp(p.rating-rand(0,2),1,100);
      const retireChance=p.age>=42?1:p.age>=40?.62:p.age>=38?.28+(p.rating<65?.22:0):p.age>=36&&p.rating<57?.14:0;
      if(Math.random()<retireChance){
        const formerClub=world.clubs.find(x=>x.id===p.clubId);
        p.isRetired=true;p.retiredAt=world.season;p.formerClub=formerClub?.name||p.clubName;p.clubId=null;p.clubName='Завершил карьеру';p.leagueId=null;p.leagueName='';p.contractYears=0;p.retirementReason=p.age>=40?'Возраст и решение завершить карьеру':'Завершение профессиональной карьеры';
        const careerTotals=p.pastSeasons.reduce((a,x)=>({apps:a.apps+(x.apps||0),goals:a.goals+(x.goals||0),assists:a.assists+(x.assists||0)}),{apps:0,goals:0,assists:0});careerTotals.apps+=p.stats.apps;careerTotals.goals+=p.stats.goals;careerTotals.assists+=p.stats.assists;
        world.retiredPlayers.unshift({playerId:p.id,name:p.name,age:p.age,rating:p.rating,formerClub:p.formerClub,season:world.season,apps:p.stats.apps,goals:p.stats.goals,assists:p.stats.assists,careerApps:careerTotals.apps,careerGoals:careerTotals.goals,careerAssists:careerTotals.assists});
        addNews(world,'player',`${p.name} объявил о завершении карьеры`,`${p.name} завершает выступления в возрасте ${p.age} лет. Последний клуб: ${p.formerClub}.` ,{playerId:p.id});
      }
      p.baseRating=p.rating;const c=world.clubs.find(x=>x.id===p.clubId);p.value=p.isRetired?0:estimateValue(p.rating,p.age,{potential:p.potential,position:p.position,club:c,apps:p.stats.apps,goals:p.stats.goals,assists:p.stats.assists});p.wage=p.isRetired?0:estimateWeeklyWage(p.rating,p.age,c);p.marketValueSource=p.isRetired?'Завершил карьеру':'Игровая оценка после обновления сезона';p.marketValueDate=world.season;p.stats=freshStats();
    });
    world.clubs.forEach(c=>{c.form=rand(58,87);c.morale=rand(60,88);});
    const y=Number(world.season.slice(0,4))+1;world.season=`${y}/${String(y+1).slice(-2)}`;world.seasonNumber++;
  }
  function migrateWorld(world){
    if(!world||!Array.isArray(world.clubs)||!Array.isArray(world.players))return buildInitialWorld();
    const known=new Set(world.clubs.map(c=>c.id));
    D.clubs.filter(c=>!known.has(c.id)).forEach(c=>{
      const club={...c,budget:estimateClubBudget(c),financeFactor:leagueFinanceFactor(c),form:c.form||rand(58,86),morale:c.morale||rand(60,88),fatigue:0,injuries:0,played:0,wins:0,draws:0,losses:0,gf:0,ga:0,points:0};
      world.clubs.push(club);
      const positions=['ВРТ','ЦЗ','ЦЗ','ЛЗ','ПЗ','ОПЗ','ЦП','ЦП','АПЗ','ЛВ','ПВ','ФРВ','НАП','ЦЗ'];
      const count=rand(6,9);
      for(let i=0;i<count;i++){
        const pos=positions[i%positions.length],age=rand(17,28),rating=clamp(club.power-rand(8,21),44,82);
        const p=createPlayer({name:`${pick(D.youthFirst)} ${pick(D.youthLast)}`,position:pos,nationality:pick(D.nationalities),age,rating,potential:clamp(rating+rand(4,20),rating,95),clubId:club.id,clubName:club.name,leagueId:club.leagueId,leagueName:club.league,source:'generated-global-roster',isYouth:age<21,style:pick(D.styles[pos])});
        p.value=estimateValue(p.rating,p.age,{potential:p.potential,position:p.position,club});p.wage=estimateWeeklyWage(p.rating,p.age,club);world.players.push(p);
      }
    });
    world.clubs.forEach(c=>{if(!Number.isFinite(c.budget))c.budget=estimateClubBudget(c);c.financeFactor=leagueFinanceFactor(c);});
    world.players.forEach(p=>{if(!Array.isArray(p.rotationHistory))p.rotationHistory=[];});
    if(Number(world.dataVersion||0)<5)ensureWorldSquads(world);
    world.clubs.forEach(c=>updateSquadRoles(world,c.id));
    world.players.forEach(p=>{
      const c=world.clubs.find(x=>x.id===p.clubId);
      if(!p.historicalMarketValue&&!String(p.marketValueSource||'').toLowerCase().includes('transfermarkt')){
        p.value=estimateValue(p.rating,p.age,{potential:p.potential,position:p.position,club:c,apps:p.stats?.apps,goals:p.stats?.goals,assists:p.stats?.assists});
      }
      if(!p.isRetired)p.wage=estimateWeeklyWage(p.rating,p.age,c);
    });
    world.rounds=world.rounds||{};world.results=world.results||[];world.transfers=world.transfers||[];world.news=world.news||[];world.awards=world.awards||[];world.trophies=world.trophies||[];world.retiredPlayers=world.retiredPlayers||[];world.countryCoefficients=world.countryCoefficients||{};world.clubCoefficients=world.clubCoefficients||{};world.continentalHistory=world.continentalHistory||[];world.nationalTournamentHistory=world.nationalTournamentHistory||[];
    world.dataVersion=5;world.globalWorldSeasonComplete=worldSeasonComplete(world);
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
  function initCountryCoefficients(world){
    world.countryCoefficients=world.countryCoefficients||{};
    const map=new Map();world.clubs.forEach(c=>{if(!map.has(c.country))map.set(c.country,[]);map.get(c.country).push(c);});
    map.forEach((clubs,country)=>{if(!world.countryCoefficients[country]){const avg=clubs.reduce((s,c)=>s+c.power,0)/clubs.length;world.countryCoefficients[country]={current:Number((8+avg*.18).toFixed(3)),history:[],region:clubs[0]?.region||'Europe'};}});
    world.clubCoefficients=world.clubCoefficients||{};world.clubs.forEach(c=>{if(!Number.isFinite(world.clubCoefficients[c.id]))world.clubCoefficients[c.id]=Number((c.power/8).toFixed(3));});
  }
  function coefficientTable(world){initCountryCoefficients(world);return Object.entries(world.countryCoefficients).map(([country,v])=>({country,region:v.region||'—',coefficient:Number(v.current)||0,history:v.history||[]})).sort((a,b)=>b.coefficient-a.coefficient);}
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
          const result={id:uid('continental'),season:world.season,leagueId:`continental_${region}_${offset}`,leagueName:tournamentName,tournamentName,stage,home:a.name,away:b.name,homeGoals:ga,awayGoals:gb,bestPlayer:best?.name||'—'};world.results.unshift(result);matches.push(result);next.push(winner);
          const ca=a.club.country,cb=b.club.country;cc[ca].current+=(ga>gb?2:ga===gb?1:0);cc[cb].current+=(gb>ga?2:ga===gb?1:0);
          world.clubCoefficients[a.club.id]=(world.clubCoefficients[a.club.id]||0)+(ga>gb?2:ga===gb?1:0);world.clubCoefficients[b.club.id]=(world.clubCoefficients[b.club.id]||0)+(gb>ga?2:ga===gb?1:0);
        }rounds.push({stage,matches});current=next;
      }
      const winner=current[0],winnerObj=winner.club,allPlayers=participantsList.flatMap(c=>world.players.filter(p=>p.clubId===c.id&&!p.isRetired));
      const bestPlayer=allPlayers.sort((a,b)=>(b.stats.avgRating||b.rating)-(a.stats.avgRating||a.rating))[0];
      cc[winnerObj.country].current+=2.5;world.clubCoefficients[winnerObj.id]=(world.clubCoefficients[winnerObj.id]||0)+2.5;
      world.trophies.unshift({id:uid('continental_trophy'),name:tournamentName,winner:winnerObj.name,season:world.season,type:'continental'});
      world.awards.unshift({id:uid('continental_award'),type:'Континентальный чемпион',winner:winnerObj.name,detail:tournamentName,season:world.season});
      if(bestPlayer)world.awards.unshift({id:uid('continental_award'),type:'Лучший игрок турнира',winner:bestPlayer.name,detail:`${tournamentName} · ${bestPlayer.rating} OVR`,season:world.season});
      outcomes.push({name:tournamentName,winner:winnerObj.name,region,participants:participantsList.map(c=>c.name),rounds,clubId:winnerObj.id});
      addNews(world,'club',`${winnerObj.name} выиграл ${tournamentName}`,`${winnerObj.name} стал победителем международного клубного турнира сезона ${world.season}.`);
    });
    // Intercontinental club world cup: champions from the regional competitions.
    const continentalChampions=outcomes.map(x=>world.clubs.find(c=>c.id===x.clubId)).filter(Boolean);
    if(continentalChampions.length>=4){let current=continentalChampions.map(c=>({club:c,name:c.name,power:c.power}));while(current.length>1){const next=[];for(let i=0;i<current.length;i+=2){const a=current[i],b=current[i+1];if(!b){next.push(a);continue;}let ga=poissonLike(clamp(1.2+(a.power-b.power)/24,.2,3)),gb=poissonLike(clamp(1.1+(b.power-a.power)/24,.2,3));let winner=ga===gb?(Math.random()<.5?a:b):(ga>gb?a:b);if(ga===gb){if(winner===a)ga++;else gb++;}world.results.unshift({id:uid('clubworld'),season:world.season,leagueId:'club_world_cup',leagueName:'FIFA Club World Cup',tournamentName:'FIFA Club World Cup',stage:current.length===2?'Final':'Knockout',home:a.name,away:b.name,homeGoals:ga,awayGoals:gb,bestPlayer:'—'});next.push(winner);}current=next;}
      const winner=current[0].club;world.trophies.unshift({id:uid('clubworld_trophy'),name:'FIFA Club World Cup',winner:winner.name,season:world.season,type:'club-world'});world.awards.unshift({id:uid('clubworld_award'),type:'Победитель турнира',winner:winner.name,detail:'FIFA Club World Cup · Межконтинентальный финал',season:world.season});world.clubCoefficients[winner.id]=(world.clubCoefficients[winner.id]||0)+3;outcomes.push({name:'FIFA Club World Cup',winner:winner.name,region:'Мир',participants:continentalChampions.map(c=>c.name),clubId:winner.id});addNews(world,'club',`${winner.name} выиграл клубный чемпионат мира`,`${winner.name} стал межконтинентальным чемпионом сезона ${world.season}.`);
    }
    Object.entries(world.countryCoefficients).forEach(([country,c])=>{c.history=c.history||[];c.history.unshift({season:world.season,coefficient:Number(c.current.toFixed(3))});c.history=c.history.slice(0,5);c.current=Number((c.history.reduce((s,x)=>s+x.coefficient,0)/c.history.length).toFixed(3));});
    world.continentalHistory.unshift({season:world.season,outcomes:outcomes.map(x=>({name:x.name,winner:x.winner,region:x.region}))});world.continentalHistory=world.continentalHistory.slice(0,20);
    world.results=world.results.slice(0,2000);
    return outcomes;
  }
  function simulateNationalTournament(world,name,region,maxTeams=16){
    const grouped=new Map();world.players.forEach(p=>{if(p.isRetired||!p.nationality||p.nationality==='Не указано')return;if(!grouped.has(p.nationality))grouped.set(p.nationality,[]);grouped.get(p.nationality).push(p);});
    const regionMap={
      'Европа':new Set(['Англия','Испания','Франция','Германия','Италия','Португалия','Нидерланды','Бельгия','Россия','Украина','Сербия','Хорватия','Швеция','Уэльс','Шотландия','Ирландия','Дания','Норвегия','Турция','Греция','Швейцария','Австрия','Польша','Чехия','Словакия','Словения','Босния и Герцеговина','Болгария','Румыния','Исландия']),
      'Африка':new Set(['Сенегал','Нигерия','Марокко','Кот-д Ивуар','Египет','Камерун','Гана','Алжир','Тунис','Мали','ДР Конго','ЮАР','Буркина-Фасо','Кения','Замбия','Габон']),
      'Южная Америка':new Set(['Аргентина','Бразилия','Уругвай','Колумбия','Чили','Перу','Эквадор','Парагвай']),
      'Азия':new Set(['Япония','Южная Корея','Иран','Австралия','Саудовская Аравия','Китай','Катар','Ирак','ОАЭ','Таиланд','Вьетнам']),
      'Северная Америка':new Set(['США','Мексика','Канада','Коста-Рика','Панама','Гондурас','Ямайка','Гаити','Тринидад и Тобаго']),
      'Океания':new Set(['Новая Зеландия'])
    };
    const teams=[...grouped.entries()].filter(([nation,members])=>!regionMap[region]||regionMap[region].has(nation)).map(([nation,members])=>{
      const squad=members.slice().sort((a,b)=>b.rating-a.rating).slice(0,18),power=squad.reduce((sum,p)=>sum+p.rating,0)/Math.max(1,squad.length);
      return {name:nation,power,members:squad};
    }).filter(t=>t.members.length>=7).sort((a,b)=>b.power-a.power).slice(0,maxTeams);
    if(teams.length<4)return null;
    let current=teams,rounds=[];
    while(current.length>1){const next=[],matches=[],stage=current.length>16?'Round of 32':current.length>8?'Round of 16':current.length>4?'Quarter-final':current.length>2?'Semi-final':'Final';
      for(let i=0;i<current.length;i+=2){const a=current[i],b=current[i+1];if(!b){next.push(a);continue;}
        const sa=a.power+rand(-7,7),sb=b.power+rand(-7,7);let ga=poissonLike(clamp(1.25+(sa-sb)/22,.15,3.2)),gb=poissonLike(clamp(1.1+(sb-sa)/22,.15,3.2));let winner=ga===gb?(Math.random()<sa/(sa+sb)?a:b):(ga>gb?a:b);if(ga===gb){if(winner===a)ga++;else gb++;}
        const topPlayers=a.members.concat(b.members).sort((x,y)=>(y.rating+(y.stats.avgRating||0))-(x.rating+(x.stats.avgRating||0)));const best=topPlayers[0];
        const result={id:uid('national_match'),season:world.season,leagueId:`national_${name}`,leagueName:name,tournamentName:name,stage,home:a.name,away:b.name,homeGoals:ga,awayGoals:gb,bestPlayer:best?.name||'—',nationalTeams:true};world.results.unshift(result);matches.push(result);next.push(winner);
      }
      rounds.push({stage,matches});current=next;
    }
    const winner=current[0],all=teams.flatMap(t=>t.members),bestPlayer=all.sort((a,b)=>(b.stats.avgRating||b.rating)-(a.stats.avgRating||a.rating))[0];
    world.trophies.unshift({id:uid('national_trophy'),name,winner:winner.name,season:world.season,type:'national'});
    world.awards.unshift({id:uid('national_award'),type:'Победитель турнира',winner:winner.name,detail:name,season:world.season});
    if(bestPlayer)world.awards.unshift({id:uid('national_award'),type:'Лучший игрок турнира',winner:bestPlayer.name,detail:`${name} · ${bestPlayer.rating} OVR`,season:world.season});
    addNews(world,'national',`${winner.name} выиграла ${name}`,`Сборная ${winner.name} стала победителем международного турнира. В финальной части участвовали ${teams.length} сборных.`);
    return {name,winner:winner.name,region,teams:teams.map(t=>t.name),rounds};
  }
  function runNationalTournaments(world){
    const endYear=Number(String(world.season).slice(0,4))+1;if(!Number.isFinite(endYear))return [];
    world.nationalTournamentHistory=world.nationalTournamentHistory||[];
    const already=world.nationalTournamentsGeneratedForSeason===world.season;if(already)return [];
    const schedule=[];
    if(endYear>=2022&&(endYear-2022)%4===0)schedule.push({name:`FIFA World Cup ${endYear}`,region:null,size:32});
    if(endYear>=2019&&(endYear-2019)%2===0)schedule.push({name:`UEFA Nations League ${endYear}`,region:'Европа',size:16});
    if(endYear>=2020&&endYear%4===0)schedule.push({name:`UEFA Euro ${endYear}`,region:'Европа',size:24});
    if(endYear>=2019&&(endYear-2019)%2===0)schedule.push({name:`Africa Cup of Nations ${endYear}`,region:'Африка',size:16});
    if([2019,2021,2024,2028,2032].includes(endYear))schedule.push({name:`Copa América ${endYear}`,region:'Южная Америка',size:16});
    if([2019,2023,2027,2031].includes(endYear))schedule.push({name:`AFC Asian Cup ${endYear}`,region:'Азия',size:16});
    if(endYear>=2019&&(endYear-2019)%2===0)schedule.push({name:`CONCACAF Gold Cup ${endYear}`,region:'Северная Америка',size:16});
    if([2020,2024,2028,2032].includes(endYear))schedule.push({name:`OFC Nations Cup ${endYear}`,region:'Океания',size:8});
    const outcomes=schedule.map(x=>simulateNationalTournament(world,x.name,x.region,x.size)).filter(Boolean);
    world.nationalTournamentsGeneratedForSeason=world.season;
    world.nationalTournamentHistory.unshift({season:world.season,endYear,outcomes:outcomes.map(x=>({name:x.name,winner:x.winner,region:x.region}))});
    world.nationalTournamentHistory=world.nationalTournamentHistory.slice(0,20);
    return outcomes;
  }
  function rejectTransfer(world,transferId){const t=world.transfers.find(x=>x.id===transferId);if(!t||t.status!=='offer')return false;t.status='closed';t.closeReason='Отклонено пользователем';world.transfers.filter(x=>x.playerId===t.playerId&&x.id!==t.id&&x.status==='offer').forEach(x=>{x.status='closed';});return true;}
  function valueLabel(v){if(v>=1000)return `€${(v/1000).toFixed(2)} млрд`;if(v>=1)return `€${v.toFixed(1)} млн`;return `€${Math.round(v*1000)} тыс.`}
  return {rand,pick,clamp,uid,initials,estimateValue,estimateWeeklyWage,estimateClubBudget,calculateTransferFee,leagueFinanceFactor,migrateWorld,worldSeasonComplete,simulateWorldToEnd,freshStats,createPlayer,buildInitialWorld,ensureSquad,ensureWorldSquads,updateSquadRoles,makeFixtures,simulateMatch,simulateRound,simulateToEnd,ensureLeague,resetLeagueSeason,standings,playerLeaders,addNews,generateSeasonTransfers,acceptTransfer,rejectTransfer,generateOffersForPlayer,finishSeason,ageSeason,applyPromotions,runContinentalCompetitions,runNationalTournaments,coefficientTable,initCountryCoefficients,PROMOTION_PAIRS,valueLabel};
})();
