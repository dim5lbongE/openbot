const fs=require('node:fs'), path=require('node:path');
const read=file=>fs.readFileSync(path.join(__dirname,file),'utf8');
function build(){
  const source=read('../chajabot.js');
  const shared=['dualUser','sameCreator','findButton'].map(name=>{
    const start=source.indexOf('function '+name+'(');
    const end=source.indexOf('\n}',start);
    if(start<0 || end<0) throw Error('Missing adapter helper '+name);
    return source.slice(start,end+2);
  });
  return [read('example.js'),read('index.js'),...shared,read('android.js')].join('\n');
}
if(require.main===module) fs.writeFileSync(path.join(__dirname,'openbot.chajabot.js'),build());
module.exports=build;
