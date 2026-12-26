import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const src=readFileSync('web/app.js','utf8');
const unit=(from,to)=>src.slice(src.indexOf(from),src.indexOf(to,src.indexOf(from)+from.length));
function canvas(width=1100) {
  const screen={clientWidth:width,clientHeight:810},svg={},view={},w={companies:[],notes:[],name:'My workplace'};
  const team=Array.from({length:5},(_,i)=>({id:'om-'+i,name:'Office '+i,scope:'HQ'}));
  const context={
    svg,view,ws:()=>w,managerTeam:()=>team,
    omReports:(_,id)=>Array.from({length:20},(_,i)=>({id:id+'-'+i,name:'Team '+i,scope:'HQ'})),
    omBlocked:()=>false,omReportIssue:()=>false,esc:String,
    $:selector=>selector==='.canvas-view'?screen:svg,drawTransform:()=>{}
  };
  const methods=vm.runInNewContext(unit('let boardMode=', 'function setBoard(')+
    unit('const accents=[','function linkOffices(')+
    ';({project,unproject,nextOfficePoint,frameScene,drawOrg,mode:m=>boardMode=m})',context);
  return {...methods,view,svg,w};
}
test('2.5D and floor coordinates round trip across both axes, including negatives',()=>{
  const c=canvas();
  for (const mode of ['depth','flat']){
    c.mode(mode);
    for(let i=0;i<10000;i++){
      const x=(i*3.171-15500),y=10000*Math.sin(i);
      const p=c.project(x,y),q=c.unproject(p.x,p.y);
      assert.ok(Math.abs(q.x-x)<1e-8&&Math.abs(q.y-y)<1e-8);
    }
  }
});
test('auto-placement produces 80 disjoint office rectangles',()=>{
  const c=canvas();
  for(let i=0;i<80;i++){
    const p=c.nextOfficePoint();
    assert.ok(c.w.companies.every(b=>Math.abs(b.x-p.x)>=430||Math.abs(b.y-p.y)>=330));
    c.w.companies.push({...p,w:430,h:330});
  }
});
test('team view renders 106 selectable nodes on phones, tablets and desktops',()=>{
  for(const width of [320,390,619,620,768,1280,1920]){
    const c=canvas(width);
    c.mode('team');c.drawOrg();c.frameScene();
    assert.equal(c.svg.innerHTML.match(/class="manager-node"/g).length,106);
    assert.equal(c.svg.innerHTML.match(/data-action="quick-manager"/g).length,106);
    assert.equal(c.svg.innerHTML.match(/data-action="manager-delegate"/g).length,5);
    assert.doesNotMatch(c.svg.innerHTML,/undefined|NaN/);
    assert.ok(c.view.zoom>0);
    if(width<620)assert.ok(c.view.x+c.view.zoom*359<=width);
  }
});
test('the catalog includes the manager skill, Atlas resources and the runtime guide',()=>{
  const rows=JSON.parse(unit('const atlasIndex=', ';\nwireChats()').slice('const atlasIndex='.length));
  assert.equal(rows.filter(r=>r.kind==='Resource').length,350);
  assert.equal(rows.filter(r=>r.kind==='Skill').length,22);
  assert.equal(rows.filter(r=>r.kind==='Runtime tool').length,14);
  assert.ok(rows.some(r=>r.name==='yap-convertor'&&r.url.includes('yap-convertor/SKILL.md')));
  assert.ok(rows.every(r=>r.name&&typeof r.summary==='string'));
});
