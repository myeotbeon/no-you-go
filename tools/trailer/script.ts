import type { Name } from '../../src/sim/cast.ts'
import type { Book } from '../../src/show/book.ts'
import type { Cut, Reel } from './reel.ts'
import { Live } from './booth-shot.ts'
import { type Act, Behind, type Desk, Game, Hands, lineOf, Portraits, Studio } from './shots.ts'

/** Who presses and lets go when, in milliseconds after the beginning of the shot. */
const hands = (cut: Cut, list: readonly (readonly [ms: number, seat: number, 'down' | 'up'])[]): Act[] => list.map(([ms, seat, what]) => ({ at: cut.from + ms, do: ({ channel }, t) => channel[what](seat, t) }))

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
  // ---- the only rule there is
  reel.cut((cut) => new Game(desk, cut, { people: 1, seed: 'rule 262', keyboard: true, lesson: ['say', 'cross', 'yield', 'say'] }), (cut) => {
    cut.wait(300).halt('You get one button. Hold it to talk.').wait(1700)
    cut.halt('Say it to the end, and everybody heard you.').wait(1750)
    cut.halt('Two at once? Nobody heard either of you. So let go.').wait(1450)
    cut.halt('And when it is quiet, it is your turn.').wait(2200)
    cut.halt('Everybody heard? Up one cloud. There are nine.').wait(500)
  })
  // ---- the red ones
  reel.cut((cut) => new Game(desk, cut, { people: 1, seed: 'red 5', at: 20.6, manner: { rude: 0 }, keyboard: true }), (cut) => {
    cut.wait(620).halt('Red burns. It goes first.').wait(1500)
    cut.halt('And it counts double.').wait(1700)
  })
  // ---- with friends
  reel.cut((cut) => new Hands(desk, cut, ['lag', 'also', 'dash', 'tank', 'um'], [1300, 1520, 1740, 1960, 2180]), (cut) => cut.wait(150).say('Now do it with friends.', 1500))
  reel.cut((cut) => new Game(desk, cut, { people: 5, seed: 'crowd 32', at: 43, manner: { rude: 1, stubborn: [900, 1700] }, keyboard: true }), (cut) => cut.wait(7000))
  reel.cut((cut) => new Game(desk, cut, { people: 5, seed: 'calm 33', at: 48.5, manner: { rude: 0 }, keyboard: true }), (cut) => cut.halt('The trick is to stop pressing, and start listening.').wait(8000))
  // ---- how it went
  reel.cut((cut) => new Game(desk, cut, { people: 3, seed: 'end 1', scene: 'result', manner: { rude: 0.6, stubborn: [500, 1500] } }), (cut) => cut.wait(3000).say('Then it tells you the one thing that went wrong.', 1300).say('Empty chairs? You know these people.', 350))
  // ---- who else is there
  const order: [Name, number][] = [['tank', 2], ['um', 0], ['dash', 2], ['hush', 12], ['lag', 8], ['sorry', 9], ['essay', 1], ['also', 0]]
  reel.cut((cut) => new Portraits(desk, cut, order, 1100), (cut) => cut.wait(1100 * 8))
  // ---- the wall
  reel.cut((cut) => new Behind(desk, cut, nobody, { people: 5, seed: 'wall 23', after: 1.6 }), (cut) => {
    cut.wait(400).say('The people behind you get a second screen.')
    cut.until(3400).say('It plays back your most awkward moment.')
    cut.until(6300).say('Slowly.', 0, { hold: 2.4 }).until(9300)
  })
  // ---- the real thing: both windows, as the browser filmed them. In between it runs through a whole round.
  const { live } = desk
  if (live) {
    const sat = live.keys[0]?.at ?? 0
    const next = live.squads[1]?.from ?? 0
    const plan = [[0, sat - 4600], [8600, sat + 4000], [12_400, live.over - 300], [16_200, live.over + 3500], [17_000, next - 400], [22_600, next + 5200]] as const
    reel.cut((cut) => new Live(cut, plan, live), (cut) => {
      cut.wait(200).say('This is the whole booth. One file, two screens, no network.')
      cut.until(8700).say('A minute and a half later, the next team sits down.').until(22_600)
    })
  }
  // ---- the last word: this time everybody lets it finish
  const speech = [hi, lineOf('Every team has five voices, and one channel.'), lineOf('The best thing you can do with a microphone...'), lineOf('...is let go of it.')]
  const says: [number, 2, 'down' | 'up'][] = []
  let title = 800
  for (const line of speech) {
    says.push([title, 2, 'down'])
    title += desk.lengths[line] ?? 0
    says.push([title + 120, 2, 'up'])
    title += 750
  }
  title += 700
  reel.cut(
    (cut) => new Studio(desk, cut, ['tank', 'dash', 'sorry', 'essay'], { 2: speech }, [
      ...hands(cut, says),
      { at: cut.from + title - 200, do: (studio) => studio.next({ 1: ['title-0'], 3: ['title-1'] }) },
      { at: cut.from + title, do: ({ stage }) => (stage.title = true) },
      ...hands(cut, [[title, 1, 'down'], [title + 40, 3, 'down']]),
      { at: cut.from + title + 900, do: ({ stage }, t) => stage.tell('Hold any key.', t, 9000) },
    ], { height: 9, credit: { text: 'Nobody was recorded for this film. The game computes every voice.', at: title + 1500 } }),
    (cut) => cut.wait(title + 5600),
  )
}
