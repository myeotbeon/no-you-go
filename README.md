# No, You Go

**A one-minute comms trainer for the Cloud9 and JetBrains booth. Five seats, one voice channel, no turns.**

![Two teammates start to talk at the same moment. Both speech bubbles tear, and nobody hears either of them.](docs/img/title.png)

Hold your key to talk. Let go, and somebody else can. If two of you talk at the same time, nobody hears either of you, and you both start again from the first word.

A round is nine clouds in about a minute, for one to five people on one keyboard. Every call that gets heard lifts the squad, and a squad that hears everybody ends on cloud nine: 9.0. Empty chairs are taken by teammates everybody has played with. Dash always goes first, Tank never stops, Um breathes in and then does not dare.

It is the skill behind every clean call in VALORANT or League of Legends: knowing when it is your turn, and when it is not.

## Play

Download [`no-you-go.html`](release/no-you-go/no-you-go.html), one file of 155 KB, and open it in Chrome or Edge. It needs no network. Hold any key.

- **Alone:** any key you like.
- **With friends:** everybody holds a key of their own. People are seated the way their fingers lie on the keyboard.
- **Buttons:** every button on a gamepad, or on a box with five big ones, is somebody. So is a finger on a chair, on a touch screen.
- **The second screen:** right-click, or press Ctrl, Alt and S together, and then *Open the second screen*.

For a real table, copy the whole folder [`release/no-you-go`](release/no-you-go) to a memory stick. It also has a page for the staff and a script that starts the game in full screen.

## What it trains

Every squad shares one voice channel, and an aim trainer does nothing for it. In a study of League of Legends voice comms, coaches of professional teams named two problems: the same call made again and again, and calls that are unclear or do not matter ([Vinot and Perez, 2024](https://arxiv.org/abs/2411.19793)). Both use up seconds on a channel that only carries one voice. This game drills the part underneath: whose turn it is.

People are good at that in a room. The gap between two speakers is about 200 ms, although it takes more than 600 ms to get a sentence ready, so nobody waits for silence. They hear the end coming ([Levinson and Torreira, 2015](https://pmc.ncbi.nlm.nih.gov/articles/PMC4464110)). A headset takes the breath, the eyes and the hands away, and then five people say "no, you go".

The game drills the habits that replace them:

| What a good squad does | How the game asks for it |
| --- | --- |
| Notices that somebody is about to talk | Teammates breathe in before they talk, unless a red card is about to burn. You can see it, if you look. |
| Lets the urgent call through | A red card burns after a few seconds and counts double. |
| Knows who to interrupt | Sorry always lets you go. Tank never does. Every round has another four. |
| Finishes the sentence | A call only counts when the last word is out. |
| Does not leave the channel empty | Your own white cards burn too, only later. |

After every round the game says the one thing that cost the most, with the evidence: *P and UM talked over each other for 1.3 s. UM only talks when it is quiet. Wait.* If it was about a teammate, that teammate is still sitting there when you go again.

It makes a difference, at least in the simulation. Five strangers who talk whenever they feel like it reach 5.1 clouds. Five who listen, and have agreed that red goes first and then everybody from left to right, reach 8.2.

## What a booth needs

| | What it does | How we know |
| --- | --- | --- |
| Under three minutes | 79 to 84 seconds from the first key until the next squad can take over. At most 42 to 45 squads an hour, about 37 if every squad reads its result to the end | [`tools/pace.ts`](tools/pace.ts), 40 simulated squads of every size ([output](docs/pace.txt)) |
| No tutorial | Two teammates act out the only rule on the title screen. The first thing every squad does is talk at the same time, on purpose, to find out what that does. The first cloud starts 8 to 11 seconds after the first key | The same simulation. A crowd of strangers has not tried it yet |
| Worth another go | Another four of eight teammates every round. 9.0 is possible and rare. There is a board for people alone, one for twos and threes, and one for fours and fives | [`tools/balance.ts`](tools/balance.ts), 17 kinds of squads, 200 rounds each ([output](docs/balance.txt)) |
| Resets cleanly | Every squad gets a round that is built from nothing. If somebody walks away in the middle, a teammate takes the chair. If all of them do, the game goes back to the title | [`test/day.test.ts`](test/day.test.ts): forty other squads, some of whom left with a finger on a key, change nothing. The next one gets the round it would have got as the first of the day, to the millisecond |
| Survives visitors | A hand on Ctrl, the keys that close or reload a window, a second screen that is unplugged in the middle of a round, a graphics driver that restarts, a loudspeaker that goes to sleep | [`tools/mishaps.mjs`](tools/mishaps.mjs) does all of that to the built file, in Chrome |
| A live board on a second screen, no Wi-Fi | The second window shows the board, the round that is being played, and afterwards the worst moment of it in slow motion. Every result is written to the disk, and written again if the disk says no | [`tools/play.mjs`](tools/play.mjs), with the network switched off |

![The second screen in the middle of a round: the board on the left, the round itself, and the things nobody heard today.](docs/img/wall.png)

## How it is built

TypeScript, a canvas and the Web Audio API. There is no engine, no library and no sound file in it.

**The minute is arithmetic.** [`src/sim`](src/sim) knows nothing about screens, sound or clocks. Time only moves when it is told to, in whole milliseconds, and all chance comes from a seed. The same seed and the same hands always give the same minute, however many frames it was drawn in. A round is kept as a seed and a list of key presses, usually about a kilobyte.

**So the second screen gets no pictures.** The stage sends it key presses, and the second window plays the same round again by itself, 150 ms behind. It can be opened in the middle of a round, closed, or reloaded, and it catches up. When the round is over it finds the longest time two people talked over each other or, once in a while, two people letting go for each other in the same instant, and shows it again, slowly.

**The teammates have mouths.** [`src/sound/mouth.ts`](src/sound/mouth.ts) is a small speech synthesizer: a buzz for the vocal cords, noise for the breath, five resonances for the throat, and a table that says where the tongue goes. Nobody was recorded. The first version was a mumble, so [a program](tools/ear/climb.ts) nudged one number in that table at a time, said the lines with that sound in it again, and kept the change only when two speech recognizers together understood more. Those two went from 42% and 52% of the words to 87% and 90%. A third one, which was never used for tuning, went from 72% to 91% ([output](docs/voices.txt)).

**It is drawn like a cartoon.** Every teammate is painted on a transparent sheet, and only painted again when something about them changes ([`src/stage/cel.ts`](src/stage/cel.ts)). That nearly halved the cost of a frame. With that, and with the second screen drawn on every other frame, the graphics chip inside an ordinary Intel i3 is enough for two full HD screens.

**The rules were tried on people who do not exist.** [`tools/people.ts`](tools/people.ts) has beginners, shy ones, bulldozers, doormats and people who hammer the key. They notice who talks and who breathes in one reaction time late, like a visitor. If a stupid strategy did as well as a good one, there would be no game, so [there is a test for that](test/balance.test.ts).

```
src/sim      the channel, the eight habits, the script, the report
src/show     title, demo, taking a chair, mic check, the round, the result; the board
src/stage    everything you see            src/sound   everything you hear
src/wall     the second screen             src/kernel  seeds, the disk, the wire between the windows
src/app      windows, keys, staff panel    tools       simulated visitors, mishaps, soak test, film, ears
booth        for the people behind the table
```

## Work on it

```
npm install
npm run dev        http://localhost:5173, and /#wall for the second screen
npm test           about ten seconds
npm run balance    what 17 kinds of squads would have experienced
npm run release    release/no-you-go, everything a booth needs in one folder
node tools/play.mjs out full      the built file in two windows, no network, played with real keys
node tools/mishaps.mjs            nine bad things that happen at a table, one after the other
node tools/soak.mjs 60 out.csv    an hour of visitors, one line a minute
```

Node 24 or newer. The last three and `tools/film` drive the Chrome that is installed on the computer. All of this was run on Windows 11, and the built file in Chrome 159 and in Edge. The start script for macOS and Linux is there, but has not been run on either.

## Licence

MIT, see [LICENSE](LICENSE). The lettering is [Caprasimo](https://github.com/docrepair-fonts/caprasimo-fonts) by The Caprasimo Project Authors, under the [SIL Open Font License](src/stage/caprasimo.OFL.txt). Everything else, the drawings, the voices, the sounds and the jokes, was made for this game. Nothing in it comes from another game.
