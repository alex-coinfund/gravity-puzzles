// Optional offline export. No build step is needed to play index.html.
const fs=require('node:fs')
const source=fs.existsSync(__dirname+'/dist/index.html')?__dirname+'/dist':__dirname
const read=file=>fs.readFileSync(source+'/'+file,'utf8')
const standalone=read('index.html')
 .replace('<link rel="stylesheet" href="style.css">',()=>'<style>'+read('style.css')+'</style>')
 .replace(/<script src="([a-z]+\.js)"><\/script>/g,(_,file)=>'<script>'+read(file)+'</script>')
fs.writeFileSync(__dirname+'/The-Slingshot.html',standalone)
