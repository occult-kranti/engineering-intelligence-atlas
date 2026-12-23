# Rounds with a review panel

For work where one lead builds and a panel of reviewer roles judges every round, longer than about five rounds. The rules come from 204 reviewed art, design and engineering rounds of one private browser game, see `reports/round-lessons-2026-12-23` in the Daftar repository. That is one project, watched and not compared with a control. Treat the rules as working rules, not as proof.

## Before the first round

1. **Check the direction with the owner.** Put one finished sample beside the owner's own reference. Say the direction in one plain sentence. Ask whether both are what they meant and wait for their yes. Ask again after the first batch of about ten rounds, and whenever a wish is turned into numbered rules. A panel score is not that yes. Neither are progress pictures sent without a question, or silence. A panel can see whether work follows a direction, not whether the direction is right.
2. **Keep one direction file.** Its first line says that it overrules every older note. Older notes point to it. Mark which numbers were measured on the reference and which are guesses.
3. **Give every file one owner.** Each place has its own file for paint and light, shared code has one owner, and other teams add to it only in small steps that they report. Write the merge order before teams start: shared look, places, moving things, pages. Build and run all tests after the last merge.
4. **Seat roles by subject.** Keep one or two seats for the whole run and choose the others for the subject of the round. Don't seat two roles that look at the same thing. Write each role by its folder name under `roles/`, so that records can be counted. Three seats are enough for most rounds. With five, the leads found that the last two mostly repeated the others.
5. **Write the stop rule.** Stop and ask the owner when five rounds in a row raise neither the opening score nor a measurement, when the panel finds nothing worth asking, or when two rounds in a row are called worse.

## In every round

6. **Wait on files, not on messages.** The lead writes a request file. A seat makes one blocking call that returns when a request, a stop mark or the time limit comes. It spends no model turn while it waits, so it is not polling. Answers are files too and survive a restart. After the limit go on without the seat and record that no answer came. Never write an answer for it. After every interruption send each seat a short request before the next round and fill the empty ones. A seat that is gone is not a weak reviewer.
7. **Check the picture before you send it.** Compare it with the running thing. Faults of the drawing tool or of test data cost the panel its asks.
8. **Say what the team owns** and what is known already. Pass an ask for another team on with place, owner and round.
9. **Hold two turns.** Turn one shows the state before the work. Turn two shows the place of every taken ask and names those not taken. A fix made after turn two goes first into the next request, or nobody but the lead ever sees it.
10. **Give marks that mean something.** Rank the seats without ties. Mark usefulness from 0 to 3 with a reason and the ask it is for, at most one 3 a round. Refuse values outside the scale.

## A good ask

`[place] what is wrong > what to do, with an amount`, and what the user gains where that is not plain. The best seats also did one of these:

- read the page as a newcomer and said what would be misread
- named the case nobody had drawn: far away, the second time, the smallest screen, a key still held
- checked the lead's own claim against the picture
- turned a wish into a limit that a test can hold, such as a height, a reach or a gap
- gave the reason why a thing is built that way, or when in time it happens
- said what leads the picture and what has to step back

## Checks the panel can't do

11. **Read what can't be run.** Without a graphics card or browser, a test reads the text of every shader: each name it uses is declared, none twice. This finds missing names. It is not a run on a device, and the record says so.
12. **Measure speed fairly.** Run old and new in one process, by turns, in processor time. A clock that also counts other work on the machine can turn the result round.
13. **Test before every commit,** not at the end of a batch.
