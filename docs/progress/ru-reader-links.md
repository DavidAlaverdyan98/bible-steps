# Russian "Read the passage" links (D99)

Lessons keep one `passageRef` in English numbering. For Russian, `readerUrl` (src/config/reader.ts)
converts it to the numbering of bible.com 400 (Синодальный перевод, SYNO). Every link below was
checked on bible.com on Dec 30, 2026 (first and last verse match the NIV passage). Generated from
the 500 lessons on main; `src/config/reader.test.ts` checks each of these links.

## The 26 psalm lessons

| Lesson | English (NIV 111) | Russian link (SYNO 400) |
|---|---|---|
| db-1-02 | PSA 119:97-112 | PSA.118.97-112 |
| db-13-03 | PSA 40:6-10 | PSA.39.7-11 |
| db-14-03 | PSA 110:1-7 | PSA.109.1-7 |
| db-15-03 | PSA 95:1-11 | PSA.94.1-11 |
| db-16-03 | PSA 1:1-6 | PSA.1.1-6 (same) |
| db-18-03 | PSA 2:1-12 | PSA.2.1-12 (same) |
| db-19-02 | PSA 32:1-11 | PSA.31.1-11 |
| db-19-03 | PSA 51:1-17 | PSA.50.3-19 |
| db-2-02 | PSA 19:1-6 | PSA.18.2-7 |
| db-23-01 | PSA 13:1-6 | PSA.12.2-6 |
| db-23-02 | PSA 22:1-24 | PSA.21.2-25 |
| db-23-03 | PSA 100:1-5 | PSA.99.1-5 |
| db-3-03 | PSA 8:1-9 | PSA.8.2-10 |
| db-36-01 | PSA 37:1-11 | PSA.36.1-11 |
| db-39-01 | PSA 116:12-19 | PSA.115.3-10 |
| db-43-01 | PSA 133:1-3 | PSA.132.1-3 |
| db-48-01 | PSA 46:1-11 | PSA.45.2-12 |
| db-8-03 | PSA 103:1-14 | PSA.102.1-14 |
| sb-27-03 | PSA 23:1-6 | PSA.22.1-6 |
| sb-28-03 | PSA 51:1-17 | PSA.50.3-19 |
| sb-30-03 | PSA 84:1-12 | PSA.83.2-13 |
| sb-37-02 | PSA 137:1-6 | PSA.136.1-6 |
| sb-42-05 | PSA 118:19-29 | PSA.117.19-29 |
| sb-45-01 | PSA 16:5-11 | PSA.15.5-11 |
| sb-46-01 | PSA 96:1-13 | PSA.95.1-13 |
| sb-49-03 | PSA 107:23-32 | PSA.106.23-32 |

## Other lessons whose Russian link differs

| Lesson | English (NIV 111) | Russian link (SYNO 400) | Note |
|---|---|---|---|
| db-48-02 | DAN 3:13-28 | DAN.3.13-95 | Includes the Greek addition, Synodal 3:24-90, which bible.com numbers in the chapter (Daniel 3 has 100 verses there). |
| sb-17-01 | NUM 13:17-33 | NUM.13.18-34 |  |
| sb-19-02 | JOS 6:1-20 | JOS.6.1-19 | Synodal 5:16 (the shut gates) is left out: bible.com cannot link across two chapters. |
| sb-26-02 | 1SA 20:18-42 | 1SA.20.18-43 |  |
| sb-26-03 | 1SA 24:1-17 | 1SA.24.2-18 |  |
| sb-34-01 | JON 1:1-17 | JON.1.1-16 | Synodal 2:1 (the fish) is left out: bible.com cannot link across two chapters. sb-34-02 starts at Synodal 2:2, so neither Russian link shows 2:1; the lesson text itself tells that part. |
| sb-34-02 | JON 2:1-10 | JON.2.2-11 |  |
| sb-38-03 | DAN 3:19-30 | DAN.3.19-97 | Includes the Greek addition, Synodal 3:24-90. |

Checked and unchanged (same numbers in both): Genesis 32, Exodus 7, Nehemiah 4, Esther 2, 4 and 7, Isaiah 9, Daniel 5 and 6, Hosea 11, Joel 2:28-32, Micah 5:2-5, Malachi 3. The other 468 lessons use chapters where the two numberings agree.
