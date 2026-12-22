const {spawn}=require('child_process')
const cli=require.resolve('hardhat/internal/cli/cli.js')
const hh=(args,stdio='inherit')=>spawn(process.execPath,[cli,...args],{stdio})
const sleep=ms=>new Promise(r=>setTimeout(r,ms))
async function main(){
 const node=hh(['node','--hostname','127.0.0.1'],['ignore','ignore','inherit'])
 const end=()=>{node.kill();process.exit()}
 process.once('SIGINT',end);process.once('SIGTERM',end)
 node.on('exit',code=>{if(code!==null)process.exit(code||1)})
 try{
  for(let i=0;i<100;i++){
   await sleep(300)
   try{const r=await fetch('http://127.0.0.1:8545',{method:'POST',body:JSON.stringify({id:1,jsonrpc:'2.0',method:'eth_chainId',params:[]})})
   if((await r.json()).result==='0x7a69')break}catch{}
   if(i===99)throw Error('RPC failed')
  }
  if(await new Promise(r=>hh(['run','scripts/deploy.js','--network','localhost']).once('exit',r))!==0)throw Error('Deploy failed')
  require('./server')
 }catch(e){node.kill();throw e}
}
main()
