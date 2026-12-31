// Audit: every stroke a tool draws must be clickable. Run: npm run audit:tools
const H=require('./harness.cjs');const {o}=H;
const PC={channel:3,flatchannel:3,disjointchannel:3,fibchannel:3,fibtimeext:3,fibwedge:3,pitchfork:3,schiff:3,modschiff:3,inside:3,pitchfan:3,fibext:3,triangle:3,sector:3,curve:3,arc:3,rotatedrect:3,abcd:4,elliottabc:4,elliottwxy:4,doublecurve:4,xabcd:5,cypher:5,elliott12345:6,elliottabcde:6,elliottwxyxz:6,headshoulders:7,threedrives:7};
const tools=process.argv.slice(3).length?process.argv.slice(3):require('fs').readFileSync(process.argv[2]||require('path').join(__dirname,'../../src/ui/tools.js'),'utf8').match(/tools: \[([^\]]+)\]/g).flatMap(m=>m.slice(8,-1).split(',').map(s=>s.trim().replace(/"/g,'')));
const ptsFor=(t,n)=>{ if(n===2) return [{x:300,y:400},{x:560,y:220}]; if(n===3) return [{x:300,y:400},{x:560,y:220},{x:460,y:430}];
  return Array.from({length:n},(_,i)=>({x:200+i*100,y:i%2?220:400-i*8}));};
const out=[];
for(const t of tools){ if(['eraser'].includes(t)) continue;
  const n=PC[t]||2; let sh;
  try{ sh=o.build(t,ptsFor(t,n)); }catch(e){ out.push([t,'BUILD ERR '+e.message]); continue; }
  // Parallel channels: the middle line is meant to be free unless "Drag from inside" is on
  // (checked in unit/channel-arrow.test.cjs), so audit them with it on.
  if(['channel','flatchannel','disjointchannel'].includes(t)) sh.channelDragInside=true;
  H.reset(); o.state.draft=null;
  try{ o.drawShape(sh,false,false);}catch(e){ out.push([t,'RENDER ERR '+e.message.slice(0,80)]); continue; }
  const {strokes,texts}=H.get();
  let tot=0,miss=0; const missPts=[];
  for(const {s:[a,b],a:alpha} of strokes){ if(alpha===0) continue;
    const L=Math.hypot(b[0]-a[0],b[1]-a[1]); const k=Math.max(1,Math.ceil(L/20));
    for(let i=0;i<=k;i++){const x=a[0]+(b[0]-a[0])*i/k,y=a[1]+(b[1]-a[1])*i/k; if(x<5||x>995||y<5||y>595) continue; tot++; if(!o.hitTest(sh,x,y)){miss++; if(missPts.length<3)missPts.push([Math.round(x),Math.round(y)]);}}}
  out.push([t, tot?`${(100*(tot-miss)/tot).toFixed(0)}% clickable (${miss}/${tot} miss) ${missPts.length?'e.g. '+JSON.stringify(missPts):''}`:'(no strokes)']);
}
// Ghost feed draws random wicks around its path: tolerate a little.
const MIN_PCT={ghostfeed:85};
let bad=0;
for(const [t,r] of out){ console.log(t.padEnd(16),r); const m=/^(\d+)% clickable/.exec(r); if(/ERR/.test(r)||(m&&+m[1]<(MIN_PCT[t]??100))){bad++;console.log('  ^ REGRESSION');} }
if(bad){console.log(`${bad} tool(s) draw parts that cannot be clicked`);process.exitCode=1;}
