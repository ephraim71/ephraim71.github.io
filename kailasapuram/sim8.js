// ---------- the whole village on a full screen map ----------
const BM={on:false,z:1,x:-163,y:0,f:1,p:new Map(),pinch:0},bc=$('bigc'),bx=bc.getContext('2d');
const SPOT=[[-50,110,'#7fd04a','Farm'],...MK.map(m=>[m.x,m.z,'#ffd21f',m.nm]),[RING.x,RING.z,'#ff6a5e','Seval sandai'],[LOFT.x,LOFT.z,'#9fc4e8','Pigeons'],[-333,15,'#9fc4e8','Church'],[-388,-6,'#9fe0d0','School'],[-199,-96,'#9fc4e8','Railway station'],[85,-62,'#ffb066','Seeyan Kovil'],[-189,121,'#ffb066','Temple'],[HOME.x,HOME.z-7,'#fff','Home']];
function mapOpen(){if(!G.on||BM.on||story.cine||duel||panel)return;BM.on=true;G.on=false;release();for(const k in LOOP)loop(k,'coins',0);BM.z=1;BM.x=-163;BM.y=0;BM.p.clear();$('big').hidden=false;mapDraw()}
function mapClose(){if(!BM.on)return;BM.on=false;BM.p.clear();$('big').hidden=true;G.on=true;wake()}
function mapDraw(){const k=Math.min(devicePixelRatio||1,2),W=SW,H=SH;if(bc.width!==Math.round(W*k)||bc.height!==Math.round(H*k)){bc.width=Math.round(W*k);bc.height=Math.round(H*k)}
 const s=BM.f=Math.min(W/626,H/410)*BM.z,hw=W/2/s,hh=H/2/s;BM.x=hw>=313?-163:clamp(BM.x,-476+hw,150-hw);BM.y=hh>=205?0:clamp(BM.y,-205+hh,205-hh);
 const X=v=>W/2+(v-BM.x)*s,Y=v=>H/2+(v-BM.y)*s,g=bx;g.setTransform(k,0,0,k,0,0);g.fillStyle='#c98f62';g.fillRect(0,0,W,H);g.drawImage(bg,X(-476),Y(-205),626*s,410*s);
 g.lineCap='round';g.strokeStyle='#c8281e';g.lineWidth=Math.max(5,3*s);{const a=rail(TR.a,3.2),b=rail(TR.a+136,3.2);g.beginPath();g.moveTo(X(a[0]),Y(a[1]));g.lineTo(X(b[0]),Y(b[1]));g.stroke()}
 for(const v of VEH){const x=X(v.p.x),y=Y(v.p.z);g.fillStyle='#101820';g.fillRect(x-6,y-6,12,12);g.fillStyle=v.gun?'#ff3b30':v.nm==='auto'?'#ffc21f':v.nm==='tractor'?'#e5322d':'#7fc4ff';g.fillRect(x-4,y-4,8,8)}
 // place names, moved down when two would sit on each other
 g.font='700 14px "Baloo 2",system-ui';g.textAlign='center';g.textBaseline='middle';const used=SPOT.map(q=>[X(q[0]),Y(q[1]),10]),dot=()=>{for(const[x,z,c]of SPOT){g.fillStyle=c;g.strokeStyle='#0a3440';g.lineWidth=2.5;g.beginPath();g.arc(X(x),Y(z),5.5,0,7);g.fill();g.stroke()}};for(const[x,z,c,t]of SPOT){const px=X(x),py=Y(z),w=g.measureText(t).width+16;const lx=clamp(px,w/2+4,W-w/2-4);let ly=py-19;for(const o of[-19,19,-30,30,-42,42,-62,62]){ly=py+o;if(!used.some(u=>Math.abs(u[0]-lx)<(u[2]+w)/2+3&&Math.abs(u[1]-ly)<(u[2]===10?16:22)))break}used.push([lx,ly,w]);g.fillStyle='#0a3440e6';g.beginPath();g.rect(lx-w/2,ly-10,w,20);g.fill();g.fillStyle=c;g.fillText(t,lx,ly+1)}dot();
 for(const f of FOES)if(f.hp>0){g.fillStyle='#e5322d';g.strokeStyle='#fff';g.lineWidth=2;g.beginPath();g.arc(X(f.p.x),Y(f.p.z),6,0,7);g.fill();g.stroke()}
 if(story.mark){const m=story.mark,x=X(m.x??m[0]),y=Y(m.z??m[1]);g.setLineDash([8,8]);g.strokeStyle='#fff';g.lineWidth=3;g.beginPath();g.moveTo(X(P.p.x),Y(P.p.z));g.lineTo(x,y);g.stroke();g.setLineDash([]);g.fillStyle='#ffd21f';g.strokeStyle='#0a3440';g.lineWidth=3;g.beginPath();g.moveTo(x,y-13);g.lineTo(x+11,y);g.lineTo(x,y+13);g.lineTo(x-11,y);g.closePath();g.fill();g.stroke()}
 g.save();g.translate(X(P.p.x),Y(P.p.z));g.rotate(PI-(veh&&veh!=='train'?veh.h:P.yaw));g.fillStyle='#fff';g.strokeStyle='#e5322d';g.lineWidth=4;g.beginPath();g.moveTo(0,-15);g.lineTo(11,11);g.lineTo(0,5);g.lineTo(-11,11);g.closePath();g.stroke();g.fill();g.restore();
 $('bigt').textContent=story.busy&&story.mark?$('goal').textContent:'S.Kailasapuram'}
const mapZoom=(m,cx=SW/2,cy=SH/2)=>{const a=BM.x+(cx-SW/2)/BM.f,b=BM.y+(cy-SH/2)/BM.f,z=clamp(BM.z*m,1,6),f=BM.f*z/BM.z;BM.z=z;BM.x=a-(cx-SW/2)/f;BM.y=b-(cy-SH/2)/f;mapDraw()};
bc.addEventListener('pointerdown',e=>{e.preventDefault();BM.p.set(e.pointerId,at(e));BM.pinch=0});
addEventListener('pointermove',e=>{const o=BM.on&&BM.p.get(e.pointerId);if(!o)return;const q=at(e);if(BM.p.size===1){BM.x-=(q.x-o.x)/BM.f;BM.y-=(q.y-o.y)/BM.f;BM.p.set(e.pointerId,q);mapDraw()}else{BM.p.set(e.pointerId,q);const[a,b]=[...BM.p.values()],d=Math.hypot(a.x-b.x,a.y-b.y);if(BM.pinch)mapZoom(d/BM.pinch,(a.x+b.x)/2,(a.y+b.y)/2);BM.pinch=d}});
for(const n of['pointerup','pointercancel'])addEventListener(n,e=>{BM.p.delete(e.pointerId);BM.pinch=0});
bc.addEventListener('wheel',e=>{e.preventDefault();const q=at(e);mapZoom(e.deltaY<0?1.2:1/1.2,q.x,q.y)},{passive:false});
$('map').addEventListener('click',mapOpen);$('bigx').onclick=mapClose;$('bigp').onclick=()=>mapZoom(1.6);$('bigm').onclick=()=>mapZoom(1/1.6);$('bigme').onclick=()=>{BM.z=Math.max(BM.z,2.6);BM.x=P.p.x;BM.y=P.p.z;mapDraw()};
addEventListener('keydown',e=>{if(e.repeat)return;if(BM.on&&(e.code==='KeyM'||e.code==='Escape'))mapClose();else if(e.code==='KeyM')mapOpen()});
addEventListener('resize',()=>setTimeout(()=>BM.on&&mapDraw(),30));
// ---------- the game itself in full screen, where the phone allows it ----------
{const d=document,h=d.documentElement,B=[$('full'),$('full2')],is=()=>d.fullscreenElement||d.webkitFullscreenElement,go=h.requestFullscreen||h.webkitRequestFullscreen,ok=go&&(d.fullscreenEnabled??d.webkitFullscreenEnabled);const put=()=>B.forEach(b=>{b.hidden=!ok;b.textContent=is()?'Exit full screen':'Full screen'});put();
for(const n of['fullscreenchange','webkitfullscreenchange'])d.addEventListener(n,()=>{put();setTimeout(size,120)});
B.forEach(b=>b.onclick=async()=>{try{if(is()){await(d.exitFullscreen||d.webkitExitFullscreen).call(d);return}await go.call(h,{navigationUI:'hide'});await screen.orientation?.lock?.('landscape')}catch(e){}})}
