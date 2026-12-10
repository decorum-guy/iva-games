import {build} from 'vite'
import {fileURLToPath} from 'node:url'
import {mkdir} from 'node:fs/promises'
import {spawn} from 'node:child_process'
const root=fileURLToPath(new URL('../../../..',import.meta.url))
process.chdir(root)
await mkdir('.qa/signal-runner',{recursive:true})
await build({configFile:false,build:{outDir:'.qa/signal-runner',emptyOutDir:true,lib:{entry:'games/chess/signal/scripts/balance-runner.ts',formats:['es'],fileName:()=> 'balance.mjs'},rolldownOptions:{external:['node:fs']},minify:false}})
const child=spawn(process.execPath,['.qa/signal-runner/balance.mjs'],{stdio:'inherit'});child.on('exit',code=>process.exitCode=code??1)
