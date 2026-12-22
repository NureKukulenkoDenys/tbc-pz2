'use strict'
const $=id=>document.getElementById(id),txt=(id,v)=>$(id).textContent=v,show=(id,v)=>$(id).hidden=!v
const eth=x=>ethers.utils.formatEther(x),parse=id=>ethers.utils.parseEther($(id).value)
const brief=a=>a.slice(0,7)+'…'+a.slice(-5)
const phases=['Активний','Цілі досягнуто','Цілі не досягнуто','Виплачено']
const errorMessages={Forbidden:'Потрібні права автора або адміністратора.',BadGoal:'Ціль має бути більшою за нуль.',BadAmount:'Внесок має бути додатним.',Closed:'Збір завершився.',WrongPhase:'Ця дія недоступна на поточному етапі.',Empty:'Внесок уже використано або його немає.',EnforcedPause:'Адміністратор призупинив операції.',BadTime:'Перевірте дедлайн.',TransferFailed:'Отримувач не прийняв кошти.',AccessControlUnauthorizedAccount:'Потрібні права адміністратора.'}
let cfg,local,provider,signer,user,fund,reward,registry,accounts=[],id=0,count=0,campaign,paused,admin,author,phase,credit,busy=false,loading=false,connected=false,last={},lastHistory='',mode=''
function status(s,style=''){txt('status',s);$('status').className=style;show('status',true)}
function error(e){
 if(e.code===4001||e.code==='ACTION_REJECTED')return 'Підпис скасовано в гаманці.'
 if(e.code==='INSUFFICIENT_FUNDS')return 'Недостатньо тестових ETH на внесок або газ.'
 const data=[e.data,e.error&&e.error.data,e.error&&e.error.error&&e.error.error.data]
 for(const x of data)for(const c of [fund,registry,reward]){
  try{const name=c.interface.parseError(typeof x==='string'?x:x.data).name;if(errorMessages[name])return errorMessages[name]}catch{}
 }
 for(const k of Object.keys(errorMessages))if(String(e.message).includes(k))return errorMessages[k]
 return e.friendly||'Операцію не виконано. Перевірте мережу, баланс і поточний стан збору.'
}
function ensure(ok,msg){if(!ok)throw {friendly:msg}}
function bind(){
 signer=provider.getSigner(user)
 const contract=k=>new ethers.Contract(cfg.contracts[k].address,cfg.contracts[k].abi,signer)
 fund=contract('Fund');reward=contract('Reward');registry=contract('Registry')
}
async function connect(wallet){
 connected=false;lock()
 if(wallet){
  ensure(window.ethereum,'Установіть MetaMask у браузері.')
  const expected='0x'+cfg.chain.toString(16)
  if(await ethereum.request({method:'eth_chainId'})!==expected){
   try{await ethereum.request({method:'wallet_switchEthereumChain',params:[{chainId:expected}]})}
   catch{throw {friendly:'Виберіть '+(local?'Hardhat 31337, RPC http://127.0.0.1:8545':'Sepolia 11155111')+' у MetaMask.'}}
  }
  await ethereum.request({method:'eth_requestAccounts'})
  provider=new ethers.providers.Web3Provider(window.ethereum,'any')
  mode='wallet'
 }else{
  ensure(local,'Підключіть MetaMask у Sepolia.')
  provider=new ethers.providers.JsonRpcProvider('http://127.0.0.1:8545')
  mode='demo'
 }
 ensure((await provider.getNetwork()).chainId===cfg.chain,'Неправильна мережа.')
 provider.pollingInterval=650
 accounts=await provider.listAccounts()
 ensure(accounts.length,'Немає доступного акаунта.')
 user=accounts[0]
 show('account',!wallet)
 $('account').options.length=0
 accounts.slice(0,3).forEach((a,i)=>$('account').add(new Option(['Акаунт 1','Акаунт 2','Акаунт 3'][i]+' · '+brief(a),a)))
 bind()
 ensure((await provider.getCode(fund.address))!=='0x','У цій мережі контракт відсутній. Перевірте розгортання.')
 connected=true
 txt('connect',wallet?'MetaMask підключено':'Підключити MetaMask')
 show('status',false)
 await update()
}
function lock(){
 document.querySelectorAll('button,select').forEach(el=>el.disabled=busy||loading&&!connected||(!connected&&el.id!=='connect'))
 if(busy||!connected)return
 $('prev').disabled=id<=1;$('next').disabled=id>=count
 $('create').disabled=paused||!author
 for(const k of ['give','withdraw','claim','refund'])$(k).disabled=paused
}
function track(k,v,desc){
 if(last[k]!==undefined&&last[k]!==v){
  const box=$('changes')
  if(!box.children.length)box.textContent=''
  const el=document.createElement('div');el.className='line';el.textContent=desc+' · '+last[k]+' → '+v;box.prepend(el)
  if(box.children.length>5)box.lastChild.remove()
 }
 last[k]=v
}
async function update(){
 if(!connected||loading)return
 loading=true
 try{
  const net=await provider.getNetwork()
  if(net.chainId!==cfg.chain){connected=false;throw {friendly:'Змініть мережу та підключіть гаманець повторно.'}}
  const [n,token,stopped,isAdmin,isAuthor,block]=await Promise.all([fund.count(),reward.balanceOf(user),fund.paused(),registry.admin(user),registry.author(user),provider.getBlock('latest')])
  count=n.toNumber();if(!id||id>count)id=count
  admin=isAdmin;author=isAuthor;paused=stopped
  txt('who',[admin?'Адміністратор':'',author?'Автор':'','Вкладник'].filter(Boolean).join(' · '))
  txt('address',brief(user)+' · Блок №'+block.number)
  txt('tokens','Винагорода: '+eth(token)+' RWD')
  track('token'+user,eth(token),'RWD '+brief(user))
  track('pause',paused?'Пауза':'Активно','Система')
  show('admin',admin);txt('pauseState',paused?'Пауза · фінансові операції зупинено':'Операції дозволені')
  txt('pause',paused?'Відновити операції':'Зупинити операції')
  txt('createNote',author?'Час рахується за блоками мережі.':'Створити збір може лише автор.')
  show('empty',!id);show('campaign',id);show('switcher',id)
  if(!id){txt('phase','Очікування');txt('guide','1 / 4　Створіть збір. Для першого прикладу залиште ціль 0,1 ETH.');return}
  ;[campaign,phase,credit]=await Promise.all([fund.campaigns(id),fund.phase(id),fund.credit(id,user)])
  const c=campaign,creator=c.creator.toLowerCase()===user.toLowerCase(),active=phase===0
  const pct=Number(c.raised.mul(10000).div(c.goal).toString())/100
  txt('number','Збір №'+id+' з '+count);txt('phase',phases[phase])
  txt('goal',eth(c.goal));txt('raised',eth(c.raised));txt('credit',eth(credit))
  txt('percent',pct+'% цілі');$('bar').style.width=Math.min(100,pct)+'%'
  txt('remaining',active?'Залишилося '+Math.ceil(Math.max(0,c.deadline.toNumber()-block.timestamp)/60)+' хв':'Збір завершено')
  txt('creator','Автор: '+brief(c.creator)+(creator?' · ви':''))
  txt('deadline','Дедлайн: '+new Date(c.deadline.toNumber()*1000).toLocaleString('uk-UA')+' · час останнього блоку')
  track('raised'+id,eth(c.raised),'Збір №'+id+' · ETH')
  track('phase'+id,phases[phase],'Збір №'+id)
  track('credit'+id+user,eth(credit),'Внесок №'+id+' · '+brief(user))
  show('contribution',active);show('jump',local&&mode==='demo'&&active)
  show('settle',!active);show('withdraw',phase===1&&creator)
  show('refund',phase===2&&!credit.isZero());show('claim',(phase===1||phase===3)&&!credit.isZero())
  txt('result',phase===2?(credit.isZero()?'Для цього акаунта немає коштів до повернення.':'Можна повернути '+eth(credit)+' ETH.'):(phase===3?'Автор отримав '+eth(c.raised)+' ETH.':'Автор може отримати '+eth(c.raised)+' ETH.')+(!credit.isZero()?' Доступно '+eth(credit)+' RWD.':''))
  txt('guide',paused?'Пауза. Адміністратор може відновити операції. Дедлайн не переноситься.':active?(c.raised.isZero()?'2 / 4　Перейдіть до акаунта вкладника та зробіть внесок.':'3 / 4　Внесок підтверджено. Зачекайте до дедлайну або перемотайте час локальної мережі.'):(phase===2?'4 / 4　Ціль не досягнута. Кожен вкладник сам повертає власні кошти.':'4 / 4　Вкладник може отримати токени RWD, а автор — зібрані кошти.'))
 }catch(e){status(error(e),'error')}finally{loading=false;lock()}
}
async function historyLog(){
 const data=await (await fetch('/events',{cache:'no-store'})).json()
 txt('indexed',data.warning||'До блоку №'+data.indexed)
 const token=JSON.stringify(data.events)
 if(token===lastHistory)return
 lastHistory=token
 const names={Created:'Створено збір',Funded:'Внесок',PaidOut:'Виплачено автору',Refunded:'Повернення',Claimed:'Видано винагороду',Transfer:'Переказ токенів',Paused:'Пауза',Unpaused:'Відновлено',RoleGranted:'Надано роль',RoleRevoked:'Роль відкликано',OwnershipTransferred:'Змінено власника',Relayed:'Газ сплатив ретранслятор'}
 $('events').textContent=''
 for(const x of data.events.slice(0,60)){
  const div=document.createElement('div');div.className='line'
  const a=x.args,donation=['Created','Funded','PaidOut','Refunded','Claimed'].includes(x.name)
  const heading=document.createElement('b'),detail=document.createElement('div')
  heading.textContent=(names[x.name]||x.name)+(donation?' №'+a[0]+' · '+eth(a[2])+(x.name==='Claimed'?' RWD':' ETH'):'')
  detail.className='muted';detail.textContent='Блок '+x.block+' · '+(donation?brief(a[1])+' · ':'')+brief(x.hash);detail.title=x.hash
  div.append(heading,detail);$('events').append(div)
 }
}
async function act(fn){
 if(busy||!connected)return
 busy=true;lock();status('Очікування підтвердження…','pending')
 try{
  while(loading)await new Promise(r=>setTimeout(r,40))
  ensure((await provider.getNetwork()).chainId===cfg.chain,'Неправильна мережа.')
  const tx=await fn()
  if(tx){
   status('Надіслано · '+brief(tx.hash)+' · очікуємо блок…','pending')
   const receipt=await tx.wait()
   const created=receipt.events.find(x=>x.event==='Created')
   if(created)id=created.args.id.toNumber()
   status('Підтверджено · блок №'+receipt.blockNumber+' · газ '+receipt.gasUsed.toString()+' · '+brief(tx.hash))
  }else status('Локальний час змінено. Перевірте підсумок збору.')
  await update()
 }catch(e){status(error(e),'error')}finally{busy=false;lock()}
}
$('create').onclick=()=>act(async()=>{
 const minutes=Number($('minutes').value)
 ensure(Number.isSafeInteger(minutes)&&minutes>0&&minutes<=525600,'Тривалість від 1 до 525600 цілих хвилин.')
 ensure(parse('target').gt(0),errorMessages.BadGoal)
 return fund.create(parse('target'),Math.max(Math.floor(Date.now()/1000),(await provider.getBlock('latest')).timestamp)+60*minutes)
})
$('give').onclick=()=>act(()=>{ensure(parse('value').gt(0),errorMessages.BadAmount);return fund.contribute(id,{value:parse('value')})})
$('jump').onclick=()=>act(async()=>{
 ensure(local&&mode==='demo','Лише локальна мережа.')
 await provider.send('evm_setNextBlockTimestamp',[campaign.deadline.toNumber()+1]);await provider.send('evm_mine',[])
})
for(const k of ['withdraw','refund','claim'])$(k).onclick=()=>act(()=>fund[k](id))
$('pause').onclick=()=>act(()=>fund.stop(!paused))
for(const k of ['grant','revoke'])$(k).onclick=()=>act(async()=>{
 const a=$('roleAddress').value.trim()
 ensure(ethers.utils.isAddress(a)&&a!==ethers.constants.AddressZero,'Некоректна адреса.')
 return registry[k+'Role'](await registry.AUTHOR(),a)
})
$('account').onchange=async()=>{while(loading)await new Promise(r=>setTimeout(r,30));user=$('account').value;bind();show('status',false);await update()}
for(const k of ['prev','next'])$(k).onclick=async()=>{if(!loading){id+=k==='prev'?-1:1;show('status',false);await update()}}
$('refresh').onclick=()=>update()
$('connect').onclick=async()=>{try{await connect(true)}catch(e){status(error(e),'error');if(local)await connect(false).then(()=>status(error(e),'error'));else lock()}}
async function init(){
 cfg=await (await fetch('config.json',{cache:'no-store'})).json()
 local=cfg.chain===31337
 txt('net',local?'Hardhat · 31337':'Sepolia · 11155111')
 for(const [k,c] of Object.entries(cfg.contracts)){
  const el=document.createElement('div');el.className='line'
  const link=document.createElement(local?'code':'a')
  link.textContent=c.address
  if(!local)link.href='https://sepolia.etherscan.io/address/'+c.address+'#code'
  el.append(k+' ',link);$('contracts').append(el)
 }
 if(window.ethereum)for(const name of ['accountsChanged','chainChanged'])ethereum.on(name,()=>{if(mode==='wallet')location.reload()})
 if(local)await connect(false)
 else{lock();txt('guide','Підключіть MetaMask до Sepolia для взаємодії з контрактами.')}
 async function tick(){if(!busy)await update();await historyLog().catch(()=>txt('indexed','Немає зв’язку'))}
 await tick();setInterval(tick,2000)
}
init().catch(e=>status(error(e),'error'))
