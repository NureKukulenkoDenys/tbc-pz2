require('dotenv').config()
const express=require('express'),{ethers}=require('ethers'),path=require('path')
const config=require('../web/config.json'),app=express()
const rpc=new ethers.JsonRpcProvider(config.chain===31337?'http://127.0.0.1:8545':process.env.SEPOLIA_RPC)
let cursor=config.from,events=[],indexing=false,warning=''
const items=Object.values(config.contracts)
const interfaces=Object.fromEntries(items.map(x=>[x.address.toLowerCase(),new ethers.Interface(x.abi)]))
async function index(){
 if(indexing)return
 indexing=true
 try{
  if(Number((await rpc.getNetwork()).chainId)!==config.chain)throw Error()
  const head=Number(await rpc.send("eth_blockNumber",[]))
  if(cursor>head)return
  const toBlock=Math.min(cursor+499,head)
  const logs=await rpc.getLogs({address:items.map(x=>x.address),fromBlock:cursor,toBlock})
  for(const l of logs){
   const x=interfaces[l.address.toLowerCase()].parseLog(l)
   if(x)events.unshift({block:l.blockNumber,name:x.name,args:Array.from(x.args).map(String),hash:l.transactionHash})
  }
  events=events.slice(0,250);cursor=toBlock+1;warning=''
 }catch{warning='Історія тимчасово недоступна'}finally{indexing=false}
}
app.get('/events',(req,res)=>res.json({events,warning,indexed:cursor-1}))
app.get('/ethers.js',(req,res)=>res.sendFile(path.resolve('node_modules/ethers5/dist/ethers.umd.min.js')))
app.use(express.static('web',{etag:false,maxAge:0}))
app.listen(8101,'127.0.0.1',()=>console.log('Відкрийте http://127.0.0.1:8101/'))
index();setInterval(index,900)
