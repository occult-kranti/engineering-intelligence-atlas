# What 187 reviewed rounds teach about reviewers and skills

Date: 2026-12-23. Source: a private browser game, 187 reviewed art, design and engineering rounds, run by lead agents with panels of reviewer roles from this repository. The game itself stays private. This report holds no picture, code, file name, place, name or rule of it. The owner of the game asked for this write-up so that the roles and skills get better.

In short: most asks were good and were built. The largest loss did not come from a weak reviewer. It came from a visual direction that nobody had checked with the owner before a long run.

## Method

- **Records.** One line for each round holds the panel, each ask, the decision on it, a reason, ranks, marks, changes, checks and limits. 187 rounds, 568 seats, 2049 asks. A script counted them. One seat is one role in one round.
- **Names.** The roles were written in 48 ways. They were mapped by hand to 21 roles and one seat without a charter in this repository.
- **Waiting.** 931 request files and their answers gave the waiting times by their file dates. The answers hold the reviewers' own words and were used to test guesses about a role.
- **Reading.** The records of declined, late and missing asks were read for all roles, and all asks with their reasons for the roles that fell short. The other round documents were not read in full.
- **"Named"** counts seats where the lead's reason calls an ask the best of the round or says that it came from this seat alone. A word search found them. It misses some and may count a few wrongly.

This is one project, one kind of work and one moderator. Nothing was compared with a control. Leads judged the asks they had to build.

## Numbers for each role

"Taken" counts asks built whole, "part" those built in part. Rank is the mean over ranked panels of three, 1 is best, with the number of such rounds. "Useful" is the lead's mark from 0 to 3, over the seats that answered.

| Role | Rounds | Answered | Asks | Taken | Part | Later | Declined | Rank (rounds) | Useful | Named | Decision |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | ---: | ---: | --- |
| Quality Reviewer (kit role) | 106 | 106 | 357 | 328 | 3 | 13 | 13 | 2.09 (87) | 2.59 | 34 | keep |
| [Technical Artist](../../roles/technical-artist/README.md) | 69 | 69 | 248 | 211 | 14 | 9 | 14 | 2.05 (65) | 2.55 | 18 | amend |
| [Game / Creative Director](../../roles/game-creative-director/README.md) | 67 | 67 | 256 | 233 | 3 | 11 | 9 | 1.84 (57) | 2.67 | 12 | keep |
| [Game QA / Playtest Engineer](../../roles/game-qa-playtest-engineer/README.md) | 57 | 57 | 227 | 196 | 7 | 8 | 16 | 2.00 (47) | 2.74 | 25 | keep |
| [Player / Games User Researcher](../../roles/player-games-user-researcher/README.md) | 53 | 52 | 211 | 176 | 9 | 6 | 20 | 1.86 (42) | 2.71 | 23 | keep |
| [Level / Mission Designer](../../roles/level-mission-designer/README.md) | 32 | 31 | 100 | 89 | 4 | 3 | 4 | 1.62 (24) | 2.74 | 22 | keep |
| [Blender / 3D Designer](../../roles/blender-3d-designer/README.md) | 26 | 26 | 80 | 73 | 0 | 2 | 5 | 2.33 (21) | 2.46 | 6 | amend |
| [Gameplay Engineer](../../roles/gameplay-engineer/README.md) | 25 | 25 | 103 | 86 | 5 | 3 | 9 | 2.08 (25) | 2.44 | 13 | amend |
| [Architectural Historian / Researcher](../../roles/architectural-historian-researcher/README.md) | 24 | 24 | 86 | 80 | 0 | 1 | 5 | 1.77 (22) | 2.75 | 6 | keep |
| [Simulation / Animation / Pipeline Technical Director](../../roles/simulation-animation-pipeline-technical-director/README.md) | 20 | 20 | 73 | 63 | 1 | 8 | 1 | 1.67 (15) | 2.85 | 7 | keep |
| [Game UI/UX Designer](../../roles/game-ui-ux-designer/README.md) | 20 | 20 | 82 | 76 | 2 | 0 | 4 | 2.20 (20) | 2.40 | 6 | amend |
| Acceptance Reviewer (kit role) | 15 | 15 | 60 | 51 | 5 | 3 | 1 | 2.20 (15) | 2.60 | 11 | keep |
| [Game Designer](../../roles/game-designer/README.md) | 8 | 8 | 28 | 23 | 0 | 2 | 3 | 2.17 (6) | 2.75 | 3 | keep |
| Seat for painted surfaces | 8 | 8 | 35 | 34 | 0 | 1 | 0 | 1.75 (8) | 2.62 | 0 | no charter |
| [Computational Geometer / Applied Mathematician](../../roles/computational-geometer-applied-mathematician/README.md) | 7 | 7 | 14 | 11 | 0 | 0 | 3 | 2.20 (5) | 2.43 | 2 | amend |
| [Research Scientist](../../roles/research-scientist/README.md) | 5 | 5 | 15 | 15 | 0 | 0 | 0 | none | 3.00 | 0 | keep, thin record |
| [Performance Engineer](../../roles/performance-engineer/README.md) | 5 | 5 | 15 | 10 | 0 | 1 | 4 | none | 2.60 | 1 | keep, watch |
| [Real-time 3D / WebXR Engineer](../../roles/real-time-3d-webxr-engineer/README.md) | 5 | 1 | 3 | 3 | 0 | 0 | 0 | 2.00 (1) | 2.00 | 1 | amend |
| [Product Psychology / Behavioral Design Lead](../../roles/product-psychology-behavioral-design-lead/README.md) | 5 | 5 | 22 | 21 | 0 | 1 | 0 | none | 2.80 | 0 | keep, thin record |
| [Systems / Economy Designer](../../roles/systems-economy-designer/README.md) | 5 | 5 | 19 | 14 | 0 | 0 | 5 | 2.33 (3) | 2.40 | 1 | amend |
| [Engine / Graphics Programmer](../../roles/engine-graphics-programmer/README.md) | 4 | 4 | 10 | 9 | 0 | 1 | 0 | none | 2.50 | 1 | keep, thin record |
| [Technical Game Designer](../../roles/technical-game-designer/README.md) | 2 | 2 | 5 | 4 | 0 | 1 | 0 | none | 3.00 | 0 | keep, thin record |

Eighty seats of the first batches have no rank and nearly all have the mark 3. So the marks of roles that sat only then, and of any role with fewer than ten rounds, can't be compared with the rest. In five rounds with a panel of five, ranks run from 1 to 5 and are left out of the table.

## Findings

1. **No panel saw that the direction was wrong.** 148 rounds followed a visual direction that the owner then rejected. A sample of the owner's own reference was on the standard sheet, and panels still gave up to 9 of 10. A word search found no reviewer who asked whether the direction was what the owner meant. By a reading of titles and changes, about 40 of those rounds had a result that was painted over or drawn again. That took 24 rounds. The direction had been written down as numbered rules, many of them inferred, which made a guess look certain.
2. **Opening scores say little about progress.** In two tracks of 50 rounds the mean of the first and the last ten rounds was 6.5 and 6.2, and 6.4 and 6.0. In 160 rounds with a second look the mean rose from 6.1 to 7.5 inside the round, and the next round opened at 6.2 again. New reviewers at the start of a batch moved a track by 2 to 4 points overnight. One record says itself that marks rose while the measured clutter got worse.
3. **The marks carried no news.** 359 of 568 marks are a 3. First place got a 3 in 160 of 162 cases. One mark is a 4, outside the scale. Ranks follow the listed order in 110 of 151 panels, and the records don't say whether the list was sorted or the rank was habit.
4. **The subject of a round seems to matter as much as the role.** The interface designer had a mean rank of 2.0 in 15 rounds about pages and signs and 2.8 in 5 rounds about scenery and effects. The gameplay engineer had 1.7 in 18 rounds, mostly about time, bodies and hands, and 3.0 in 7 later rounds about words, waiting and cost. Two roles that look at the same forms sat together 16 times and one came behind the other 12 times.
5. **A silent seat is a fault of the run.** Requests and answers were files, and 925 of 931 were answered, with a median between 8 and 34 seconds for each seat. 13 answers took longer than nine minutes and 6 never came. 17 of these 19 fall in or right after an outage and two restarts. The other two belong to the WebXR seat, which was gone 39 minutes after its first answer.
6. **The last fix is rarely seen.** 64 of 187 records say that what was mended after the second look was seen by the lead alone.
7. **Some asks were spent on faults of the picture.** At least 10 asks were about the drawing tool or test data and not about the product. 32 of the 190 asks that were put off or declined belonged to another team.
8. **Some faults no picture shows.** Two faults in shader text were found late. One had made models invisible. No graphics card was there to refuse them. A test that reads the text of every shader now guards one part of the private project.
9. **A shared machine lies about speed.** One round reported 8 percent less work. Measured again, old and new by turns in one process, it was 6 percent more.
10. **Tests at the end of a batch are late.** A failing test sat through two commits before anybody ran it.

## Roles that did best, and what others can copy

- **Simulation / Animation / Pipeline Technical Director:** said when in time something happens and gave one sentence that ordered the whole round.
- **Level / Mission Designer:** the highest share of named asks among the larger seats, in 22 of 32 rounds. It gave limits such as a height, a reach or a gap, and at least one became a test.
- **Architectural Historian:** gave the reason why a thing is built that way, so that the shape explained itself.
- **Player / Games User Researcher:** read each page as a stranger would and gave the exact words.
- **Game QA / Playtest Engineer:** named the case nobody had drawn: far away, the second time, a small screen, a key still held.
- **Quality Reviewer:** checked the lead's own claims and in many batches it alone gave the second look. It sat in more rounds than anybody.
- **Game / Creative Director:** said what leads the picture and what steps back. Fewer of its asks were named, but it was first in 23 of 57 ranked rounds.

These habits are now in [reviewed_rounds.md](../../skills/round-based-skill-evolution/references/reviewed_rounds.md). The charters of these roles stay as they are.

## Roles that fell short, and why

| Role | What went wrong | Change to its page |
| --- | --- | --- |
| Real-time 3D / WebXR Engineer | Asked once, about scenery. Three asks, all built. Then the seat was gone. The reason is not on record | Its own subject, how to keep a seat, how to leave one |
| Computational Geometer | Few rounds. Recipes were buildable, but one would have brought back an old fault and one cost more than it showed | Say what a viewer sees, check against the scene |
| Blender / 3D Designer | 73 of 80 asks built, rarely the ask that made the round. Shared its subject with the historian. One ask fell to the cost of a rebuild | Price each ask, share the subject, smaller version when a rebuild doesn't fit |
| Game UI/UX Designer | In 5 of 20 rounds seated for scenes and effects, where it ranked low | Seat for pages and signs |
| Gameplay Engineer | In its last 7 rounds seated for words, waiting and cost, last each time. One answer came after the build | Seat for time, aim and state, answer the newest request first |
| Systems / Economy Designer | Few rounds. Two declined asks had failed in simulation | Bring the expected number and the test |
| Technical Artist | First 21 times, last 24 times. 8 of 23 unbuilt asks were for another team's files | Stay inside the team's files, look before asking |

Two first guesses did not hold. The interface designer was said to have asked in general terms until it was told to give place, size and words. Its raw answers gave sizes and places from the first round on. The 3D designer was said to ask for rebuilds that don't fit into a round. That was so once in 80 asks.

## Decisions

- Keep the charters of all roles. Add a section "Working as a reviewer in rounds" to the seven roles above.
- Put the rules for long runs with a panel into one reference of `round-based-skill-evolution`. No new skill.
- Add a check of the direction to `spatial-3d-production-engineering`, to the game studio kit and to the notes on the pinned game studio pack. The pack itself is pinned and unchanged.
- Leave `projects/threejs-game-studio` as it is. A script copies its page into published builds, and nothing in it was wrong.
- Leave the kit's machine-read plan as it is. The native tests for it can't run here.
- Not decided: whether the seat for painted surfaces, 8 rounds and 34 of 35 asks built, should get a charter. It has none here.
- Watch the Performance Engineer. It has the lowest share of asks built, 10 of 15, in five rounds. Most of the declined ones asked for a second set of simpler models. Too little to change a page.

## Limits

- The new text is a structural repair. No agent has worked with it yet, so nothing here shows that it makes anybody better.
- No independent reviewer has read these changes. The receipt says so.
- No person has used the product in these rounds. There was no phone, browser or graphics card, and no sound was heard. The panels judged pictures and numbers.
- Leads marked reviewers who had just helped them. That may be why marks are high.
- The table and the findings above count the first 187 rounds. The last 17 are counted in the next section only.

## Added later the same day: the last 17 rounds

The owner asked for the last rounds with the same five best reviewers only. Fifteen rounds had all five seats, two had three. 81 seats, 263 asks: 216 built, 2 built in part or in another way, 27 put off, 18 declined. Every request was answered.

| Role | Rounds | Asks | Built | Put off | Declined | Rank of five (15 rounds) | Useful |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Game QA / Playtest Engineer | 15 | 49 | 42 | 4 | 3 | 1.73 | 2.73 |
| Level / Mission Designer | 17 | 55 | 45 | 4 | 6 | 2.47 | 2.47 |
| Player / Games User Researcher | 15 | 46 | 39 | 6 | 1 | 3.07 | 2.27 |
| Game / Creative Director | 17 | 58 | 45 | 7 | 6 | 3.40 | 2.65 |
| Quality Reviewer (kit role) | 17 | 55 | 45 | 6 | 2 | 4.33 | 1.94 |

What these rounds add:

- **The critical tester led.** On rules, servers, saved state and loading, the QA seat was first in 8 of 15 rounds. Its asks named one exact case and how to check it.
- **Five seats repeat each other.** All three leads wrote that the seats they ranked last had mostly said what others had said. The Quality Reviewer, best known for second looks in panels of three, was last or next to last in 13 of 15 panels of five. So the reference now says that three seats are enough for most rounds.
- **The marks tell more than before.** 39 of 81 are a 3, after 359 of 568.
- **One seat caught a lead's own claim.** A shadow was called mended and was not. The Quality Reviewer compared the two pictures and said so.

The machine-readable receipt is [receipt.json](receipt.json).
