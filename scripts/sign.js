const {ethers}=require('hardhat')
module.exports=async function sign(fund,signer,id,until){
 const user=signer.address
 const domain={name:'Fund',version:'1',chainId:(await ethers.provider.getNetwork()).chainId,verifyingContract:fund.target}
 const types={Claim:['id','user','nonce','until'].map(name=>({name,type:name==='user'?'address':'uint256'}))}
 return signer.signTypedData(domain,types,{id,user,nonce:await fund.nonces(user),until})
}
