# Hold to talk, let go to listen

**How an AI agent and an IDE shared one project.** This is the story behind [No, You Go](README.md), a booth game about five people on one voice channel who have to find out whose turn it is.

Building it had the same problem, with only two on the channel. Claude Code writes fast, sounds sure of itself, and does not see what it has broken until somebody says so. WebStorm sees every file at once, but it only speaks when it is asked. So they had to take turns, too.

| | |
| --- | --- |
| **Who** | One AI agent that writes, tests and looks: Claude Code. One IDE that knows better: WebStorm 2026.3. One person who decides what is installed, what is agreed to, and what goes out the door |
| **How they talk** | Through the MCP server that is built into WebStorm. The agent hands over a patch, the IDE puts it into the file and says what it thinks of the result. The agent's end of the line is one file without a library: [`tools/ide.mjs`](tools/ide.mjs) |
| **What the IDE holds** | Seven inspections of our own, three scopes, eleven run configurations. All of it is in [`.idea`](.idea), for whoever opens the folder next |
| **How fast** | WebStorm was opened at 9:28 in the morning. By 12:18 there were 18 commits with 2,800 new lines of game and tests, and WebStorm had looked at every source file in them |
| **Where to look** | The first commit is the game before any JetBrains tool was opened. [Everything after it](../../compare/5e8cf91...main) is this story. Every commit says why |

## 1. Put the promise where somebody will check it

The game makes one promise: the same seed and the same key presses give the same minute. The second screen depends on it. It gets no pictures, only key presses, and plays the round again by itself.

At first the promise was a comment at the top of a file. An agent reads a comment and means well, and a few hours later it has forgotten it. So does a person.

With Structural Search, WebStorm turns a pattern of code into an inspection. `$clock$.now()`, where `$clock$` is `Date` or `performance`, is most of our first one. We wrote six:

| Inspection | Where | Why |
| --- | --- | --- |
| The rules never look at a clock | `src/sim` | A round that asks what time it is cannot be played again |
| The rules never roll their own dice | `src/sim` | All chance comes from the seed |
| The rules never wait | `src/sim` | Time only moves when somebody says so |
| The rules only use arithmetic that is the same in every browser | `src/sim` | `Math.sin` may differ in the last digit from one browser to the next |
| Nothing leaves this machine | `src` | The page for the booth staff promises it |
| Timers and listeners belong to a scope | `src`, outside its kernel and the rules | A booth is open all day. What a scene starts has to end with the scene |

![WebStorm underlines Date.now() in the rules. The Problems window says: The rules get the time from whoever calls them. With a clock in here, a round could not be played again.](docs/img/ide-clock.png)

An inspection is code, and code can be wrong. So the next thing we wrote was a file that does twelve forbidden things. Our inspections caught two. We had numbered them one after the other, but that number counts the templates inside one inspection, and WebStorm only looked at the first. After that it was twelve out of twelve, and the file was thrown away.

Is the one about arithmetic a little paranoid? Every copy of Windows still carries the JavaScript engine of the old Edge, which shares nothing with the one in Chrome. We asked both for `Math.sin` of 4,000 numbers, and they disagreed about 85 of them. Then the old one played 200 of our rounds again, and all 200 came out the same, to the millisecond ([output](docs/engine.txt), [`tools/engine`](tools/engine)).

## 2. Give the agent the eyes of the IDE

WebStorm has an MCP server under *Settings, AI*. Once it was switched on, every change to the game went like this:

1. The agent hands WebStorm a patch (`apply_patch`).
2. It asks what WebStorm thinks of every source file it has touched (`lint_files`). That is the inspections WebStorm comes with, our own, and the TypeScript compiler, in one answer.
3. It runs the tests. If the change is one that people see or hear, it plays the finished file in a real browser and looks at the pictures.
4. It writes down why, and commits.

![A patch has just changed finale.ts. The Problems window says: TS2304, cannot find name 'COUNT'.](docs/img/ide-patch.png)

Three lines of this file are new, and WebStorm has already noticed that one of the names in them comes from nowhere. The import came with the next patch.

When a name was wrong, the agent did not search and replace. It asked for a Rename. The springs on the stage called their position `x`, even when it was a height. WebStorm thought that was suspicious, and it was right. One call, 55 places.

## 3. Seventy-eight remarks

WebStorm looked at 103 files and had 78 remarks.

- **42** were about comments that explain only some of the parameters. That is on purpose here, so this one is switched off, in the project, where everybody can see that it is.
- **35** were small: names, things written twice, a few characters too many.
- **1** was a mistake: *"'throw' of exception caught locally"*, in the program that lets speech recognizers listen to our synthetic voices. It caught its own complaint about a wrong API key, and tried the wrong key three more times. The lines below were worse: after four busy answers in a row it noted that nobody understands TANK. Now it stops, and says why.

One of our own six found something as well: a timer in the staff panel that belonged to nobody.

Early that afternoon we asked again, about all 126 files. One remark was left. This is what one turn looks like on the line, from the question to the answer ([`dc7dbb9`](../../commit/dc7dbb9)):

```
13:26  node tools/ide.mjs ask <126 files>

       tools\soak.mjs:54 WEAK WARNING Unresolved variable memory
       126 files, 1 remarks

13:28  node tools/ide.mjs patch <file>

       - const { gaps, keys, heap, nodes } = await page.evaluate(() => {
       + const { usedSize } = await inspector.send('Runtime.getHeapUsage')
       + const { gaps, keys, nodes } = await page.evaluate(() => {
       ...
       -   return { gaps, keys, heap: performance.memory.usedJSHeapSize / 2 ** 20, nodes: ... }
       +   return { gaps, keys, nodes: ... }

       2 out of 2 operations applied.

13:29  node tools/ide.mjs ask tools/soak.mjs tools/booth.ts

       2 files, 0 remarks
```

`performance.memory` is something that only Chrome has, and it only tells the truth when Chrome is started with a special switch. WebStorm did not know the name. So the soak test now asks Chrome's own inspector, and the switch is gone.

## 4. Two sentences that were wrong

No inspection can tell that a sentence on the screen is wrong. Two were:

- **"Essay stayed. Try it on them."** A new visitor could be told about a teammate they had never met, instead of what to do. Another agent found that. Its only job was to check whether everything we write about the game is true. It sat 200 simulated visitors down, and more than half of them got the wrong sentence.
- **"Let go, then hold again."** Whoever hammers the key is muted for a moment, and told to hold it. If they did, the game told them to let go. That one turned up in the code right next to the first.

First came [two tests that fail](test/show.test.ts) ([`be0dfb3`](../../commit/be0dfb3)). Then a breakpoint two lines above *Let go, then hold again.*

![The debugger has stopped in scenes.ts. Seat 2 has held the key for 717 ms, and the expression this.channel.muted(seat) is true.](docs/img/ide-debugger.png)

Seat 2 has had the key down for 717 ms, and is muted. They are doing exactly what they were told. Whoever is muted does not count as stuck any more ([`54e2c0e`](../../commit/54e2c0e)).

That picture was taken later, with the fix taken out again for a minute. All the numbers are the same as the first time, to the last digit. That is the promise from section 1.

## 5. The line that nothing had touched

*Run with Coverage* said 99.6% of the lines in `src/sim`. Two were missing, and one of them mattered: what the second screen does when somebody walks away in the middle of a round. At a booth that is not a corner case, that is Tuesday. Now eight squads do it in a test, and come back, and every round ends at the same height on both screens ([`a2e6720`](../../commit/a2e6720)).

## 6. What the promise was good for

With the rules nailed down, the agent could be let loose. Visitors will notice two things that came out of it.

**Every squad takes its minute home** ([`3dfd4d1`](../../commit/3dfd4d1)). The QR code on the result screen is not a link to a recording. It is the recording: a seed, who sat where, and every key press, as one long number. A phone plays the round again from that. It only works if another browser gets the same minute, and the inspection about arithmetic had been watching over that, for all of 37 minutes. The one that forbids the network had nothing to say either. But it only reads what we wrote. In the finished file, a test found a `fetch()` that the build tool had put there ([`9ce44cd`](../../commit/9ce44cd)).

**Every round ends with everybody at once** ([`7339654`](../../commit/7339654)). After a minute of taking turns comes the one moment when talking together is right: a chord. It is made of key presses like everything else, so the second screen and the phone sing along.

## 7. The agent plays, inside the IDE

WebStorm has a browser of its own now, and an agent can use it over the same line: open a page, press, drag, switch the network off, read the console.

![On the left the lines of scenes.ts that open the show. On the right the game does what they say: two speech bubbles, "No," and "you go.", have torn each other, and a strip of paper says "Five teammates. One voice channel."](docs/img/ide-browser.png)

So it opened the finished game in there, switched the network off, and sat down. It could only tap a key, not hold it. *"Hold it until the last word,"* said the game. So it pulled at its chair with the mouse pointer instead, 55 times, and got 3.7 clouds. A cardboard box in the same seat would have got 4.5, said the game. The console was empty, and the page had asked for nothing but itself.

Then the agent asked WebStorm what there is on the page for somebody who cannot see it. One line: the title. A whole minute about being heard, and a screen reader would have said nothing. Now the game also says in words what the picture shows, and WebStorm reads it back to us ([`86a9072`](../../commit/86a9072)): *"The Accidental Dial Tones: 2.4 of nine clouds. 2nd of 2 solos today. You and ESSAY talked over each other for 3.0 s."*

## 8. Four strangers, and a seventh inspection

Near the end we sent in four agents who had never seen the game. One only looked at pictures. One was a visitor. One ran the booth for a whole day. One tried to make two screens disagree. They came back with 48 remarks. Two more agents had to prove the remarks wrong, and failed on 45. We are especially glad of two:

**The sign at your seat was not telling the truth.** Everybody has a small sign that says what to do with their finger. It said *hold to talk*, even while somebody else was in the middle of a sentence. So we built visitors who hear nothing and look at nothing but their sign ([`tools/obey.ts`](tools/obey.ts)). Five of them got as far as 1.6 clouds, and talked over somebody 139 times a round. Now the sign says *listen* when that is the thing to do. The same five get to 6.6 clouds, and the 19 times that are left are two of them starting within a fifth of a second of each other.

**The last chord was counted in four places, and they could disagree.** The game, the second screen, the chart and the phone each looked at the keys once per frame. After a few quick taps the game said *0.44 s apart!*, and the second screen and the phone said *1.32 s apart!* That is the promise from section 1, broken, and our inspections had nothing to say about it: there was no clock in that file. The frames were the clock. Now the chord is worked out from the list of key presses like everything else ([`2db6989`](../../commit/2db6989)), and [a test](test/encore.test.ts) hammers on it at 15, 30 and 144 frames a second.

It is also our seventh inspection: **the rules never write down when somebody looked** ([`dc7dbb9`](../../commit/dc7dbb9)). We gave it the file from before the repair. It points at one line, `this.#cut = now`, in the function that was wrong. Between the commit with the mistake and the one without it lie 81 minutes and four strangers. In the files of today it has nothing to say.

That is the habit we are going to keep. When somebody finds a mistake that no tool had noticed, ask whether it can be the next inspection.

## 9. Two strangers from other companies

When everything was finished, we gave it to two AIs that had no part in it, and asked them to be hard on us. Gemini got the film and the texts. GPT (gpt-6.3-astra) got the pictures and the code as well, and ran it.

By then there were 172 tests and seven inspections, and all of them were happy. GPT found eight mistakes that they had missed. Three of them were the same question in different clothes: *who is at the table, and who has gone?*

- **A bag on the space bar could play.** Somebody who keeps a key down with nothing more to say looked like somebody who is there. The teammates finished the round, and the bag got 4.0 clouds and a line on the board.
- **The next visitor was taken for the one before** if they pressed the same key. Then nobody told them how the game works. Most people press the space bar.
- **On a touch screen, one person could be two.** The first finger always sat down in the middle, wherever it was. When it then touched the character it had been given, it was somebody else.

Gemini read like a judge, and counted. Two of our texts did not agree on how many lines we had written, and no text said that the phone needs the internet that the booth can do without.

We did not take their word for it. Every mistake was reproduced with a program of our own before anything was changed, and some of the advice was turned down. GPT did not want anybody to skip the mic check, not even for a second round. We kept that shortcut, for the first four seconds after the game offers it. Then the screen asks who is next.

The repair went in like everything else, as patches through WebStorm: 18 source files, no remark ([`9c7c6f2`](../../commit/9c7c6f2), [`085de71`](../../commit/085de71)). Twelve of the tests are new, and every one of them fails on the game from before.

Then we did not trust the repair. Four new agents got the repaired game: one to break the code, one to play it with a keyboard and with fingers, one to check whether everything we write about it is true, and one to judge it. Four of the things they brought back had been fine before the repair. We had broken them ourselves:

- **Somebody who held their key until the last chord** had pressed nothing for fifteen seconds. So the game thought that they had left, and threw their result away.
- **Somebody who let go after the game had given up on them** left something in the list of key presses that cannot be written as a number. The whole squad lost its QR code.
- **A finger on any chair but the middle one** could ask for another round, and was sent back to the title screen.
- **A beginner who goes on holding** lost the chair before the sign had told them often enough to let go.

And the finger that we had just put on the right chair was still on the wrong one on a phone whose screen is wider than the game. We had only tried it on a screen of the right shape.

So there was a second repair, 14 source files, no remark ([`96d0633`](../../commit/96d0633)), with ten more tests and one more mishap. They fail on the game from before, too.

And then three more agents, because the last repair was new code as well. It had broken three things:

- **A hand that rests on the glass** kept the finger next to it from being heard. Two fingers on one chair are one person, we had decided, and that person was already holding.
- **A squad that gets up in the middle, and leaves a bag on one key,** was on the board again.
- **Somebody who holds the last chord alone, and adds another key,** cut it short.

They also found something that had been there from the first day, and that anybody can run into who tries the game alone: whoever brushes against a second key while sitting down gets a second chair, and after the round the one piece of advice could be about that empty chair.

The third repair ([`aded8cf`](../../commit/aded8cf)) took nine source files and nine tests. Eight of them fail on the game from before. The ninth is about a mistake that this repair had made itself. The agent found that one before it went in, by reading its own patch once more and asking of every line whom it could hurt.

## 10. Who caught what

The agent that wrote the code also wrote every mistake in this list. It was sure about all of them.

| What was wrong | Who noticed |
| --- | --- |
| A busy server that counted as "nobody understands TANK" | WebStorm, with an inspection it comes with |
| A timer that outlived its panel | WebStorm, with one of ours |
| A minute about being heard that no screen reader could hear | The browser inside WebStorm |
| A second screen that nobody had ever walked out on | Coverage |
| Told to hold, and then told to let go | Reading on. The debugger proved it |
| Ten of twelve forbidden things that our own inspections let pass | A file that does all twelve |
| New visitors who hear the story of the squad before them | A second agent, with 200 simulated visitors |
| A sign that sends people into somebody else's sentence | The agent that was a visitor |
| A QR code that is gone before the phone is out | The one that ran the booth for a day |
| One chord, counted in four places | The same one, and the one that tried to make two screens disagree |
| A repair after which one drag across a chart still took 3,462 drawings. Now it takes 296 | One of the two who had to prove the others wrong |
| A code in our own film that the game would have refused | Two reviewers who read it off a frame |
| An address field that swallowed every letter, like the rest of the game | A robot with ten fingers |
| A line that sounded like a swear word | A speech recognizer that had never heard these voices |
| A bag on the space bar that got onto the board | An AI from another company, which ran the code |
| A visitor who was taken for the one before them | The same one |
| Two windows of the game that both talked to the second screen | The same one |
| Seven things that worked until a repair broke them | Agents that were only asked to break the repairs |
| Advice about a chair that nobody was sitting in | One of them, who played alone and touched one key too many |
| A screen that flashed four times a second under five people who drum on their keys. For people with photosensitive epilepsy, three is the limit | A robot with a light meter ([`tools/flash.mjs`](tools/flash.mjs)), once it had learned to stay until the last chord |

## 11. For the people who make these tools

What we ran into, as exactly as we can say it:

- **When a dialog is open in WebStorm, the MCP server does not answer.** The agent waits for a window it cannot see. *"A dialog is open"* would do.
- **In IntelliJ IDEA an agent can set a breakpoint over MCP. In WebStorm it cannot.** Coverage is out of reach as well. For both, the agent had to use the window like anybody else, with a mouse pointer and a keyboard.
- **When `lint_files` runs out of time, it says `more: true` and lists nothing,** not even the files it is through with. We asked about 126 at once, and were very pleased with the empty list. Twenty at a time works.
- **`apply_patch` says *"Hunk context not found"* about two kinds of patches that are fine.** One is a plain diff of two files, which it takes for a diff of the second one. It wants a `diff --git` line in front of each. The other is most of what `git diff` prints: behind the second `@@` stands the name of the function, and with that name the patch is refused. Without it, the same patch goes in.
- **The browser in the IDE can press a key, but not hold it.** Nearly every page can live with that. This one is about holding a key.
- **With Windows at 150%, and the page fitted into a small browser window, a click lands in the wrong place.** It looks as if the scale is applied twice. At 100% it is right.
- **Scopes that arrive as files are read when the project opens,** not while it is open. Inspections and run configurations are.

And what we would not want to do without: that an agent can ask an IDE for its opinion, and gets the same one that a person would see.

## 12. What we did not use

Junie and JetBrains Air. Everything above was done with WebStorm and Claude Code.

## Try it

Open this folder in WebStorm, and let it run `npm install`.

1. In `src/sim/encore.ts`, type `Date.now()` into any function. It turns red. So does `fetch('https://example.com')`, anywhere in `src`.
2. Start *Dev server*, then *The stage* with the debugger, and put a breakpoint into `Play.tick` in `src/show/scenes.ts`. Everybody at the table is in `this.channel`. (*Booth* starts all of that and the second screen in one click.)
3. Run *Tests* with coverage.
4. Run *A robot plays the built file*. It builds the file, plays it in two windows of an invisible Chrome without a network, and leaves a picture of each in `dist/play`.
5. Switch on the MCP server under *Settings, AI*, and be the agent: `node tools/ide.mjs ask src/sim/encore.ts`. If the server has another address than ours, put it into `WEBSTORM_MCP`.

---

This is an entry to a hackathon by Cloud9 and JetBrains, and not a product of either of them. The pictures of WebStorm on this page: Copyright © 2026 JetBrains s.r.o., used with permission. WebStorm and the WebStorm logo are trademarks of JetBrains s.r.o. ([www.jetbrains.com](https://www.jetbrains.com)).
