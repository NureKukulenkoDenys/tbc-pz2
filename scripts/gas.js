const fs=require('fs'),solc=require('solc'),hre=require('hardhat')
const {ethers:e,network}=hre,sign=require('./sign')
const read=p=>fs.readFileSync(p,'utf8')
async function measure(before){
 await network.provider.send('hardhat_reset')
 const [a,b,c]=await e.getSigners()
 let source=read('contracts/Fund.sol')
 if(before)source=source.replace('uint64 deadline;\n        bool paid;\n        uint128 goal;','uint128 goal;\n        uint64 deadline;\n        bool paid;')
 .replace('payable(msg.sender),deadline,false,goal,0','payable(msg.sender),goal,deadline,false,0')
 .replace('IReward public immutable','IReward public').replace('private constant CLAIM','private CLAIM')
 const input={language:'Solidity',sources:{'contracts/Fund.sol':{content:source}},settings:{optimizer:{enabled:true,runs:200},evmVersion:'paris',outputSelection:{'*':{'*':['abi','evm.bytecode.object']}}}}
 const built=JSON.parse(solc.compile(JSON.stringify(input),{import:p=>({contents:read(p.startsWith('@')?'node_modules/'+p:p)})})).contracts['contracts/Fund.sol'].Fund
 const r=await e.deployContract('Registry'),t=await e.deployContract('Reward')
 const f=await new e.ContractFactory(built.abi,built.evm.bytecode.object,a).deploy(r.target,t.target)
 const result={}
 async function record(k,tx){result[k]=Number((await (await tx).wait()).gasUsed)}
 await record('transferOwnership',t.transferOwnership(f.target))
 await record('grantRole',r.grantRole(await r.AUTHOR(),a))
 const end=2100000000
 await record('create',f.create(10,end))
 await f.create(60,end)
 await record('contribute',f.connect(b).contribute(1,{value:10}))
 await f.connect(c).contribute(1,{value:2})
 await f.connect(b).contribute(2,{value:4})
 await record('pause',f.stop(true));await record('resume',f.stop(false))
 await network.provider.send('evm_setNextBlockTimestamp',[end])
 await record('claimFor',f.claimFor(1,b,end+100,await sign(f,b,1,end+100)))
 await record('claim',f.connect(c).claim(1))
 await record('withdraw',f.withdraw(1))
 await record('refund',f.connect(b).refund(2))
 await record('revokeRole',r.revokeRole(await r.AUTHOR(),a))
 return result
}
async function main(){
 if(network.name!=='hardhat')throw Error('Local test only')
 await hre.run('compile')
 const before=await measure(true),after=await measure(false)
 const rows=Object.keys(before).map(k=>[k,before[k],after[k],before[k]-after[k]])
 console.table(rows)
 fs.writeFileSync('reports/gas.csv',['function,before,after,saved',...rows.map(r=>r.join(','))].join('\n'))
}
main().catch(e=>{console.error(e);process.exitCode=1})
