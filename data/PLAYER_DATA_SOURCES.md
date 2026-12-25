# Player database sources — 2018/19

The historical player pool uses squad/roster references for the 2018/19 period. The game stores age as an approximate 2018 calendar-year age. OVR values are gameplay estimates for simulation balance, not official Transfermarkt or EA ratings.

- Shakhtar Donetsk — official club annual report, 2018/19: https://shakhtar.com/uk-ua/club/annual-report/~/media/12e931dafb814b1e9faed1079b40105b.ashx
- Dynamo Kyiv — 2018/19 squad: https://en.wikipedia.org/wiki/2018%E2%80%9319_FC_Dynamo_Kyiv_season
- River Plate — Argentine Superliga 2018/19 squad: https://www.footballsquads.co.uk/arg/2018-2019/superl/river.htm
- Boca Juniors — Argentine Superliga 2018/19 squad: https://www.footballsquads.co.uk/arg/2018-2019/superl/boca.htm
- Palmeiras — official 2019 squad-number list: https://www.palmeiras.com.br/noticias/confira-a-numeracao-dos-jogadores-alviverdes-para-a-temporada-2019/
- KRC Genk — 2018/19 first-team squad: https://en.wikipedia.org/wiki/2018%E2%80%9319_KRC_Genk_season
- RSC Anderlecht — DFB Datencenter 2018/19 squad: https://datencenter.dfb.de/competitions/jupiler-pro-league-meisterrunde/seasons/2018-2019/teams/rsc-anderlecht
- Atlanta United — official MLS 2018 roster: https://www.mlssoccer.com/news/atlanta-united-2018-roster-352057
- LA Galaxy — official MLS 2018 roster: https://www.mlssoccer.com/news/la-galaxy-2018-roster-352074

The player list is normalized and de-duplicated by player name when a new world is created. Existing saves are migrated by adding only missing curated players; an already existing player is not moved or duplicated.


## FIFA 19 historical player profiles (v1.6.48)

- Public CSV mirror: https://gist.github.com/GabrielSGoncalves/259bd0e067f4a18c88a609fef17b9b6d (source attributed to Kaggle FIFA 19 dataset).
- Intended snapshot: FIFA 19 / season 2018/19.
- Fields imported: FIFA ID, displayed player name, age, nationality, club, overall rating, preferred position, height, weight, preferred foot, shirt number, and market value where present.
- The `Potential` field, individual skill ratings, photo URLs and other unused columns are deliberately ignored.
- The CSV is not embedded in the ZIP; first-use download requires internet. Imported profiles are stored in the game save and remain available offline. A manual CSV download/import is also available.
- The source's full roster is described as 18,207 player records. The game imports only enough unique FIFA IDs to reach 10,000 counted real profiles in the current world.
