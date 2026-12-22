require('dotenv').config()
require('@nomicfoundation/hardhat-ethers')
require('@nomicfoundation/hardhat-chai-matchers')
require('@nomicfoundation/hardhat-verify')
require('solidity-coverage')
const {subtask}=require('hardhat/config')
const {TASK_COMPILE_SOLIDITY_GET_SOLC_BUILD}=require('hardhat/builtin-tasks/task-names')
subtask(TASK_COMPILE_SOLIDITY_GET_SOLC_BUILD).setAction(async()=>({
 compilerPath:require.resolve('solc/soljson.js'),isSolcJs:true,version:'0.8.26',longVersion:require('solc').version()
}))
module.exports={
 solidity:{version:'0.8.26',settings:{optimizer:{enabled:true,runs:200},evmVersion:'paris'}},
 networks:{localhost:{url:'http://127.0.0.1:8545',chainId:31337},
 sepolia:{url:process.env.SEPOLIA_RPC||'http://127.0.0.1:1',chainId:11155111,accounts:process.env.TEST_KEY?[process.env.TEST_KEY]:[]}},
 etherscan:{apiKey:process.env.ETHERSCAN_API_KEY||''}
}
