// Rebuild the six game exports and the contact table from the same sculpture.
import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { resolve } from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const game = fileURLToPath(new URL('../', import.meta.url))
const executable = process.env.BLENDER ?? [
  resolve(homedir(), 'Applications/Blender.app/Contents/MacOS/Blender'),
  '/Applications/Blender.app/Contents/MacOS/Blender',
].find(existsSync) ?? 'blender'
const blender = (script, args=[]) => execFileSync(executable, ['-b','--python-exit-code','1','-P',resolve(game,'art',script),'--',...args], {cwd:game,stdio:'inherit'})

blender('sculpt.py',process.argv.slice(2))
blender('photograph.py',['--portraits','--output',resolve(game,'public/assets/overdrive/portraits')])
blender('photograph.py',['--catalogue','--output',resolve(game,'art')])
execFileSync(process.execPath,[resolve(game,'scripts/bake-finale-contacts.mjs')],{cwd:game,stdio:'inherit'})
