/* Offline build. Needs only Node.js 20+ */
'use strict';
const fs=require('node:fs'), crypto=require('node:crypto'), path=require('node:path');
const dir=path.resolve(__dirname,'dist');
const read=f=>fs.readFileSync(path.resolve(dir,f),'utf8').replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
function embed(s){
  return s.replace(/art\/(dust\.svg|mark\.svg|mascot\.webp|outfit-latin(?:-ext)?-wght-normal\.woff2)/g,file=>{
    const type=file.endsWith('.woff2')?'font/woff2':file.endsWith('.svg')?'image/svg+xml':'image/webp';
    return 'data:'+type+';base64,'+fs.readFileSync(path.join(dir,file)).toString('base64');
  });
}
const scripts=[];
const license=fs.readFileSync(path.join(__dirname,'LICENSE'),'utf8');
const notice=fs.readFileSync(path.join(__dirname,'NOTICE'),'utf8');
let html=read('index.html')
  .replace(/<!doctype html>/i,tag=>tag+'\n<!--\n'+notice+'\n'+license+'\n-->')
  .replace('<link rel="stylesheet" href="design.css">',()=>'<style>/* '+read('art/outfit-OFL.txt')+' */\n'+embed(read('design.css'))+'</style>')
  .replace(/<script src="([^"]+)"><\/script>/g,(tag,name)=>{
    const body=embed(read(name));
    scripts.push("'sha256-"+crypto.createHash('sha256').update(body).digest('base64')+"'");
    return '<script>'+body+'</script>';
  });
html=embed(html).replace("script-src 'self'",'script-src '+scripts.join(' '));
if(/(src|href)="(art\/|https?:|[^"]+\.js")/.test(html))throw Error('Leftover external resource');
const output=process.argv[2]||'Goygoy.html';
fs.writeFileSync(output,html);
console.log(output, Buffer.byteLength(html),'bytes');
