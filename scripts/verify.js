const hre=require('hardhat')
async function main(){
 if(hre.network.name!=='sepolia')throw Error('Sepolia only')
 const c=require('../reports/network-11155111.json')
 for(const k of ['Registry','Reward','Fund']){
  try{await hre.run('verify:verify',{address:c[k],constructorArguments:k==='Fund'?[c.Registry,c.Reward]:[]})
   console.log('https://sepolia.etherscan.io/address/'+c[k]+'#code')
  }catch(e){console.error(k,e.message);process.exitCode=1}
 }
}
main()
