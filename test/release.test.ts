import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { SOURCE } from '../vite.config.ts'

const read = (file: string): string => readFileSync(file, 'utf8')
const words = (text: string): string[] => text.replace(/[#*`]/g, '').trim().split(/\s+/)
const game = read('release/no-you-go/no-you-go.html')

it('has this game in the folder for the memory stick, and not an older one', () => {
  expect(game).toContain(`content="${SOURCE}"`)
  expect(words(read('release/no-you-go/For the staff.txt'))).toEqual(words(read('booth/BOOTH.md')))
})

it('has nothing in it that could talk to a network', () => {
  expect(game.match(/\bfetch\(|XMLHttpRequest|WebSocket|EventSource|sendBeacon|RTCPeerConnection|<script[^>]+src=|<link[^>]+href="(?!data:)/g)).toBeNull()
})
