const {ethers}=require('hardhat')
module.exports=async function setup(author){
 const registry=await ethers.deployContract('Registry')
 const reward=await ethers.deployContract('Reward')
 await Promise.all([registry.waitForDeployment(),reward.waitForDeployment()])
 const fund=await ethers.deployContract('Fund',[registry.target,reward.target])
 await fund.waitForDeployment()
 const ownership=await (await reward.transferOwnership(fund.target)).wait()
 const grant=await (await registry.grantRole(await registry.AUTHOR(),author)).wait()
 return {registry,reward,fund,ownership,grant}
}
