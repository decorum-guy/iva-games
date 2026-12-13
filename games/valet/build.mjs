import {mkdir,copyFile,readFile,writeFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
export const client=['index.html','game.mjs','rules.mjs','draw.mjs','audio.mjs','style.css','fleet.png','court.png','poster.png']
export const output=new URL('../../.qa/valet/dist/',import.meta.url)
if(import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 await mkdir(output,{recursive:true})
 for(const name of client){
  const source=new URL(name,import.meta.url),file=new URL(name,output)
  await copyFile(source,file)
  if(!(await readFile(source)).equals(await readFile(file)))throw Error(name)
 }
 // A single portable file for the shared keyboard, with no requests on file://.
 const read=name=>readFile(new URL(name,output),'utf8')
 const data=(type,bytes)=>'data:'+type+';base64,'+Buffer.from(bytes).toString('base64')
 // Embed exactly the same compressed bakes as the portal. The lossless
 // PNG sources remain available to the standalone development server.
 const webp=async name=>data('image/webp',await readFile(new URL(name+'.webp',import.meta.url)))
 const poster=await webp('poster')
 const images={court:await webp('court'),fleet:await webp('fleet')}
 const imports={}
 for(const name of ['rules','audio','draw','game']){
  const code=(await read(name+'.mjs')).replace(/from '\.\/(\w+)\.mjs'/g,"from 'valet-$1'")
    .replace("new URL('./'+key+'.png',import.meta.url)","window.rivieraImages[key]")
  imports['valet-'+name]=data('text/javascript',code)
 }
 const html=(await read('index.html')).replace('<link rel="stylesheet" href="style.css">',
   '<style>'+(await read('style.css')).replaceAll('poster.png',poster)+'</style>')
   .replace('src="poster.png"','src="'+poster+'"').replace('id="create"','id="create" hidden')
   .replace('<script type="module" src="game.mjs"></script>',
    '<script>window.rivieraImages='+JSON.stringify(images)+'</script><script type="importmap">'+JSON.stringify({imports})+'</script><script type="module">import "valet-game"</script>')
 await writeFile(new URL('../valet-offline.html',output),html)
 console.log('Verified',client.length,'client files in',output.pathname)
}
