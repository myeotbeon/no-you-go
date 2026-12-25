import type { Name } from '../../src/sim/cast.ts'
import type { Book } from '../../src/show/book.ts'
import type { Cut, Reel } from './reel.ts'
import { Live, type Plan } from './booth-shot.ts'
import { Ide } from './ide.ts'
import { Pocket } from './pocket.ts'
import { type Act, Behind, type Desk, Game, Hands, lineOf, Portraits, Studio } from './shots.ts'

/** Who presses and lets go when, in milliseconds after the beginning of the shot. */
const hands = (cut: Cut, list: readonly (readonly [ms: number, seat: number, 'down' | 'up'])[]): Act[] => list.map(([ms, seat, what]) => ({ at: cut.from + ms, do: ({ channel }, t) => channel[what](seat, t) }))

/** Five people who do not listen. */
const LOUD = { people: 5, seed: 'crowd 32', manner: { rude: 1, stubborn: [900, 1700] as [number, number] } }
/** Five who do. */
const CALM = { people: 5, seed: 'calm 33', manner: { rude: 0 } }

/** The film, from the first word to the last. */
export function write(reel: Reel, desk: Desk, nobody: Book): void {
  // ---- cold open: it never gets to the end of the first sentence
  const hi = lineOf('Hi! This is a game about talking.')
  reel.cut(
    (cut) => new Studio(desk, cut, ['tank', 'dash', 'sorry', 'essay'], { 1: ['dash-p2'], 2: [hi], 4: ['essay-p0'] }, [
      ...hands(cut, [[600, 2, 'down'], [1350, 1, 'down'], [2450, 1, 'up'], [2530, 2, 'up'], [3300, 2, 'down'], [4150, 4, 'down'], [5350, 4, 'up'], [5410, 2, 'up']]),
      { at: cut.from + 6300, do: (studio) => studio.next({ 1: ['title-0'], 2: [lineOf('Fine. You go.')], 3: ['title-1'] }) },
      ...hands(cut, [[6500, 2, 'down']]),
      { at: cut.from + 8000, do: ({ stage }) => (stage.title = true) },
      ...hands(cut, [[8000, 1, 'down'], [8040, 3, 'down']]),
      { at: cut.from + 8900, do: ({ stage }, t) => stage.tell('Five people. One voice channel.', t, 6000) },
    ]),
    (cut) => cut.wait(11_600),
  )
  // ---- what it is for, and what it looks like
  reel.cut((cut) => new Hands(desk, cut, ['lag', 'also', 'dash', 'tank', 'um'], [4900, 5240, 5580, 5920, 6260]), (cut) => {
    cut.wait(250).say('You can train your aim alone. Talking takes a team.', 250)
    cut.strip('For the Cloud9 booth: one to five people, ninety seconds a squad.', 3500, 120, 76, true)
    cut.say('One keyboard, and everybody gets one button.', 300)
  })
  // ---- the only rule there is
  reel.cut((cut) => new Game(desk, cut, { people: 1, seed: 'rule 262', keyboard: true, lesson: ['say', 'cross', 'yield', 'say'] }), (cut) => {
    cut.wait(300).strip('No microphones. The game does the talking.', 5200)
    cut.halt('You get one button. Hold it, and it talks for you.').wait(3450)
    cut.halt('Two at once? Nobody heard either. So let go.').wait(3650)
    cut.halt('Everybody heard? Up one cloud. There are nine.').wait(500)
  })
  // ---- the red ones
  reel.cut((cut) => new Game(desk, cut, { people: 1, seed: 'red 5', at: 20.6, manner: { rude: 0 }, keyboard: true }), (cut) => cut.wait(620).halt('Red burns. It goes first.').wait(3200))
  // ---- five who do not listen, and what the game has to say to them
  reel.cut((cut) => new Game(desk, cut, { ...LOUD, at: 43, keyboard: true }), (cut) => {
    cut.wait(4300).strip('Q said "Run!" Nobody heard it.', 5400).halt('In a match, that was the call you needed.').wait(2700)
  })
  reel.cut((cut) => new Game(desk, cut, { ...LOUD, scene: 'result', at: 1.4 }), (cut) => cut.wait(300).say('Then it tells you the one thing that went wrong.').until(5500))
  // ---- five who do: their last cloud, the last chord, and what they got
  reel.cut((cut) => new Game(desk, cut, { ...CALM, at: 51.6, keyboard: true }), (cut) => {
    cut.halt('The trick is to stop pressing, and start listening.').wait(12_300)
    cut.say('Everybody talks. Six clouds. Everybody listens. Nine.', 900)
  })
  // ---- who else is there
  reel.cut((cut) => new Game(desk, cut, { people: 2, seed: 'two 1', scene: 'join', at: 1.6, manner: { lag: 260 }, spread: 2200 }), (cut) => cut.wait(1900).halt('Only two of you? The game plays the others.').wait(500))
  const order: [Name, number][] = [['tank', 2], ['dash', 2], ['um', 0], ['essay', 1]]
  reel.cut((cut) => new Portraits(desk, cut, order, 1060), (cut) => cut.strip('Every round draws four of eight.', 4100, 74, 980, true).wait(1060 * order.length))
  // ---- the real thing: both windows, as the browser filmed them. In between it runs through a whole round.
  const { live } = desk
  if (live) {
    const sat = live.keys[0]?.at ?? 0
    const check = live.scenes.find(({ name }) => name === 'check')?.at ?? 0
    const next = live.squads[1]?.from ?? 0
    const plan: Plan = [[0, sat - 4600], [7300, sat + 2700], [7500, check - 200], [11_700, check + 4000], [14_400, live.over - 300], [18_300, live.over + 3600], [18_900, next - 400], [22_700, next + 3400]]
    reel.cut((cut) => new Live(cut, plan, live, 6900), (cut) => {
      cut.wait(200).say('One file, two screens, no network. That is the whole booth.')
      cut.until(7000).say('First everybody talks at once, on purpose. That was the tutorial.')
      cut.until(16_200).say('A minute and a half later, the next team sits down.').until(22_700)
    })
  }
  // ---- the wall
  reel.cut((cut) => new Behind(desk, cut, nobody, { people: 5, seed: 'wall 23', after: 1.6 }), (cut) => {
    cut.corner('right', 700).wait(300).strip('Robots, so far.', 8200, 74, 932, true).strip('No Wi-Fi needed.', 3600, 74, 1006, true)
    cut.say('The people behind you see who they have to beat.', 500)
    cut.say('And your most awkward moment.', 250).say('Slowly.', 0, { hold: 2.4 }).until(8600)
  })
  // ---- what they take home
  reel.cut((cut) => new Pocket(desk, cut, LOUD, { rises: 1500, heard: [5000, 6900], from: 41_500 }), (cut) => {
    cut.corner('right', 700).wait(600).say('This is not a link to a recording. It is the recording.')
    cut.until(7000).say('Nobody recorded me, either. I am computed.', 500)
  })
  // ---- how it was made
  reel.cut((cut) => new Ide(cut, 'ide-clock', [[0, 300], [4700, 5000], [5300, 7300], [9300, 8900]], { x: 52, y: 205, w: 1180 }, 5000), (cut) => {
    cut.wait(250).say('The second screen gets no pictures. It gets every key, and plays the round again.')
    cut.strip('So we taught WebStorm:', 3700, 1150, 470, true).strip('no clocks in the rules.', 3700, 1150, 548, true).until(9300)
  })
  reel.cut((cut) => new Ide(cut, 'ide-patch', [[0, 2000], [4200, 6200], [4400, 9300], [6900, 11_800]], { x: 60, y: 250, w: 1130 }, 300), (cut) => {
    cut.corner('right', 640).wait(200).strip('Its patch goes in through', 2300, 1150, 610, true).strip("WebStorm's MCP server.", 2300, 1150, 688, true).say('An agent writes.')
    cut.until(2700).strip('No such name, says WebStorm.', 1600, 160, 690, true).until(3500).say('The editor has the last word.')
    cut.until(4500).strip('The next patch brings it.', 2200, 160, 690, true).until(6900)
  })
  reel.cut((cut) => new Ide(cut, 'ide-debugger', [[0, 1000], [6000, 9500]], { x: 100, y: 230, w: 1330 }, 1500), (cut) => {
    cut.wait(200).say('Here I told somebody the wrong thing.', 300)
    cut.strip('I said "hold", then "let go".', 3400, 1090, 850, true).strip('The debugger proved it.', 3400, 1090, 928, true).until(6000)
  })
  // ---- the last word: this time everybody lets it finish
  const speech = [hi, lineOf('The best thing you can do with a microphone...'), lineOf('...is let go of it.')]
  const says: [number, 2, 'down' | 'up'][] = []
  let title = 700
  for (const line of speech) {
    says.push([title, 2, 'down'])
    title += desk.lengths[line] ?? 0
    says.push([title + 120, 2, 'up'])
    title += 750
  }
  title += 500
  reel.cut(
    (cut) => new Studio(desk, cut, ['tank', 'dash', 'sorry', 'essay'], { 2: speech }, [
      ...hands(cut, says),
      { at: cut.from + title - 200, do: (studio) => studio.next({ 1: ['title-0'], 3: ['title-1'] }) },
      { at: cut.from + title, do: ({ stage }) => (stage.title = true) },
      ...hands(cut, [[title, 1, 'down'], [title + 40, 3, 'down']]),
      { at: cut.from + title + 900, do: ({ stage }, t) => stage.tell('Hold any key.', t, 2300) },
      { at: cut.from + title + 3300, do: ({ stage }, t) => stage.tell('Play it in your browser. The link is below.', t, 9000) },
    ], { height: 9, credit: { lines: ['An event mini game for one to five people.', 'Nobody was recorded for this film. The game computes every voice.'], at: title + 1500 } }),
    (cut) => cut.wait(title + 6800),
  )
}
