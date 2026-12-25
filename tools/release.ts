import { copyFileSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'

/** Everything a booth needs, in one folder that fits on any memory stick. */
const to = 'release/no-you-go'
rmSync(to, { recursive: true, force: true })
mkdirSync(to, { recursive: true })
copyFileSync('dist/index.html', `${to}/no-you-go.html`)
copyFileSync('booth/start-booth.bat', `${to}/start-booth.bat`)
copyFileSync('booth/start-booth.sh', `${to}/start-booth.sh`)
// Plain text, because a double click has to open it on any computer.
const staff = readFileSync('booth/BOOTH.md', 'utf8').replace(/^#+ /gm, '').replace(/\*\*?|`/g, '')
writeFileSync(`${to}/For the staff.txt`, staff.replaceAll('\n', '\r\n'))
writeFileSync(`${to}/Licences.txt`, [readFileSync('LICENSE', 'utf8'), 'The lettering in the game:\n', readFileSync('src/stage/caprasimo.OFL.txt', 'utf8')].join('\n').replaceAll(/\r?\n/g, '\r\n'))
for (const name of readdirSync(to)) console.log(`${(statSync(`${to}/${name}`).size / 1000).toFixed(1).padStart(7)} KB  ${name}`)
