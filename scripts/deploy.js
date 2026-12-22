const {ethers,network,artifacts}=require('hardhat'),fs=require('fs')
async function main(){
 const local=network.name==='localhost'
 if(!local&&network.name!=='sepolia')throw Error('Use localhost or sepolia')
 const [owner]=await ethers.getSigners()
 if(!owner)throw Error('Missing test signer')
 const chain=Number((await ethers.provider.getNetwork()).chainId)
 if(chain!==(local?31337:11155111))throw Error('Wrong network')
 const author=local?owner.address:(process.env.AUTHOR||owner.address)
 if(!ethers.isAddress(author)||author===ethers.ZeroAddress)throw Error('Invalid author')
 const {fund,reward,registry}=await require('./setup')(author)
 const config={chain,owner:owner.address,author,from:(await registry.deploymentTransaction().wait()).blockNumber,contracts:{}}
 for(const [name,c] of Object.entries({Registry:registry,Reward:reward,Fund:fund})){
  config.contracts[name]={address:c.target,abi:(await artifacts.readArtifact(name)).abi}
  console.log(name,c.target)
 }
 fs.writeFileSync('web/config.json',JSON.stringify(config,null,2))
 fs.writeFileSync('reports/network-'+chain+'.json',JSON.stringify({chain,author,owner:owner.address,from:config.from,...Object.fromEntries(Object.entries(config.contracts).map(([k,v])=>[k,v.address]))},null,2))
}
main().catch(e=>{console.error(e.shortMessage||e.message);process.exitCode=1})
