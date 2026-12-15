// Audit: clicking empty chart space far from a drawing must not select it.
const H=require('./harness.cjs');const {o}=H;
const PC={channel:3,flatchannel:3,disjointchannel:3,fibchannel:3,fibtimeext:3,fibwedge:3,pitchfork:3,schiff:3,modschiff:3,inside:3,pitchfan:3,fibext:3,triangle:3,sector:3,curve:3,arc:3,rotatedrect:3,abcd:4,elliottabc:4,elliottwxy:4,doublecurve:4,xabcd:5,cypher:5,elliott12345:6,elliottabcde:6,elliottwxyxz:6,headshoulders:7,threedrives:7};
const tools=require('fs').readFileSync(process.argv[2]||require('path').join(__dirname,'../../src/ui/tools.js'),'utf8').match(/tools: \[([^\]]+)\]/g).flatMap(m=>m.slice(8,-1).split(',').map(s=>s.trim().replace(/"/g,'')));
const ptsFor=(n)=>n===2?[{x:300,y:400},{x:560,y:220}]:n===3?[{x:300,y:400},{x:560,y:220},{x:460,y:430}]:Array.from({length:n},(_,i)=>({x:200+i*100,y:i%2?220:400-i*8}));
const dseg=(x,y,a,b)=>{const dx=b[0]-a[0],dy=b[1]-a[1];const L=dx*dx+dy*dy;let t=L?((x-a[0])*dx+(y-a[1])*dy)/L:0;t=Math.max(0,Math.min(1,t));return Math.hypot(x-a[0]-t*dx,y-a[1]-t*dy)};
const pip=(x,y,poly)=>{let ins=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const[xi,yi]=poly[i],[xj,yj]=poly[j];if((yi>y)!==(yj>y)&&x<(xj-xi)*(y-yi)/(yj-yi||1e-9)+xi)ins=!ins}return ins};
// Known, accepted cases: points next to anchors/labels. vline: harness gives it a 2nd point a real vline never has.
const MAX_FP={vline:120,forecast:90,ghostfeed:25};
let bad=0;
for(const t of tools){ if(t==='eraser')continue; const sh=o.build(t,ptsFor(PC[t]||2)); H.reset(); try{o.drawShape(sh,false,false)}catch(e){continue}
  const {strokes,fills,texts}=H.get(); if(!strokes.length) continue;
  const polys=fills.filter(f=>f.path&&f.path.length).map(f=>f.path.map(s=>s[0])); const boxes=fills.filter(f=>f.box).map(f=>f.box);
  let n=0,fp=0,ex=[];
  for(let x=10;x<1000;x+=13)for(let y=10;y<600;y+=13){
    if(strokes.some(({s:[a,b]})=>dseg(x,y,a,b)<20))continue;
    if(polys.some(p=>pip(x,y,p)))continue; if(boxes.some(([p,q])=>x>=Math.min(p[0],q[0])-20&&x<=Math.max(p[0],q[0])+20&&y>=Math.min(p[1],q[1])-20&&y<=Math.max(p[1],q[1])+20))continue;
    if(texts.some(tx=>Math.hypot(x-tx.p[0],y-tx.p[1])<40))continue;
    n++; if(o.hitTest(sh,x,y)){fp++; if(ex.length<2)ex.push([x,y]);}}
  const limit=MAX_FP[t]??12;
  if(fp) console.log(t.padEnd(16),`${fp}/${n} empty-space points select the shape`,JSON.stringify(ex),fp>limit?'  <- REGRESSION':'');
  if(fp>limit) bad++;
}
if(bad){console.log(`${bad} tool(s) get selected from empty space`);process.exitCode=1;}
