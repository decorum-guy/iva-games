import {createServer} from 'node:http'
import {mkdir,readFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {lobby} from './local.mjs'
import {client,output} from './build.mjs'
const port=Number(process.env.VALET_PORT||46139),host='127.0.0.1:'+port,dir=new URL('../../.qa/valet/',import.meta.url)
await mkdir(dir,{recursive:true})
const api=lobby(fileURLToPath(new URL('preview.sqlite',dir)))
const types={html:'text/html',mjs:'text/javascript',css:'text/css',png:'image/png'}
createServer(async(req,res)=>{
 res.setHeader('X-Content-Type-Options','nosniff')
 res.setHeader('Cache-Control','no-store')
 if(req.headers.host!==host)return res.writeHead(403).end()
 if(req.url==='/api/valet'&&req.method==='POST'&&req.headers.origin==='http://'+host){
  res.setHeader('Content-Type','application/json')
  try{
   let text=''
   for await(const part of req){text+=part;if(text.length>4096)throw Error()}
   res.end(JSON.stringify(api(JSON.parse(text))))
  }catch(e){res.writeHead(e.statusCode??400).end(JSON.stringify({error:e.statusCode?e.code:'INVALID'}))}
  return
 }
 const path=req.url==='/'?'index.html':req.url.slice(1)
 if(!client.includes(path))return res.writeHead(404).end()
 try{
  const file=await readFile(new URL(path,process.argv.includes('--built')?output:import.meta.url))
  res.writeHead(200,{'Content-Type':types[path.split('.').pop()]})
  res.end(file)
 }catch{res.writeHead(404).end()}
}).listen(port,'127.0.0.1',()=>console.log('http://'+host+'/'))
