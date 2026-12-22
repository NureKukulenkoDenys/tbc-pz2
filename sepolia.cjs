// Run from the PZ2 folder with node sepolia.cjs. No wallet key is required.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto')
process.chdir(__dirname)
const {ethers:e}=require('ethers'),express=require('express')
const rpcURL=require('dotenv').parse(fs.readFileSync('.env')).SEPOLIA_RPC
const chain=11155111, origin='http://127.0.0.1:8122', token=crypto.randomBytes(24).toString('hex')
const names=['Registry','Reward','Fund']
const file='reports/sepolia-progress.json'
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'))
function save(p,obj){
 const data=JSON.stringify(obj,null,2)
 if(fs.existsSync(p)&&fs.readFileSync(p,'utf8')===data)return
 fs.writeFileSync(p+'.tmp',data)
 fs.renameSync(p+'.tmp',p)
}
function check(ok,msg){if(!ok)throw Error(msg)}
const abi={}
let rpc,progress={done:[],addresses:{}}
const labels=['Створити Registry','Створити Reward','Створити Fund','Передати право випуску RWD контракту Fund','Надати своєму акаунту роль автора']
async function build(){
 const a=progress.addresses, i=progress.done.length
 if(i<3){
  const art=abi[names[i]]
  const factory=new e.ContractFactory(art.abi,art.bytecode)
  const args=i===2?[a.Registry,a.Reward]:[]
  return {from:progress.owner,data:(await factory.getDeployTransaction(...args)).data,value:'0x0'}
 }
 if(i===3)return {from:progress.owner,to:a.Reward,value:'0x0',data:new e.Interface(abi.Reward.abi).encodeFunctionData('transferOwnership',[a.Fund])}
 if(i===4)return {from:progress.owner,to:a.Registry,value:'0x0',data:new e.Interface(abi.Registry.abi).encodeFunctionData('grantRole',[e.id('AUTHOR'),progress.owner])}
 return null
}
async function finish(){
 const a=progress.addresses
 const c=k=>new e.Contract(a[k],abi[k].abi,rpc)
 check(await c('Reward').owner()===a.Fund&&await c('Fund').registry()===a.Registry&&await c('Fund').reward()===a.Reward&&await c('Registry').author(progress.owner)&&await c('Registry').admin(progress.owner),'Перевірка прав або адрес не пройшла. Оновіть стан.')
 const owner=progress.owner,base={chain,owner,author:owner,from:progress.from}
 const contracts=Object.fromEntries(names.map(k=>[k,{address:a[k],abi:abi[k].abi}]))
 if(fs.existsSync('web/config.json')&&!fs.existsSync('reports/config-before-sepolia.json'))fs.copyFileSync('web/config.json','reports/config-before-sepolia.json')
 save('reports/network-'+chain+'.json',{...base,...a})
 save('web/config.json',{...base,contracts})
}
async function action({account,hash,step}){
 const owner=e.getAddress(account)
 check(Number(await rpc.send('eth_chainId',[]))===chain,'RPC не в мережі Sepolia')
 check(!progress.owner||progress.owner===owner,'Потрібен акаунт '+progress.owner)
 progress.owner=owner
 if(hash){
  check(e.isHexString(hash,32)&&step===progress.done.length&&step<5,'Оновіть стан перед наступним кроком')
  check(!progress.pending||hash===progress.pending,'Інша транзакція вже очікує підтвердження')
  progress.pending=hash;save(file,progress)
 }
 if(progress.pending){
  const h=progress.pending, receipt=await rpc.getTransactionReceipt(h)
  if(receipt){
   const actual=await rpc.getTransaction(h), expected=await build()
   check(actual&&actual.from===owner&&actual.to===(expected.to||null)&&actual.data===expected.data&&actual.value===0n,'Дані транзакції відрізняються. Перевірте хеш у Sepolia Etherscan.')
   delete progress.pending
   if(receipt.status!==1){save(file,progress);throw Error('Транзакція відхилена мережею. Перевірте комісію.')}
   const i=progress.done.length
   if(i<3)progress.addresses[names[i]]=receipt.contractAddress
   if(!i)progress.from=receipt.blockNumber
   progress.done.push(h);save(file,progress)
  }
 }
 const i=progress.done.length
 if(i===5)await finish()
 const tx=progress.pending?null:await build()
 const balance=e.formatEther(await rpc.getBalance(owner))
 return {i,tx,balance,addresses:progress.addresses,pending:progress.pending,done:progress.done}
}
function page(){
return `<!DOCTYPE html><html lang="uk"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ПЗ №2 · Sepolia</title>
<style>body{background:#eef3fa;color:#182e4c;font:16px/1.5 system-ui;max-width:760px;margin:5vh auto;padding:15px}main{background:white;padding:28px;border-radius:20px}button{font:inherit;border:0;background:#2155cc;color:white;padding:12px 18px;border-radius:10px;cursor:pointer;margin:4px}button:disabled{opacity:.5}li{padding:6px}#msg{padding:14px;background:#e7f1ff;border-radius:8px}#info,#msg,#list{overflow-wrap:anywhere}a{color:#097358}small{color:#435873}</style>
<main><small>ПЗ №2 · Ethereum Sepolia · 11155111</small><h1>Розгортання «Спільної цілі»</h1>
<p>Автор і адміністратор — вибраний тестовий акаунт. Кожна операція має суму 0 ETH. Оплачується лише газ Sepolia.</p>
<button id="connect">Підключити MetaMask</button><button id="refresh" hidden>Оновити стан</button><p id="info"></p>
<ol id="list"></ol><p id="msg">Підключення гаманця не надсилає транзакцій.</p><button id="send" hidden></button>
<p><small>Не змінюйте акаунт під час розгортання. Якщо транзакція очікує, не надсилайте її повторно. Сторінка не запитує секретну фразу чи ключ.</small></p></main>
<script>
const $=id=>document.getElementById(id),labels=${JSON.stringify(labels)},key='${token}'
let account,s,timer,busy=false
async function wallet(method,params=[]){return window.ethereum.request({method,params})}
async function perform(kind){
 if(busy)return;busy=true;clearTimeout(timer)
 for(const b of document.querySelectorAll('button'))b.disabled=true
 try{
 if(!window.ethereum)throw Error('Відкрийте сторінку у браузері з MetaMask.')
 if(kind==='connect'){
  account=(await wallet('eth_requestAccounts'))[0]
  if(Number(await wallet('eth_chainId'))!==11155111)await wallet('wallet_switchEthereumChain',[{chainId:'0xaa36a7'}])
 }
 if(Number(await wallet('eth_chainId'))!==11155111)throw Error('Виберіть Ethereum Sepolia.')
 if((await wallet('eth_accounts'))[0]?.toLowerCase()!==account.toLowerCase())throw Error('Змінився акаунт. Підключіться повторно.')
 $('refresh').hidden=false
 let hash,step
 const storage='fund-sepolia-'+account.toLowerCase()
 if(kind==='send'){
  if(!s?.tx||localStorage.getItem(storage))throw Error('Оновіть стан.')
  step=s.i
  $('msg').textContent='Перевірте мережу, суму й комісію в MetaMask.'
  hash=await wallet('eth_sendTransaction',[{...s.tx,chainId:'0xaa36a7'}])
  localStorage.setItem(storage,JSON.stringify({hash,step}))
 }
 $('send').hidden=true
 $('msg').textContent='Перевірка мережі…'
 async function request(data){
  const r=await fetch('/check',{method:'POST',headers:{'Content-Type':'application/json','X-Session':key},body:JSON.stringify({account,...data})})
  const x=await r.json();if(x.error){if(x.error.startsWith('Транзакція відхилена мережею'))localStorage.removeItem(storage);throw Error(x.error)};return x
 }
 const pending=JSON.parse(localStorage.getItem(storage)||'null')
 if(pending&&!hash){
  s=await request({})
  if(s.pending===pending.hash||s.done.includes(pending.hash))localStorage.removeItem(storage)
  else if(s.i===pending.step){hash=pending.hash;step=pending.step}
  else throw Error('Перевірте попередню операцію в Etherscan.')
 }
 s=await request({hash,step})
 if(hash)localStorage.removeItem(storage)
 $('info').textContent=account+' · '+s.balance+' Sepolia ETH'
 $('list').innerHTML=labels.map((x,i)=>'<li>'+x+(s.done[i]?' · <a target="_blank" rel="noopener" href="https://sepolia.etherscan.io/tx/'+s.done[i]+'">Підтверджено</a>':'')+'</li>').join('')
 if(s.pending){$('msg').textContent='Очікуємо підтвердження '+s.pending;timer=setTimeout(()=>perform('refresh'),5000)}
 else if(s.i===5){$('msg').textContent='Готово. Підтверджено 5 із 5. Адреси та права перевірено. Зупиніть цей сервер через Ctrl+C і виконайте npm run web.'}
 else{$('msg').textContent='Підтверджено '+s.i+' із 5. Наступний крок виконайте окремою кнопкою.';$('send').textContent=labels[s.i];$('send').hidden=false}
 }catch(e){$('msg').textContent=e.code===4001?'Запит скасовано. Оновіть стан.':e.message}
 finally{busy=false;for(const b of document.querySelectorAll('button'))b.disabled=false}
}
for(const id of ['connect','send','refresh'])$(id).onclick=()=>perform(id)
</script></html>`
}
async function start(){
 check(rpcURL&&rpcURL.startsWith('https://'),'Задайте SEPOLIA_RPC у .env')
 rpc=new e.JsonRpcProvider(rpcURL,chain,{staticNetwork:true})
 check(Number(await rpc.send('eth_chainId',[]))===chain,'Перевірте Sepolia RPC')
 for(const k of names)abi[k]=read('artifacts/contracts/'+k+'.sol/'+k+'.json')
 fs.mkdirSync('reports',{recursive:true})
 if(fs.existsSync(file))progress=read(file)
 else check(!fs.existsSync('reports/network-'+chain+'.json'),'Уже є розгортання Sepolia. Перевірте reports.')
 const app=express();let lock=false
 app.use((req,res,next)=>{if(req.headers.host!=='127.0.0.1:8122')return res.sendStatus(403);res.set({'Cache-Control':'no-store','X-Frame-Options':'DENY'});next()})
 app.get('/',(req,res)=>res.send(page()))
 app.post('/check',express.json(),async(req,res)=>{
  if(req.headers.origin!==origin||req.headers['x-session']!==token)return res.sendStatus(403)
  if(lock)return res.json({error:'Зачекайте та оновіть стан.'})
  lock=true
  try{res.json(await action(req.body))}catch(err){res.json({error:err.shortMessage||err.message})}finally{lock=false}
 })
 app.listen(8122,'127.0.0.1',()=>console.log('Sepolia 11155111 · '+origin))
}
start().catch(err=>{console.error(err.shortMessage||err.message);process.exit(1)})
