import { numberOf } from '../src/home/number.ts'
import { BUILD } from '../vite.config.ts'
import { day } from './day.ts'

/** Links that made-up squads would take home, for the file that would be built right now: node tools/link.ts [how many] [address] */
const [count = '3', home = 'http://127.0.0.1:5199/'] = process.argv.slice(2)
const { entries } = await day(Number(count), 'link')
for (const { name, people, height, take } of entries) console.log(`${people} ${height.toFixed(1)} ${name}\n${home}#${numberOf(take, BUILD)}`)
