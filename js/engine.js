window.FO_ENGINE = (() => {
  const D = window.FO_DATA;
  const rand = (min,max) => Math.floor(Math.random()*(max-min+1))+min;
  const pick = arr => arr[Math.floor(Math.random()*arr.length)];
  const clamp = (v,min,max) => Math.max(min,Math.min(max,v));
  const uid = prefix => `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2,8)}`;
  const initials = name => name.split(/\s+/).slice(0,2).map(s=>s[0]||'').join('').toUpperCase();
  const estimateValue = (rating,age) => {
    let v = Math.max(.04,((rating-45)**2)*0.006 + (rating-50)*0.08);
    if(age<22)v*=1.35; if(age>30)v*=Math.max(.48,1-(age-30)*.075); if(age>36)v*=.65;
    return Math.max(.03,Math.round(v*10)/10);
  };
  function freshStats(){return {apps:0,goals:0,assists:0,cleanSheets:0,yellow:0,red:0,avgRating:0,totalRating:0,minutes:0,injuries:0};}
  function createPlayer(data={}){
    const rating=clamp(Number(data.rating)||rand(55,78),1,100), age=clamp(Number(data.age)||rand(17,29),14,42);
    return {id:data.id||uid('p'),name:data.name||'New Player',transfermarktId:data.transfermarktId||data.player_id||null,shirtNumber:data.shirtNumber||data.shirt_number||null,marketValueDate:data.marketValueDate||null,marketValueSource:data.marketValueSource||null,historicalMarketValue:data.historicalMarketValue||null,historicalStats:data.historicalStats||null,age,height:Number(data.height)||rand(168,193),weight:Number(data.weight)||rand(62,91),foot:data.foot||pick(['Правая','Левая','Амбидекстер']),nationality:data.nationality||'Не указано',position:data.position||'ЦП',secondary:data.secondary||[],style:data.style||pick(D.styles[data.position||'ЦП']),clubId:data.clubId||null,clubName:data.clubName||'Без клуба',leagueId:data.leagueId||null,leagueName:data.leagueName||'',rating,baseRating:rating,potential:clamp(Number(data.potential)||rating+rand(0,18)-(age>24?Math.floor((age-24)*1.6):0),rating,100),value:data.value||estimateValue(rating,age),source:data.source||'custom',isYouth:data.isYouth??(age<21),strengths:data.strengths||[],weaknesses:data.weaknesses||[],stats:{...freshStats(),...(data.stats||{})},form:data.form||rand(55,88),morale:data.morale||rand(60,90),fatigue:data.fatigue||0,injury:data.injury||null,avatar:data.avatar||'',watching:!!data.watching,contractYears:data.contractYears||rand(1,4),wage:data.wage||Math.max(300,Math.round(rating*rating*22)),nationalTeam:data.nationalTeam||null,createdAt:Date.now()};
  }
  function buildInitialWorld(){
    const clubs=D.clubs.map(c=>({...c,form:clamp(c.form+rand(-7,7),40,95),morale:clamp(c.morale+rand(-6,6),42,96)}));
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
    return {season:'2018/19',seasonNumber:1,rounds:{},results:[],transfers:[],news:[],awards:[],trophies:[],clubs,players,careerPlayerId:null,activeMode:null,lastSimulation:null,history:[],createdAt:Date.now()};
  }
  function ensureSquad(world,clubId){
    const club=world.clubs.find(c=>c.id===clubId); if(!club)return;
    let squad=world.players.filter(p=>p.clubId===clubId);
    const positions=['ВРТ','ВРТ','ЦЗ','ЦЗ','ЛЗ','ПЗ','ОПЗ','ЦП','ЦП','АПЗ','ЛВ','ПВ','ФРВ','НАП','ЦП','ЦЗ'];
    while(squad.length<14){
      const pos=positions[squad.length%positions.length], age=rand(17,32), idx=rand(0,99), rating=clamp(club.power-rand(9,27),45,84);
      const name=`${D.youthFirst[(idx+world.players.length)%D.youthFirst.length]} ${D.youthLast[(idx*3+world.players.length)%D.youthLast.length]}`;
      const p=createPlayer({name,position:pos,nationality:pick(D.nationalities),age,rating,potential:clamp(rating+rand(1,19),rating,96),clubId,clubName:club.name,leagueId:club.leagueId,leagueName:club.league,source:'generated-squad',isYouth:age<21,style:pick(D.styles[pos]),strengths:[pick(D.strengths)],weaknesses:[pick(D.weaknesses)]});
      if(!world.players.some(x=>x.clubId===clubId&&x.name===name)){world.players.push(p);squad.push(p);}
    }
  }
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
  function teamPower(world,club,opts){
    const squad=world.players.filter(p=>p.clubId===club.id&&!p.injury).sort((a,b)=>b.rating-a.rating).slice(0,11);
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
    const hp=teamPower(world,home,opts),ap=teamPower(world,away,opts);
    const weather=opts.weather?pick(['Ясно','Облачно','Небольшой дождь','Сильный ветер','Мокрый газон','Прохладно']):'Стандартные условия';
    const weatherPenalty=opts.weather&&['Сильный ветер','Мокрый газон','Небольшой дождь'].includes(weather)?rand(0,2):0;
    const chaos=opts.chaos==='low'?.72:opts.chaos==='high'?1.35:1;
    const homeXG=clamp(1.27+(hp.value-ap.value)/18+.18-weatherPenalty*.08+(Math.random()-.5)*chaos,.18,3.4), awayXG=clamp(1.13+(ap.value-hp.value)/18-weatherPenalty*.1+(Math.random()-.5)*chaos,.15,3.2);
    const hg=poissonLike(homeXG),ag=poissonLike(awayXG);
    const homeSquad=hp.squad.length?hp.squad:world.players.filter(p=>p.clubId===home.id).slice(0,11), awaySquad=ap.squad.length?ap.squad:world.players.filter(p=>p.clubId===away.id).slice(0,11);
    const events=[];
    const doGoals=(teamSquad,oppSquad,count,teamName)=>{
      for(let i=0;i<count;i++){
        const scorer=chooseWeighted(teamSquad,['НАП','ФРВ','ЛВ','ПВ','АПЗ','ЦП']);
        const assister=Math.random()<.78?pick(teamSquad.filter(p=>p.id!==scorer.id)):null;
        const rating=rand(68,91);
        scorer.stats.goals++;
        if(assister){assister.stats.assists++;}
        events.push({minute:rand(3,90),text:`${scorer.name} (${teamName})`,type:'goal'});
      }
    };
    // Player appearances and ratings once per fixture.
    [homeSquad,awaySquad].forEach((squad,side)=>squad.slice(0,11).forEach(p=>{p.stats.apps++;p.stats.minutes+=90;const grade=clamp(rand(58,82)/10+(p.rating-70)*.018+(side===0?.1:0),4.5,9.7);p.stats.totalRating+=grade;p.stats.avgRating=p.stats.totalRating/p.stats.apps;p.lastMatchRating=grade;p.form=clamp(p.form+rand(-3,4),35,99);}));
    // Goals are tracked separately. Undo the extra app counter from goal handler.
    doGoals(homeSquad,awaySquad,hg,home.name);doGoals(awaySquad,homeSquad,ag,away.name);
    if(ag===0)homeSquad.filter(p=>p.position==='ВРТ'||p.position==='ЦЗ').slice(0,2).forEach(p=>p.stats.cleanSheets++);
    if(hg===0)awaySquad.filter(p=>p.position==='ВРТ'||p.position==='ЦЗ').slice(0,2).forEach(p=>p.stats.cleanSheets++);
    const result={id:uid('m'),date:`${world.season} · Тур ${(world.rounds[home.leagueId]?.played||0)+1}`,season:world.season,leagueId:home.leagueId,leagueName:home.league,homeId:home.id,awayId:away.id,home:home.name,away:away.name,homeGoals:hg,awayGoals:ag,weather,events:events.sort((a,b)=>a.minute-b.minute),bestPlayer:null};
    const all=homeSquad.concat(awaySquad);const best=all.slice().sort((a,b)=>(b.lastMatchRating||0)-(a.lastMatchRating||0))[0];
    if(best){result.bestPlayer=best.name;}
    if(hg>ag){home.wins++;home.points+=3;away.losses++;home.form=clamp(home.form+3,40,99);away.form=clamp(away.form-2,35,95);}
    else if(ag>hg){away.wins++;away.points+=3;home.losses++;away.form=clamp(away.form+3,40,99);home.form=clamp(home.form-2,35,95);}
    else{home.draws++;away.draws++;home.points++;away.points++;}
    home.played++;away.played++;home.gf+=hg;home.ga+=ag;away.gf+=ag;away.ga+=hg;
    if(opts.fatigue){home.fatigue=clamp(home.fatigue+rand(5,10),0,100);away.fatigue=clamp(away.fatigue+rand(5,10),0,100);world.players.filter(p=>(p.clubId===home.id||p.clubId===away.id)).forEach(p=>p.fatigue=clamp(p.fatigue+rand(3,8),0,100));}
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
    const round=season.fixtures[season.played];const out=round.map(f=>simulateMatch(world,f,opts)).filter(Boolean);season.played++;if(opts.fatigue)world.players.forEach(p=>{p.fatigue=clamp(p.fatigue-rand(1,3),0,100);if(p.injury&&Math.random()<.18)p.injury=null;});return out;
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
    const offers=[];const pool=world.players.filter(p=>p.clubId&&p.age<40&&(p.stats.apps>0||p.source==='custom'||p.rating>=78||(leagueId&&p.leagueId===leagueId))); 
    const sample=pool.sort(()=>Math.random()-.5);
    sample.forEach(p=>{
      const current=world.clubs.find(c=>c.id===p.clubId);if(!current)return;
      let candidates=world.clubs.filter(c=>c.id!==p.clubId&&c.power>=p.rating-15&&c.power<=p.rating+17).sort(()=>Math.random()-.5).slice(0,3);
      if(!candidates.length)candidates=world.clubs.filter(c=>c.id!==p.clubId).sort((a,b)=>Math.abs(a.power-p.rating)-Math.abs(b.power-p.rating)).slice(0,3);
      candidates.forEach(club=>{
        const fee=Math.max(.05,p.value*(.65+Math.random()*.8));
        offers.push({id:uid('t'),playerId:p.id,playerName:p.name,fromClubId:p.clubId,fromClub:current.name,toClubId:club.id,toClub:club.name,fee:Math.round(fee*10)/10,wage:Math.round(p.wage*(.9+Math.random()*.7)),years:rand(2,5),reason:club.power>current.power+8?'Усиление стартового состава':p.isYouth?'Инвестиция в молодого игрока':'Глубина состава и конкуренция',status:'offer',rating:p.rating,age:p.age});
      });
    });
    world.transfers.unshift(...offers);return offers;
  }
  function acceptTransfer(world,transferId){
    const t=world.transfers.find(x=>x.id===transferId);if(!t||t.status!=='offer')return false;
    const p=world.players.find(x=>x.id===t.playerId),club=world.clubs.find(x=>x.id===t.toClubId);if(!p||!club)return false;
    p.clubId=club.id;p.clubName=club.name;p.leagueId=club.leagueId;p.leagueName=club.league;p.wage=t.wage;p.contractYears=t.years;p.fatigue=0;p.injury=null;t.status='completed';t.completedAt=Date.now();
    world.transfers.filter(x=>x.playerId===p.id&&x.id!==t.id&&x.status==='offer').forEach(x=>{x.status='closed';});
    addNews(world,'transfer',`${p.name} переходит в ${club.name}`,`Стороны согласовали условия сделки. Контракт рассчитан на ${t.years} года, зарплата — €${(t.wage/1000).toFixed(1)} тыс. в неделю.`,{playerId:p.id});return true;
  }
  function generateOffersForPlayer(world,player){
    const current=world.clubs.find(c=>c.id===player.clubId);const candidates=world.clubs.filter(c=>!current||c.id!==current.id).filter(c=>c.power>player.rating-22&&c.power<player.rating+20).sort(()=>Math.random()-.5).slice(0,4);
    return candidates.map(c=>({id:uid('offer'),clubId:c.id,clubName:c.name,league:c.league,fee:Math.round(player.value*(.7+Math.random()*.9)*10)/10,wage:Math.round(player.wage*(.8+Math.random()*.8)),years:rand(1,5),role:c.power>player.rating+5?'Ротация и конкуренция':'Важная роль в составе',reason:c.power>player.rating+10?'Клуб ищет усиление основного состава':player.isYouth?'План развития молодого футболиста':'Усиление глубины состава'}));
  }
  function finishSeason(world,leagueId){
    const table=standings(world,leagueId),top=table[0];const scored=playerLeaders(world,leagueId,'scorers'),assisted=playerLeaders(world,leagueId,'assists'),rated=playerLeaders(world,leagueId,'ratings');
    const winners=[{type:'Чемпион лиги',winner:top?.name||'—',detail:world.clubs.find(c=>c.id===top?.id)?.league||''},{type:'Лучший бомбардир',winner:scored[0]?.name||'—',detail:`${scored[0]?.stats.goals||0} голов`},{type:'Лучший ассистент',winner:assisted[0]?.name||'—',detail:`${assisted[0]?.stats.assists||0} ассистов`},{type:'Игрок сезона',winner:rated[0]?.name||'—',detail:`Средняя оценка ${(rated[0]?.stats.avgRating||0).toFixed(2)}`}];
    world.awards.unshift(...winners.map(x=>({...x,id:uid('a'),leagueId,season:world.season})));world.trophies.unshift({id:uid('cup'),name:world.clubs.find(c=>c.id===top?.id)?.league||'League',winner:top?.name||'—',season:world.season,type:'league'});
    generateSeasonTransfers(world,leagueId);addNews(world,'club',`${top?.name||'Клуб'} завершает сезон чемпионом`,`${world.clubs.find(c=>c.id===top?.id)?.league||'Лига'}: итоговая таблица определила чемпиона сезона ${world.season}.`);
    const teamOfSeason=[];const candidates=world.players.filter(p=>p.leagueId===leagueId&&p.stats.apps>0).sort((a,b)=>(b.stats.avgRating||0)-(a.stats.avgRating||0));
    ['ВРТ','ПЗ','ЦЗ','ЦЗ','ЛЗ','ОПЗ','ЦП','АПЗ','ПВ','ЛВ','НАП'].forEach(pos=>{const p=candidates.find(x=>x.position===pos&&!teamOfSeason.includes(x.name));if(p)teamOfSeason.push(p.name);});
    world.awards.unshift({id:uid('a'),type:'Команда сезона',winner:teamOfSeason.join(' · ')||'Пока нет данных',detail:'Символическая сборная по средней оценке',leagueId,season:world.season});
    return {table,winners,teamOfSeason};
  }
  function ageSeason(world){
    world.players.forEach(p=>{
      p.pastSeasons=p.pastSeasons||[];p.pastSeasons.push({season:world.season,...p.stats});p.age=Math.min(42,p.age+1);p.fatigue=0;p.injury=null;p.form=clamp(p.form+rand(-8,8),40,98);p.contractYears=Math.max(0,(p.contractYears||0)-1);
      if(p.age<27&&p.rating<p.potential&&Math.random()<.55)p.rating=clamp(p.rating+rand(0,2),1,100);
      if(p.age>31&&Math.random()<.45)p.rating=clamp(p.rating-rand(0,2),1,100);
      p.baseRating=p.rating;p.value=estimateValue(p.rating,p.age);p.marketValueSource='Игровая оценка после обновления сезона';p.marketValueDate=world.season;p.stats=freshStats();
    });
    world.clubs.forEach(c=>{c.form=rand(58,87);c.morale=rand(60,88);});
    const y=Number(world.season.slice(0,4))+1;world.season=`${y}/${String(y+1).slice(-2)}`;world.seasonNumber++;
  }
  function valueLabel(v){if(v>=100)return `€${(v/1000).toFixed(1)} млрд`;if(v>=1)return `€${v.toFixed(1)} млн`;return `€${Math.round(v*1000)} тыс.`}
  return {rand,pick,clamp,uid,initials,estimateValue,freshStats,createPlayer,buildInitialWorld,ensureSquad,makeFixtures,simulateMatch,simulateRound,simulateToEnd,ensureLeague,resetLeagueSeason,standings,playerLeaders,addNews,generateSeasonTransfers,acceptTransfer,generateOffersForPlayer,finishSeason,ageSeason,valueLabel};
})();
