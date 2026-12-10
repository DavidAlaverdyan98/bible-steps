# Armenian strings to check

Every new Armenian UI string goes here until David (and the reviewers) have checked it. Task 3.8
turns this list into the full report and clears it. Keys are in `src/i18n/locales/hy.json`.

## Task 3.6 Gentle reminders (Dec 10, 2026)

| Key | Armenian | English | Status |
|---|---|---|---|
| `reminders.lines.0` | Այսօր մի քանի րոպե կտրամադրե՞ք Աստվածաշնչին | A few minutes with the Bible today? | given by David |
| `reminders.lines.1` | Ձեր հաջորդ քայլը պատրաստ է, երբ ցանկանաք։ | Your next step is ready whenever you are. | to check |
| `reminders.lines.2` | Կարճ դասը տևում է ընդամենը մի քանի րոպե։ Սկսե՞նք | A short lesson takes just a few minutes. Shall we? | to check |
| `reminders.lines.3` | Այսօրվա քայլը սպասում է Ձեզ։ | Today's step is here for you. | to check |
| `reminders.channel` | Հիշեցումներ | Reminders (Android channel name) | to check |
| `reminders.title` | Bible Steps | Bible Steps (notification title; the Armenian name is O1) | to check |
| `reminders.offerTitle` | Ցանկանո՞ւմ եք մեղմ հիշեցում ստանալ ժամը {{time}}-ին, եթե դեռ չեք հասել Ձեր նպատակին | Want a gentle reminder at {{time}} if you haven't reached your goal? | to check |
| `reminders.offerYes` | Այո, հիշեցրեք | Yes, remind me | to check |
| `reminders.offerNo` | Ոչ հիմա | Not now | to check |
| `reminders.offerNote` | Սա կարող եք փոխել ցանկացած պահի «Ես» բաժնում։ | You can change this any time in Me. | to check |
| `me.reminders` | Հիշեցումներ | Reminders | to check |
| `me.remindersNote` | Օրական մեկ մեղմ հիշեցում, միայն եթե նպատակը դեռ կատարված չէ | One gentle reminder a day, only if your goal isn't met yet | to check |
| `me.reminderTime` | Հիշեցման ժամը | Reminder time | to check |
| `me.remindersBlocked` | Bible Steps-ի ծանուցումներն անջատված են Ձեր հեռախոսի կարգավորումներում։ | Notifications for Bible Steps are off in your phone's settings. | to check |
| `me.openSettings` | Բացել կարգավորումները | Open settings | to check |

Questions are marked with ՞ on the stressed word and no "?" at the end; statements end with ։.

## Task 3.7 Level and course complete (Dec 10, 2026)

| Key | Armenian | English | Status |
|---|---|---|---|
| `hero.courseComplete.1` | Դուք ավարտեցիք ամբողջ դասընթացը։ Ապրե՛ք։ | You finished the whole course. Well done! | to check |
| `milestone.levelTitle` | Ավարտեցիք մակարդակ {{number}}-ը | Level {{number}} complete | to check |
| `milestone.nextLevel` | Հաջորդը՝ մակարդակ {{number}} · {{title}} | Next: Level {{number}} · {{title}} | to check |
| `milestone.courseTitle` | Դասընթացն ավարտված է | Course complete | to check |
| `milestone.certificateHeading` | Դասընթացն ավարտված է | Course complete (on the certificate) | to check |
| `milestone.certificateLabel` | Վկայական՝ {{course}}, դասընթացն ավարտված է, {{date}} | Certificate: {{course}}, course complete, {{date}} (screen reader) | to check |
| `milestone.share` | Կիսվել վկայականով | Share the certificate | to check |
| `milestone.shareDialog` | Կիսվեք Ձեր վկայականով | Share your certificate | to check |
| `milestone.shareFailed` | Չհաջողվեց կիսվել վկայականով։ Խնդրում ենք կրկին փորձել։ | The certificate couldn't be shared. Please try again. | to check |
| `milestone.othersTitle` | Փորձեք նաև այս դասընթացները | Other courses to try | to check |
| `milestone.added` | Ավելացված է | Added | to check |

Also check how the date reads in Armenian on the certificate (`Intl` with `hy-AM`, long style).
