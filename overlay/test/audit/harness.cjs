// Renders every tool on a recording canvas and checks that what is drawn is clickable.
const fs=require('fs'),vm=require('vm');
const dir=process.env.SRC||require('path').join(__dirname,'../../src');
const FX_NAMES=require('./fx-names.cjs');
const files=['core/state.js','core/tv_sync.js','core/alerts.js','core/trade_math.js','core/sessions.js','core/actions.js','features/core.js','features/alerts_multi.js','features/countdown.js','features/shortcut_sheet.js','features/journal.js','features/prop.js','features/trade_board.js','features/measure_plus.js','features/fvg_ob.js','features/mtf_layers.js','features/setups_palette.js','features/practice_report.js','features/bg_prices.js','ui/templates.js','draw/hit.js','draw/render_helpers.js','draw/render.js','draw/ruler.js'];
const src=files.map(f=>fs.readFileSync(dir+'/'+f,'utf8')).join('\n');
let strokes=[],fills=[],path=[],cur=null,start=null,texts=[],strokeColors=[];
const T={};
const seg=(a,b)=>path.push([a,b]);
const sampleArc=(cx,cy,rx,ry,rot,a0,a1,ccw)=>{let s=a0,e=a1;if(ccw){[s,e]=[a1,a0]} if(e<s)e+=Math.PI*2; const n=40;let prev=null;for(let i=0;i<=n;i++){const t=s+(e-s)*i/n;const p=[cx+rx*Math.cos(t)*Math.cos(rot)-ry*Math.sin(t)*Math.sin(rot),cy+rx*Math.cos(t)*Math.sin(rot)+ry*Math.sin(t)*Math.cos(rot)];if(prev)seg(prev,p);else if(cur)seg(cur,p);prev=p;}cur=prev;};
let tf=[1,0,0,1,0,0];
const ap=(x,y)=>[tf[0]*x+tf[2]*y+tf[4],tf[1]*x+tf[3]*y+tf[5]];
const stack=[];
const ctx=new Proxy(T,{get:(t,k)=>{
 const f={beginPath:()=>{path=[];cur=null},moveTo:(x,y)=>{cur=ap(x,y);start=cur},lineTo:(x,y)=>{const p=ap(x,y);if(cur)seg(cur,p);cur=p},closePath:()=>{if(cur&&start)seg(cur,start);cur=start},
  rect:(x,y,w,h)=>{const q=[ap(x,y),ap(x+w,y),ap(x+w,y+h),ap(x,y+h)];for(let i=0;i<4;i++)seg(q[i],q[(i+1)%4])},
  roundRect:(x,y,w,h)=>{const q=[ap(x,y),ap(x+w,y),ap(x+w,y+h),ap(x,y+h)];for(let i=0;i<4;i++)seg(q[i],q[(i+1)%4])},
  strokeRect:(x,y,w,h)=>{const q=[ap(x,y),ap(x+w,y),ap(x+w,y+h),ap(x,y+h)];for(let i=0;i<4;i++)strokes.push({s:[q[i],q[(i+1)%4]],a:t.globalAlpha})},
  fillRect:(x,y,w,h)=>fills.push({box:[ap(x,y),ap(x+w,y+h)],fill:t.fillStyle,a:t.globalAlpha}),
  arc:(cx,cy,r,a0,a1,ccw)=>{const c=ap(cx,cy);sampleArc(c[0],c[1],r*Math.hypot(tf[0],tf[1]),r*Math.hypot(tf[0],tf[1]),0,a0,a1,ccw)},
  ellipse:(cx,cy,rx,ry,rot,a0,a1,ccw)=>{const c=ap(cx,cy);sampleArc(c[0],c[1],rx,ry,rot+Math.atan2(tf[1],tf[0]),a0,a1,ccw)},
  quadraticCurveTo:(x1,y1,x,y)=>{const p0=cur,p1=ap(x1,y1),p2=ap(x,y);let prev=p0;for(let i=1;i<=20;i++){const u=i/20;const p=[(1-u)**2*p0[0]+2*(1-u)*u*p1[0]+u*u*p2[0],(1-u)**2*p0[1]+2*(1-u)*u*p1[1]+u*u*p2[1]];seg(prev,p);prev=p}cur=p2},
  bezierCurveTo:(x1,y1,x2,y2,x,y)=>{const p0=cur,p1=ap(x1,y1),p2=ap(x2,y2),p3=ap(x,y);let prev=p0;for(let i=1;i<=24;i++){const u=i/24,v=1-u;const p=[v**3*p0[0]+3*v*v*u*p1[0]+3*v*u*u*p2[0]+u**3*p3[0],v**3*p0[1]+3*v*v*u*p1[1]+3*v*u*u*p2[1]+u**3*p3[1]];seg(prev,p);prev=p}cur=p3},
  stroke:()=>{strokeColors.push(t.strokeStyle);for(const s of path)strokes.push({s,a:t.globalAlpha,stroke:t.strokeStyle,w:t.lineWidth})},fill:()=>{fills.push({path:path.slice(),fill:t.fillStyle,a:t.globalAlpha})},
  fillText:(txt,x,y)=>texts.push({txt,p:ap(x,y),a:t.globalAlpha,fill:t.fillStyle,font:t.font}),measureText:(s)=>({width:String(s).length*7}),
  save:()=>stack.push(tf.slice()),restore:()=>{tf=stack.pop()||[1,0,0,1,0,0]},
  translate:(x,y)=>{tf[4]+=tf[0]*x+tf[2]*y;tf[5]+=tf[1]*x+tf[3]*y},
  rotate:(r)=>{const c=Math.cos(r),s=Math.sin(r);tf=[tf[0]*c+tf[2]*s,tf[1]*c+tf[3]*s,-tf[0]*s+tf[2]*c,-tf[1]*s+tf[3]*c,tf[4],tf[5]]},
  scale:(a,b)=>{tf[0]*=a;tf[1]*=a;tf[2]*=b;tf[3]*=b},setTransform:()=>{tf=[1,0,0,1,0,0]},resetTransform:()=>{tf=[1,0,0,1,0,0]},
  setLineDash:()=>{},getLineDash:()=>[],clip:()=>{},createLinearGradient:()=>({addColorStop(){}}),createPattern:()=>null};
 if(k in f) return f[k]; if(k in t) return t[k]; return ()=>{};},set:(t,k,v)=>{t[k]=v;return true}});
const noop=()=>{};
const U=new Proxy(function(){},{get:(t,k)=>k===Symbol.toPrimitive?()=>'':(k==='then'||k===Symbol.iterator)?undefined:k==='length'?0:U,apply:()=>U,construct:()=>U,has:()=>true});
const mkStub=(over)=>new Proxy(over,{get:(t,k)=>k in t?t[k]:U});
const bar=(i)=>{const c=100+10*Math.sin(i/6);return [1.7e9+i*3600,c-1,c+3,c-3,c,1000+500*Math.sin(i)];};
const tvStub={ts:{coordinateToFloatIndex:x=>x/10,indexToCoordinate:i=>i*10,width:()=>1000,isEmpty:()=>false,visibleBarsStrictRange:()=>({firstBar:()=>0,lastBar:()=>99})},
  series:{bars:()=>({valueAt:i=>(i>=0&&i<100?bar(i):null),size:()=>100,firstIndex:()=>0,lastIndex:()=>99,first:()=>({index:0,value:bar(0)}),last:()=>({index:99,value:bar(99)})}),priceScale:()=>null,firstValue:()=>100},
  ps:{priceToCoordinate:p=>600-(p-60)*6,coordinateToPrice:y=>60+(600-y)/6},fv:100};
const base={ctx,chartRect:{width:1000,height:600,left:0,top:0},Math,JSON,Set,Map,WeakMap,Promise,setTimeout,clearTimeout,setInterval:()=>0,clearInterval:()=>{},RegExp,Error,Boolean,Array,Object,Number,String,Date,console,Intl,isFinite,parseFloat,parseInt,Infinity,NaN,
  window:mkStub({devicePixelRatio:1,location:{href:'',hostname:''}}),navigator:mkStub({maxTouchPoints:0,language:'en',userAgent:''}),document:mkStub({}),localStorage:(()=>{const m=new Map();return{getItem:(k)=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),removeItem:(k)=>m.delete(k),get length(){return m.size},key:(i)=>Array.from(m.keys())[i]??null,clear:()=>m.clear()};})(),
  XMLHttpRequest:function(){},location:{origin:'https://www.tradingview.com',href:''},frameTv:null,toShapeScreenPts:s=>s.pts, toScreenPt:p=>p, toChartPt:(x,y)=>({x,y}), tvChart:()=>tvStub, getCurrentResolution:()=>'60'};
const g=new Proxy(base,{has:()=>true,get:(t,k)=>k in t?t[k]:(k===Symbol.unscopables?undefined:noop),set:(t,k,v)=>{t[k]=v;return true}});
vm.createContext(base);
vm.runInContext('with(__g){'+src+';__o.drawShape=drawShape;__o.hitTest=hitTest;__o.hitTestPoint=hitTestPoint;__o.state=state;__o.FEATURES=typeof FEATURES!=="undefined"?FEATURES:null;__o.ctx=ctx;__o.ruler={rulerLabelLines,drawMeasureBox,rulerDown,rulerMove,clearRuler,fmtDuration};__o.style={cleanPathPoints,autoRememberStyles,adoptDbToolPresets,storeToolPresets,rememberToolPreset,pathArrowBase,pushHistory,getShapes,saveDb};__o.build=buildShapeFromPreset;__o.hb=typeof hitTestBoxHandle!=="undefined"?hitTestBoxHandle:null;__o.drawShapeClearOfCandles=typeof drawShapeClearOfCandles!=="undefined"?drawShapeClearOfCandles:null;__o.fn={computeSessionBoxes,startRangeCustomStyle,rangeShapeStyle,applyTemplateProps,extractTemplateProps,computeAutoLevels,DEFAULT_SESSIONS,buildJournalNote,buildSymbolSpec,computePositionStats,formatQty,getChannelOffset,getFiboGeometry,getElliottLabels,hitTestBoxHandle,shapeIntersectsBox,getChannelGeometry,disjointChannelDrag,getCurveGeometry,getDoubleCurveGeometry,tvPropsToOverlayProps,getShapeLevels};__o.fx={'+FX_NAMES.map(n=>n+':typeof '+n+'!=="undefined"?'+n+':undefined').join(',')+'};}',Object.assign(base,{__g:g,__o:{}}));
module.exports={o:base.__o,reset:()=>{strokes=[];fills=[];texts=[];strokeColors=[];path=[];cur=null;tf=[1,0,0,1,0,0]},get:()=>({strokes,fills,texts,strokeColors})};
