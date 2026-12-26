const {readFileSync}=require('node:fs'),assert=require('node:assert/strict'),vm=require('node:vm');
const html=readFileSync(process.argv[2]||'web/yap.html','utf8');
const code=html.includes('src="yap.js"')?readFileSync('web/yap.js','utf8'):html;
const s=code.slice(code.indexOf('const TOOLKIT'),code.indexOf('async function callProvider'));
const {localTranslate,PRESETS,knownTools,analyze,TEMPLATE,parseBrief}=vm.runInNewContext(s+';({localTranslate,PRESETS,knownTools,analyze,TEMPLATE,parseBrief})');
const samples=[...PRESETS.map(p=>p.text),'make it realistic','glow neon','make it not lag','enemies not dumb find me','stuff breaks crashes real','big world endless','pixel art but lit','edit it later easily','a book','Create a UI, make it accessible and responsive','a wet road and smooth camera','Make me 250 different vehicles on the same wet road','Draw a 320x180 game with no bloom','make a mobile friendly app with no neon','a short clip','An endless loop', '<img src=x onerror=alert(1)>'];
let count=0;
for(const tool of [...knownTools,'Auto-detect'])for(const creativity of ['Keep My Idea Exactly','Fill Blanks For Me','Go Wild'])for(const raw of samples){
 const r=localTranslate(raw,{tool,creativity});
 assert.ok(r.simple&&r.intent&&r.technical);
 assert.equal(r.words.length,5);
 assert.equal(new Set(r.words.map(w=>w.term)).size,5);
 assert(r.words.every(w=>r.technical.toLowerCase().includes(w.term.toLowerCase())));
 if(creativity.startsWith('Keep'))assert(!r.technical.includes('[DEFAULT:'));
 if(creativity==='Go Wild')assert(r.technical.includes('Optional variation'));
 if(raw.includes('320x180'))assert(!r.technical.includes('480x270'));
 count++;
}
const both={tool:'Auto-detect',creativity:'Fill Blanks For Me'};
for(const [i,k] of ['normal map','emissive material','GPU instancing','pathfinding','Jolt Physics','FastNoiseLite','480x270','transforms'].entries())assert(localTranslate(samples[i+3],both).technical.includes(k),k);
const r=localTranslate(samples[1],both);
for(const k of ['50','Kerala','Instagram','plastic','Blender','Sand3D','dirt','tail lights'])assert(r.simple.includes(k)&&r.technical.includes(k),k);
assert(!r.technical.includes('with .'));
assert(!parseBrief(TEMPLATE).goal);
assert(!analyze('a desk without neon or bloom',both).concepts.some(c=>c.id==='glow'));
assert(!localTranslate('make a glowing pixel art game with no bloom',both).technical.includes('controlled bloom'));
assert(localTranslate('a pixel game in Godot at 60 fps',both).technical.includes('16.67'));
console.log(count,'combinations passed, plus mapping, template, negation and timing checks');

