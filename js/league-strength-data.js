/* Historical league strength data for the 2018/19 game world.
   IFFHS: calendar-year world ranking 2017 (published 14 Feb 2018); only top divisions receive it.
   UEFA: five-season association coefficient after 2016/17, used for the 2018/19 access list. */
window.FO_LEAGUE_RANKINGS = (() => {
  const iffhsRows = [
    ['Испания',1,1195,'UEFA'],['Англия',2,1177,'UEFA'],['Бразилия',3,1134,'CONMEBOL'],['Италия',4,950.5,'UEFA'],['Франция',5,938,'UEFA'],
    ['Колумбия',6,918,'CONMEBOL'],['Аргентина',7,902,'CONMEBOL'],['Германия',8,815,'UEFA'],['Парагвай',9,721.5,'CONMEBOL'],['Россия',10,689.5,'UEFA'],
    ['Греция',11,687,'UEFA'],['Израиль',12,670.5,'UEFA'],['Кипр',13,652.5,'UEFA'],['Турция',14,650,'UEFA'],['Дания',15,645,'UEFA'],
    ['Португалия',16,642.5,'UEFA'],['Эквадор',17,640,'CONMEBOL'],['Австрия',18,625,'UEFA'],['Хорватия',19,623,'UEFA'],['Мексика',20,573,'CONCACAF'],
    ['Швейцария',21,569,'UEFA'],['Нидерланды',22,568,'UEFA'],['Украина',23,565.5,'UEFA'],['Тунис',24,553,'CAF'],['Шотландия',25,551.5,'UEFA'],
    ['Бельгия',26,543,'UEFA'],['Чехия',27,533.5,'UEFA'],['Южная Корея',28,528.5,'AFC'],['Саудовская Аравия',29,526,'AFC'],['Румыния',30,514.5,'UEFA'],
    ['Япония',31,471.5,'AFC'],['Египет',32,447.5,'CAF'],['Боливия',33,439,'CONMEBOL'],['Болгария',34,429.5,'UEFA'],['Польша',35,421,'UEFA'],
    ['Судан',36,413.5,'CAF'],['Швеция',37,406,'UEFA'],['Китай',38,403,'AFC'],['Сербия',38,403,'UEFA'],['Македония',40,402,'UEFA'],
    ['Словения',41,396,'UEFA'],['ЮАР',42,391.5,'CAF'],['Казахстан',43,390,'UEFA'],['Марокко',44,389.5,'CAF'],['Албания',45,389,'UEFA'],
    ['Иран',46,388,'AFC'],['Беларусь',47,375,'UEFA'],['Норвегия',48,367,'UEFA'],['Уругвай',49,366,'CONMEBOL'],['Азербайджан',50,358,'UEFA'],
    ['Северная Ирландия',50,358,'UEFA'],['Литва',52,354.5,'UEFA'],['США',52,354.5,'CONCACAF'],['Коста-Рика',54,340.5,'CONCACAF'],['Алжир',55,339,'CAF'],
    ['Венгрия',56,331,'UEFA'],['Словакия',57,328,'UEFA'],['Таиланд',58,326.5,'AFC'],['ОАЭ',59,325,'AFC'],['Перу',59,325,'CONMEBOL'],
    ['Эстония',61,319.5,'UEFA'],['ДР Конго',62,319,'CAF'],['Нигерия',63,318.5,'CAF'],['Ирландия',64,313,'UEFA'],['Чили',65,310,'CONMEBOL'],
    ['Венесуэла',66,304.5,'CONMEBOL'],['Молдова',67,301,'UEFA'],['Грузия',68,296.5,'UEFA'],['Финляндия',69,289.5,'UEFA'],['Узбекистан',70,287,'AFC'],
    ['Катар',71,286,'AFC'],['Ангола',72,285,'CAF'],['Камерун',73,276.5,'CAF'],['Австралия',74,274.5,'AFC'],['Гватемала',75,268,'CONCACAF'],
    ['Гондурас',76,263,'CONCACAF'],['Никарагуа',77,256,'CONCACAF'],['Замбия',78,240,'CAF'],['Исландия',79,237.5,'UEFA'],['Латвия',80,229.5,'UEFA'],
    ['Мали',81,220.5,'CAF'],['Ирак',82,216.25,'AFC'],['Сирия',83,205.75,'AFC'],['Сальвадор',84,189,'CONCACAF'],['Босния и Герцеговина',85,186,'UEFA'],
    ['Филиппины',85,186,'AFC'],['Мальта',87,182.25,'UEFA'],['Черногория',88,175,'UEFA'],['Конго',89,173.25,'CAF']
  ];
  const outsideTop90Rows = [ ['Новая Зеландия',118,'OFC'] ];
  const leagueIds = {
    'Англия':'epl','Испания':'laliga','Бразилия':'brazil','Италия':'seriea','Франция':'ligue1','Колумбия':'colombia','Аргентина':'argentina','Германия':'bundesliga',
    'Парагвай':'paraguay','Россия':'rpl','Греция':'greece','Израиль':'israel','Кипр':'cyprus','Турция':'turkey','Дания':'denmark','Португалия':'primeira',
    'Эквадор':'ecuador','Австрия':'austria','Хорватия':'croatia','Мексика':'ligamx','Швейцария':'swiss','Нидерланды':'eredivisie','Украина':'ukraine',
    'Тунис':'tunisia','Шотландия':'scottish','Бельгия':'belgian','Чехия':'czech','Южная Корея':'korea','Саудовская Аравия':'saudi','Румыния':'romania',
    'Япония':'japan','Египет':'egypt','Боливия':'bolivia','Болгария':'bulgaria','Польша':'poland','Швеция':'sweden','Китай':'china','Сербия':'serbia',
    'Македония':'northmacedonia','Словения':'slovenia','ЮАР':'southafrica','Казахстан':'kazakhstan','Марокко':'morocco','Албания':'albania','Иран':'iran',
    'Беларусь':'belarus','Норвегия':'norway','Уругвай':'uruguay','Азербайджан':'azerbaijan','Северная Ирландия':'northernireland','Литва':'lithuania',
    'США':'mls','Коста-Рика':'costarica','Алжир':'algeria','Венгрия':'hungary','Словакия':'slovakia','Таиланд':'thailand','ОАЭ':'uae','Перу':'peru',
    'Эстония':'estonia','Нигерия':'nigeria','Ирландия':'ireland','Чили':'chile','Венесуэла':'venezuela','Молдова':'moldova','Грузия':'georgia',
    'Финляндия':'finland','Катар':'qatar','Австралия':'aleague','Гватемала':'guatemala','Гондурас':'honduras','Исландия':'iceland','Латвия':'latvia',
    'Босния и Герцеговина':'bosnia','Мальта':'malta','Новая Зеландия':'newzealand'
  };
  const knownLeagueIds = new Set((window.FO_DATA?.leagues || []).map(league => league.id));
  const iffhsByLeagueId = {};
  const iffhsByCountry = {};
  for (const [country,rank,points,confederation] of iffhsRows) {
    const record = {country,rank,points,confederation,period:'01.01.2017–31.12.2017'};
    iffhsByCountry[country] = record;
    if (leagueIds[country] && knownLeagueIds.has(leagueIds[country])) iffhsByLeagueId[leagueIds[country]] = {...record,leagueId:leagueIds[country]};
  }
  for (const [country,rank,confederation] of outsideTop90Rows) {
    const record = {country,rank,points:null,confederation,period:'01.01.2017–31.12.2017',note:'Указано в тексте IFFHS за пределами опубликованной таблицы Top 90'};
    iffhsByCountry[country] = record;
    if (leagueIds[country] && knownLeagueIds.has(leagueIds[country])) iffhsByLeagueId[leagueIds[country]] = {...record,leagueId:leagueIds[country]};
  }
  const uefaRows = [
    ['Испания',1,104.998],['Германия',2,79.498],['Англия',3,75.962],['Италия',4,73.332],['Франция',5,56.665],
    ['Россия',6,50.532],['Португалия',7,49.332],['Украина',8,42.633],['Бельгия',9,42.400],['Турция',10,39.200],
    ['Чехия',11,33.175],['Швейцария',12,32.075],['Нидерланды',13,31.063],['Греция',14,27.900],['Австрия',15,25.350],
    ['Хорватия',16,25.250],['Румыния',17,24.350],['Дания',18,24.000],['Беларусь',19,19.875],['Польша',20,19.750],
    ['Швеция',21,19.725],['Израиль',22,19.375],['Шотландия',23,18.925],['Кипр',24,18.550],['Норвегия',25,18.325],
    ['Азербайджан',26,17.750],['Болгария',27,15.875],['Сербия',28,15.375],['Казахстан',29,15.250],['Словения',30,13.125],
    ['Словакия',31,11.750],['Лихтенштейн',32,11.000],['Венгрия',33,9.500],['Молдова',34,9.500],['Исландия',35,8.375],
    ['Финляндия',36,7.650],['Албания',37,6.625],['Ирландия',38,6.575],['Босния и Герцеговина',39,6.500],['Грузия',40,6.375],
    ['Латвия',41,6.125],['Македония',42,5.625],['Эстония',43,5.250],['Черногория',44,5.250],['Армения',45,5.125],
    ['Люксембург',46,4.875],['Северная Ирландия',47,4.500],['Литва',48,4.125],['Мальта',49,4.000],['Уэльс',50,3.875],
    ['Фарерские острова',51,3.500],['Гибралтар',52,2.500],['Андорра',53,1.165],['Сан-Марино',54,0.333],['Косово',55,0.000]
  ];
  const uefaByCountry = Object.fromEntries(uefaRows.map(([country,rank,coefficient])=>[country,{country,rank,coefficient,period:'2012/13–2016/17'}]));
  return {
    season:'2018/19',
    iffhs:{label:'IFFHS World Ranking 2017',period:'01.01.2017–31.12.2017',source:'https://portal.iffhs.com/index.php/posts/475',byLeagueId:iffhsByLeagueId,byCountry:iffhsByCountry},
    uefa:{label:'UEFA Association Coefficients after 2016/17 (access list 2018/19)',period:'2012/13–2016/17',source:'https://coeffarchive.com/season/2016-2017/',officialOverview:'https://www.uefa.com/MultimediaFiles/Download/competitions/General/02/49/98/51/2499851_DOWNLOAD.pdf',byCountry:uefaByCountry}
  };
})();
