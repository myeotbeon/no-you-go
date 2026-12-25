# No, You Go

**A one-minute comms trainer for the Cloud9 and JetBrains booth. Five seats, one voice channel, and nobody to tell you whose turn it is.**

![Two teammates start to talk at the same moment. Both speech bubbles tear, and nobody hears either of them.](docs/img/title.png)

You get one button, and no microphone: the game does the talking. Hold the button, and your character talks. Let go, and somebody else can. If two of you talk at the same time, nobody hears either of you, and you both start again from the first word.

A round is nine clouds in about a minute, for one to five people on one keyboard. Your calls appear on cards above your character. Every one that gets heard lifts the squad, and a squad that hears everybody ends on cloud nine: 9.0.

Waiting for a gap is not enough, though. A red card burns after a few seconds, so it has to go first. Empty chairs are taken by teammates everybody has played with, and you have to know them: SORRY always lets you go, TANK never does, UM breathes in, and then thinks better of it. And at the very end comes the one moment in which talking at the same time is right. Everybody holds, five torn speech bubbles become one, and the whole squad sings one chord: *"Let's go!"*

## Play

**[Play it in Chrome or Edge](https://myeotbeon.github.io/no-you-go/).** Hold any key. Or [watch the film](https://youtu.be/X3qmGCoQ25E) first (2:51).

Or download [`no-you-go.html`](release/no-you-go/no-you-go.html), the same game in one file of 189 KB. It needs no network, no microphone and no account.

- **Alone:** any key you like.
- **With friends:** everybody holds a key of their own. People are seated the way their fingers lie on the keyboard, as far as the free chairs allow.
- **Buttons:** every button on a gamepad, or on a box with five big ones, is one player. On a touch screen, so is a finger on a chair.
- **The second screen:** right-click, or press Ctrl, Alt and S together, and then *Open the second screen*.

For a real table, copy the whole folder [`release/no-you-go`](release/no-you-go) to a memory stick. It also has [a page for the staff](booth/BOOTH.md) and a script that starts the game in full screen.

## What it trains

You can train your aim alone. How five people share one voice channel is something you are expected to work out by shouting.

Cloud9 knows. In 2021, after its VALORANT squad had tidied up its communication, in-game leader vanity said that "the biggest improvement we've made as a team is just listening to each other" ([Upcomer, 2021](https://upcomer.com/vanity-cloud9-vct-champions/)).

Comms go wrong at the top as well. In a study of League of Legends voice comms, coaches of professional teams named two problems: the same call made again and again, and calls that are unclear or do not matter ([Vinot and Perez, 2024](https://arxiv.org/abs/2411.19793)). Neither of them is two people talking at once, but both use up seconds on a channel that has room for one voice. This game drills the part underneath: whose turn it is.

People are good at that in a room. The gap between two speakers is about 200 ms, but it takes 600 ms or more to get a single word ready. So nobody waits for silence: they hear the end coming ([Levinson and Torreira, 2015](https://pmc.ncbi.nlm.nih.gov/articles/PMC4464110)). On the phone, where nobody sees the other person, overlaps go up from 44% to 52% (ten Bosch and others, 2005, quoted in the same paper). Put five people on one headset channel, and somebody says "no, you go".

The game drills the habits that help:

| What a good squad does | How the game asks for it |
| --- | --- |
| Notices that somebody is about to talk | Teammates breathe in before they talk, unless a red card is about to burn. You can see it, if you look. |
| Lets the urgent call through | A red card burns after a few seconds and counts double. |
| Knows who to interrupt | SORRY always lets you go. TANK never does. Every round draws a new four. |
| Finishes the sentence | A call only counts when the last word is out. |
| Does not leave the channel empty | Your own white cards burn too, only later. |

After every round the game says the one thing that cost the most, with the evidence: *P and UM talked over each other for 1.3 s. UM only talks when it is quiet. Wait.* If it was about a teammate, and you hold your key again right away, that teammate is still sitting there.

Does it pay? In the simulation, five who never let go reach 1.7 clouds. Five strangers who wait for a gap, but have agreed on nothing, reach 5.1. From there it takes two things:

| Five people who | reach | because |
| --- | --- | --- |
| only have a plan: red goes first, and then everybody from left to right | 6.1 clouds | they still hesitate after every silence, and when two collide, it is a coin toss who lets go |
| only listen: they come in as soon as it is quiet, and give way when two collide | 6.1 clouds | two of them give way to each other 28 times a round. *No, you go.* |
| do both | 8.2 clouds | they know whose turn it is, and nobody has to hesitate |

## What a booth needs

Nobody has put this in front of a crowd yet. Every number about squads comes from simulated ones.

| | What it does | How we know |
| --- | --- | --- |
| Under three minutes | 82 to 87 seconds on average, 99 at the longest, from the first key until the next squad can take over. At most 41 to 44 squads an hour, about 34 if every squad reads its result to the end. The time people take to get up and sit down is not in there | [`tools/pace.ts`](tools/pace.ts), 40 squads of every size ([output](docs/pace.txt)) |
| No tutorial | Two teammates act out the only rule on the title screen. Then every new squad says hello, and talks at the same time once, on purpose, to find out what that does. The first cloud starts 8 to 11 seconds after the first key. Simulated visitors who hear nothing, and look at nothing but the sign at their own seat, still reach between 6.6 and 7.6 clouds | The same simulation, and [`tools/obey.ts`](tools/obey.ts) |
| Worth another go | Every round draws four of the eight teammates. 9.0 is possible and rare. There is a board for solo players, one for twos and threes, and one for fours and fives | [`tools/balance.ts`](tools/balance.ts), 19 kinds of squads, 200 rounds each ([output](docs/balance.txt)) |
| Resets cleanly | Every squad gets a round that is built from nothing. If somebody walks away in the middle, a teammate takes the chair. If all of them do, the game goes back to the title, and what the teammates finish among themselves does not go on the board, unless it was nearly over by then | [`test/day.test.ts`](test/day.test.ts): forty other squads, some of which left with a key still down, change nothing. The next one gets the round it would have got as the first of the day, to the millisecond |
| Stays quick | Half an hour of visitors without a pause, 17 squads, on two full HD windows, while the same computer was busy with other things: the last minute is drawn like the first, the game 60 times a second and the second screen 30 times. One picture in 300 took longer than 50 ms, and the memory in use stayed between 5 and 7 MB | [`tools/soak.mjs`](tools/soak.mjs), one line a minute ([output](docs/soak.csv)). It goes on for as long as you like. The half hour is from before the last two repairs. The build you get here ran for 16 minutes, just as smoothly ([output](docs/soak-last-build.csv)), until the computer needed its memory for something else |
| Survives visitors | A hand on Ctrl, the keys that close or reload a window, a second window that is closed in the middle of a round, a game that is open twice, two fingers on a phone, a graphics driver that restarts, a loudspeaker that goes to sleep, a page that is not allowed to remember anything | [`tools/mishaps.mjs`](tools/mishaps.mjs) does all of that to the built file, in Chrome |
| A live board on a second screen, no Wi-Fi | The second screen shows the board, the round that is being played, and afterwards its worst moment in slow motion. Every result is written to the disk, and written again if the disk says no | [`tools/play.mjs`](tools/play.mjs), with the network switched off, and [`test/ledger-link.test.ts`](test/ledger-link.test.ts) for the disk |
| For people who cannot see it, cannot hear it, or must not see it flash | Whatever a teammate says is also written in the bubble. A red card has a jagged edge, and trembles. A screen reader is told the rule, every message to the whole squad, and the result. It is not told whose turn it is. And when five simulated people play for a minute, the way people do or hammering on their keys in three different ways, nothing large flashes more than three times in one second | [`test/show.test.ts`](test/show.test.ts), and a light meter, [`tools/flash.mjs`](tools/flash.mjs) ([output](docs/flash.txt)) |
| Something to take home | A QR code on the result. A phone pointed at it plays the squad's minute again, with sound. The second screen keeps it up for 45 seconds, even if the next squad is already playing. The booth needs no internet for that. The phone does, to open the page | [`test/home.test.ts`](test/home.test.ts): every code is read back by somebody else's decoder and gives the same round, to the millisecond |

![The second screen in the middle of a round: the board on the left, the round itself, and the things nobody heard today.](docs/img/wall.png)

## How it is built

TypeScript, a canvas and the Web Audio API. There is no engine, no library and no sound file in it.

**The minute is arithmetic.** [`src/sim`](src/sim) knows nothing about screens, sound or clocks. Time only moves when it is told to, in whole milliseconds, and all chance comes from a seed. The same seed and the same key presses always give the same minute, however many frames it is drawn in, and in whatever browser. We played 200 rounds again in a JavaScript engine that has nothing in common with the one in Chrome, the one from the old Edge that Windows still carries. All 200 came out the same, to the millisecond ([output](docs/engine.txt)).

**So the second screen gets no pictures.** It gets key presses, and plays the same round again by itself, a fraction of a second behind. It can be opened in the middle of a round, closed, or reloaded, and it catches up. When the round is over it finds the longest clash that a person was part of or, once in a while, two talkers letting go for each other in the same instant, and shows it again, slowly.

**And a whole round fits into a QR code.** A seed, who sat where, and every key press make one number, usually of 200 to 600 digits ([`src/home/number.ts`](src/home/number.ts)). The QR code ([`src/home/qr.ts`](src/home/qr.ts)) carries it after the `#` of an address, the part that a browser never sends to anybody. The phone opens the same file, puts the number back into the rules, and gets the same minute. Nothing was uploaded, and there is nothing to delete.

**The teammates have mouths.** [`src/sound/mouth.ts`](src/sound/mouth.ts) is a small speech synthesizer: a buzz for the vocal cords, noise for the breath, five resonances for the throat, and a table that says where the tongue goes. Nobody was recorded. The first version was a mumble. It was rebuilt until two speech recognizers, gpt-4o-mini-transcribe and gpt-4o-transcribe, got about 80% of the words, and then [a program](tools/ear/climb.ts) nudged one number in that table at a time, said the lines with that sound in them again, and kept the change only when the two together understood more. From the first version to this one they went from 52% and 42% of the words to about 90% and 85%. A third one, whisper-1, which the program never asked, went from 72% to about 91%. A fourth, ElevenLabs Scribe v2, had it easier: it heard all the lines on one tape, and got 98% ([output](docs/voices.txt)).

**It is drawn like a cartoon.** Every teammate is painted on a transparent sheet, and only painted again when something about them changes ([`src/stage/cel.ts`](src/stage/cel.ts)). With that, and with the second screen drawn on every other frame, the graphics chip inside an ordinary Intel i3 is enough for two full HD screens.

**The rules were tried on people who do not exist.** [`tools/people.ts`](tools/people.ts) has beginners, shy ones, bulldozers, doormats and people who hammer the key. They notice who talks and who breathes in, but one reaction time late, like a visitor. If a stupid strategy did as well as a good one, there would be no game, so [there is a test for that](test/balance.test.ts).

```
src/sim      the channel, the eight habits, the script, the report, the last chord
src/show     title, demo, taking a chair, mic check, the round, the result; the board
src/home     the minute as a number, as a chart, as a QR code, and played again on a phone
src/stage    everything you see            src/sound   everything you hear
src/wall     the second screen             src/kernel  seeds, the disk, the wire between the windows
src/app      windows, keys, staff panel    tools       simulated visitors, mishaps, soak test, light meter, ears, film
booth        for the people behind the table
```

## The rules never look at a clock

All of this rests on one promise: the same seed and the same key presses give the same minute. One `Math.random()` in the wrong file, and the second screen shows a different round from the one being played. One `Math.sin()`, and a phone may play a different minute from the laptop at the booth, because browsers are allowed to differ in the last digit.

So the promise is in the project. Open the folder in WebStorm, and seven inspections of our own watch over it ([`.idea/inspectionProfiles`](.idea/inspectionProfiles/Project_Default.xml), written with Structural Search): no clock, no timer, no dice and no inexact mathematics in the rules, no rule that writes down when somebody looked instead of when it happened, nothing that outlives its scene anywhere else, and nothing in the whole game that could talk to a network. Eleven run configurations come with it: the game and the second screen with a debugger attached, the tests, the balance table, and the robot that plays the finished file.

[`AI_SHOWCASE.md`](AI_SHOWCASE.md) tells the rest: what WebStorm found, what its debugger showed, and how it was connected to the AI agent that wrote the code with us.

## Work on it

```
npm install
npm run dev        http://localhost:5173, and /#wall for the second screen
npm test           about ten seconds
npm run balance    what 19 kinds of squads would have experienced
npm run release    release/no-you-go, everything a booth needs in one folder
```

The next four play the built file, so they need `npm run build` first.

```
node tools/play.mjs out full      two windows, no network, played with key presses sent by a program
node tools/mishaps.mjs            fourteen bad things that happen at a table, three browsers at a time
node tools/soak.mjs 60 out.csv    an hour of visitors, one line a minute
node tools/flash.mjs 20           a light meter: how often does it flash if five people drum on it?
```

A file on a memory stick does not know where else it can be opened. `NO_YOU_GO_HOME=https://... npm run release` tells it, or the staff type the address into their panel. Opened from an https address, the game knows it by itself.

Node 24 or newer. The last four and the film drive the Chrome that is installed on the computer. All of this was run on Windows 11, and the built file in Chrome 159 and in Edge. The start script for macOS and Linux is there, but has not been run on either.

## Licence

MIT, see [LICENSE](LICENSE). The lettering is [Caprasimo](https://github.com/docrepair-fonts/caprasimo-fonts) by The Caprasimo Project Authors, under the [SIL Open Font License](src/stage/caprasimo.OFL.txt). Everything else, the drawings, the voices, the sounds and the jokes, was made for this game. Nothing in it comes from another game.

This is an entry to a hackathon by Cloud9 and JetBrains, and not a product of either of them. The pictures of WebStorm in this repository and in the film: Copyright © 2026 JetBrains s.r.o., used with permission. WebStorm and the WebStorm logo are trademarks of JetBrains s.r.o. ([www.jetbrains.com](https://www.jetbrains.com)).
