// The Today pill box as a live 3D model (WebGL). It only draws: the real buttons stay in the page, invisible on top of the model,
// so taps, keyboard and screen readers work the same as in the plain CSS box that index.html falls back to.
// Units: the lid panel is 10 wide; panel space is x right, y out of the panel, z towards the person.
import * as T from './three.module.min.js';

const W=10,D=10.8,TILT=.23,FRONT=1.75,WELL={w:2.02,d:4.35,z:-1.87,h:1.15},PITCH=2.32,LCD={x:-1.55,z:3.2,w:6,d:2.75},OK={x:3.2,z:2.75,r:1.12},PX=160;
const calm=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
const FONT='Anuphan,"Noto Sans Thai",system-ui,sans-serif';

/* ---------- shapes ---------- */
// rounded rectangle, always the same number of points so outlines can be stitched into a surface
function outline(w,d,r){
  const p=[],N=8;r=Math.max(.01,Math.min(r,w/2,d/2));
  [[1,1],[-1,1],[-1,-1],[1,-1]].forEach(([sx,sz],q)=>{for(let i=0;i<=N;i++){const a=(q+i/N)*Math.PI/2;p.push([sx*(w/2-r)+Math.cos(a)*r,sz*(d/2-r)+Math.sin(a)*r])}});
  return p;
}
// surface through a list of rings [points, y or function(x,z), shade]; optional flat cap on the last ring
function loft(rings,cap){
  const pos=[],col=[],idx=[],n=rings[0][0].length;
  const put=([pts,y,s=1])=>pts.forEach(([x,z])=>{const p=typeof y==='function'?y(x,z):[x,y,z];pos.push(...p);col.push(s,s,s)});
  rings.forEach(put);
  for(let j=0;j<rings.length-1;j++)for(let i=0;i<n;i++){const a=j*n+i,b=j*n+(i+1)%n;idx.push(a,a+n,b,b,a+n,b+n)}
  if(cap){const L=rings[rings.length-1],o=pos.length/3;put(L);pos.push(0,L[1],0);const s=L[2]??1;col.push(s,s,s);for(let i=0;i<n;i++)idx.push(o+i,o+n,o+(i+1)%n)}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('color',new T.Float32BufferAttribute(col,3));g.setIndex(idx);g.computeVertexNormals();return g;
}
// quarter-round edge from the side (0) to the top (1)
const edge=(w,d,r,y,b)=>[0,.25,.5,.75,1].map(k=>{const a=k*Math.PI/2,i=b*(1-Math.cos(a));return[outline(w-2*i,d-2*i,r-i),y-b+b*Math.sin(a)]});
const slab=(w,d,r,h,b)=>loft([[outline(w,d,r),0],...edge(w,d,r,h,b)],true);
const path=(P,pts)=>{pts.forEach(([x,z],i)=>i?P.lineTo(x,-z):P.moveTo(x,-z));P.closePath();return P};
const flat=(out,holes=[])=>{const s=path(new T.Shape(),out);s.holes=holes.map(h=>path(new T.Path(),h));return new T.ShapeGeometry(s).rotateX(-Math.PI/2)};
const shift=(pts,x,z)=>pts.map(p=>[p[0]+x,p[1]+z]);

/* ---------- printed things: stickers, screen, ticks ---------- */
// lit like the plastic around it, or (mat=0) in its own flat colours so small text keeps its contrast
function print(w,d,mat=1){
  const c=document.createElement('canvas');c.width=w*PX;c.height=d*PX;
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
  const m=new T.Mesh(new T.PlaneGeometry(w,d).rotateX(-Math.PI/2),mat?new T.MeshStandardMaterial({map,transparent:true,roughness:.55}):new T.MeshBasicMaterial({map,transparent:true,toneMapped:false}));
  m.draw=(key,f)=>{if(m.key===key)return;m.key=key;const x=c.getContext('2d');x.setTransform(1,0,0,1,0,0);x.clearRect(0,0,c.width,c.height);x.scale(PX,PX);x.textAlign='center';x.textBaseline='middle';f(x);map.needsUpdate=true};
  return m;
}
const words=(t,max,x)=>t.split(/\s+/).filter(Boolean).flatMap(w=>x.measureText(w).width<=max||!globalThis.Intl?.Segmenter?[w]:[...new Intl.Segmenter('th',{granularity:'word'}).segment(w)].map((s,i)=>(i?'\u200b':'')+s.segment));
function wrap(x,t,max,rows){
  const out=[];
  for(const w of words(t,max,x)){const glue=w[0]==='\u200b'?w.slice(1):' '+w,l=out[out.length-1];
    if(l!=null&&x.measureText(l+glue).width<=max)out[out.length-1]=l+glue;else out.push(w.replace('\u200b',''))}
  if(out.length>rows){out.length=rows;out[rows-1]+='…'}
  return out;
}
const tick=(x,cx,cy,s,c,lw)=>{x.strokeStyle=c;x.lineWidth=lw;x.lineCap=x.lineJoin='round';x.beginPath();x.moveTo(cx-s,cy);x.lineTo(cx-s*.25,cy+s*.7);x.lineTo(cx+s,cy-s*.7);x.stroke()};
function glowMap(){
  const c=document.createElement('canvas');c.width=c.height=128;const x=c.getContext('2d'),g=x.createRadialGradient(64,64,0,64,64,64);
  g.addColorStop(0,'rgba(255,255,255,1)');g.addColorStop(.35,'rgba(255,255,255,.55)');g.addColorStop(.7,'rgba(255,255,255,.13)');g.addColorStop(1,'rgba(255,255,255,0)');
  x.fillStyle=g;x.fillRect(0,0,128,128);return new T.CanvasTexture(c);
}

/* ---------- medicines ---------- */
const lathe=(pts,seg=40,len=Math.PI*2)=>new T.LatheGeometry(pts.map(p=>new T.Vector2(...p)),seg,0,len);
const TAB=[[0,0],[.5,.02],[.6,.09],[.62,.14],[.62,.3],[.6,.35],[.5,.41],[.25,.45],[0,.46]];
function pill(kind,color,half){
  const g=new T.Group(),mat=o=>new T.MeshPhysicalMaterial({color,roughness:.5,side:T.DoubleSide,...o});
  const add=(geo,m)=>{const o=new T.Mesh(geo,m);o.castShadow=o.receiveShadow=true;g.add(o);return o};
  if(kind==='capsule'){
    const shell={roughness:.16,clearcoat:1,clearcoatRoughness:.12},r=.34,end=(r,l)=>[[0,l],...[1,2,3,4,5,6].map(i=>[r*Math.sin(i*Math.PI/12),l-r+r*Math.cos(i*Math.PI/12)]),[r,0]];
    const a=add(lathe(end(r,.8)),mat(shell)),b=add(lathe(end(r*.94,.8)),mat({...shell,color:'#fdfdfb'}));
    a.rotation.z=Math.PI/2;b.rotation.z=-Math.PI/2;a.position.y=b.position.y=r;g.rotation.y=.42;
  }else if(kind==='tablet'){
    const m=mat({clearcoat:.35,clearcoatRoughness:.45});
    if(half){add(lathe(TAB,24,Math.PI),m);const s=new T.Shape([...TAB,...TAB.slice(1,-1).reverse().map(([x,y])=>[-x,y])].map(p=>new T.Vector2(...p)));add(new T.ShapeGeometry(s).rotateY(Math.PI/2),m);g.rotation.y=-Math.PI/2}
    else{add(lathe(TAB),m);const s=add(new T.BoxGeometry(.86,.02,.055),mat({color:new T.Color(color).multiplyScalar(.55)}));s.position.y=.452;g.rotation.y=.55}
    g.rotation.x=.09;
  }else if(kind==='bottle'){
    add(lathe([[0,0],[.4,0],[.46,.06],[.46,.95],[.4,1.08],[.2,1.18],[.2,1.3]]),mat({roughness:.15,clearcoat:1}));
    add(lathe([[.47,.25],[.47,.8]]),mat({color:'#fff'}));add(lathe([[0,1.24],[.25,1.24],[.27,1.28],[.27,1.5],[.24,1.54],[0,1.54]]),mat({color:'#4d5b84'}));
    g.rotation.set(-1.25,0,.25);g.position.y=.45;
    const w=new T.Group();w.add(g);g.position.z=.7;return w;
  }else{
    const s=add(slab(1.1,1.4,.12,.16,.07),mat({clearcoat:.6}));s.position.y=.04;
    for(const[w,d]of[[.55,.16],[.16,.55]]){const c=add(new T.BoxGeometry(w,.03,d),mat({color:'#fff'}));c.position.y=.21}
    g.rotation.y=.2;
  }
  return g;
}

/* ---------- the box ---------- */
export function pillBox({host,slots,colors,ok}){
  const gl=new T.WebGLRenderer({antialias:true,alpha:true});
  gl.setPixelRatio(Math.min(devicePixelRatio||1,2));gl.toneMapping=T.NeutralToneMapping;gl.shadowMap.enabled=true;gl.shadowMap.type=T.PCFSoftShadowMap;gl.shadowMap.autoUpdate=false;
  const cv=gl.domElement;cv.setAttribute('aria-hidden','true');host.prepend(cv);
  const scene=new T.Scene(),cam=new T.PerspectiveCamera(24,1,1,120),dev=new T.Group(),P=new T.Group();
  scene.add(dev);dev.add(P);P.rotation.x=TILT;P.position.y=FRONT+Math.sin(TILT)*D/2;

  // studio light: a soft grey room with bright panels, which is what gives plastic its highlights
  const room=new T.Scene();room.background=new T.Color('#a9b3c4');
  for(const[x,y,z,w,h,i]of[[-7,9,3,7,7,9],[8,7,-4,5,8,5],[0,5,12,14,2.5,4],[0,12,-6,12,4,5]]){const m=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({color:new T.Color(1,1,1).multiplyScalar(i),side:T.DoubleSide}));m.position.set(x,y,z);m.lookAt(0,0,0);room.add(m)}
  const pm=new T.PMREMGenerator(gl);scene.environment=pm.fromScene(room,.03).texture;pm.dispose();
  const sun=new T.DirectionalLight('#fff6ea',1.5);sun.position.set(-3.6,15,1.5);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);sun.shadow.radius=5;sun.shadow.bias=-.0006;sun.shadow.normalBias=.03;
  Object.assign(sun.shadow.camera,{left:-9,right:9,top:9,bottom:-9,near:2,far:32});scene.add(sun);

  const std=o=>new T.MeshPhysicalMaterial({roughness:.4,side:T.DoubleSide,...o});
  const M={shell:std({clearcoat:.6,clearcoatRoughness:.25}),base:std({roughness:.6}),bezel:std({color:'#2c3038',roughness:.3,clearcoat:.8}),well:std({vertexColors:true,roughness:.65}),ring:std({roughness:.25,clearcoat:1})};
  const add=(p,geo,m,x=0,y=0,z=0,sh=true)=>{const o=new T.Mesh(geo,m);o.position.set(x,y,z);o.castShadow=sh;o.receiveShadow=true;p.add(o);return o};

  // body: rounded white shell on a grey foot, dropped straight down from the tilted panel to the table
  P.updateMatrix();const inv=P.matrix.clone().invert(),v=new T.Vector3();
  const drop=(i,y)=>(x,z)=>{v.set(x,-.55-i,z).applyMatrix4(P.matrix);v.y=Math.min(v.y,y);return v.applyMatrix4(inv).toArray()};
  const o=i=>outline(W-2*i,D-2*i,1.5-i),xs=[0,1,2,3].map(i=>(i-1.5)*PITCH);
  add(P,loft([[o(.04),-.62],[o(0),-.55],...edge(W,D,1.5,0,.5)]),M.shell);
  add(P,loft([[o(.09),-.6],[o(.09),drop(.1,9)],[o(.09),drop(0,.12)],[o(.18),drop(0,0)]]),M.base);
  const hole=outline(WELL.w,WELL.d,.36);
  add(P,flat(o(.5),xs.map(x=>shift(hole,x,WELL.z))),M.shell);

  // feet shadow: a soft blot under the box, on top of the cast shadow
  const glow=glowMap(),blot=add(scene,new T.PlaneGeometry(12.6,13).rotateX(-Math.PI/2),new T.MeshBasicMaterial({map:glow,color:'#26304f',transparent:true,opacity:.42,depthWrite:false}),.2,.01,1.1,false);
  const floor=add(scene,new T.PlaneGeometry(40,40).rotateX(-Math.PI/2),new T.ShadowMaterial({color:'#26304f',opacity:.13}),0,0,0,false);

  const geo={
    well:loft([[hole,0,.98],[outline(WELL.w,WELL.d,.36),-.5,.86],[outline(WELL.w-.06,WELL.d-.06,.36),-.85,.74],[outline(WELL.w-.2,WELL.d-.2,.34),-1.06,.7],[outline(WELL.w-.5,WELL.d-.5,.3),-WELL.h,.8]],true),
    rim:loft([[outline(WELL.w-.02,WELL.d-.02,.35),0],[outline(WELL.w+.04,WELL.d+.04,.38),.06],[outline(WELL.w+.14,WELL.d+.14,.43),.06],[outline(WELL.w+.2,WELL.d+.2,.46),0]]),
    lid:slab(WELL.w-.08,WELL.d-.08,.32,.17,.08),tab:slab(.72,.34,.15,.2,.09),hinge:new T.CylinderGeometry(.085,.085,WELL.w-.55,16).rotateZ(Math.PI/2),
    led:lathe([[.3,0],[.29,.1],[.22,.2],[.12,.26],[0,.28]],28),cup:lathe([[.44,0],[.42,.06],[.34,.07],[.3,.02]],28),halo:new T.PlaneGeometry(1,1).rotateX(-Math.PI/2)};
  const S=slots.map((el,i)=>{
    const [c,l]=colors[i],x=xs[i],s={el,x,lift:{x:1,v:0},pop:{x:0,v:0},lit:{x:0,v:0},due:false,want:0,pills:null,key:''};
    const tint=new T.Color(l),deep=new T.Color(c);
    add(P,geo.well,M.well,x,0,WELL.z,false);
    s.rim=add(P,geo.rim,std({roughness:.3,emissive:deep,emissiveIntensity:0}),x,.005,WELL.z,false);s.rimC=[tint.clone().lerp(new T.Color('#fff'),.35),deep];
    add(P,geo.cup,M.ring,x,0,-4.72);
    s.led=add(P,geo.led,std({color:deep,emissive:deep,emissiveIntensity:0,roughness:.12,clearcoat:1}),x,0,-4.72,false);
    const halo=(w,d,z)=>{const h=add(P,geo.halo,new T.MeshBasicMaterial({map:glow,color:deep,transparent:true,opacity:0,depthWrite:false}),x,.03,z,false);h.scale.set(w,1,d);return h};
    s.halo=halo(2.1,2.1,-4.72);
    s.hold=new T.Group();s.hold.position.set(x,-WELL.h+.03,WELL.z);P.add(s.hold);
    s.done=print(1.5,1.9);s.done.position.set(x,-WELL.h+.03,WELL.z+.1);P.add(s.done);
    const lid=s.lid=new T.Group();lid.position.set(x,.07,WELL.z-WELL.d/2+.08);P.add(lid);
    s.glass=std({color:tint.clone().lerp(deep,.34),emissive:tint,emissiveIntensity:.22,transparent:true,opacity:.24,roughness:.1,clearcoat:1,clearcoatRoughness:.05,depthWrite:false});
    add(lid,geo.lid,s.glass,0,0,WELL.d/2-.08,false);
    add(lid,geo.hinge,std({color:tint}),0,.06,-.02,false);
    s.tab=add(lid,geo.tab,std({color:tint.clone().lerp(deep,.12),roughness:.25,clearcoat:1}),0,.03,WELL.d-.12,false);
    s.name=print(WELL.w-.26,2.3,0);s.name.position.set(0,.185,1.29);s.name.renderOrder=2;lid.add(s.name);
    return s});

  // screen and button
  const bez=(w,d,r)=>slab(w,d,r,.26,.12);
  add(P,bez(LCD.w,LCD.d,.55),M.bezel,LCD.x,0,LCD.z);
  const lcd=print(LCD.w-.7,LCD.d-.66,0);lcd.position.set(LCD.x,.275,LCD.z);P.add(lcd);
  const brand=print(5.6,.4);brand.position.set(LCD.x,.012,4.93);P.add(brand);
  const R=OK.r;add(P,lathe([[R+.3,0],[R+.29,.14],[R+.2,.24],[R+.08,.24],[R+.04,.1],[R+.04,-.1]],64),M.ring,OK.x,0,OK.z);
  const okHalo=add(P,geo.halo,new T.MeshBasicMaterial({map:glow,color:'#1fd062',transparent:true,opacity:0,depthWrite:false}),OK.x,.02,OK.z,false);okHalo.scale.set(4.3,1,4.3);
  const btn=new T.Group();btn.position.set(OK.x,0,OK.z);P.add(btn);
  const green=std({color:'#1f9a50',roughness:.28,clearcoat:1,clearcoatRoughness:.1,emissive:'#12a04a',emissiveIntensity:0});
  add(btn,lathe([[R,-.1],[R,.3],[R-.05,.4],[R-.16,.46],[.6,.42],[0,.4]],64),green);
  const mark=print(1.5,1.5);mark.position.y=.47;btn.add(mark);mark.draw('ok',x=>tick(x,.75,.76,.46,'#fff',.19));
  const push={x:0,v:0},live={x:0,v:0},yaw={x:calm()?0:.55,v:0};let okOn=false,held=false,drag=null,lastState=null,since=0,seen=true;

  /* ---------- state from the app ---------- */
  function fill(s,p){
    s.hold.clear();if(!p)return;
    const[k,...at]=p.at;
    at.forEach(([x,y],i)=>{const g=new T.Group();g.add(pill(p.kind,p.color,p.half&&i===at.length-1));const z=p.kind==='tablet'||p.kind==='capsule'?k*.78:.95;g.scale.setScalar(z);g.position.set((x-40)/80*1.75,0,(p.kind==='tablet'?.86:.98)+(y-31)/62*1.5);s.hold.add(g)});
    if(p.note){const n=print(1.3,.5,0);n.renderOrder=1;n.draw(p.note,x=>{x.font=`700 .36px ${FONT}`;const w=Math.min(1.3,x.measureText(p.note).width+.24);x.fillStyle='#fff';x.beginPath();x.roundRect(.65-w/2,.02,w,.46,.14);x.fill();x.fillStyle='#22283a';x.fillText(p.note,.65,.27,1.1)});n.position.set(.38,WELL.h-.12,1.3);s.hold.add(n)}
  }
  function update(st){
    lastState=st;const first=!since;
    S.forEach((s,i)=>{
      const q=st.slots[i],[,l]=colors[i],name=q.name||'';
      s.due=q.s==='due';s.want=q.s==='done'?1:0;
      const key=JSON.stringify(q.pills);
      if(q.pills&&key!==s.key){fill(s,q.pills);s.key=key}else if(!q.pills&&s.want===0){s.hold.clear();s.key=''}
      s.show=q.pills?1:0;s.op=q.s==='free'?.16:.24;
      s.name.draw(st.v+q.s.replace(/due|miss|up|done|none/,'')+name,x=>{
        const w=WELL.w-.26;x.fillStyle=l;x.beginPath();x.roundRect(.03,.03,w-.06,2.24,.2);x.fill();
        const g=x.createLinearGradient(0,0,0,1.2);g.addColorStop(0,'rgba(255,255,255,.6)');g.addColorStop(1,'rgba(255,255,255,0)');x.fillStyle=g;x.fill();
        x.fillStyle='#22283a';x.font=`700 .95px ${FONT}`;x.fillText(i+1,w/2,.55);
        if(q.s==='free'){x.strokeStyle='#22283a';x.lineWidth=.11;x.lineCap='round';x.beginPath();x.moveTo(w/2-.3,1.55);x.lineTo(w/2+.3,1.55);x.moveTo(w/2,1.25);x.lineTo(w/2,1.85);x.stroke();return}
        // shrink a little before breaking a long word
        let f=.42;const max=w-.14;do{x.font=`600 ${f}px ${FONT}`;f-=.015}while(f>.335&&words(name,99,x).some(t=>x.measureText(t).width>max));
        const L=wrap(x,name,max,3);L.forEach((t,n)=>x.fillText(t,w/2,1.24+n*.4,max));
      });
      if(q.time)s.done.draw(q.time,x=>{x.fillStyle='#1b7a43';x.beginPath();x.arc(.75,.62,.46,0,7);x.fill();tick(x,.75,.63,.22,'#fff',.11);x.fillStyle='#125c32';x.font=`700 .46px ${FONT}`;x.fillText(q.time,.75,1.48)});
      if(first){s.pop.x=0;s.lift.x=calm()?s.want:1}
    });
    lcd.draw(st.v+st.lcd.join('|'),x=>{
      const w=LCD.w-.7,h=LCD.d-.66,g=x.createLinearGradient(0,0,w,h);g.addColorStop(0,'#8accff');g.addColorStop(1,'#56b0fb');x.fillStyle=g;x.beginPath();x.roundRect(0,0,w,h,.16);x.fill();
      x.fillStyle='rgba(10,40,80,.045)';for(let y=0;y<h;y+=.09)x.fillRect(0,y,w,.03);
      x.textAlign='left';x.fillStyle='#0b2036';const rows=[],put=(t,f,n)=>{x.font=`700 ${f}px ${FONT}`;wrap(x,t,w-.4,n).forEach(r=>rows.push([r,f]))};
      put(st.lcd[0],st.lcd.length>2?.6:.68,1);st.lcd.slice(1).forEach(t=>put(t,.5,st.lcd.length>2?1:2));
      const gap=rows.length>2?1.08:1.36;let y=h/2-rows.reduce((a,r)=>a+r[1]*gap,0)/2;
      for(const[t,f]of rows){x.font=`700 ${f}px ${FONT}`;x.fillText(t,.22,y+f*gap/2+.03,w-.4);y+=f*gap}
    });
    okOn=st.ok;
    const k=st.slots.map(q=>q.s).join()+st.ok;if(k!==update.k||first){update.k=k;since=performance.now()}
    wake();
  }
  const dark=matchMedia('(prefers-color-scheme: dark)');
  function theme(){
    const d=dark.matches;M.shell.color.set(d?'#343f58':'#fbfcfd');M.base.color.set(d?'#1d2436':'#bcc4d1');M.ring.color.set(d?'#56617c':'#f4f6f9');M.well.color.set(d?'#8d98b0':'#f1f3f7');
    scene.environmentIntensity=d?.42:.5;sun.intensity=d?1.1:1.9;gl.toneMappingExposure=1;blot.material.opacity=d?.75:.42;blot.material.color.set(d?'#000':'#26304f');floor.material.opacity=d?.3:.13;
    S.forEach(s=>s.name.material.color.setScalar(d?.84:1));lcd.material.color.setScalar(d?.9:1);
    brand.draw(d,x=>{x.fillStyle=d?'#a9b4cc':'#6b7385';x.textAlign='left';x.font=`600 .25px ${FONT}`;x.letterSpacing='.03px';x.fillText('IOT MED REMINDER',.25,.2);x.beginPath();for(let i=0;i<14;i++)for(const y of[.1,.28]){x.moveTo(3.35+i*.16,y);x.arc(3.3+i*.16,y,.045,0,7)}x.fill()});
    wake();
  }
  dark.addEventListener('change',theme);

  /* ---------- drawing, only while something moves ---------- */
  const go=(p,to,k,dt,z=.82)=>{if(calm()){p.x=to;p.v=0;return false}
    for(let n=0;n<3;n++){const h=dt/3;p.v+=((to-p.x)*k-p.v*2*z*Math.sqrt(k))*h;p.x+=p.v*h}
    if(Math.abs(to-p.x)+Math.abs(p.v)<.0015){p.x=to;p.v=0;return false}return true};
  let raf=0,last=0;
  const wake=()=>{if(!raf&&seen&&!document.hidden){last=0;raf=requestAnimationFrame(frame)}};
  function frame(t){
    raf=0;if(!seen||document.hidden||!cv.width)return;
    const dt=last?Math.min(.05,(t-last)/1000):.016;last=t;let busy=false,cast=false;
    // the lights pulse for a minute after a change, then stay lit, to spare the battery
    const age=performance.now()-since,any=S.some(s=>s.due),beat=any&&!calm()&&age<6e4;
    const wave=beat?.5+.5*Math.sin(age/210):1;
    S.forEach((s,i)=>{
      const hush=age<i*90+140; // open and close one after another
      const a=go(s.lift,hush?s.lift.x:s.want,60,dt,.62)||hush,b=go(s.pop,hush?s.pop.x:s.show,70,dt,.6);busy=go(s.lit,s.due?1:0,50,dt)||a||b||busy;cast=cast||a||b;
      s.lid.rotation.x=-1.34*s.lift.x;s.glass.opacity=s.op*(1+.9*Math.max(0,Math.min(1,s.lift.x)));
      const p=Math.max(0,s.pop.x);s.hold.visible=p>.01;s.hold.scale.setScalar(Math.max(.01,Math.min(1.1,p)));s.hold.position.y=-WELL.h+.03+(1-p)*2.2;
      s.done.visible=s.want>0;s.done.material.opacity=T.MathUtils.clamp(s.lift.x*1.4-.4,0,1);
      const L=s.lit.x,g=L*(.55+.45*wave);
      s.led.material.emissiveIntensity=g*1.5;s.led.material.color.copy(s.rimC[0]).lerp(s.rimC[1],.35+.65*L);s.halo.material.opacity=g*.85;
      s.rim.material.color.copy(s.rimC[0]).lerp(s.rimC[1],L);s.rim.material.emissiveIntensity=g*.55;
    });
    busy=go(push,held&&okOn?1:0,400,dt,.7)||busy;busy=go(live,okOn?1:0,40,dt)||busy;
    btn.position.y=-.2*push.x;green.emissiveIntensity=live.x*(.12+.12*wave);green.color.set('#8fa79a').lerp(new T.Color('#1f9a50'),live.x);okHalo.material.opacity=live.x*(.4+.3*wave);
    busy=go(yaw,drag&&drag.on?drag.yaw:0,drag?260:38,dt,.78)||busy;dev.rotation.y=-.09+yaw.x;
    if(cast||!frame.cast){gl.shadowMap.needsUpdate=true;frame.cast=1}
    if(Math.abs(yaw.v)>0||drag)gl.shadowMap.needsUpdate=true;
    gl.render(scene,cam);place();
    if(!host.classList.contains('on'))host.classList.add('on');
    if(busy||drag||beat||age<700)raf=requestAnimationFrame(frame);
  }
  // keep the page's real buttons over what they stand for
  let cw=0,ch=0;
  function at(x,y,z){v.set(x,y,z);P.localToWorld(v).project(cam);return[(v.x+1)/2*cw,(1-v.y)/2*ch]}
  function put(el,x,w,z0,z1){
    const a=at(x-w/2,0,(z0+z1)/2),b=at(x+w/2,0,(z0+z1)/2),t=at(x,.2,z0),u=at(x,0,z1);
    const css=[a[0],t[1],b[0]-a[0],u[1]-t[1]];['left','top','width','height'].forEach((k,i)=>{el.style[k]=css[i].toFixed(1)+'px'});el.style.setProperty('--dx',(u[0]-(a[0]+b[0])/2).toFixed(1)+'px');
  }
  function place(){dev.updateMatrixWorld(true);S.forEach(s=>put(s.el,s.x,PITCH-.06,-5.05,.42));put(ok,OK.x,2*R+.6,OK.z-R-.3,OK.z+R+.34)}
  function size(){
    const w=host.clientWidth,h=host.clientHeight;if(!w||!h||(w===cw&&h===ch))return;cw=w;ch=h;
    gl.setSize(w,h,false);cam.aspect=w/h;
    // fit the box: width decides on phones, height on wide or short hosts
    const half=Math.tan(cam.fov*Math.PI/360),far=Math.max(5.72/(half*cam.aspect),6.5/half),e=.93;
    cam.position.set(0,Math.sin(e)*far+1.5,Math.cos(e)*far+.3);cam.lookAt(0,2.05,-.1);cam.updateProjectionMatrix();frame.cast=0;
    if(!document.hidden&&since){cancelAnimationFrame(raf);raf=0;last=0;frame(performance.now())}
  }

  /* ---------- touch: press the button, drag sideways to look around ---------- */
  const on=(e,f,o)=>host.addEventListener(e,f,o);
  on('pointerdown',e=>{drag={x:e.clientX,id:e.pointerId,on:false,yaw:0};held=!!e.target.closest('#okBtn');wake()});
  on('pointermove',e=>{if(!drag||e.pointerId!==drag.id)return;const d=e.clientX-drag.x;if(!drag.on&&Math.abs(d)>12){drag.on=true;held=false;try{host.setPointerCapture(e.pointerId)}catch(x){}}if(drag.on)drag.yaw=Math.max(-.75,Math.min(.75,d/cw*1.8))});
  let slid=0;const up=()=>{if(drag&&drag.on)slid=performance.now();drag=null;held=false;wake()};
  on('pointerup',up);on('pointercancel',up);
  on('click',e=>{if(performance.now()-slid<80&&e.detail){e.stopPropagation();e.preventDefault()}},true); // a drag is never a tap on a dose
  const ro=new ResizeObserver(size);ro.observe(host);
  const io=new IntersectionObserver(l=>{seen=l[l.length-1].isIntersecting;wake()});io.observe(host);
  document.addEventListener('visibilitychange',wake);
  theme();size();
  return{update,lost:f=>cv.addEventListener('webglcontextlost',f)};
}
