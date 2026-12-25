import { CAST, type Name } from './cast.ts'
import type { Script } from './channel.ts'

/**
 * Everything the eight ever say. Plain lines can wait. Red ones cannot.
 * Kept short on purpose: a call you cannot finish in a second is a call nobody makes.
 */
export const LINES: Record<Name, { plain: readonly string[]; red: readonly string[] }> = {
  dash: {
    plain: ['Go go go!', 'Already there.', 'Too slow!', "I'm in!", 'Can we go?', 'First!', 'Skip it!', 'Next!', 'Why are we waiting?', 'Done!', 'Ship it!', 'Faster!', 'I won that.', 'Catch up!', 'Again again!'],
    red: ['Behind us!', 'Run!', "They're here!", 'On the left!', 'Get out!', "It's a trap!", 'Now now now!', 'Look up!'],
  },
  also: {
    plain: ['Me too!', 'What they said.', 'Same here.', 'And another thing.', 'Plus one.', 'Also, hi.', 'Ditto.', 'Looks good to me.', 'Yes, and...', 'I was about to say.', 'Quick add-on.', 'Oh, me next!', 'Exactly that.', 'Ooh, ooh!', 'Also, snacks?'],
    red: ['Behind us!', "It's a trap!", 'On the right!', 'Two of them!', 'Get down!', "They're here!", 'Fall back!', 'Look up!'],
  },
  um: {
    plain: ['Um... hello?', 'Is this on?', 'I might be wrong.', 'Um, left?', "It's nothing.", 'Hi, it\'s me.', 'I had an idea.', 'Do we... go?', 'Works on my machine.', 'Oh. Okay.', 'Was that good?', 'I think so?', 'Um, team?', "My mic's weird.", 'Should I...?'],
    red: ['Um, behind us!', "It's a trap?!", "They're here!", 'Help!', 'Um, fire!', 'Look up!', 'On the left!', 'Get out!'],
  },
  sorry: {
    plain: ['My bad!', 'Was that me?', "That's on me.", 'Excuse me.', 'Are we okay?', "Don't be mad.", 'Nice try, team!', 'So sorry.', "You're all great.", 'May I?', 'I broke the build.', 'If that\'s alright?', 'Thanks, everyone.', "I'll fix it.", 'After this, tea?'],
    red: ['Sorry, behind you!', "It's a trap!", "They're here!", 'Please run!', 'Get out!', 'On the right!', 'Look up!', 'Fall back!'],
  },
  lag: {
    plain: ['Hello? Hello?', 'Who said that?', "I'm lagging.", 'What round is it?', "I'm back!", 'Indexing...', "It's my router.", 'What did I miss?', 'Say again?', 'Loading...', 'Nice shot! Oh.', 'You all froze.', 'One sec.', 'Can you hear me?', 'Did we win?'],
    red: ['Behind us!', "They're here!", 'They were here!', 'Get out!', "It's a trap!", 'On the left!', 'Look up!', 'Run!'],
  },
  tank: {
    plain: ["I'm going in.", 'Follow me.', 'Not moving.', 'My lane.', 'Through the wall.', 'That tickled.', 'Still here.', 'I can take it.', 'Push.', 'No.', 'Stay behind me.', 'Again.', 'Hold this.', 'Merge it.', 'Bigger shield.'],
    red: ['Behind us!', 'Get down!', "They're here!", 'Fall back!', "It's a trap!", 'On the right!', 'Incoming!', 'Look up!'],
  },
  hush: {
    plain: ['Footsteps.', "It's quiet.", 'I saw something.', 'Not yet.', 'Wait for it.', "He's low.", 'Trust me.', 'Listen.', 'I know a way.', "Someone's there.", 'There is a bug.', 'I was here.', 'Shh.', 'Left. Maybe.', 'Two steps back.'],
    red: ['Behind you.', "They're here.", "It's a trap.", 'Get out.', 'Look up.', 'Now.', 'On the left.', 'Run.'],
  },
  essay: {
    plain: ['So, funny story.', 'Let me explain.', "Here's my theory.", 'Back in season two...', 'Three reasons.', 'Long story short...', 'I made a spreadsheet.', 'As I always say...', 'Let us review that.', 'One more thing.', 'Studies show...', 'In my opinion...', 'Picture this.', 'I would refactor that.', 'Technically, no.'],
    red: ['Behind us, probably!', "It's clearly a trap!", 'They are here!', 'Everybody out!', 'On your left, team!', 'Look up, everyone!', 'Fall back, please!', 'Incoming, I believe!'],
  },
}

/** What each of them says into a microphone that is only being tested. */
export const HELLO: Record<Name, string> = {
  dash: 'Here! Go!',
  also: 'Me too!',
  um: 'Um, hi?',
  sorry: "Sorry I'm late!",
  lag: 'Am I in?',
  tank: 'Present.',
  hush: '...hi.',
  essay: 'Good evening, all.',
}

/** The name of the game is what two of them say at the same time. */
const TITLE = ['No,', 'you go.'] as const

export const lineId = (who: Name, red: boolean, i: number): string => `${who}-${red ? 'r' : 'p'}${i}`

export function textOf(id: string): string {
  const [who, rest = 'p0'] = id.split('-') as [Name | 'title', string]
  if (who === 'title') return TITLE[Number(rest)] ?? ''
  if (rest === 'hello') return HELLO[who]
  const lines = LINES[who]
  if (!lines) return ''
  return (rest[0] === 'r' ? lines.red : lines.plain)[Number(rest.slice(1))] ?? id
}

/** Until a voice has been recorded, a line is as long as it takes to read it out. */
export const guess = (who: Name, text: string, red: boolean): number =>
  Math.round((250 + 46 * text.length) * (red ? 0.86 : 1) * (CAST[who].wordy > 1 ? 1.25 : CAST[who].wordy))

/** One session's worth of things to say. Nobody repeats a line before they have run out of them. */
export function newScript(lengths: Readonly<Record<string, number>> = {}): Script {
  const used = new Map<string, number[]>()
  return (who, urgent, r) => {
    const pool = urgent ? LINES[who].red : LINES[who].plain
    const key = `${who}${urgent}`
    let left = used.get(key) ?? []
    if (left.length === 0) left = r.shuffle(pool.map((_, i) => i))
    const i = left.pop() as number
    used.set(key, left)
    const line = lineId(who, urgent, i)
    return { line, ms: lengths[line] ?? guess(who, pool[i] as string, urgent) }
  }
}

export const hello = (lengths: Readonly<Record<string, number>> = {}): Script => (who) => ({ line: `${who}-hello`, ms: lengths[`${who}-hello`] ?? guess(who, HELLO[who], false) })
