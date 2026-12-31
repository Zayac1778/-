'use strict';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const mm = document.getElementById('minimap');
const mctx = mm.getContext('2d');
const menu = document.getElementById('menu');
const toastEl = document.getElementById('toast');

let W = 1280, H = 720, running = false, last = performance.now(), time = 0;
let cam = { x:0, y:0, zoom:1 };
let keys = Object.create(null);
let joy = {x:0,y:0};
let mouse = {down:false,x:0,y:0};
const player = {x:0,y:150,hp:170,maxHp:170,mp:100,maxMp:100,atk:28,level:1,xp:0,xpNext:100,shadows:[],pots:3,invuln:0,attack:0,dash:0,face:1};

const enemies = [
  {type:'Гоблин',x:-220,y:30,hp:72,maxHp:72,atk:8,speed:35,radius:18,xp:30,phase:0},
  {type:'Гоблин',x:260,y:-40,hp:72,maxHp:72,atk:8,speed:35,radius:18,xp:30,phase:1},
  {type:'Орк',x:-380,y:-250,hp:150,maxHp:150,atk:15,speed:27,radius:24,xp:55,phase:2},
  {type:'Орк',x:390,y:260,hp:150,maxHp:150,atk:15,speed:27,radius:24,xp:55,phase:3},
  {type:'Рыцарь Крови Игрис',x:0,y:-520,hp:700,maxHp:700,atk:28,speed:31,radius:40,xp:400,phase:4,boss:true,alive:true}
];
enemies.forEach(e => { if (!e.boss) e.alive = true; });
const bossEnemy = enemies.find(e => e.boss);
bossEnemy.alive = true;
const orbs = [];
const particles = [];
const projectiles = [];
let quest = 0, kills = 0, bossKilled = false;

function resize() {
  const dpr = Math.min(devicePixelRatio || 1, 2);
  W = innerWidth; H = innerHeight;
  canvas.width = Math.round(W*dpr); canvas.height = Math.round(H*dpr);
  canvas.style.width = W+'px'; canvas.style.height = H+'px';
  ctx.setTransform(dpr,0,0,dpr,0,0);
  cam.zoom = Math.max(.72, Math.min(1.25, W/1280));
}
addEventListener('resize', resize); resize();

function toast(text) {
  toastEl.textContent=text; toastEl.classList.add('show');
  clearTimeout(toastEl._timer); toastEl._timer=setTimeout(()=>toastEl.classList.remove('show'),2200);
}

function worldToScreen(x,y) {
  return {x:(x-cam.x)*cam.zoom+W/2,y:(y-cam.y)*cam.zoom+H/2};
}

function distance(a,b){ return Math.hypot(a.x-b.x,a.y-b.y); }

function spawnParticles(x,y,color,count=12) {
  for(let i=0;i<count;i++) particles.push({x,y,vx:(Math.random-.5)*180,vy:(Math.random-.5)*180,life:.5+Math.random*.5,color,size:2+Math.random*4});
}

function damageEnemy(e,amount) {
  if(!e.alive) return;
  e.hp-=amount; spawnParticles(e.x,e.y,'#d8b4fe',8);
  if(e.hp<=0) {
    e.alive=false;
    spawnParticles(e.x,e.y,e.boss?'#ef4444':'#a855f7',26);
    orbs.push({x:e.x,y:e.y,type:e.boss?'boss':e.type,life:18});
    player.xp+=e.xp;
    kills++; if(!e.boss && kills>=3 && quest===1) { quest=2; toast('Задание обновлено: победите Рыцаря Крови'); }
    if(e.boss) { bossKilled=true; quest=3; toast('БОСС ПОВЕРЖЕН! Армия теней укрепилась'); }
    while(player.xp>=player.xpNext){ player.xp-=player.xpNext; player.level++; player.xpNext=Math.round(player.xpNext*1.35); player.maxHp+=25; player.hp=player.maxHp; player.maxMp+=12; player.mp=player.maxMp; toast('НОВЫЙ УРОВЕНЬ '+player.level); }
  }
}

function attack() {
  if(!running || player.attack>0) return;
  player.attack=.28;
  let hit=false;
  for(const e of enemies){
    if(e.alive && distance(player,e)<74){
      const crit=Math.random()<.18;
      damageEnemy(e,Math.round(player.atk*(crit?1.7:1)*(.9+Math.random*.2)));
      hit=true;
    }
  }
  spawnParticles(player.x+Math.cos(player.face)*45,player.y+Math.sin(player.face)*45,hit?'#fbbf24':'#c084fc',hit?14:6);
}

function heavy() {
  if(!running) return;
  for(const e of enemies) if(e.alive && distance(player,e)<105) damageEnemy(e,Math.round(player.atk*1.8));
  spawnParticles(player.x,player.y,'#fbbf24',18);
}

function dash() {
  if(!running||player.dash>0) return;
  if(player.mp<18){toast('Недостаточно MP');return;}
  player.mp-=18; player.dash=3.8; player.invuln=.45;
  player.x+=Math.cos(player.face)*110; player.y+=Math.sin(player.face)*110;
  spawnParticles(player.x,player.y,'#a855f7',20);
  for(const e of enemies) if(e.alive&&distance(player,e)<105) damageEnemy(e,Math.round(player.atk*2.2));
}

function shadowSkill() {
  if(!running||player.dash>0) return;
  if(player.mp<24){toast('Недостаточно MP');return;}
  player.mp-=24;
  projectiles.push({x:player.x,y:player.y,vx:Math.cos(player.face)*390,vy:Math.sin(player.face)*390,life:1.8,damage:Math.round(player.atk*1.9)});
}

function arise() {
  let count=0;
  for(let i=orbs.length-1;i>=0;i--){
    const o=orbs[i];
    if(distance(player,o)<130 && player.shadows.length<3){
      player.shadows.push({x:o.x,y:o.y,phase:Math.random()*6.28,life:1});
      orbs.splice(i,1); count++;
      spawnParticles(o.x,o.y,'#e879f9',28);
    }
  }
  toast(count?('ВОССТАНЬ! Призвано теней: '+count):'Подойдите к сферам теней');
}

function usePot() {
  if(player.pots<=0){toast('Зелья закончились');return;}
  player.pots--; player.hp=Math.min(player.maxHp,player.hp+70); toast('Восстановлено 70 HP');
}

function collideWorld(dx,dy) {
  player.x=Math.max(-650,Math.min(650,player.x+dx));
  player.y=Math.max(-650,Math.min(650,player.y+dy));
  // Arena rocks and portal keep the player out
  for(const e of [{x:-520,y:40,r:35},{x:520,y:40,r:35},{x:-300,y:-520,r:25},{x:300,y:-520,r:25}]){
    const d=Math.hypot(player.x-e.x,player.y-e.y);
    if(d<e.r+18){const k=(e.r+18)/d;player.x=e.x+(player.x-e.x)*k;player.y=e.y+(player.y-e.y)*k;}
  }
}

function interact() {
  let mentor={x:0,y:260};
  if(distance(player,mentor)<90){
    if(quest===0){quest=1;toast('Наставник: победите 3 обычных врага');}
    else if(quest===1) toast('Осталось обычных врагов: '+Math.max(0,3-kills));
    else if(quest===2) toast('Идите на север — в арену босса');
    else toast('Вы стали Повелителем теней');
  }
  const boss=enemies.find(e=>e.boss);
  if(boss.alive&&distance(player,boss)<100) toast('Рыцарь Крови блокирует путь');
}

addEventListener('keydown',e=>{
  keys[e.code]=true;
  if(!running)return;
  if(e.code==='KeyE')interact();
  if(e.code==='KeyR')arise();
  if(e.code==='Digit1'||e.code==='ShiftLeft')dash();
  if(e.code==='Digit2')shadowSkill();
  if(e.code==='Digit3')heavy();
  if(e.code==='KeyT')toast(player.shadows.length?'Армия теней активна':'Армия теней пуста');
  if(e.code==='Space')player.y-=20;
  if(e.code==='Escape'||e.code==='KeyP')toggleMenu(true);
});
addEventListener('keyup',e=>{keys[e.code]=false});
canvas.addEventListener('mousedown',e=>{mouse.down=true;mouse.x=e.clientX;mouse.y=e.clientY;if(running&&e.button===0)attack();if(running&&e.button===2)heavy();});
addEventListener('mouseup',()=>{mouse.down=false});
canvas.addEventListener('contextmenu',e=>e.preventDefault());
canvas.addEventListener('mousemove',e=>{
  if(!mouse.down)return;
  const p=worldToScreen(player.x,player.y);
  player.face=Math.atan2(e.clientY-p.y,e.clientX-p.x);
});
canvas.addEventListener('touchstart',e=>{if(!running)return;const t=e.changedTouches[0],p=worldToScreen(player.x,player.y);player.face=Math.atan2(t.clientY-p.y,t.clientX-p.x);attack();},{passive:true});

const joystick=document.getElementById('joystick'),knob=document.getElementById('knob');
let joyTouch=null;
joystick?.addEventListener('touchstart',e=>{joyTouch=e.changedTouches[0].identifier;setJoy(e.changedTouches[0]);},{passive:false});
joystick?.addEventListener('touchmove',e=>{e.preventDefault();for(const t of e.changedTouches)if(t.identifier===joyTouch)setJoy(t);},{passive:false});
joystick?.addEventListener('touchend',e=>{joyTouch=null;joy={x:0,y:0};knob.style.transform='translate(0,0)'});
function setJoy(t){
  const r=joystick.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2;
  let dx=t.clientX-cx,dy=t.clientY-cy;const max=r.width*.38,d=Math.hypot(dx,dy);
  if(d>max){dx=dx/d*max;dy=dy/d*max;}joy={x:dx/max,y:dy/max};knob.style.transform=`translate(${dx}px,${dy}px)`;
}

document.getElementById('dash').onclick=dash;document.getElementById('mDash').onclick=dash;
document.getElementById('skill').onclick=shadowSkill;document.getElementById('mSkill').onclick=shadowSkill;
document.getElementById('arise').onclick=arise;document.getElementById('mArise').onclick=arise;
document.getElementById('pot').onclick=usePot;document.getElementById('mPot').onclick=usePot;
document.getElementById('army').onclick=()=>toast(player.shadows.length?'Армия теней активна':'Армия теней пуста');
document.getElementById('mAttack').onclick=attack;
document.getElementById('play').onclick=()=>{menu.classList.add('hidden');running=true;toast('Добро пожаловать в мир теней')};
document.getElementById('fullscreen').onclick=async()=>{try{await document.documentElement.requestFullscreen();toast('Полноэкранный режим');}catch(e){toast('Полноэкранный режим недоступен')}};

function toggleMenu(show){
  menu.classList.toggle('hidden',!show);running=!show;
}

function update(dt){
  if(!running)return;
  time+=dt;
  player.invuln=Math.max(0,player.invuln-dt);player.attack=Math.max(0,player.attack-dt);player.dash=Math.max(0,player.dash-dt);
  player.mp=Math.min(player.maxMp,player.mp+dt*5);

  let mx=joy.x,my=joy.y;
  if(keys.KeyW||keys.ArrowUp)my-=1;if(keys.KeyS||keys.ArrowDown)my+=1;if(keys.KeyA||keys.ArrowLeft)mx-=1;if(keys.KeyD||keys.ArrowRight)mx+=1;
  const len=Math.hypot(mx,my);
  if(len>.1){
    mx/=len;my/=len;collideWorld(mx*210*dt,my*210*dt);player.face=Math.atan2(my,mx);
  }
  cam.x+=(player.x-cam.x)*Math.min(1,dt*5);cam.y+=(player.y-cam.y)*Math.min(1,dt*5);

  for(const e of enemies){
    if(!e.alive)continue;
    const d=distance(player,e);
    if(d<650){
      const dx=(player.x-e.x)/(d||1),dy=(player.y-e.y)/(d||1);
      if(d>e.radius+30)e.x+=dx*e.speed*dt,e.y+=dy*e.speed*dt;
      else if(d<e.radius+28&&player.invuln<=0){
        player.hp-=e.atk*.35;player.invuln=.8;
        if(player.hp<=0){player.hp=player.maxHp;player.x=0;player.y=150;toast('Вы возродились у лагеря');}
      }
    }
  }

  for(let i=projectiles.length-1;i>=0;i--){
    const p=projectiles[i];p.x+=p.vx*dt;p.y+=p.vy*dt;p.life-=dt;let hit=false;
    for(const e of enemies)if(e.alive&&distance(p,e)<e.radius+12){damageEnemy(e,p.damage);hit=true;break;}
    if(hit||p.life<=0)projectiles.splice(i,1);
  }
  for(let i=orbs.length-1;i>=0;i--){orbs[i].life-=dt;if(orbs[i].life<=0)orbs.splice(i,1);}
  for(let i=particles.length-1;i>=0;i--){
    const p=particles[i];p.life-=dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.vx*=.96;p.vy*=.96;if(p.life<=0)particles.splice(i,1);
  }
  for(const s of player.shadows){
    s.phase+=dt*2;const tx=player.x+Math.cos(s.phase)*55,ty=player.y+Math.sin(s.phase)*55;
    s.x+=(tx-s.x)*dt*3;s.y+=(ty-s.y)*dt*3;
  }
  updateHud();
}

function updateHud(){
  document.getElementById('level').textContent='Ур. '+player.level;
  document.getElementById('hpText').textContent=Math.max(0,Math.round(player.hp))+'/'+player.maxHp;
  document.getElementById('mpText').textContent=Math.round(player.mp)+'/'+player.maxMp;
  document.getElementById('hpBar').style.width=(player.hp/player.maxHp*100)+'%';
  document.getElementById('mpBar').style.width=(player.mp/player.maxMp*100)+'%';
  document.getElementById('xpBar').style.width=(player.xp/player.xpNext*100)+'%';
  document.getElementById('shadows').textContent=player.shadows.length+'/3';
  document.getElementById('quest').textContent=quest===0?'Задание: поговорите с Наставником':quest===1?'Задание: победите монстров ('+Math.min(3,kills)+'/3)':quest===2?'Задание: победите Рыцаря Крови Игриса':'Все задания выполнены';
  const boss=enemies.find(e=>e.boss);
  document.getElementById('boss').style.display=boss.alive&&distance(player,boss)<650?'block':'none';
  document.getElementById('bossBar').style.width=(boss.hp/boss.maxHp*100)+'%';
}

function drawWorld(){
  ctx.clearRect(0,0,W,H);
  const sky=ctx.createRadialGradient(W*.5,H*.45,20,W*.5,H*.45,Math.max(W,H)*.75);
  sky.addColorStop(0,'#21143d');sky.addColorStop(1,'#080511');ctx.fillStyle=sky;ctx.fillRect(0,0,W,H);
  ctx.save();
  ctx.translate(W/2,H/2);ctx.scale(cam.zoom,cam.zoom);ctx.translate(-cam.x,-cam.y);

  ctx.fillStyle='#17132a';ctx.fillRect(-650,-650,1300,1300);
  ctx.strokeStyle='rgba(168,85,247,.12)';
  ctx.lineWidth=1;
  for(let x=-600;x<=600;x+=100){ctx.beginPath();ctx.moveTo(x,-650);ctx.lineTo(x,650);ctx.stroke();}
  for(let y=-600;y<=600;y+=100){ctx.beginPath();ctx.moveTo(-650,y);ctx.lineTo(650,y);ctx.stroke();}

  ctx.strokeStyle='rgba(192,132,252,.32)';ctx.lineWidth=5;ctx.beginPath();ctx.arc(0,150,80,0,Math.PI*2);ctx.stroke();
  ctx.strokeStyle='rgba(239,68,68,.5)';ctx.beginPath();ctx.arc(0,-520,130,0,Math.PI*2);ctx.stroke();

  ctx.fillStyle='#38bdf8';ctx.beginPath();ctx.arc(0,260,12,0,Math.PI*2);ctx.fill();
  ctx.fillStyle='#eab308';ctx.fillText('НАСТАВНИК',-38,238);

  for(const o of orbs){ctx.globalAlpha=.65+.35*Math.sin(time*5);ctx.fillStyle='#a855f7';ctx.beginPath();ctx.arc(o.x,o.y,15,0,Math.PI*2);ctx.fill();ctx.globalAlpha=1;}
  for(const e of enemies)if(e.alive)drawEnemy(e);
  for(const s of player.shadows)drawShadow(s);
  drawPlayer();
  for(const p of projectiles){ctx.fillStyle='#c084fc';ctx.beginPath();ctx.arc(p.x,p.y,9,0,Math.PI*2);ctx.fill();}
  for(const p of particles){ctx.globalAlpha=Math.max(0,p.life);ctx.fillStyle=p.color;ctx.fillRect(p.x-p.size/2,p.y-p.size/2,p.size,p.size);}ctx.globalAlpha=1;
  ctx.restore();

  drawMinimap();
}

function drawPlayer(){
  ctx.save();ctx.translate(player.x,player.y);ctx.rotate(player.face+Math.PI/2);
  ctx.fillStyle='#201033';ctx.beginPath();ctx.moveTo(0,-30);ctx.lineTo(22,18);ctx.lineTo(0,10);ctx.lineTo(-22,18);ctx.closePath();ctx.fill();
  ctx.fillStyle='#c084fc';ctx.fillRect(-7,-20,14,24);
  ctx.fillStyle='#f8fafc';ctx.beginPath();ctx.arc(0,-31,10,0,Math.PI*2);ctx.fill();
  ctx.fillStyle='#7c3aed';ctx.fillRect(-2,-32,4,3);
  ctx.fillStyle='#ddd6fe';ctx.fillRect(-18,8,8,27);ctx.fillRect(10,8,8,27);
  ctx.restore();
  if(player.attack>0){ctx.strokeStyle='#c084fc';ctx.lineWidth=5;ctx.beginPath();ctx.arc(player.x,player.y,50,-.8+player.face,.8+player.face);ctx.stroke();}
}
function drawEnemy(e){
  ctx.save();ctx.translate(e.x,e.y);
  ctx.fillStyle=e.boss?'#3b0a18':e.type==='Орк'?'#4a4a2a':'#31442d';
  ctx.beginPath();ctx.arc(0,0,e.radius,0,Math.PI*2);ctx.fill();
  ctx.fillStyle=e.boss?'#ef4444':'#fb7185';ctx.fillRect(-e.radius*.55,-e.radius*.35,6,5);ctx.fillRect(e.radius*.25,-e.radius*.35,6,5);
  ctx.fillStyle='rgba(8,5,18,.9)';ctx.fillRect(-e.radius,-e.radius-18,e.radius*2,7);
  ctx.fillStyle=e.boss?'#ef4444':'#c084fc';ctx.fillRect(-e.radius,-e.radius-18,e.radius*2*(e.hp/e.maxHp),7);
  ctx.restore();
}
function drawShadow(s){
  ctx.save();ctx.translate(s.x,s.y);ctx.globalAlpha=.85;ctx.fillStyle='#651f8a';ctx.beginPath();ctx.arc(0,0,17,0,Math.PI*2);ctx.fill();ctx.fillStyle='#c084fc';ctx.fillRect(-10,-7,20,5);ctx.restore();
}
function drawMinimap(){
  mctx.clearRect(0,0,260,260);mctx.fillStyle='rgba(8,5,18,.92)';mctx.fillRect(0,0,260,260);
  mctx.strokeStyle='rgba(168,85,247,.3)';mctx.strokeRect(1,1,258,258);
  const dot=(x,y,c,r=5)=>{const mx=130+(x/650)*112,my=130+(y/650)*112;mctx.fillStyle=c;mctx.beginPath();mctx.arc(mx,my,r,0,Math.PI*2);mctx.fill();};
  dot(0,-520,'#ef4444',8);for(const e of enemies)if(e.alive&&e!==enemies[4])dot(e.x,e.y,'#fb7185',4);
  for(const o of orbs)dot(o.x,o.y,'#c084fc',6);dot(player.x,player.y,'#fff',7);
}

function loop(now){
  const dt=Math.min(.033,(now-last)/1000);last=now;
  update(dt);drawWorld();
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
