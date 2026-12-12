import {mkdirSync,copyFileSync} from 'node:fs'
mkdirSync('public/stockfish',{recursive:true})
for(const ext of ['js','wasm']){
  const file='stockfish-19-lite-single.'+ext
  copyFileSync('node_modules/stockfish/bin/'+file,'public/stockfish/'+file)
}
