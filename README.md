## v1.6.59 — Более активный трансферный рынок

- Увеличен охват рынка: в поиске участвуют игроки разных рейтингов и уровней лиг, а не только звёзды, недовольные футболисты и игроки с истекающим контрактом.
- Добавлена еженедельная генерация новых интересов и предложений на протяжении открытого окна; поиск теперь глобальный и не ограничивается лигой, которую сейчас симулирует пользователь.
- Расширены квоты входящих предложений для клубов и количество вариантов для игроков; рынок свободных агентов также стал активнее.
- Переговоры остаются ограниченными бюджетом, силой команды, позицией и местом в составе.
- Добавлена защита составов при завершении сделки: клуб не продаёт игрока, если после этого останется меньше 18 футболистов или нарушится минимальная глубина позиции; клуб-покупатель не превышает целевой размер состава более чем на 2 игрока.
- Проверен стартовый мир: 1 604 клуба и 35 869 игроков. В трёх тестовых летних окнах завершалось 305–363 перехода вместо прежних примерно 15–25; клубы сохраняют минимальный состав, бюджеты не уходят в минус, один игрок не переходит дважды за одно окно.
- Генерация кандидатов оптимизирована через индекс клубов по силе, чтобы не перебирать все 1 604 клуба для каждого футболиста.

## v1.6.58 — Редактирование особенностей и удаление игроков

- В редакторе футболиста добавлены выбор и замена сильных и слабых сторон.
- Показываются лимиты, баланс очков и подсказка, если набор характеристик нарушает правила.
- Сохранены правила: минимум 1 сильная и 2 слабые стороны, максимум 5 каждого типа; сильная сторона стоит 2 очка, слабая возвращает 1.
- В профиль игрока добавлена кнопка удаления с подтверждением.
- Удаление исключает игрока из состава и трансферного рынка, очищает список наблюдения вместе с профилем, убирает активные предложения и ссылки на профиль.
- Уже сыгранные матчи, текст новостей и исторические результаты сохраняются; в них остаются имена и статистика, но удаляются ссылки на профиль.
- Если удалён капитан клуба, капитаном назначается лучший по рейтингу доступный игрок этого клуба.

## v1.6.55 — Исправление международной квалификации и сохранений

- Уточнены переходы УЕФА 2018/19: путь чемпионов даёт 4 клуба в группу ЛЧ и 4 перехода в группу ЛЕ; путь лиг — 4 клуба в плей-офф ЛЧ и 4 перехода в группу ЛЕ, затем 2 клуба в ЛЧ и 2 в ЛЕ.
- В группе ЛЕ теперь ровно 48 участников: 17 прямых, 21 победитель двух квалификационных путей и 10 клубов из квалификации ЛЧ. Это соответствует доступ-листу УЕФА 2018/19.
- Переходы из квалификации фиксируются отдельно от стартовой путёвки; в стартовом реестре нет повторяющихся клубов.
- Миграция данных обновлена до версии 41. Если международные турниры ещё не сыграны, пересобираются только международные квалификации. Национальные кубки, их квалификации, таблицы и уже сыгранные внутренние матчи сохраняются.
- Если в текущем сезоне уже сыграны международные матчи, текущие международные сетки не меняются; новая схема применяется со следующего сезона.

## v1.6.54 — Реальные пути международной квалификации

- Квалификация Европы 2018/19 разделена на путь чемпионов и путь лиг. В финальном плей-офф ЛЧ путь чемпионов даёт 4 места в группу ЛЧ и 4 перехода в группу ЛЕ; путь лиг проходит третий раунд (4 победителя идут в плей-офф ЛЧ, 4 выбывших переходят в группу ЛЕ), затем плей-офф (2 победителя в ЛЧ, 2 выбывших в ЛЕ). Итого квалификация даёт 6 мест в группу ЛЧ и 10 переходов в группу ЛЕ. Ранние предварительные раунды доступа УЕФА сжаты, поэтому их промежуточные переходы не разыгрываются отдельно.
- Группа ЛЕ формируется из 17 прямых участников, 21 победителя собственной квалификации (8 в пути чемпионов и 13 в пути лиг) и 10 переходов из квалификации ЛЧ — всего 48 клубов. Восемь третьих мест групп ЛЧ переходят в 1/16 финала ЛЕ. Лига конференций не появляется до сезона 2021/22.
- Libertadores 2019 моделируется тремя предварительными фазами: 6 клубов → 3 победителя; к ним добавляются 13 клубов во второй фазе (16 участников → 8 победителей); третья фаза — 8 клубов → 4 победителя. К 28 прямым участникам группового этапа присоединяются 4 победителя третьей фазы, всего 32.
- Sudamericana 2019 начинается с 44 клубов в первой фазе: 22 победителя переходят во вторую фазу. К ним добавляются 10 клубов из Libertadores — два лучших выбывших в третьей предварительной фазе и восемь клубов, занявших третьи места в группах. Получается ровно 32 участника второй фазы. Два лучших выбывших оцениваются по суммарной разнице и числу забитых мячей в квалификационном противостоянии.
- CAF Champions League: 32 клуба проходят первый раунд; 16 проигравших добавляются к 16 победителям предварительного раунда Confederation Cup для отдельного стыкового этапа за 16 мест в группах.
- AFC Champions League: 24 прямых участника и по четыре победителя верхнего и нижнего квалификационных путей. Четыре проигравших нижнего пути переходят в AFC Cup; переходы из верхнего пути туда не создаются.
- CONCACAF Champions League и CONCACAF League в модели 2018/19 идут отдельными сетками на выбывание; клубы не получают места в обоих турнирах одновременно. Для Океании остаётся отдельная сетка OFC Champions League.
- Сохраняется единый реестр стартовых путёвок и последующих переходов. Дубли стартовых мест запрещены; перемещение в другой турнир происходит только по результатам соответствующего этапа.
- Версия данных сохранения обновлена до 41. Если международные турниры ещё не начались, миграция пересобирает только международные квалификации и сохраняет национальные турниры, их жеребьёвки и результаты. Если международные матчи уже сыграны, текущие турниры не меняются; новая схема включается со следующего сезона.

Исторические регламенты: UEFA 2018/19, CONMEBOL Libertadores 2019 и Sudamericana 2019, AFC Club Competitions Entry Manual 2017–2020, CAF Club Competitions 2018/19 и CONCACAF 2019.

## v1.6.53 — Международная квалификация клубов

- Международные места распределяются между ассоциациями и клубами по позициям национальных лиг, а не по общему региональному рейтингу.
- Для сезона 2018/19 используется доступ лист УЕФА того периода; Лига чемпионов и Лига Европы имеют отдельные стартовые квоты и квалификационные пути.
- У выбывших клубов предусмотрены переходы в следующие международные этапы там, где это соответствует формату турнира: ЛЧ → ЛЕ, Libertadores → Sudamericana, CAF Champions League → Confederation Cup, нижний путь ACL → AFC Cup.
- УЕФА Conference League не создаётся до сезона 2021/22.
- В 2018/19 клубы КОНКАКАФ распределяются между Champions League и отдельной CONCACAF League; Океания получает отдельную клубную сетку.
- Добавлен реестр международных стартовых мест и переходов. Один клуб получает только одну стартовую международную путёвку; последующий переход фиксируется отдельно.
- В профиле клуба вылет из квалификации теперь показывает, в какой турнир перешёл клуб.
- При обновлении сохранений уже сыгранные международные матчи не пересобираются; новая схема применяется со следующего сезона.

## v1.6.52 — Поиск и переходы между разделами

- Добавлен общий поиск лиг, клубов и игроков.
- Из карточек клуба и игрока можно перейти к связанным сущностям: клубу, лиге, таблице и профилю игрока.
- Добавлен каталог лиг с поиском по названию, стране и клубам.
- В жеребьёвках доступны фильтры по сезону, типу и поисковой строке; просмотр групп, пар и участников разделён.

## v1.6.51 — Клубные турниры и удобная жеребьёвка

- В профиле каждого клуба появился отдельный блок с турнирами текущего сезона: национальная лига, кубки, квалификации и международные турниры.
- Для каждого соревнования показаны статус, этап, сыгранные матчи и неделя следующего этапа, если она известна. Учитываются прямые участники, участники квалификаций и клубы, уже сыгравшие матчи турнира.
- Архив жеребьёвок переработан: список событий стал компактнее, добавлены понятные типы турниров и счётчики пар/групп/команд.
- Просмотр жеребьёвки разделён на вкладки «Группы», «Пары» и «Участники», чтобы не прокручивать длинную страницу.
- Таблицы групп показывают место, сыгранные матчи, баланс побед/ничьих/поражений, разницу мячей и очки. Пары и участники отображаются отдельными карточками.
- Обновлён адаптивный вид для узких экранов; копирование жеребьёвки сохранено.

## v1.6.50 — Discord export and typography polish

- Discord copy blocks are formatted with readable titles, inline ratings and compact statistics.
- Replaced shouty all-caps section headings in common copy actions.
- Small interface labels use calmer sentence-style casing and more readable sizing.
- Player statistic labels and values now share a balanced horizontal row.

# FutSim Obsidian v1.6.55

## v1.6.49 — Исправление окна контрактов

- Исправлена ошибка открытия раздела «Контракты»: список стран для подбора аренды теперь формируется в правильной области видимости.
- Упрощены пояснения и подписи в окне контрактов и аренды.
- Переговоры, аренда, предложения клубов и редактирование условий сохранены.

## v1.6.48 — Импорт 10 000 реальных профилей FIFA 19

- Добавлен загрузчик исторической базы FIFA 19 сезона 2018/19. Цель — 10 000 подтверждённых профилей в мире; уже встроенные реальные записи учитываются и не дублируются по FIFA ID.
- При импорте сохраняются ID FIFA 19, имя, гражданство, возраст на старте сезона, клуб, позиция, общий рейтинг, рост, вес, рабочая нога и игровой номер при наличии.
- Колонка Potential и скрытые рейтинги не импортируются. Потенциал игроков не добавляется.
- Игроки равномернее распределяются по клубам, чтобы база не состояла только из сильнейших команд. FIFA 19-профили помечаются F19 и учитываются отдельно от GEN.
- Полный CSV не включён в ZIP: загрузчик скачивает его по нажатию (нужен интернет только для первого импорта). После импорта профили сохраняются в игровом сохранении и доступны офлайн. Есть ручной fallback через CSV.
- CSV-импорт распознаёт FIFA 19 автоматически; целевой счётчик считает только подтверждённые профили с FIFA ID, а не сгенерированных игроков.

Источник данных: FIFA 19 player dataset (Kaggle copy mirrored as GitHub Gist). Используются только фактические поля профиля; файл не содержит в игровом сохранении potential/attribute columns. См. `data/PLAYER_DATA_SOURCES.md`.

## v1.6.47 — Сборные, молодёжные турниры и футбольные новости

- Полный список 211 ассоциаций FIFA распределён по шести конфедерациям; все сборные доступны независимо от числа игроков в стране.
- Для национальных составов обеспечен сбалансированный пул из 23 игроков: вратари, защитники, полузащитники и атакующие.
- Если в стране или возрастной категории не хватает игроков, создаются игровые футболисты с пометкой `generated-national-team`. Они не выдаются за подтверждённых реальных людей и не учитываются в счётчике реальных профилей.
- Гражданство новых сгенерированных клубных игроков выбирается с приоритетом страны клуба, затем конфедерации, затем остального мира.
- Добавлены FIFA U-17 и U-20 World Cup, UEFA U-19 EURO и U-21 EURO, AFC/CAF/CONCACAF/CONMEBOL молодёжные турниры, OFC U-19 и олимпийский турнир U-23 по календарю симуляции. Молодёжные составы отбираются строго по возрасту.
- Молодёжные соревнования имеют отдельные матчи, жеребьёвки, награды, трофеи, историю и новости.
- Лента новостей получила поиск, фильтры по категории, типу события, периоду и конфедерации, сортировку по дате/популярности/комментариям, теги и действующие кнопки реакции/поделиться.
- Счётчик показывает реальные/импортированные и сгенерированные профили отдельно; устаревшая планка `/501` удалена, отображается цель 10 000 реальных профилей.
- Версия данных сохранения обновлена до 37. При миграции существующих сохранений обеспечивается комплектование недостающих клубных составов. Потенциал игроков не добавляется.

**Примечание по базе:** встроенная исходная база содержит 1 000 вручную отобранных реальных профилей. Сгенерированные составы и национальные игроки учитываются отдельно. 10 000 подтверждённых реальных профилей не заявляются до импорта проверенной базы через CSV/JSON.

## v1.6.46 — Полный список стран в поиске аренды

- В настроенном запросе на поиск аренды добавлен отдельный выбор страны назначения по всем 211 ассоциациям FIFA сезона 2018/19.
- Выбор страны больше не зависит от того, есть ли в базе симулятора лига этой страны. Если подходящих клубов в базе нет, поиск корректно может вернуть ноль предложений.
- Список лиг теперь дополнительно фильтруется по выбранной стране; можно оставить любую лигу внутри выбранной страны.
- Фильтр гражданства в базе игроков также показывает все страны FIFA, а не только страны уже имеющихся в сохранении футболистов.
- Полный рандомный поиск сохранён без ограничений по стране и лиге.
- Страна поиска сохраняется в запросе и отображается в карточке активного запроса.

## v1.6.45 — Список ассоциаций FIFA 2018/19

- Список стран и футбольных ассоциаций включает 211 уникальных участников FIFA сезона 2018/19.
- Исторические названия приведены к периоду сезона, включая Свазиленд и Македонию.

## v1.6.44 — Настраиваемый и случайный поиск аренды

- В запросе к текущему клубу добавлены два режима: детальная настройка поиска и полный рандом.
- В детальном режиме можно выбрать желаемую лигу (или любую), срок, роль, долю зарплаты арендатора, арендную плату и опцию выкупа с суммой.
- В режиме полного рандома клубы и условия аренды подбираются случайно, без предпочтений игрока.
- Поиск не гарантирует результат: если подходящих клубов нет, запрос остаётся активным до следующего сканирования/окна, но предложения могут не появиться.
- Существующий прямой запрос выбранному клубу и переговоры по уже полученным предложениям сохранены.

## v1.6.43 — Настройка доли зарплаты при аренде

- Убран выбор доли зарплаты из автоматического поиска аренды через текущий клуб: подбор использует стандартное распределение 60%.
- В самостоятельном запросе аренды выбранному клубу добавлен вариант 0%: зарплату полностью продолжает оплачивать исходный клуб.
- В переговорах по ручному предложению аренды также доступен вариант 0%; расчёты и отображение сохраняют нулевое значение.

## v1.6.42 — Аренды, клубный аудит и стартовые соглашения

- Добавлен отдельный запрос текущему клубу на поиск аренды. Если окно закрыто, заявка ожидает следующего окна; во время открытого окна клуб может подобрать до трёх вариантов.
- Сохранён отдельный режим самостоятельного предложения аренды выбранному клубу. В нём задаются срок, доля зарплаты, плата, роль и опция выкупа.
- Добавлена отмена запроса на поиск аренды; принятая сделка закрывает конкурирующие предложения и очищает запрос.
- В стартовый сезон 2018/19 добавлены реальные действующие аренды, включая James Rodriguez, Mateo Kovacic, Achraf Hakimi, Paco Alcacer, Andre Gomes, Tammy Abraham, Harry Wilson, Mason Mount, Andre Silva, David Ospina, Raul Jimenez, Ionut Radu, Leander Dendoncker, Kurt Zouma, Victor Camarasa и Sergio Rico.
- Проведена проверка всех клубов: устранены 14 повторных регистраций Chaves, Fortaleza, CSA, Avai, Goias, Cobresal, Union Magdalena, Oita Trinita, Matsumoto Yamaga, Wuhan Zall, Shenzhen FC, Seongnam FC, Al Wehda и Roeselare (дубль KSV Roeselare) в нескольких дивизионах.
- Одинаковые названия в разных странах сохраняются как самостоятельные команды. Исправлено сопоставление исторических игроков по неоднозначным названиям; известный случай Rangers закреплён за шотландским клубом.
- Миграция старых сохранений объединяет старые дубли клубов (включая Roeselare/KSV Roeselare) без сброса игроков, менеджеров и турнирных ссылок. Версия данных сохранения — 36.

## v1.6.28 — Трансферный рынок и финансовая экономика

- У завершивших карьеру игроков убрана рыночная стоимость из таблиц, профиля и трансферного интерфейса; внутренняя стоимость обнуляется. При возобновлении карьеры стоимость рассчитывается заново.
- На экране сборных флаг показывается рядом с названием сборной и возле каждого игрока в её заявке.
- Переработана кривая рыночной стоимости: ведущие футболисты теперь оцениваются существенно дороже, а верхний диапазон не обрезается на одном значении.
- Увеличены бюджеты клубов и сезонные доходы; финансовые лимиты позволяют сильным клубам участвовать в крупных сделках.
- В автоматическом рынке расширен пул игроков, способных сменить клуб; у ведущих футболистов может быть до четырёх конкурирующих предложений.
- Профильный список предложений теперь учитывает покупательную способность, зарплатную нагрузку и финансовый уровень лиги, а не только близость OVR.
- Автоматический поиск свободных агентов теперь включает сильных игроков и рассылает несколько предложений от подходящих клубов; у топ-футболистов могут конкурировать до пяти команд.
- Клубы чаще продлевают контракты с ключевыми футболистами, снижая чрезмерный поток сильных свободных агентов.
- Сохранения v1.6.27 мигрируют на dataVersion 23 с однократным повышением бюджетов без сброса прогресса.


## v1.6.27 — Исправления симуляции, карьеры и турниров

- Исправлено отображение главного игрока награды THE BEST.
- Усилено влияние усталости на выбор состава и ротацию; повышен риск травм, добавлен более выраженный спад рейтинга.
- Максимальный OVR ограничен 94; миграция исправляет прежние значения выше лимита.
- Разделены молодёжная и взрослая статистика; игроки старше 21 года автоматически покидают молодёжный состав.
- Добавлены аренды с возвратом футболиста по завершении сезона.
- Переработаны трансферные сценарии, стартовые контракты и вероятность ухода игроков, долго выступающих за один клуб.
- Добавлены расширенные отчёты матчей, замены, хронология событий и итоги серий пенальти.
- Для кубковых турниров добавлены дополнительное время и серии пенальти; в двухматчевых противостояниях не используется правило выездного гола.
- Для Лиги чемпионов с сезона 2024/25 реализован формат лигового этапа на 36 клубов и стыковые матчи.
- В жеребьёвках добавлен отдельный фильтр международных клубных турниров; в коэффициентах отображаются флаги стран.
- Команда сезона открывается на схеме поля; выбор футболиста ведёт в его профиль.
- Добавлен поиск сборных; фильтры таблиц показывают только подходящие турниры.
- Кнопка «Новая игра» создаёт отдельный мир и предлагает сохранить текущий; продолжение загружает сохранение.
- Сохранения мигрируют на структуру данных v21 без сброса карьеры.

## v1.6.26 — Переработка контрактов

- В заголовке страницы «Футболисты» убран счётчик общей базы и реальных профилей. Сами игроки и данные базы сохранены.
- Экран контрактов полностью обновлён: текущий договор, срок, зарплата в неделю/месяц/год, роль в составе и бонусные условия собраны в отдельные блоки.
- Переговоры позволяют предложить срок от 1 до 5 лет, зарплату, роль, подписной бонус, премии за матч, гол, ассист и сухой матч, а также пункт об отступных.
- Клуб отвечает принятием, встречными условиями или отказом; встречные предложения можно принять отдельно.
- Отступные стали действующим условием: трансферный запрос использует установленную сумму, а клуб без нужного бюджета не получает сделку по цене ниже отступных.
- Подписной бонус списывается при оформлении договора/трансфера; игровые премии учитываются в сезонных финансах клуба.
- По окончании срока контракт автоматически продлевается клубом с учётом выступлений, роли, возраста, морали и финансовой нагрузки либо игрок становится свободным агентом.
- В окне контрактов эмблемы клубов заменены компактными текстовыми монограммами; остальные эмблемы в игре сохранены.
- Исправлена двойная обработка кнопок переговоров и принятия трансферных предложений.
- Сохранения мигрируют на структуру контрактов v19 без сброса карьеры.

## v1.6.25 — Большое обновление симулятора

- THE BEST: снижен порог допуска до 6–7 матчей в зависимости от длины сезона и 360 минут; качество выступлений важнее простого количества матчей.
- THE BEST: места и участники скрыты до объявления; добавлены объяснения итогового балла и позиционные критерии для вратарей, защитников, полузащитников и нападающих.
- THE BEST: учитываются индивидуальная продуктивность, вклад в команду, стабильность, сила лиги, достижения клуба и игровое время; добавлена награда «Лучший клуб сезона».
- Статистика: профиль разделяет карьерные итоги, статистику текущего сезона и показатели взрослой/молодёжной команд; завершённые сезоны сохраняются отдельно.
- Потенциал полностью убран из интерфейса, импорта и расчётов; старые поля автоматически удаляются при миграции сохранения.
- Переработаны развитие и спад OVR, частота трансферных предложений, репутация клубов, ротация и накопление усталости.
- Дополнительные позиции выбираются отдельными переключателями; основная позиция не может быть выбрана повторно.
- Добавлены 54 портрета футболистов и 14 новых эмблем клубов. Один дополнительный файл эмблемы «Атлетико Мадрид» сохранён как альтернативный вариант.
- Эмблемы интегрированы в таблицы, матчи, трансферы, профили, награды и соревнования; сборные используют флаги. Для отсутствующих эмблем остаются текстовые заглушки.
- Глобальный поиск из версии 1.6.24 сохранён.

Примечание: рост и вес реальных игроков не менялись автоматически без сверки с надёжными источниками, чтобы не подставлять вымышленные значения.

## Что изменилось
- Удалён потенциал: развитие OVR зависит от возраста, игрового времени, формы, морали и средней оценки; скрытого предела роста больше нет.
- Спад рейтинга привязан к возрасту и форме. У молодых игроков с регулярной практикой и хорошей статистикой больше возможностей для прогресса; игроки без игрового времени не растут автоматически.
- Трансферный рынок стал избирательнее: учитываются уровень футболиста, сила клуба, возраст, игровое время, позиционная потребность, бюджет и география. Уменьшена вероятность автоматического принятия предложений.
- Первоначальные контракты перестали массово заканчиваться уже в первом сезоне; первые предложения появляются точечно, а не тысячами.
- Оптимизировано создание мира: убраны повторные полные проходы по базе игроков, составы заполняются по индексам. Это сокращает время запуска.
- Скорректирован размер искусственно дополняемых составов и порядок позиций, чтобы даже небольшие составы имели центрального нападающего.
- В стартовой базе нового мира — 905 уникальных профилей реальных футболистов сезона 2018/19. Повторяющиеся имена отфильтровываются при создании мира.
- Сохранения предыдущих версий мигрируют без сброса карьеры. Для обновлённой структуры составов и исходных контрактов лучше создать новый мир.

## Запуск
Распакуйте архив и откройте `index.html`. Игра работает локально.

## Сохранения
Перед обновлением экспортируйте резервный JSON. Старые сохранения сохраняют игроков, трансферы и историю; обновлённые правила развития и трансферов применяются после загрузки. Новые размеры искусственно дополненных составов полностью применяются в новых мирах.


## v1.6.23 — Реальная база игроков
- В исторической базе 2018/19 теперь 1 000 уникальных реальных футболистов.
- Добавлены 86 игроков из составов клубов Украины, Аргентины, Бразилии, Бельгии и MLS.
- Старые сохранения автоматически получают отсутствующих игроков без дублирования уже существующих футболистов.
- OVR новых записей — игровые оценки для баланса, а не официальные рейтинги Transfermarkt.


## v1.6.23 — The Beast: новая церемония и следующий кандидат
- Исправлено отображение главного участника церемонии: теперь экран показывает следующего кандидата, а после открытия всех мест — победителя (#1), а не постоянно #30.
- Добавлена явная подпись следующего места и имени игрока, а после завершения отображается имя победителя.
- Обновлено оформление The Beast: новая тёмная спортивная тема, более чёткая иерархия, адаптивные карточки и улучшенная контрастность.


## v1.6.24 — Глобальный поиск
- Добавлен поиск из верхней панели по клубам, лигам, футболистам, сборным и соревнованиям.
- Результаты открывают карточку объекта или список состава/клубов.
- Поддерживаются частичные совпадения, Enter, Escape и сочетание Ctrl/⌘ + K.
- Адаптировано для мобильных экранов.


## v1.6.29 — Awards, scouting and visual updates

- Reduced goalkeeper dominance in the world goalkeeper award using a moderated, position-specific score based on clean sheets, saves, match ratings and player-of-the-match awards.
- Added player portrait thumbnails to transfer entries.
- Added a player-database filter for watched / unwatched players.
- Added club crests to contract offer cards.
- Expanded nationality flag aliases for country coefficients and national-team screens.
- Reduced generated squad rating inflation and strengthened age/performance-related rating decline. Existing saves receive a one-time generated-player rating normalization (generated players above 88 OVR are brought to 88); real/historical players are not mass-downgraded.


## v1.6.30 — Simulation completion and alphabetic citizenship

- Fixed a fatal `ReferenceError` in `generateBeastAwards`: the goalkeeper award formula referenced a loop-local variable outside its scope. It now reads the goalkeeper production score from the candidate's stored components, allowing the season-finalization stage to complete.
- Sorted citizenship options alphabetically in Russian in both the player filter and the new-player form.
- Preserved the explicit end-of-season finalization flag during save migration. Older saves where fixtures finished but The Best crashed remain recoverable: after loading, the simulation screen offers season finalization instead of incorrectly marking the save as fully complete.
- Bumped the save data version to 25; existing saves are migrated without deleting their leagues, players, or results.
- Verified the full 2018/19 world-season flow, including league and cup completion, national tournaments, coefficient finalization, The Best awards, and club financial settlement; also verified partial-season pause/resume and single-league completion.


## v1.6.31 — Simulation controls and The Best balance

- Removed the in-progress “stop after the current week/round” button from the simulation progress panel. The pre-run option to stop at a selected week or round remains available.
- Separated goalkeepers from the overall Best Player ranking; the general top 30 now contains outfield players only. Goalkeepers compete in their dedicated category.
- Rebalanced outfield scoring by role, including goals, assists, defensive actions, form, team results, league strength and playing time.
- Reworked goalkeeper scoring around average rating, per-match clean sheets and saves, team wins, player-of-the-match awards and playing time.
- Team of the Season now selects its goalkeeper from the keeper ranking and selects ten outfield players independently by role, instead of searching only within the top 30 overall.
- Bumped save data version to 26. If the current season was already fully finalized, its The Best result is recalculated while earlier award seasons remain intact.
- Verified syntax, one-round match simulation, ranking role restrictions, complete 4-3-3 team selection, and migration of an already-finalized v1.6.30 save.


## v1.6.32 — The Best: goalkeeper and outfield balance

- Goalkeepers are included again in the shared Best Player award, alongside outfield players.
- The dedicated Best Goalkeeper award remains separate.
- Goalkeeper production is normalized to the same scoring scale as outfield roles; saves, clean sheets and goalkeeper match grades no longer dominate the overall award.
- Match ratings use a capped goalkeeper save bonus and a smaller clean-sheet bonus.
- Completed v1.6.31 saves regenerate the current season's The Best awards once, preserving earlier seasons and removing stale current-season The Best entries before recalculation.
- Save data version: 27.


## v1.6.33 — Transfer needs, loans, season stats and match reports

- Fixed initial squad-role assignment: existing/default `Резерв` values no longer prevent automatic assignment of first-team, rotation and youth roles.
- Transfer offers now account more strongly for positional depth and quality, style fit, player strengths/weaknesses, nationality and club financial capacity. Club offer loads have tighter per-window limits to reduce repeated offers from the same clubs.
- Added active loan offers for under-21 reserves/youth players and players with insufficient match time. Loan terms preserve the parent club, wage share and return at season end; a loan filter and transfer-role filters are available in the transfer list.
- Transfer records display the expected team role: `Основа`, `Ротация` or `Молодёжь` where age and squad need allow it.
- Player profiles keep adult and youth seasonal statistics separate; career blocks now also show match totals. The mixed top-level match/goal/assist counters were removed to prevent combining senior and youth totals.
- A half-season simulation leaves the winter transfer window open for negotiations. Explicit manual stop weeks do not trigger an extra winter-window opening.
- Removed the redundant participant list from competition details.
- Match reports can be opened from match results and competition logs; detailed event, substitution and performance data are preserved in compact competition match records.
- Two-leg knockout ties are grouped with first and return legs, regulation score, extra-time score, final score and aggregate result. Extra-time results are no longer visually confused with the 90-minute score (e.g. 0:0 after 90 minutes followed by 1:1 in extra time).
- Save data version: 28. Existing careers are migrated without deleting squads, match history or previous seasons.


## v1.6.34 — winter market, role filters and match-score clarity

- Transfer target selection now weighs club squad gaps by position, player strengths/weaknesses, nationality, tactical fit, club power and current squad load, reducing repeated offers to the same clubs.
- Transfers are categorized by intended squad role: first team, rotation, and U21 youth where age permits; legacy reserve labels are displayed under rotation.
- Contract and transfer negotiation forms no longer offer a youth role to players aged 21 or older; engine-side validation also enforces the age limit.
- Player profile season and career statistics remain separated into senior and youth sections, including match counts.
- Half-season simulation stops at the winter window, opens winter negotiations and transfer activity, and lets the user continue the season afterward.
- Removed redundant participant listings from tournament detail views; tables remain the source of participant information.
- Match report lookup checks regular results and competition/national tournament archives, and knockout match cards open the report.
- Two-legged knockout displays show the 90-minute score, extra-time score, final score, penalties and aggregate separately. Match copy/export uses the same distinction.
- Save data version raised to 29.


## v1.6.35 — season archive, tournament browsing and visual refresh
- Replaced the duplicate-looking tournament filters with a clear type selector, one tournament selector and clickable season archive chips.
- Historical league tables are reconstructed from match records of the selected season instead of reusing the current live standings.
- Added the supplied club crest pack and mapped its logo files into the club asset index.
- Standardized crest containers and image `object-fit: contain` sizing so logos scale inside fixed boxes without stretching.
- Redesigned the main simulation screen with a season header, live metrics and refreshed configuration/results panels.


## v1.6.36 — contracts, match centre and knockout bracket
- Expanded the player contract/transfer screen to generate up to six competing club offers per player during an open transfer window; existing market offers are topped up instead of suppressing additional options.
- Removed the generic explanatory placeholder from match reports.
- New match records store team-level match metrics: possession, xG, shots, shots on target, corners, fouls, offsides, passes and passing accuracy. These fields are copied into compact tournament match logs and appear in the match report.
- Expanded match reports with a score narrative, team-stat comparison, player-by-player performance for both sides, event timeline and substitutions.
- Reworked knockout seeding for non-power-of-two entry counts. Seeded byes now advance the bracket into standard round sizes, avoiding irregular 12/6-team stages.
- Tournament details now group matches chronologically by round. Two-legged ties are displayed together with first and second legs; one-legged ties and finals display one match. The duplicate long match list is removed from knockout tournament details.
- UEFA league-phase results are separated by round.
- Save data version 30; existing v1.6.35 saves are migrated without resetting career progress.


## v1.6.38 — The Best, OVR development without potential and Discord exports
- The Best keeps goalkeepers and outfield players together in the overall award, with a separate goalkeeper award. The common score weighs individual output, form, minutes, club results, league position, trophy achievements and league quality.
- League quality now blends the league/country tier with the country continental coefficient. Club win rate, points pace, table position and trophies have an explicit effect on the final score.
- OVR development uses only observed career factors: age, appearances, minutes, average match rating, form, morale and club/league environment. There is no potential value, hidden player-specific ceiling or potential-based calculation.
- The OVR growth curve slows sharply near elite ratings; age, poor form and low playing time increase the chance of decline. The normal rating ceiling remains 94.
- Existing saved potential fields are deleted during migration and are never recreated. New players are created without such a field.
- Expanded Discord-ready exports for player profiles, clubs, tables, transfers, coefficients, awards, match reports and world summaries. Player exports contain season senior/youth statistics, traits, form and career highlights; table exports now include headers and a compact code-block layout.
- Save data version raised to 33. v1.6.36/v1.6.37 saves migrate without resetting career progress; current-season The Best is recalculated once for finalized saves while older award seasons remain intact.


## v1.6.39 — searchable club selection during player creation

- Added a club-name search field to the new-player creation form.
- The club selector filters the complete club database as the user types; matching is case-insensitive and accent-insensitive.
- The selected club remains available while changing the search query, and the no-club / create-amateur-club options remain available.
- Club choices are alphabetically ordered for easier browsing when the search field is empty.
- This is a user-interface-only change; save data version remains 33 and existing saves require no migration.


## v1.6.40 — expanded player strengths and weaknesses

- Player creation now supports up to 5 strengths and up to 5 weaknesses.
- Trait selection keeps the point-balance rule: each strength costs 2 points and each weakness returns 1 point. Five strengths therefore require at least four weaknesses.
- The trait normalizer now preserves up to five entries of each type and applies the same balance rule to imported players and existing saves.
- The player Discord card copies up to five strengths and five weaknesses.
- Save data version: 34. Existing careers are migrated without resetting match history or season progress.


## v1.6.41 — loan career system

- Added a dedicated career move selector: permanent transfer or player-requested loan.
- Loan requests support a return date (end of the current, next or following season), wage contribution by the loan club, a loan fee, squad role and an optional buy option with a fixed fee.
- Loan offers have their own negotiation panel; users can revise duration, wage share, loan fee, squad role and buy-option terms before accepting.
- Active loans now have a management panel with the parent club, loan club, contract salary, wage split, return timing, early-return request and buy-option activation.
- Early-return requests are processed on the next career-week progression. Normal contract/transfer offers are blocked while the player is on loan.
- The owning club pays its remaining share of the player's wage; the loan club pays the agreed share. The loan fee is transferred when the loan is accepted.
- Loan history, transfer list and Discord transfer export now show loan duration and wage split.
- Existing automatic loan offers remain supported; older saved loan records receive safe fallback return dates.
- Save data version raised to 35; existing careers are migrated without resetting progress.
