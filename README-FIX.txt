v1.6.57: performance and stability audit.
- Optimized full-world render paths and competition archive lookups with cached club/player indexes.
- Global search no longer creates all 211 national-team squads; it uses the static nationality directory and opens/generates only the selected squad.
- National-team directory uses lightweight previews; opening a selected team materializes only that squad.
- Cached nationality alias normalization and skipped portrait lookup for generated players; world preparation reduced from about 2.77 s to about 0.29 s in the local browser harness.
- Removed oversized JSON/localStorage autosave fallback for the ~71 MB world; saves use IndexedDB structured cloning. When IndexedDB is unavailable, UI now clearly asks the user to export a backup. Existing legacy localStorage saves remain readable.
- Added/verified direct navigation between player, club and league profiles.
- League directory now builds a single club-by-league index instead of scanning all clubs once per league.
- Search, league filters, table filters, draw filters, contracts, player/club directories and single-round simulation were exercised in browser tests.
- Important test limitation: the browser test harness denied IndexedDB in its about:blank context; actual persistent IndexedDB save/restore transaction could not be verified here.

v1.6.56: real league rankings and functional directories.
- League directory: token-based multi-word search across league, country and club names; region/country filters; real IFFHS/UEFA rankings and separate in-game strength sort.
- IFFHS World Ranking 2017 is embedded with the complete published Top 90 table (including tied places); New Zealand is separately shown at #118 as stated in the article, with no invented points.
- UEFA association coefficients after 2016/17 are embedded for all 55 associations; this is the five-season ranking used by the 2018/19 access list.
- League strength and UEFA association coefficient remain separate metrics. Lower divisions do not inherit top-flight IFFHS points.
- Tournament archive: search, region/country/status filters; sorts by IFFHS country-league rank, UEFA coefficient, participant strength in the simulation, number of participants or matches.
- Draw archive: multi-word search, season, type, region, country and structure filters; sorting by real IFFHS/UEFA country data where applicable, plus separate in-game participant strength.
- Tournament archive searches across tournament, country, club and player names; cup ranking columns refer to the country league/association, not an invented cup coefficient.
- Source data is bundled offline: https://portal.iffhs.com/index.php/posts/475 ; https://coeffarchive.com/season/2016-2017/ ; official UEFA access list: https://www.uefa.com/MultimediaFiles/Download/competitions/General/02/49/98/51/2499851_DOWNLOAD.pdf
