'use strict';

(() => {
  if (!window.THREE) {
    const note = document.createElement('p');
    note.className = 'menu-desc';
    note.textContent = 'Не удалось загрузить 3D-движок. Подключитесь к интернету и обновите страницу.';
    document.getElementById('menu-card')?.appendChild(note);
    document.getElementById('new-game').disabled = true;
    return;
  }
  function applyEquipmentVisuals(){
    const armor=state.equipped.armor,colors={leather:'#382a26',hunterArmor:'#27344a',monarchArmor:'#170b2b'};
    playerMesh.userData.body.color.set(colors[armor]||'#140d26');
    setWeapon(playerMesh,state.equipped.weapon==='dagger'?'dagger':'sword',armor==='monarchArmor'?'#c084fc':'#d8b4fe');
  }
  let audio=null;
  function playSound(frequency=280,duration=.1,type='sine'){
    if(settings.muted)return;
    const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)return;
    audio??=new Audio();if(audio.state==='suspended')audio.resume();
    const oscillator=audio.createOscillator(),gain=audio.createGain(),now=audio.currentTime;
    oscillator.type=type;oscillator.frequency.setValueAtTime(frequency,now);oscillator.frequency.exponentialRampToValueAtTime(Math.max(35,frequency*.45),now+duration);
    gain.gain.setValueAtTime(.055,now);gain.gain.exponentialRampToValueAtTime(.001,now+duration);
    oscillator.connect(gain);gain.connect(audio.destination);oscillator.start(now);oscillator.stop(now+duration+.01);
  }
  const $ = id => document.getElementById(id);
  const canvas = $('game');
  const SAVE_KEY = 'shadow-monarch-rpg-v3';
  const ranks = ['E', 'D', 'C', 'B', 'A', 'S', 'Монарх'];
  const itemDB = {
    dagger: { name: 'Кинжал охотника', type: 'weapon', atk: 4, price: 35, rarity: 'Обычный' },
    shadowBlade: { name: 'Клинок тени', type: 'weapon', atk: 15, price: 180, rarity: 'Эпический' },
    bloodSword: { name: 'Кровавый клинок', type: 'weapon', atk: 28, price: 420, rarity: 'Легендарный' },
    leather: { name: 'Кожаная броня', type: 'armor', def: 3, hp: 20, price: 45, rarity: 'Обычный' },
    hunterArmor: { name: 'Доспех охотника', type: 'armor', def: 10, hp: 75, price: 220, rarity: 'Редкий' },
    monarchArmor: { name: 'Плащ Монарха', type: 'armor', def: 20, hp: 140, mp: 40, price: 550, rarity: 'Легендарный' },
    ring: { name: 'Кольцо маны', type: 'accessory', int: 4, mp: 35, price: 150, rarity: 'Редкий' },
    crown: { name: 'Корона теней', type: 'accessory', int: 9, atk: 8, price: 600, rarity: 'Легендарный' },
    potion: { name: 'Зелье здоровья', type: 'consumable', heal: 90, price: 24, rarity: 'Расходник' },
    manaPotion: { name: 'Зелье маны', type: 'consumable', mana: 70, price: 24, rarity: 'Расходник' },
    ration: { name: 'Паёк охотника', type: 'food', hunger: 45, heal: 18, price: 12, rarity: 'Расходник' },
    water: { name: 'Чистая вода', type: 'food', thirst: 55, price: 8, rarity: 'Расходник' },
    wood: { name: 'Древесина', type: 'material', price: 4, rarity: 'Материал' },
    ore: { name: 'Железная руда', type: 'material', price: 8, rarity: 'Материал' },
    herb: { name: 'Лунная трава', type: 'material', price: 7, rarity: 'Материал' },
    essence: { name: 'Эссенция тени', type: 'material', price: 28, rarity: 'Редкий' }
  };
  const defaults = {
    level: 1, xp: 0, xpNext: 100, rank: 0, statPts: 3, skillPts: 1, mode:'story',wave:1,
    ammo:{pistol:12,rifle:30,shotgun:6,reservePistol:48,reserveRifle:120,reserveShotgun:30},
    stats: { str: 6, agi: 5, vit: 5, int: 5, mag: 5 },
    skills: { dash: 1, burst: 1, bolt: 1, mastery: 0 },
    hp: 180, mp: 100, st: 100, hunger: 100, thirst: 100, gold: 50,
    pos: { x: 0, z: 14 }, inventory: [{id:'dagger',qty:1},{id:'leather',qty:1},{id:'potion',qty:3},{id:'manaPotion',qty:2},{id:'ration',qty:2},{id:'water',qty:2}],
    equipped: { weapon:'dagger', armor:'leather', accessory:null }, shadows: [], quest: 0, kills: 0, bossKilled:false, chests: [], nodes: [], weather: 'clear',
    settings: { gfx:'medium', sens:1, touchScale:1, fpsLimit:60, muted:false, leftHand:false, controls:{}, buttonPositions:{} }
  };
  function mergeState(raw) {
    const s = JSON.parse(JSON.stringify(defaults));
    if (!raw || typeof raw !== 'object') return s;
    for (const k of ['level','xp','xpNext','rank','statPts','skillPts','hp','mp','st','hunger','thirst','gold','quest','kills','weather','bossKilled','mode','wave']) if (Number.isFinite(raw[k]) || typeof raw[k] === 'string' || typeof raw[k] === 'boolean') s[k] = raw[k];
    for (const k of ['stats','skills','equipped','settings','pos','ammo']) if (raw[k] && typeof raw[k] === 'object') s[k] = { ...s[k], ...raw[k] };
    for(const k of ['pistol','rifle','shotgun','reservePistol','reserveRifle','reserveShotgun']){
      const maximum={pistol:12,rifle:30,shotgun:6,reservePistol:300,reserveRifle:300,reserveShotgun:300}[k];
      const value=Number(s.ammo[k]);s.ammo[k]=Number.isFinite(value)?Math.max(0,Math.min(maximum,Math.floor(value))):defaults.ammo[k];
    }
    if (!['story','tdm','ffa','survival','lan'].includes(s.mode)) s.mode='story';
    if (Array.isArray(raw.inventory)) s.inventory = raw.inventory.filter(x => itemDB[x.id] && Number.isFinite(x.qty) && x.qty > 0);
    if (Array.isArray(raw.shadows)) s.shadows = raw.shadows.slice(0, 12).map(x => ({name:String(x.name || 'Тень'),level:Math.max(1,Number(x.level)||1),kind:String(x.kind || 'goblin')}));
    for (const k of ['chests','nodes']) if (Array.isArray(raw[k])) s[k] = raw[k].filter(x => typeof x === 'string');
    return s;
  }
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); } catch (e) { console.warn('Сохранение недоступно', e); }
  let state = mergeState(saved);
  let settings = { ...defaults.settings, ...(state.settings || {}), buttonPositions:{...(state.settings?.buttonPositions||{})} };
  if(!saved&&matchMedia('(pointer:coarse)').matches){settings.gfx='low';settings.fpsLimit=30;}
  document.body.classList.toggle('left-handed',!!settings.leftHand);
  document.documentElement.style.setProperty('--touch-scale',settings.touchScale);
  let gameRunning = false, lastTime = performance.now(), elapsed = 0, nextEncounter = 85, frameCount = 0, fpsTick = 0, fpsValue = 60;
  const keys = Object.create(null), joy = {x:0,y:0};
  let camYaw = 0, camPitch = 0, camDistance = 0, dragging = false, dragX=0, dragY=0, dragDelta=0, joyId = null, touchCameraId = null;
  let invTab = 'gear', toastTimer = 0, hudTimer = 0, attackCd = 0, combo = 0, block = false, invuln = 0, mapMarker = null;
  const cooldowns = {dash:0,burst:0,bolt:0,arise:0};
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#0b0716');
  scene.fog = new THREE.FogExp2('#151027', .008);
  const camera = new THREE.PerspectiveCamera(57, innerWidth/innerHeight, .1, 260);
  const renderer = new THREE.WebGLRenderer({canvas,antialias:!matchMedia('(pointer:coarse)').matches,alpha:false,powerPreference:'high-performance'});
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.25));
  const hemi = new THREE.HemisphereLight('#d9c4ff','#1b2030',1.05); scene.add(hemi);
  const sun = new THREE.DirectionalLight('#fff0d0',1.8); sun.position.set(38,60,25); sun.castShadow = true;
  sun.shadow.mapSize.set(1024,1024); sun.shadow.camera.left=-75; sun.shadow.camera.right=75; sun.shadow.camera.top=75; sun.shadow.camera.bottom=-75; sun.shadow.bias=-.0004; scene.add(sun);
  const ambient = new THREE.PointLight('#a855f7',1.4,40); ambient.position.set(0,7,-55); scene.add(ambient);
  const world = new THREE.Group(); scene.add(world);
  const dynamic = new THREE.Group(); scene.add(dynamic);
  const player = { x:state.pos.x || 0, z:state.pos.z || 14, y:0, yaw:0, hp:state.hp, mp:state.mp, st:state.st, hunger:state.hunger, thirst:state.thirst, attackAnim:0, jump:0, velY:0 };
  let playerMesh, shieldMesh, mentor, marker, rain, firstPersonWeapon, activeGun='rifle', gunCooldown=0, reloadTimer=0, aiming=false, layoutEditing=false, activeSkill=1;
  const gunSpecs={
    pistol:{label:'Пистолет охотника',mag:12,rate:.24,damage:34,range:55,spread:.16},
    rifle:{label:'Штурмовая винтовка',mag:30,rate:.105,damage:24,range:80,spread:.1},
    shotgun:{label:'Дробовик',mag:6,rate:.72,damage:17,range:24,spread:.5,pellets:7}
  };
  const enemies=[], chests=[], nodes=[], orbs=[], soldiers=[], particles=[], projectiles=[], telegraphs=[], remotePlayers=new Map();
  const materialCache = new Map();
  function mat(color, opts={}) { const key=JSON.stringify([color,opts]); if(!materialCache.has(key))materialCache.set(key,new THREE.MeshStandardMaterial({color,...opts})); return materialCache.get(key); }
  const basic = color => new THREE.MeshBasicMaterial({color});
  function mesh(geometry, material, parent=world) { const m=new THREE.Mesh(geometry,material); m.castShadow=true; m.receiveShadow=true; parent.add(m); return m; }
  function box(parent,x,y,z,sx,sy,sz,color,opts={}) { const m=mesh(new THREE.BoxGeometry(sx,sy,sz),mat(color,opts),parent);m.position.set(x,y,z);return m; }

  function buildWorld() {
    const ground=mesh(new THREE.PlaneGeometry(520,520),mat('#242238',{roughness:.97}),world); ground.rotation.x=-Math.PI/2;ground.position.y=-.08;ground.receiveShadow=true;ground.castShadow=false;
    const grass=mat('#273b2b',{roughness:1}), stone=mat('#383348',{roughness:.96}), waterMat=mat('#12365b',{roughness:.22,metalness:.3,emissive:'#092348',emissiveIntensity:.45});
    const lake=mesh(new THREE.CircleGeometry(21,48),waterMat,world);lake.rotation.x=-Math.PI/2;lake.position.set(-51,.015,12);lake.scale.set(1.6,.65,1);
    const stream=mesh(new THREE.PlaneGeometry(20,180),waterMat,world);stream.rotation.x=-Math.PI/2;stream.position.set(53,.01,-12);stream.rotation.z=.08;
    // The world is one continuous terrain with connected camp, forest, lake and dungeon regions.
    for(let i=0;i<100;i++){
      const a=(i/100)*Math.PI*2, r=112+(i%5)*11, h=24+(i%7)*7;
      const mountain=mesh(new THREE.ConeGeometry(15+(i%4)*4,h,6),mat(i%3?'#1c192c':'#29213b',{roughness:1}),world);
      mountain.position.set(Math.cos(a)*r,h/2-1,Math.sin(a)*r);
    }
    // Camp, mentor hut, road lanterns.
    const campCircle=mesh(new THREE.RingGeometry(5.5,6.1,48),new THREE.MeshBasicMaterial({color:'#9333ea',transparent:true,opacity:.55,side:THREE.DoubleSide}),world);campCircle.rotation.x=-Math.PI/2;campCircle.position.set(0,.03,14);
    const fireBase=mesh(new THREE.CylinderGeometry(.8,1,.35,8),mat('#35302e'),world);fireBase.position.set(3,.15,12);
    const flame=mesh(new THREE.ConeGeometry(.4,1.4,7),new THREE.MeshBasicMaterial({color:'#fb6b24'}),world);flame.position.set(3,.9,12);flame.name='flame';
    const hut= new THREE.Group();world.add(hut);
    box(hut,5,1.4,20,5,2.8,4,'#49372f');const roof=mesh(new THREE.ConeGeometry(4.2,2.6,4),mat('#30203b'),hut);roof.position.set(5,4,20);roof.rotation.y=Math.PI/4;
    mentor=createHumanoid('#243447','#38bdf8',1,'sword');mentor.position.set(7,0,15);world.add(mentor);
    marker=mesh(new THREE.OctahedronGeometry(.3),new THREE.MeshBasicMaterial({color:'#fbbf24'}),world);marker.position.set(7,3.4,15);
    for(let i=0;i<10;i++){const z=8-i*10;const pole=mesh(new THREE.CylinderGeometry(.12,.18,3,6),mat('#30251d'),world);pole.position.set(i%2?4:-4,1.5,z);const light=mesh(new THREE.SphereGeometry(.18,8,6),new THREE.MeshBasicMaterial({color:'#fbbf24'}),world);light.position.set(i%2?4:-4,3.1,z);}
    // Trees use shared geometry/materials; clearings connect every region.
    const trunkGeo=new THREE.CylinderGeometry(.22,.38,2.4,6), leafGeo=new THREE.ConeGeometry(1.65,3.5,7);
    const trunkMat=mat('#3a2927'),leafMat=mat('#1c342e',{roughness:.95});
    for(let i=0;i<155;i++){
      const x=(Math.random()-.5)*190,z=(Math.random()-.5)*185;
      if(Math.hypot(x,z-14)<17 || Math.hypot(x-7,z-15)<10 || Math.hypot(x,z+57)<18 || Math.hypot(x+51,z-12)<27 || Math.abs(x-53)<10) continue;
      const tree=new THREE.Group();world.add(tree);tree.position.set(x,0,z);tree.rotation.y=Math.random()*6.28;const scale=.75+Math.random()*.8;tree.scale.setScalar(scale);
      const tr=mesh(trunkGeo,trunkMat,tree);tr.position.y=1.2;tr.castShadow=true;
      const l1=mesh(leafGeo,leafMat,tree);l1.position.y=3.3;l1.castShadow=true;
      const l2=mesh(new THREE.ConeGeometry(1.2,2.7,7),leafMat,tree);l2.position.y=5;l2.castShadow=true;
    }
    // A glowing dungeon gate and arena visible from the camp road.
    for(const x of [-5.5,5.5]){const p=box(world,x,5.4,-57,2.2,10.8,2.3,'#30253a');p.castShadow=true;}
    const arch=box(world,0,10.7,-57,14,2,2.7,'#30253a');
    const portal=mesh(new THREE.CircleGeometry(4,32),new THREE.MeshBasicMaterial({color:'#8b35de',transparent:true,opacity:.68,side:THREE.DoubleSide}),world);portal.position.set(0,5,-57);portal.rotation.y=Math.PI;
    const arena=mesh(new THREE.RingGeometry(10,11,56),new THREE.MeshBasicMaterial({color:'#ef4444',transparent:true,opacity:.5,side:THREE.DoubleSide}),world);arena.rotation.x=-Math.PI/2;arena.position.set(0,.04,-88);
    // Resource nodes and loot containers.
    const resourceSpots=[[-20,7,'wood'],[-27,-2,'herb'],[19,-13,'ore'],[-35,-30,'herb'],[30,-45,'wood'],[-48,-23,'ore'],[45,25,'wood'],[-62,48,'herb']];
    resourceSpots.forEach(([x,z,type],i)=>createNode(x,z,type,'node'+i));
    [[-25,19,'c1','shadowBlade',70],[28,6,'c2','ring',55],[-41,-42,'c3','hunterArmor',85],[38,-55,'c4','essence',100],[15,-98,'c5','bloodSword',180]].forEach(([x,z,id,loot,gold])=>createChest(x,z,id,loot,gold));
    // Terrain stones and flowers add landmarks without external assets.
    for(let i=0;i<90;i++){
      const x=(Math.random()-.5)*180,z=(Math.random()-.5)*180;
      if(Math.hypot(x,z-14)<10||Math.hypot(x,z+88)<15)continue;
      if(i%3===0){const r=mesh(new THREE.DodecahedronGeometry(.35+Math.random()*.65,0),stone,world);r.position.set(x,.3,z);r.rotation.set(Math.random(),Math.random(),Math.random());}
      else {const f=mesh(new THREE.SphereGeometry(.12,6,5),basic(i%2?'#c084fc':'#fbbf24'),world);f.position.set(x,.45,z);}
    }
    createWeather();
  }

  function createHumanoid(bodyColor, eyeColor, scale=1, weapon='sword') {
    const g=new THREE.Group(), body=mat(bodyColor,{roughness:.48,metalness:.15}), glow=new THREE.MeshBasicMaterial({color:eyeColor});
    const torso=mesh(new THREE.BoxGeometry(.82,1.05,.48),body,g);torso.position.y=1.45;
    const head=mesh(new THREE.BoxGeometry(.48,.5,.48),body,g);head.position.y=2.23;
    for(const x of [-.12,.12]){const eye=mesh(new THREE.BoxGeometry(.08,.06,.04),glow,g);eye.position.set(x,2.26,-.25);}
    const legs=[];
    for(const x of [-.2,.2]){const leg=mesh(new THREE.BoxGeometry(.27,.8,.3),body,g);leg.position.set(x,.42,0);legs.push(leg);}
    const armL=mesh(new THREE.BoxGeometry(.24,.8,.24),body,g);armL.position.set(-.55,1.45,0);
    const armR=new THREE.Group();armR.position.set(.55,1.78,0);const arm=mesh(new THREE.BoxGeometry(.24,.8,.24),body,armR);arm.position.y=-.3;g.add(armR);
    const holder=new THREE.Group();holder.position.set(0,-.68,-.16);armR.add(holder);
    const cape=mesh(new THREE.BoxGeometry(.8,1.25,.06),mat('#100a1e'),g);cape.position.set(0,1.34,.29);
    g.userData={torso,head,legs,armL,armR,holder,body,glow};
    setWeapon(g,weapon,eyeColor);g.scale.setScalar(scale);return g;
  }
  function setWeapon(g,weapon,color='#c084fc'){
    const h=g.userData.holder;while(h.children.length)h.remove(h.children[0]);
    const blade=mesh(new THREE.BoxGeometry(weapon==='dagger'?.1:.16,.06,weapon==='dagger'?1.1:1.8),new THREE.MeshBasicMaterial({color}),h);blade.position.z=-.58;
    const guard=mesh(new THREE.BoxGeometry(.5,.1,.12),mat('#30213b'),h);guard.position.z=-.08;
  }

  const types={
    goblin:{name:'Гоблин',color:'#33472b',eye:'#fb7185',scale:.78,hp:80,atk:11,xp:28,speed:3.6,weapon:'dagger',drops:['herb','ration']},
    orc:{name:'Орк-воин',color:'#495234',eye:'#fb923c',scale:1.15,hp:175,atk:20,xp:60,speed:2.8,weapon:'sword',drops:['ore','essence']},
    golem:{name:'Каменный голем',color:'#4b5563',eye:'#38bdf8',scale:1.42,hp:280,atk:27,xp:100,speed:2.05,weapon:'sword',drops:['ore','essence']},
    boss:{name:'Рыцарь Крови Игрис',color:'#21101d',eye:'#ef4444',scale:1.9,hp:1250,atk:38,xp:450,speed:3.5,weapon:'sword',boss:true,drops:['bloodSword','crown']}
  };
  function spawnEnemy(kind,x,z,id='') {
    const t=types[kind],g=createHumanoid(t.color,t.eye,t.scale,t.weapon);g.position.set(x,0,z);world.add(g);
    const bar=document.createElement('div');bar.className='enemy-bar';bar.style.cssText='position:fixed;z-index:1;display:none;transform:translate(-50%,-100%);width:72px;text-align:center;font-size:10px;font-weight:800;text-shadow:0 2px 4px #000;pointer-events:none';bar.innerHTML=`<span>${t.name}</span><div style="height:5px;background:#170914;border:1px solid #a855f7;border-radius:6px;overflow:hidden"><i style="display:block;height:100%;width:100%;background:#ef4444"></i></div>`;document.body.appendChild(bar);
    enemies.push({...t,kind,id,mesh:g,bar,hp:t.hp,maxHp:t.hp,homeX:x,homeZ:z,alive:true,respawn:0,atkCd:1+Math.random(),special:4,flash:0});
  }
  function clearEnemies(){
    enemies.forEach(e=>{e.mesh.parent?.remove(e.mesh);e.bar.remove();});enemies.length=0;
  }
  function initEnemies(mode=state.mode){
    clearEnemies();
    if(mode==='tdm'){
      spawnEnemy('orc',-13,5,'bot-a');spawnEnemy('orc',13,3,'bot-b');spawnEnemy('goblin',-15,-13,'bot-c');spawnEnemy('goblin',15,-14,'bot-d');
    }else if(mode==='ffa'){
      spawnEnemy('goblin',-14,5,'bot-a');spawnEnemy('orc',14,2,'bot-b');spawnEnemy('goblin',-17,-15,'bot-c');spawnEnemy('orc',17,-18,'bot-d');spawnEnemy('golem',0,-35,'bot-e');
    }else if(mode==='survival'){
      for(let i=0;i<6;i++){const a=i/6*Math.PI*2;spawnEnemy(i%3?'goblin':'orc',Math.cos(a)*16,Math.sin(a)*16,`wave-1-${i}`);}
    }else if(mode==='lan'){
      spawnEnemy('goblin',-10,-14,'practice-a');spawnEnemy('orc',10,-18,'practice-b');
    }else{
      spawnEnemy('goblin',-13,5,'g1');spawnEnemy('goblin',-19,-6,'g2');spawnEnemy('goblin',17,1,'g3');
      spawnEnemy('orc',22,-25,'o1');spawnEnemy('orc',-23,-34,'o2');spawnEnemy('golem',0,-43,'golem1');
      if(state.quest<3)spawnEnemy('boss',0,-88,'boss');
    }
  }
  function createChest(x,z,id,loot,gold){
    const g=new THREE.Group();world.add(g);const body=mesh(new THREE.BoxGeometry(1.2,.8,.9),mat('#4c1d95',{metalness:.45,roughness:.35}),g);body.position.y=.4;
    const lid=mesh(new THREE.BoxGeometry(1.25,.18,.95),new THREE.MeshBasicMaterial({color:'#fbbf24'}),g);lid.position.y=.78;g.position.set(x,0,z);
    const c={x,z,id,loot,gold,mesh:g,opened:state.chests.includes(id)};g.visible=!c.opened;chests.push(c);
  }
  function createNode(x,z,type,id){
    const g=new THREE.Group();world.add(g);const color={wood:'#65452b',ore:'#64748b',herb:'#22c55e'}[type];
    if(type==='wood'){const trunk=mesh(new THREE.CylinderGeometry(.18,.3,1.7,6),mat('#65452b'),g);trunk.position.y=.85;const crown=mesh(new THREE.ConeGeometry(.9,1.5,6),mat('#35533c'),g);crown.position.y=2;}
    else if(type==='ore'){const rock=mesh(new THREE.DodecahedronGeometry(.72,0),mat('#64748b',{metalness:.25}),g);rock.position.y=.6;for(let i=0;i<3;i++){const crystal=mesh(new THREE.ConeGeometry(.18,.7,5),new THREE.MeshBasicMaterial({color:'#38bdf8'}),g);crystal.position.set((i-1)*.3,1,.1);}}
    else {for(let i=0;i<4;i++){const leaf=mesh(new THREE.SphereGeometry(.22,6,5),new THREE.MeshBasicMaterial({color:'#4ade80'}),g);leaf.position.set((Math.random()-.5)*.6,.2,Math.random()-.5);}}
    g.position.set(x,0,z);const n={x,z,type,id,mesh:g,harvested:state.nodes.includes(id)};g.visible=!n.harvested;nodes.push(n);
  }
  function createWeather(){
    const pos=new Float32Array(300*3);for(let i=0;i<300;i++){pos[i*3]=(Math.random()-.5)*50;pos[i*3+1]=Math.random()*25;pos[i*3+2]=(Math.random()-.5)*50;}
    const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.BufferAttribute(pos,3));
    rain=new THREE.Points(geo,new THREE.PointsMaterial({color:'#93c5fd',size:.13,transparent:true,opacity:.55}));rain.visible=false;scene.add(rain);
  }
  function applyGfx(name){
    settings.gfx=name;const d={low:.7,medium:1,high:1.3,ultra:1.65}[name]||1;
    renderer.setPixelRatio(Math.min(devicePixelRatio||1,d));renderer.shadowMap.enabled=name!=='low';sun.shadow.mapSize.set(name==='ultra'?2048:name==='high'?1536:1024,name==='ultra'?2048:name==='high'?1536:1024);
    scene.fog.density={low:.006,medium:.008,high:.009,ultra:.011}[name]||.008;
    $('gfx').value=name;
  }
  function applyWeather(type){
    state.weather=type;rain.visible=type==='rain'||type==='storm';rain.material.color.set(type==='storm'?'#c084fc':'#93c5fd');
    scene.fog.color.set(type==='storm'?'#21132e':'#151027');
  }
  buildWorld();initEnemies();
  playerMesh=createHumanoid('#140d26','#c084fc',1,'dagger');playerMesh.position.set(player.x,0,player.z);world.add(playerMesh);
  playerMesh.visible=false;
  firstPersonWeapon=new THREE.Group();camera.add(firstPersonWeapon);firstPersonWeapon.position.set(.34,-.28,-.58);
  function buildGunModel(kind,color,barrelLength){
    const g=new THREE.Group(),metal=new THREE.MeshStandardMaterial({color,metalness:.72,roughness:.28}),dark=new THREE.MeshStandardMaterial({color:'#171321',metalness:.35,roughness:.5});
    const part=(geo,material,x,y,z)=>{const m=new THREE.Mesh(geo,material);m.position.set(x,y,z);m.castShadow=false;m.receiveShadow=false;g.add(m);return m;};
    part(new THREE.BoxGeometry(kind==='shotgun'?.14:.12,.15,.24),dark,0,-.08,.02);
    part(new THREE.BoxGeometry(.1,.11,barrelLength),metal,0,.01,-barrelLength*.48);
    part(new THREE.BoxGeometry(.17,.11,.2),dark,0,-.02,-barrelLength*.9);
    part(new THREE.BoxGeometry(.08,.2,.1),dark,0,-.19,.06);
    if(kind==='rifle'){part(new THREE.BoxGeometry(.09,.22,.12),metal,0,-.19,-.02);part(new THREE.BoxGeometry(.07,.22,.2),dark,0,.02,-.32);}
    if(kind==='shotgun')part(new THREE.BoxGeometry(.16,.09,.35),dark,0,-.13,-.25);
    g.name=kind;return g;
  }
  firstPersonWeapon.add(buildGunModel('pistol','#9ca3af',.46),buildGunModel('rifle','#6b7280',.72),buildGunModel('shotgun','#92400e',.62));
  function refreshWeaponHud(){
    const spec=gunSpecs[activeGun],reserve=state.ammo[`reserve${activeGun[0].toUpperCase()}${activeGun.slice(1)}`]||0;
    $('weapon-name').textContent=spec.label;$('ammo-count').textContent=`${state.ammo[activeGun]??spec.mag} / ${reserve}`;
    $('ammo').classList.toggle('show',state.mode!=='story');$('crosshair').style.display=state.mode==='story'?'none':'block';
    firstPersonWeapon.children.forEach(g=>g.visible=state.mode!=='story'&&g.name===activeGun);
    document.querySelectorAll('[data-mobile="fire"] use').forEach(icon=>icon.setAttribute('href',state.mode==='story'?'#icon-sword':'#icon-gun'));
  }
  function chooseMode(mode,resetEnemies=false){
    state.mode=['story','tdm','ffa','survival','lan'].includes(mode)?mode:'story';
    if(resetEnemies)initEnemies(state.mode);
    activeGun='rifle';reloadTimer=0;gunCooldown=0;
    refreshWeaponHud();
    $('mode-select').value=state.mode;
  }
  function reloadGun(){
    if(state.mode==='story'||reloadTimer>0)return;
    const spec=gunSpecs[activeGun],reserveKey=`reserve${activeGun[0].toUpperCase()}${activeGun.slice(1)}`,current=state.ammo[activeGun]??spec.mag;
    if(current>=spec.mag||!(state.ammo[reserveKey]>0)){addToast(current>=spec.mag?'Магазин уже полон':'Патроны закончились');return;}
    reloadTimer=1.05;addToast('Перезарядка…');
  }
  function cycleGun(){
    if(reloadTimer>0)return;
    if(state.mode==='story'){activeSkill=activeSkill%3+1;document.querySelectorAll('[data-action="skill-cycle"] small').forEach(x=>x.textContent=activeSkill);return;}
    activeGun=({pistol:'rifle',rifle:'shotgun',shotgun:'pistol'})[activeGun];refreshWeaponHud();
  }
  function fireGun(){
    if(!gameRunning)return;
    if(state.mode==='story'){attack();return;}
    if(gunCooldown>0||reloadTimer>0)return;
    const spec=gunSpecs[activeGun],ammo=state.ammo[activeGun]??spec.mag;
    if(ammo<=0){reloadGun();return;}
    gunCooldown=spec.rate;state.ammo[activeGun]=ammo-1;
    playSound(activeGun==='shotgun'?95:activeGun==='rifle'?145:205,.09,'square');
    firstPersonWeapon.position.y=-.31;
    const direction=new THREE.Vector3();camera.getWorldDirection(direction);
    for(let pellet=0;pellet<(spec.pellets||1);pellet++){
      const shot=direction.clone().add(new THREE.Vector3((Math.random()-.5)*spec.spread,(Math.random()-.5)*spec.spread,(Math.random()-.5)*spec.spread)).normalize();
      let target=null,closest=spec.range;
      enemies.forEach(e=>{
        if(!e.alive)return;
        const center=e.mesh.position.clone().add(new THREE.Vector3(0,e.scale*1.35,0)),to=center.sub(camera.position),distance=to.dot(shot);
        if(distance<=0||distance>=closest)return;
        const miss=to.addScaledVector(shot,-distance).length();
        if(miss<e.scale*.82){closest=distance;target=e;}
      });
      if(target)damageEnemy(target,Math.max(1,Math.round(spec.damage*(.88+Math.random()*.24))),false);
    }
    if(network.socket?.readyState===WebSocket.OPEN)network.send({type:'action',action:'shoot',x:player.x,z:player.z,yaw:camYaw,gun:activeGun});
    refreshWeaponHud();
  }
  function applyButtonLayout(){
    document.querySelectorAll('[data-mobile]').forEach(button=>{
      const key=button.dataset.mobile,point=settings.buttonPositions[key]||({skill:[72,68],interact:[82,49],jump:[90,67],fire:[88,83]})[key];
      button.style.setProperty('--bx',`${point[0]}%`);button.style.setProperty('--by',`${point[1]}%`);
    });
  }
  applyButtonLayout();
  refreshWeaponHud();
  applyEquipmentVisuals();
  shieldMesh=mesh(new THREE.SphereGeometry(1.25,12,10),new THREE.MeshBasicMaterial({color:'#60a5fa',transparent:true,opacity:.23,wireframe:true}),playerMesh);shieldMesh.position.y=1.4;shieldMesh.visible=false;
  state.shadows.forEach(s=>createSoldier(s));
  applyGfx(settings.gfx);applyWeather(settings.weather);resize();

  function createSoldier(data){
    const g=createHumanoid('#160b2c','#c084fc',data.kind==='boss'?1.3:.82,'sword');g.position.set(player.x+(Math.random()-.5)*4,0,player.z+(Math.random()-.5)*4);world.add(g);
    const s={data,mesh:g,atkCd:Math.random()};soldiers.push(s);return s;
  }
  function addToast(text,color='#e9d5ff'){
    const el=$('toast');el.textContent=text;el.style.borderColor=color;el.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('show'),2400);
  }
  function derived(){
    const w=itemDB[state.equipped.weapon]||{},a=itemDB[state.equipped.armor]||{},ac=itemDB[state.equipped.accessory]||{};
    const st=state.stats;return {atk:12+st.str*2.5+(w.atk||0)+(ac.atk||0)+(state.skills.mastery||0)*3,def:st.vit*.8+(a.def||0),speed:5.2+Math.min(st.agi*.08,1.4),
      maxHp:110+st.vit*13+(a.hp||0)+(state.level-1)*8,maxMp:55+st.int*10+(a.mp||0)+(ac.mp||0),maxShadows:3+Math.floor(st.int/4)+Math.floor((state.skills.mastery||0)/2),
      arise:Math.min(95,45+st.int*3+state.rank*5+(state.skills.mastery||0)*5)};
  }
  function save(silent=false){
    try{
      state.pos={x:+player.x.toFixed(1),z:+player.z.toFixed(1)};state.hp=player.hp;state.mp=player.mp;state.st=player.st;state.hunger=player.hunger;state.thirst=player.thirst;state.settings=settings;
      localStorage.setItem(SAVE_KEY,JSON.stringify(state));if(!silent)addToast('Игра сохранена','#4ade80');
    }catch(e){console.error('Не удалось сохранить игру',e);if(!silent)addToast('Не удалось сохранить: память недоступна','#f87171');}
  }
  function loadSaved(){
    try{const raw=localStorage.getItem(SAVE_KEY);if(!raw)return false;state=mergeState(JSON.parse(raw));player.x=state.pos.x||0;player.z=state.pos.z||14;player.hp=state.hp;player.mp=state.mp;player.st=state.st;player.hunger=state.hunger;player.thirst=state.thirst;survivalWave=state.wave||1;settings={...defaults.settings,...state.settings,buttonPositions:{...(state.settings?.buttonPositions||{})}};document.body.classList.toggle('left-handed',!!settings.leftHand);document.documentElement.style.setProperty('--touch-scale',settings.touchScale);applyButtonLayout();applyGfx(settings.gfx);applyWeather(state.weather);return true;}
    catch(e){console.error('Повреждено сохранение',e);addToast('Сохранение повреждено');return false;}
  }
  function addItem(id,qty=1){
    if(!itemDB[id])return;const it=state.inventory.find(x=>x.id===id);if(it)it.qty+=qty;else state.inventory.push({id,qty});
    addToast(`Получено: ${itemDB[id].name} ×${qty}`,'#38bdf8');
  }
  function removeItem(id,qty=1){const it=state.inventory.find(x=>x.id===id);if(!it||it.qty<qty)return false;it.qty-=qty;if(it.qty<=0)state.inventory=state.inventory.filter(x=>x!==it);return true;}
  function floatText(pos,text,color='#fff'){
    const v=pos.clone().project(camera);if(v.z>1)return;const el=document.createElement('div');el.className='dmg';el.textContent=text;el.style.left=((v.x*.5+.5)*innerWidth)+'px';el.style.top=((-v.y*.5+.5)*innerHeight)+'px';el.style.color=color;document.body.appendChild(el);setTimeout(()=>el.remove(),850);
  }
  function particleBurst(pos,color,count=10,speed=4){
    const geo=sharedParticleGeo;
    for(let i=0;i<count;i++){
      if(particles.length>220)break;
      const m=new THREE.Mesh(geo,particleMaterial(color));m.position.copy(pos);scene.add(m);
      particles.push({mesh:m,vel:new THREE.Vector3((Math.random()-.5)*speed,Math.random()*speed+1,(Math.random()-.5)*speed),life:.45+Math.random()*.5});
    }
  }
  const sharedParticleGeo=new THREE.OctahedronGeometry(.12);
  function particleMaterial(c){if(!materialCache.has(c+'particle'))materialCache.set(c+'particle',new THREE.MeshBasicMaterial({color:c,transparent:true}));return materialCache.get(c+'particle');}
  function lightPillar(x,z,color='#c084fc'){
    const m=mesh(new THREE.CylinderGeometry(.3,1.2,12,10,1,true),new THREE.MeshBasicMaterial({color,transparent:true,opacity:.5,side:THREE.DoubleSide}),dynamic);m.position.set(x,6,z);particles.push({mesh:m,life:.75,vel:new THREE.Vector3(),pillar:true});
  }
  let survivalWave=state.wave||1;
  function damageEnemy(e,damage,crit=false,knock=null){
    if(!e.alive)return;e.hp-=damage;e.flash=.13;
    playSound(crit?175:240,.11,'triangle');
    floatText(e.mesh.position.clone().add(new THREE.Vector3(0,e.boss?5:3,0)),crit?`${damage}!`:`${damage}`,crit?'#fbbf24':'#fff');
    particleBurst(e.mesh.position.clone().add(new THREE.Vector3(0,1,0)),e.boss?'#ef4444':'#c084fc',8,4);
    if(knock&&!e.boss)e.mesh.position.addScaledVector(knock,.5);
    if(e.hp<=0){
      e.alive=false;e.mesh.visible=false;e.bar.style.display='none';particleBurst(e.mesh.position,'#a855f7',22,6);
      e.respawn=e.boss||state.mode==='survival'?Infinity:45;
      const orbMesh=mesh(new THREE.SphereGeometry(.48,12,10),new THREE.MeshBasicMaterial({color:'#a855f7',transparent:true,opacity:.84}),dynamic);
      orbMesh.position.set(e.mesh.position.x,1.1,e.mesh.position.z);
      orbs.push({x:e.mesh.position.x,z:e.mesh.position.z,kind:e.kind,life:25,mesh:orbMesh});
      gainXp(e.xp);state.kills++;state.gold+=e.boss?350:12+Math.floor(Math.random()*18);
      if(Math.random()<.55)addItem(e.drops[Math.floor(Math.random()*e.drops.length)],1);
      if(Math.random()<.25)addItem('potion',1);
      if(e.boss){state.bossKilled=true;state.quest=3;addItem('bloodSword',1);addItem('crown',1);addToast('Игрис повержен! Легендарная добыча получена','#fbbf24');}
      if(state.quest===1&&state.kills>=3){state.quest=2;addToast('Задание обновлено: победите Игрисa','#fbbf24');}
      save(true);
    }
  }
  function gainXp(amount){
    state.xp+=amount;
    while(state.xp>=state.xpNext){state.xp-=state.xpNext;state.level++;state.xpNext=Math.round(state.xpNext*1.32);state.rank=Math.min(ranks.length-1,Math.floor((state.level-1)/2));state.statPts+=3;state.skillPts++;
      const d=derived();player.hp=d.maxHp;player.mp=d.maxMp;addToast(`УРОВЕНЬ ${state.level} · РАНГ ${ranks[state.rank]} · +3 характеристики`,'#fbbf24');lightPillar(player.x,player.z,'#fbbf24');
    }
  }
  function nearestInteraction(){
    const candidates=[];
    if(mentor)candidates.push({d:Math.hypot(player.x-mentor.position.x,player.z-mentor.position.z),kind:'mentor',obj:mentor});
    candidates.push({d:Math.hypot(player.x-3,player.z-12),kind:'camp',obj:null});
    for(const c of chests)if(!c.opened)candidates.push({d:Math.hypot(player.x-c.x,player.z-c.z),kind:'chest',obj:c});
    for(const n of nodes)if(!n.harvested)candidates.push({d:Math.hypot(player.x-n.x,player.z-n.z),kind:'node',obj:n});
    for(const o of orbs)candidates.push({d:Math.hypot(player.x-o.x,player.z-o.z),kind:'orb',obj:o});
    candidates.sort((a,b)=>a.d-b.d);return candidates[0]&&candidates[0].d<4.5?candidates[0]:null;
  }
  function interact(){
    const item=nearestInteraction();if(!item){addToast('Рядом нечего подобрать или открыть');return;}
    if(item.kind==='mentor'){
      if(state.quest===0){state.quest=state.kills>=3?2:1;addToast(state.quest===2?'Наставник: отправляйся к вратам подземелья!':'Наставник: победи трёх монстров, затем отправляйся к вратам!','#38bdf8');}
      else if(state.quest===1)addToast(`Наставник: осталось врагов ${Math.max(0,3-state.kills)}`,'#38bdf8');
      else if(state.quest===2)addToast('Наставник: арена Игрисa — на севере, за каменными вратами','#fbbf24');
      else addToast('Наставник: ты стал истинным Монархом теней','#c084fc');
    }else if(item.kind==='camp'){
      player.hp=Math.min(derived().maxHp,player.hp+45);player.mp=Math.min(derived().maxMp,player.mp+35);player.st=100;
      player.hunger=Math.min(100,player.hunger+12);player.thirst=Math.min(100,player.thirst+12);addToast('Отдых у костра восстановил силы','#fb923c');
    }else if(item.kind==='chest'){
      const c=item.obj;c.opened=true;c.mesh.visible=false;state.chests.push(c.id);state.gold+=c.gold;addItem(c.loot);particleBurst(new THREE.Vector3(c.x,1,c.z),'#fbbf24',18,6);save(true);
    }else if(item.kind==='node'){
      const n=item.obj;n.harvested=true;n.mesh.visible=false;state.nodes.push(n.id);addItem(n.type, n.type==='herb'?2:1);if(n.type==='wood')addItem('wood');save(true);
    }else if(item.kind==='orb'){
      const idx=orbs.indexOf(item.obj);if(idx>=0)extractOrb(item.obj,idx);
    }
  }
  function extractOrb(orb,index=orbs.indexOf(orb)){
    const d=derived();if(state.shadows.length>=d.maxShadows){addToast(`Лимит армии (${d.maxShadows}) достигнут`,'#fbbf24');return;}
    if(Math.random()*100>d.arise){addToast(`Не удалось извлечь тень · шанс ${d.arise}%`,'#fbbf24');orbs.splice(index,1);return;}
    const t=types[orb.kind]||types.goblin,data={name:`Тень: ${t.name}`,kind:orb.kind,level:state.level};state.shadows.push(data);createSoldier(data);
    orbs.splice(index,1);if(orb.mesh)scene.remove(orb.mesh);lightPillar(orb.x,orb.z,'#e879f9');particleBurst(new THREE.Vector3(orb.x,1,orb.z),'#c084fc',22,7);playSound(90,.55,'sawtooth');addToast('ВОССТАНЬ! Тень присоединилась к армии','#e879f9');save(true);
  }
  function extractShadows(){const o=orbs.find(x=>Math.hypot(player.x-x.x,player.z-x.z)<9);if(o)extractOrb(o);else addToast('Подойдите к сфере тени');}
  function attack(heavy=false){
    if(!gameRunning||attackCd>0)return;
    const d=derived();if(heavy&&player.st<24){addToast('Мало выносливости');return;}
    attackCd=heavy?.68:.34;player.attackAnim=heavy?.42:.28;combo=(combo%3)+1;if(heavy)player.st-=24;playSound(heavy?130:320,heavy?.18:.1,'sawtooth');
    const fwd=new THREE.Vector3(0,0,-1).applyAxisAngle(new THREE.Vector3(0,1,0),camYaw);let hit=false;
    for(const e of enemies){if(!e.alive)continue;const to=e.mesh.position.clone().sub(playerMesh.position);const dist=to.length();const angle=fwd.angleTo(to.normalize());const range=e.boss?5.4:3.8;
      if(dist<range&&angle<1.22){const dmg=Math.round(d.atk*(heavy?2.05:combo===3?1.48:1)*(.9+Math.random()*.2));damageEnemy(e,dmg,heavy||combo===3,fwd);hit=true;}}
    if(hit)particleBurst(playerMesh.position.clone().addScaledVector(fwd,1.7).add(new THREE.Vector3(0,1.2,0)),heavy?'#fbbf24':'#e879f9',12,5);
    if(network.socket?.readyState===WebSocket.OPEN)network.send({type:'action',action:heavy?'heavy':'attack',x:player.x,z:player.z,yaw:playerMesh.rotation.y});
  }
  function doDodge(){
    if(player.st<20){addToast('Мало выносливости');return;}player.st-=20;invuln=.55;
    const dir=new THREE.Vector3(-Math.sin(camYaw),0,-Math.cos(camYaw));playerMesh.position.addScaledVector(dir,4.5);player.x=playerMesh.position.x;player.z=playerMesh.position.z;particleBurst(playerMesh.position.clone().add(new THREE.Vector3(0,1,0)),'#c084fc',14,5);
  }
  function useSkill(n){
    const d=derived(),map={1:'dash',2:'burst',3:'bolt'},key=map[n];
    if(!key||cooldowns[key]>0)return;
    const cost={dash:18,burst:28,bolt:16}[key];if(player.mp<cost){addToast('Недостаточно маны','#38bdf8');return;}player.mp-=cost;
    if(key==='dash'){
      cooldowns.dash=4;invuln=.45;const fwd=new THREE.Vector3(0,0,-1).applyAxisAngle(new THREE.Vector3(0,1,0),playerMesh.rotation.y);playerMesh.position.addScaledVector(fwd,8);player.x=playerMesh.position.x;player.z=playerMesh.position.z;
      lightPillar(player.x,player.z);for(const e of enemies)if(e.alive&&e.mesh.position.distanceTo(playerMesh.position)<6)damageEnemy(e,Math.round(d.atk*(2+state.skills.dash*.35)),true,fwd);
    }else if(key==='burst'){
      cooldowns.burst=6;particleBurst(playerMesh.position.clone().add(new THREE.Vector3(0,1,0)),'#38bdf8',32,9);
      for(const e of enemies)if(e.alive&&e.mesh.position.distanceTo(playerMesh.position)<8)damageEnemy(e,Math.round(d.atk*(2.2+state.skills.burst*.35)),true);
    }else{
      cooldowns.bolt=2.4;const dir=new THREE.Vector3(0,0,-1).applyAxisAngle(new THREE.Vector3(0,1,0),playerMesh.rotation.y);const orb=mesh(new THREE.IcosahedronGeometry(.3,1),new THREE.MeshBasicMaterial({color:'#c084fc'}),dynamic);orb.position.copy(playerMesh.position).add(new THREE.Vector3(0,1.5,0)).addScaledVector(dir,1.4);projectiles.push({mesh:orb,dir,life:2,speed:25,damage:Math.round(d.atk*(1.7+state.skills.bolt*.3))});
    }
  }
  function usePotion(id='potion'){
    const info=itemDB[id];if(!info||!removeItem(id)){addToast('Предмет закончился','#fbbf24');return;}
    if(info.heal)player.hp=Math.min(derived().maxHp,player.hp+info.heal);
    if(info.mana)player.mp=Math.min(derived().maxMp,player.mp+info.mana);
    if(info.hunger)player.hunger=Math.min(100,player.hunger+info.hunger);
    if(info.thirst)player.thirst=Math.min(100,player.thirst+info.thirst);
    addToast(`Использовано: ${info.name}`,'#4ade80');updateHud();
  }
  function doJump(){if(player.jump<=0){player.velY=8.5;player.jump=.65;}}
  function ariseKey(){extractShadows();}
  function toggleArmy(){
    if(!soldiers.length){addToast('Армия пуста — извлеките тень [R]');return;}
    const visible=!soldiers[0].mesh.visible;soldiers.forEach(s=>{s.mesh.visible=visible;});
    addToast(visible?'Армия теней призвана':'Армия скрылась в тени','#c084fc');
  }
  function action(name){
    if(name==='attack'||name==='fire')fireGun();else if(name==='reload')reloadGun();else if(name==='skill-cycle'){if(state.mode==='story'){useSkill(activeSkill);activeSkill=activeSkill%3+1;document.querySelectorAll('[data-action="skill-cycle"] small').forEach(x=>x.textContent=activeSkill);}else cycleGun();}else if(name==='heavy')attack(true);else if(name==='interact')interact();else if(name==='dodge')doDodge();else if(name==='jump')doJump();else if(name==='arise')ariseKey();else if(name==='army')toggleArmy();else if(name==='potion')usePotion();else if(name==='skill1')useSkill(1);else if(name==='skill2')useSkill(2);else if(name==='skill3')useSkill(3);
  }
  const defaultMap={KeyE:'interact',KeyR:'reload',KeyX:'arise',KeyQ:'block',KeyT:'army',KeyH:'potion',KeyF:'heavy',KeyI:'inventory',Tab:'inventory',Digit1:'skill1',Digit2:'skill2',Digit3:'skill3',Space:'jump',ShiftLeft:'dodge'};
  function keyAction(code){return settings.controls?.[code]||defaultMap[code];}
  addEventListener('keydown',e=>{
    if(document.activeElement?.matches('[data-remap]'))return;
    if(e.code==='Tab')e.preventDefault();keys[e.code]=true;
    const mapped=keyAction(e.code);
    if(mapped==='inventory'){toggleModal('inventory');return;}
    if(e.code==='Escape'){if(!$('quick-menu').classList.contains('hidden')){$('quick-menu').classList.add('hidden');gameRunning=true;}else if(gameRunning){toggleModal('quick-menu',true);gameRunning=false;}return;}
    if(!gameRunning)return;
    if(mapped==='block')block=true;else if(mapped)action(mapped);
  });
  addEventListener('keyup',e=>{keys[e.code]=false;if(keyAction(e.code)==='block')block=false;});
  canvas.addEventListener('contextmenu',e=>e.preventDefault());
  canvas.addEventListener('mousedown',e=>{if(!gameRunning)return;if(e.button===2){aiming=true;return;}if(e.button===0){fireGun();dragging=true;dragX=e.clientX;dragY=e.clientY;try{const request=canvas.requestPointerLock?.();request?.catch?.(()=>{});}catch{}}});
  addEventListener('mousemove',e=>{if(document.pointerLockElement===canvas){camYaw-=e.movementX*.0025*settings.sens;camPitch=Math.max(-1.15,Math.min(1.15,camPitch-e.movementY*.002*settings.sens));return;}if(!dragging)return;const dx=e.clientX-dragX,dy=e.clientY-dragY;dragDelta+=Math.abs(dx)+Math.abs(dy);camYaw-=dx*.006*settings.sens;camPitch=Math.max(-1.15,Math.min(1.15,camPitch-dy*.004*settings.sens));dragX=e.clientX;dragY=e.clientY;});
  addEventListener('mouseup',e=>{if(e.button===2)aiming=false;dragging=false;});
  canvas.addEventListener('wheel',e=>{if(e.deltaY<0)cycleGun();else reloadGun();},{passive:true});
  const zone=$('joystick'),knob=$('knob');
  zone.addEventListener('touchstart',e=>{e.preventDefault();const t=e.changedTouches[0];joyId=t.identifier;updateJoy(t);},{passive:false});
  zone.addEventListener('touchmove',e=>{e.preventDefault();for(const t of e.changedTouches)if(t.identifier===joyId)updateJoy(t);},{passive:false});
  zone.addEventListener('touchend',e=>{for(const t of e.changedTouches)if(t.identifier===joyId){joyId=null;joy.x=joy.y=0;knob.style.transform='translate(0,0)';}},{passive:false});
  function updateJoy(t){const r=zone.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2;let dx=t.clientX-cx,dy=t.clientY-cy;const max=r.width*.38,d=Math.hypot(dx,dy);if(d>max){dx*=max/d;dy*=max/d;}joy.x=dx/max;joy.y=dy/max;knob.style.transform=`translate(${dx}px,${dy}px)`;}
  const touchCam=$('touch-camera');
  touchCam.addEventListener('touchstart',e=>{const t=e.changedTouches[0];touchCameraId=t.identifier;dragX=t.clientX;dragY=t.clientY;},{passive:true});
  touchCam.addEventListener('touchmove',e=>{for(const t of e.changedTouches)if(t.identifier===touchCameraId){camYaw-=(t.clientX-dragX)*.007*settings.sens;camPitch=Math.max(-1.15,Math.min(1.15,camPitch-(t.clientY-dragY)*.005*settings.sens));dragX=t.clientX;dragY=t.clientY;}},{passive:true});
  touchCam.addEventListener('touchend',()=>{touchCameraId=null;});
  document.querySelectorAll('[data-action]').forEach(b=>{
    b.addEventListener('click',e=>{e.preventDefault();if(!layoutEditing)action(b.dataset.action);});
    if(b.dataset.mobile)b.addEventListener('pointerdown',e=>{
      if(!layoutEditing)return;e.preventDefault();b.setPointerCapture(e.pointerId);
      const move=event=>{if(event.pointerId!==e.pointerId)return;const x=Math.max(6,Math.min(96,event.clientX/innerWidth*100)),y=Math.max(8,Math.min(92,event.clientY/innerHeight*100));settings.buttonPositions[b.dataset.mobile]=[x,y];applyButtonLayout();};
      const up=event=>{if(event.pointerId!==e.pointerId)return;b.removeEventListener('pointermove',move);b.removeEventListener('pointerup',up);save(true);};
      b.addEventListener('pointermove',move);b.addEventListener('pointerup',up);
    });
  });
  document.querySelectorAll('[data-hold="block"]').forEach(b=>{
    b.addEventListener('pointerdown',e=>{e.preventDefault();block=true;b.setPointerCapture(e.pointerId);});
    b.addEventListener('pointerup',()=>{block=false;});b.addEventListener('pointercancel',()=>{block=false;});
  });
  // Gamepad: analog movement and standard south/east/shoulder buttons.
  function readGamepad(){
    const gp=navigator.getGamepads?.()[0];if(!gp)return;
    if(gp.axes.length>=2){joy.x=Math.abs(gp.axes[0])>.16?gp.axes[0]:0;joy.y=Math.abs(gp.axes[1])>.16?gp.axes[1]:0;}
    if(gp.buttons[0]?.pressed&&!readGamepad.prev0)action('jump');
    if(gp.buttons[1]?.pressed&&!readGamepad.prev1)action('dodge');
    if(gp.buttons[2]?.pressed&&!readGamepad.prev2)action('attack');
    if(gp.buttons[3]?.pressed&&!readGamepad.prev3)action('interact');
    readGamepad.prev0=gp.buttons[0]?.pressed;readGamepad.prev1=gp.buttons[1]?.pressed;readGamepad.prev2=gp.buttons[2]?.pressed;readGamepad.prev3=gp.buttons[3]?.pressed;
  }
  function toggleModal(id,show){
    const el=$(id);if(!el)return;const open=typeof show==='boolean'?show:el.classList.contains('hidden');el.classList.toggle('hidden',!open);if(open&&id==='inventory')renderInventory();
    if(open&&id==='settings'){$('gfx').value=settings.gfx;$('sens').value=settings.sens;$('touch-size').value=settings.touchScale;$('fps-limit').value=String(settings.fpsLimit||60);$('mute').checked=settings.muted;$('left-hand').checked=!!settings.leftHand;}
  }
  document.querySelectorAll('[data-open]').forEach(b=>b.onclick=()=>{if(b.closest('#quick-menu')){toggleModal('quick-menu',false);gameRunning=true;}toggleModal(b.dataset.open==='map'?'map-modal':b.dataset.open);});
  document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>{const modal=b.closest('.modal');modal.classList.add('hidden');if(modal.id==='quick-menu')gameRunning=true;});
  document.querySelectorAll('.modal').forEach(m=>m.addEventListener('click',e=>{if(e.target===m)m.classList.add('hidden');}));
  $('menu-settings').onclick=()=>toggleModal('settings',true);$('menu-controls').onclick=()=>toggleModal('controls-modal',true);$('menu-lan').onclick=()=>toggleModal('lan-modal',true);$('menu-privacy').onclick=()=>toggleModal('privacy-modal',true);
  $('delete-save').onclick=()=>{try{localStorage.removeItem(SAVE_KEY);saved=null;$('continue').disabled=true;addToast('Локальное сохранение удалено','#4ade80');}catch(e){console.error('Не удалось удалить сохранение',e);addToast('Не удалось удалить сохранение','#f87171');}};
  $('fullscreen').onclick=async()=>{try{if(!document.fullscreenElement){await document.documentElement.requestFullscreen();screen.orientation?.lock?.('landscape').catch?.(()=>{});}else await document.exitFullscreen();}catch(e){addToast('Полный экран не поддерживается браузером');}};
  $('open-quick-menu').onclick=()=>{toggleModal('quick-menu',true);gameRunning=false;};
  $('quick-save').onclick=()=>save();
  $('quick-resume').onclick=()=>{toggleModal('quick-menu',false);gameRunning=true;};
  $('mode-select').value=state.mode;
  $('layout-edit').onclick=()=>{layoutEditing=!layoutEditing;document.querySelector('.touch-actions').classList.toggle('layout-edit',layoutEditing);$('layout-hint').textContent=layoutEditing?'Перетаскивайте кнопки, затем нажмите «Расставить кнопки» ещё раз.':'Раскладка сохранена.';};
  $('layout-reset').onclick=()=>{settings.buttonPositions={};applyButtonLayout();save(true);addToast('Раскладка кнопок сброшена');};
  $('new-game').onclick=()=>{
    try{localStorage.removeItem(SAVE_KEY);}catch(e){}
    state=mergeState(null);player.x=0;player.z=14;player.hp=180;player.mp=100;player.st=100;player.hunger=100;player.thirst=100;survivalWave=1;elapsed=0;nextEncounter=85;
    chooseMode($('mode-select').value,true);
    chests.forEach(c=>{c.opened=false;c.mesh.visible=true;});nodes.forEach(n=>{n.harvested=false;n.mesh.visible=true;});
    orbs.forEach(o=>o.mesh&&scene.remove(o.mesh));orbs.length=0;
    soldiers.forEach(s=>scene.remove(s.mesh));soldiers.length=0;
    playerMesh.position.set(0,0,14);camYaw=0;camPitch=0;refreshWeaponHud();$('resume').style.display='none';$('menu').classList.add('hidden');gameRunning=true;addToast(state.mode==='story'?'Добро пожаловать, охотник!':`Режим запущен: ${$('mode-select').selectedOptions[0].text}`);
  };
  $('continue').onclick=()=>{if(loadSaved()){playerMesh.position.set(player.x,0,player.z);chooseMode(state.mode,true);chests.forEach(c=>{c.opened=state.chests.includes(c.id);c.mesh.visible=!c.opened;});nodes.forEach(n=>{n.harvested=state.nodes.includes(n.id);n.mesh.visible=!n.harvested;});soldiers.forEach(s=>scene.remove(s.mesh));soldiers.length=0;state.shadows.forEach(createSoldier);$('resume').style.display='none';$('menu').classList.add('hidden');gameRunning=true;addToast('Сохранение загружено');}else addToast('Сохранение не найдено');};
  $('resume').onclick=()=>{$('menu').classList.add('hidden');$('resume').style.display='none';gameRunning=true;};
  $('save').onclick=()=>save();
  $('respawn').onclick=()=>{$('death').style.display='none';player.hp=derived().maxHp;player.mp=derived().maxMp;player.x=0;player.z=14;playerMesh.position.set(0,0,14);gameRunning=true;};
  $('gfx').onchange=e=>{applyGfx(e.target.value);save(true);};$('weather').value=settings.weather||'clear';$('weather').onchange=e=>{applyWeather(e.target.value);save(true);};$('sens').oninput=e=>settings.sens=+e.target.value;
  $('fps-limit').onchange=e=>{settings.fpsLimit=+e.target.value;save(true);};
  $('touch-size').oninput=e=>{settings.touchScale=+e.target.value;document.documentElement.style.setProperty('--touch-scale',settings.touchScale);};
  $('left-hand').onchange=e=>{settings.leftHand=e.target.checked;document.body.classList.toggle('left-handed',settings.leftHand);save(true);};
  $('mute').onchange=e=>settings.muted=e.target.checked;
  document.querySelectorAll('[data-remap]').forEach(input=>input.addEventListener('keydown',e=>{e.preventDefault();settings.controls[e.code]=input.dataset.remap;input.value=e.key;input.blur();save(true);addToast(`Назначено: ${input.dataset.remap} ← ${e.key}`);}));
  document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{invTab=b.dataset.tab;document.querySelectorAll('[data-tab]').forEach(x=>x.classList.toggle('alt',x!==b));renderInventory();});
  function renderInventory(){
    const el=$('inventory-content'),d=derived();
    if(invTab==='gear'){
      el.innerHTML=`<div class="grid"><div class="item"><h3>⚔ Экипировка · перетащите предмет сюда</h3>${[['weapon','Оружие'],['armor','Броня'],['accessory','Аксессуар']].map(([slot,name])=>`<div class="item drop-slot" data-slot="${slot}"><b>${name}</b><p>${itemDB[state.equipped[slot]]?.name||'Пусто'}</p></div>`).join('')}<p>Атака ${Math.round(d.atk)} · Защита ${Math.round(d.def)}<br>Макс. HP ${Math.round(d.maxHp)} · Мана ${Math.round(d.maxMp)}<br>Теней ${d.maxShadows} · шанс извлечения ${d.arise}%</p></div><div class="item"><h3>📈 Характеристики · очки ${state.statPts}</h3>${[['str','Сила'],['agi','Ловкость'],['vit','Выносливость'],['int','Интеллект'],['mag','Магия']].map(([k,n])=>`<div class="row">${n}: ${state.stats[k]} <button class="btn alt" data-stat="${k}" ${state.statPts?'':'disabled'}>+</button></div>`).join('')}</div><div class="item"><h3>🏆 Прогресс</h3><p>Уровень ${state.level} · ранг ${ranks[state.rank]}<br>Опыт ${state.xp}/${state.xpNext}<br>Убийств ${state.kills} · золото ${state.gold}</p></div></div>`;
      el.querySelectorAll('[data-stat]').forEach(b=>b.onclick=()=>{if(state.statPts>0){state.stats[b.dataset.stat]++;state.statPts--;renderInventory();}});
      el.querySelectorAll('[data-slot]').forEach(slot=>{slot.addEventListener('dragover',e=>e.preventDefault());slot.addEventListener('drop',e=>{e.preventDefault();equipItem(e.dataTransfer.getData('text/plain'),slot.dataset.slot);});});
    }else if(invTab==='items'){
      el.innerHTML=`<div class="grid">${state.inventory.map(it=>{const item=itemDB[it.id];const equipped=Object.values(state.equipped).includes(it.id);const wearable=['weapon','armor','accessory'].includes(item.type);return `<div class="item" ${wearable?`draggable="true" data-drag-id="${it.id}"`:''}><div class="row"><h3>${item.name}</h3><b>×${it.qty}</b></div><p>${item.rarity} · ${item.atk?'АТК +'+item.atk:''}${item.def?' ЗАЩ +'+item.def:''}${item.heal?' Восстановление HP '+item.heal:''}${item.mana?' Мана +'+item.mana:''}${item.price?' Цена '+item.price+' зол.':''}</p><div class="row">${wearable?`<button class="btn alt" data-equip="${it.id}">${equipped?'Надето':'Экипировать'}</button>`:''}${['consumable','food'].includes(item.type)?`<button class="btn" data-use="${it.id}">Использовать</button>`:''}<button class="btn alt" data-sell="${it.id}">Продать</button></div></div>`;}).join('')||'<p>Инвентарь пуст</p>'}</div>`;
      el.querySelectorAll('[data-drag-id]').forEach(card=>card.addEventListener('dragstart',e=>e.dataTransfer.setData('text/plain',card.dataset.dragId)));
      el.querySelectorAll('[data-equip]').forEach(b=>b.onclick=()=>equipItem(b.dataset.equip));
      el.querySelectorAll('[data-use]').forEach(b=>b.onclick=()=>{usePotion(b.dataset.use);renderInventory();});
      el.querySelectorAll('[data-sell]').forEach(b=>b.onclick=()=>{const id=b.dataset.sell;if(Object.values(state.equipped).includes(id)){addToast('Сначала снимите предмет');return;}const item=itemDB[id];if(removeItem(id)){state.gold+=Math.round((item.price||4)*.6);renderInventory();}});
    }else if(invTab==='shadows'){
      el.innerHTML=`<div class="row"><p>Тени: ${state.shadows.length}/${d.maxShadows}</p><button id="summon-btn" class="btn">${soldiers.some(s=>s.mesh.visible)?'Отозвать':'Призвать'}</button></div><div class="grid">${state.shadows.map((s,i)=>`<div class="item"><h3>👻 ${s.name}</h3><p>Уровень ${s.level} · урон ${12+s.level*4}</p><button class="btn alt" data-upshadow="${i}">Улучшить · 1 эссенция</button></div>`).join('')||'<p>Победите врага и нажмите R рядом с его сферой.</p>'}</div>`;
      $('summon-btn').onclick=toggleArmy;el.querySelectorAll('[data-upshadow]').forEach(b=>b.onclick=()=>{if(!removeItem('essence')){addToast('Нужна эссенция тени');return;}state.shadows[+b.dataset.upshadow].level++;soldiers[+b.dataset.upshadow].data.level++;renderInventory();});
    }else if(invTab==='skills'){
      const names={dash:'1 · Рывок теней',burst:'2 · Вихрь тьмы',bolt:'3 · Теневой снаряд',mastery:'Пассивно · Власть над тенью'};
      el.innerHTML=`<p>Очки навыков: ${state.skillPts}</p><div class="grid">${Object.entries(names).map(([k,n])=>`<div class="item"><h3>${n}</h3><p>Уровень навыка ${state.skills[k]}</p><button class="btn" data-skillup="${k}" ${state.skillPts?'':'disabled'}>Улучшить</button></div>`).join('')}</div>`;
      el.querySelectorAll('[data-skillup]').forEach(b=>b.onclick=()=>{if(state.skillPts){state.skills[b.dataset.skillup]++;state.skillPts--;renderInventory();}});
    }else{
      el.innerHTML=`<div class="grid"><div class="item"><h3>Зелье здоровья</h3><p>3 лунные травы</p><button class="btn" data-craft="potion" data-herb="3">Создать</button></div><div class="item"><h3>Паёк охотника</h3><p>2 лунные травы</p><button class="btn" data-craft="ration" data-herb="2">Создать</button></div><div class="item"><h3>Клинок тени</h3><p>4 руды + 2 эссенции</p><button class="btn" data-craft="shadowBlade" data-ore="4" data-essence="2">Создать</button></div></div><p class="small">Костёр в лагере — безопасное место: нажмите E рядом, чтобы отдохнуть, восстановить силы и утолить голод.</p>`;
      el.querySelectorAll('[data-craft]').forEach(b=>b.onclick=()=>{const costs={herb:+b.dataset.herb||0,ore:+b.dataset.ore||0,essence:+b.dataset.essence||0};if(Object.entries(costs).some(([id,n])=>n&&(state.inventory.find(x=>x.id===id)?.qty||0)<n)){addToast('Не хватает материалов');return;}for(const [id,n] of Object.entries(costs))if(n)removeItem(id,n);addItem(b.dataset.craft);renderInventory();});
    }
  }
  function equipItem(id,slot=null){
    const item=itemDB[id];if(!item||!['weapon','armor','accessory'].includes(item.type)||!state.inventory.some(x=>x.id===id))return;
    if(slot&&slot!==item.type){addToast(`Этот предмет нельзя надеть в слот «${slot}»`);return;}
    state.equipped[item.type]=id;applyEquipmentVisuals();
    const d=derived();player.hp=Math.min(d.maxHp,player.hp);player.mp=Math.min(d.maxMp,player.mp);renderInventory();save(true);
  }
  $('map-marker').onclick=()=>{const c=chests.filter(x=>!x.opened).sort((a,b)=>Math.hypot(a.x-player.x,a.z-player.z)-Math.hypot(b.x-player.x,b.z-player.z))[0];if(c){mapMarker={x:c.x,z:c.z};$('map-info').textContent=`Ближайший сундук: направление ${Math.round(Math.atan2(c.x-player.x,-(c.z-player.z))*180/Math.PI)}°, расстояние ${Math.round(Math.hypot(c.x-player.x,c.z-player.z))} м.`;addToast('Метка поставлена на мини-карту');}else $('map-info').textContent='Все сундуки открыты.';};

  function updateHud(){
    const d=derived(),pct=(x,max)=>`${Math.max(0,Math.min(100,x/max*100))}%`;
    $('rank').textContent=ranks[state.rank];$('level').textContent=state.level;$('gold').textContent=state.gold;
    $('hp-txt').textContent=`${Math.round(player.hp)}/${Math.round(d.maxHp)}`;$('hp-bar').style.width=pct(player.hp,d.maxHp);
    $('mp-txt').textContent=`${Math.round(player.mp)}/${Math.round(d.maxMp)}`;$('mp-bar').style.width=pct(player.mp,d.maxMp);
    $('st-txt').textContent=`${Math.round(player.st)}/100`;$('st-bar').style.width=pct(player.st,100);
    $('hunger-txt').textContent=`${Math.round(player.hunger)}%`;$('hunger-bar').style.width=pct(player.hunger,100);
    $('thirst-txt').textContent=`${Math.round(player.thirst)}%`;$('thirst-bar').style.width=pct(player.thirst,100);
    $('xp-bar').style.width=pct(state.xp,state.xpNext);$('shadow-count').textContent=`${state.shadows.length}/${d.maxShadows}`;
    $('quest').textContent=state.mode==='survival'?`ВЫЖИВАНИЕ · ВОЛНА ${survivalWave} · УБИЙСТВ ${state.kills}`:state.mode==='story'?(state.quest===0?'Задание: поговорите с Наставником [E]':state.quest===1?`Задание: победите монстров (${Math.min(3,state.kills)}/3)`:state.quest===2?'Задание: победите Рыцаря Крови Игриса':'Сюжетная глава пройдена · исследуйте мир'):`АРЕНА · ${state.kills} ПОБЕД · WASD ДВИЖЕНИЕ · R ПЕРЕЗАРЯДКА`;
    const boss=enemies.find(e=>e.boss);if(boss?.alive&&Math.hypot(player.x-boss.mesh.position.x,player.z-boss.mesh.position.z)<38){$('boss').style.display='block';$('boss-bar').style.width=`${Math.max(0,boss.hp/boss.maxHp*100)}%`;}else $('boss').style.display='none';
    const near=nearestInteraction();$('interact').style.display=near?'block':'none';if(near)$('interact').textContent=near.kind==='chest'?'[E] Открыть сундук':near.kind==='node'?`[E] Собрать: ${itemDB[near.obj.type]?.name||near.obj.type}`:near.kind==='orb'?'[E/R] Извлечь тень':near.kind==='camp'?'[E] Отдохнуть у костра':'[E] Поговорить с наставником';
    const hp=state.inventory.find(i=>i.id==='potion')?.qty||0;document.querySelectorAll('[data-action="potion"]').forEach(b=>b.title=`Зелье здоровья (${hp})`);
  }
  function drawMiniMap(){
    const el=$('minimap'),c=el.getContext('2d'),w=el.width,h=el.height,scale=1.25;c.clearRect(0,0,w,h);c.fillStyle='#090611';c.fillRect(0,0,w,h);c.save();c.beginPath();c.arc(w/2,h/2,w/2-2,0,Math.PI*2);c.clip();
    c.fillStyle='#18251e';c.fillRect(0,0,w,h);const dot=(x,z,col,r=3)=>{const dx=w/2+(x-player.x)*scale,dy=h/2+(z-player.z)*scale;if(dx>0&&dx<w&&dy>0&&dy<h){c.fillStyle=col;c.beginPath();c.arc(dx,dy,r,0,Math.PI*2);c.fill();}};
    c.fillStyle='#12365b';c.beginPath();c.ellipse(w/2+(-51-player.x)*scale,h/2+(12-player.z)*scale,30,12,.1,0,Math.PI*2);c.fill();
    dot(0,-57,'#a855f7',5);dot(mentor.position.x,mentor.position.z,'#38bdf8',4);
    chests.forEach(x=>{if(!x.opened)dot(x.x,x.z,'#fbbf24',3);});nodes.forEach(x=>{if(!x.harvested)dot(x.x,x.z,'#4ade80',2);});
    enemies.forEach(e=>{if(e.alive)dot(e.mesh.position.x,e.mesh.position.z,e.boss?'#ef4444':'#fb7185',e.boss?5:3);});
    remotePlayers.forEach(p=>dot(p.x,p.z,'#22d3ee',4));if(mapMarker)dot(mapMarker.x,mapMarker.z,'#fbbf24',5);dot(player.x,player.z,'#fff',4);c.restore();
  }
  function movePlayer(dt){
    let mx=joy.x,my=joy.y;
    if(keys.KeyW||keys.ArrowUp)my-=1;if(keys.KeyS||keys.ArrowDown)my+=1;if(keys.KeyA||keys.ArrowLeft)mx-=1;if(keys.KeyD||keys.ArrowRight)mx+=1;
    readGamepad();mx=joy.x+(keys.KeyA||keys.ArrowLeft?-1:0)+(keys.KeyD||keys.ArrowRight?1:0);my=joy.y+(keys.KeyW||keys.ArrowUp?-1:0)+(keys.KeyS||keys.ArrowDown?1:0);
    const len=Math.hypot(mx,my);if(len>.08){mx/=len;my/=len;const v=new THREE.Vector3(mx,0,my).applyAxisAngle(new THREE.Vector3(0,1,0),camYaw);const d=derived();const speed=d.speed*(block?.42:1)*(player.hunger<10?.75:1);player.x+=v.x*speed*dt;player.z+=v.z*speed*dt;}
    player.x=Math.max(-100,Math.min(100,player.x));player.z=Math.max(-125,Math.min(100,player.z));
    player.velY-=22*dt;player.y+=player.velY*dt;if(player.y<=0){player.y=0;player.velY=0;}playerMesh.position.set(player.x,player.y,player.z);playerMesh.rotation.y=camYaw;
    const ud=playerMesh.userData;ud.legs[0].rotation.x=Math.sin(elapsed*10)*.55*len;ud.legs[1].rotation.x=-Math.sin(elapsed*10)*.55*len;
    if(player.attackAnim>0){player.attackAnim-=dt;ud.armR.rotation.x=-1.4+Math.sin(player.attackAnim*17)*.9;}else ud.armR.rotation.x=Math.sin(elapsed*7)*.15;
    shieldMesh.visible=block;
  }
  function updateEnemies(dt){
    const def=derived().def;
    for(const e of enemies){
      if(!e.alive){
        if(!e.boss){e.respawn-=dt;if(e.respawn<=0){e.alive=true;e.hp=e.maxHp;e.mesh.visible=true;e.mesh.position.set(e.homeX,0,e.homeZ);e.atkCd=1;}}
        continue;
      }
      const dx=player.x-e.mesh.position.x,dz=player.z-e.mesh.position.z,d=Math.hypot(dx,dz);
      if(e.boss&&d<40){$('boss-name').textContent=e.name;}
      if(d<(e.boss?42:18)){
        const dir=new THREE.Vector3(dx,0,dz).normalize();e.mesh.rotation.y=Math.atan2(-dir.x,-dir.z);
        if(e.boss){e.special-=dt;if(e.special<=0&&d<11){e.special=5.8;createTelegraph(player.x,player.z,5.4,e.atk*1.3);}}
        if(d>(e.boss?3.5:2.1)){e.mesh.position.addScaledVector(dir,e.speed*dt);}
        else{e.atkCd-=dt;if(e.atkCd<=0){e.atkCd=e.boss?1.6:1.35;if(invuln<=0){const dmg=Math.max(2,Math.round(e.atk-def*(block?.85:.45)));player.hp-=dmg;invuln=.45;floatText(playerMesh.position.clone().add(new THREE.Vector3(0,2.7,0)),`-${dmg}`,block?'#38bdf8':'#f87171');if(player.hp<=0){player.hp=0;gameRunning=false;$('death').style.display='grid';}}}}
      }
      e.flash-=dt;if(e.flash>0){e.mesh.userData.body.emissive.set('#ffffff');e.mesh.userData.body.emissiveIntensity=.5;}else e.mesh.userData.body.emissiveIntensity=0;
      const p=e.mesh.position.clone().add(new THREE.Vector3(0,(e.boss?6:3.2)*e.scale,0)).project(camera);
      if(d<24&&p.z<1){e.bar.style.display='block';e.bar.style.left=`${(p.x*.5+.5)*innerWidth}px`;e.bar.style.top=`${(-p.y*.5+.5)*innerHeight}px`;e.bar.querySelector('i').style.width=`${Math.max(0,e.hp/e.maxHp*100)}%`;}else e.bar.style.display='none';
    }
  }
  function createTelegraph(x,z,r,dmg){
    const m=mesh(new THREE.RingGeometry(.5,r,32),new THREE.MeshBasicMaterial({color:'#ef4444',transparent:true,opacity:.42,side:THREE.DoubleSide}),dynamic);m.rotation.x=-Math.PI/2;m.position.set(x,.08,z);telegraphs.push({mesh:m,x,z,r,dmg,timer:1.25});
  }
  function updateArmy(dt){
    if(!soldiers.some(s=>s.mesh.visible))return;
    soldiers.forEach((s,i)=>{
      s.atkCd-=dt;let target=null,best=16;
      enemies.forEach(e=>{if(e.alive){const d=s.mesh.position.distanceTo(e.mesh.position);if(d<best){best=d;target=e;}}});
      if(target){const dir=target.mesh.position.clone().sub(s.mesh.position).normalize();s.mesh.rotation.y=Math.atan2(-dir.x,-dir.z);if(best>2)s.mesh.position.addScaledVector(dir,5.5*dt);else if(s.atkCd<=0){s.atkCd=1;damageEnemy(target,Math.round(10+s.data.level*4+state.stats.mag),false);}}
      else{const a=i*2.1+elapsed*.4,goal=new THREE.Vector3(player.x+Math.cos(a)*3,0,player.z+Math.sin(a)*3);if(s.mesh.position.distanceTo(goal)>.5)s.mesh.position.lerp(goal,Math.min(1,dt*2.8));}
    });
  }
  function updateParticles(dt){
    for(let i=particles.length-1;i>=0;i--){const p=particles[i];p.life-=dt;if(p.pillar){p.mesh.material.opacity=Math.max(0,p.life*.65);p.mesh.scale.x=p.mesh.scale.z=1+(0.8-p.life)*.6;}
      else{p.vel.y-=8*dt;p.mesh.position.addScaledVector(p.vel,dt);p.mesh.scale.setScalar(Math.max(.01,p.life));}
      if(p.life<=0){p.mesh.parent?.remove(p.mesh);particles.splice(i,1);}
    }
    for(let i=projectiles.length-1;i>=0;i--){const p=projectiles[i];p.life-=dt;p.mesh.position.addScaledVector(p.dir,p.speed*dt);let hit=false;
      for(const e of enemies)if(e.alive&&p.mesh.position.distanceTo(e.mesh.position)<(e.boss?3:1.8)){damageEnemy(e,p.damage,true,p.dir);hit=true;break;}
      if(hit||p.life<=0){p.mesh.parent?.remove(p.mesh);projectiles.splice(i,1);}
    }
    for(let i=orbs.length-1;i>=0;i--){const o=orbs[i];o.life-=dt;if(o.mesh)o.mesh.position.y=1.2+Math.sin(elapsed*3+i)*.22;if(o.life<=0){if(o.mesh)scene.remove(o.mesh);orbs.splice(i,1);}}
  }
  function updateSurvival(dt){
    if(state.mode!=='story'&&state.mode!=='survival')return;
    player.hunger=Math.max(0,player.hunger-dt*.055);player.thirst=Math.max(0,player.thirst-dt*.085);
    player.st=Math.min(100,player.st+dt*(block?5:19));player.mp=Math.min(derived().maxMp,player.mp+dt*3.5);
    if((player.hunger<=0||player.thirst<=0)&&elapsed%3<dt){player.hp=Math.max(1,player.hp-2);addToast(player.thirst<=0?'Жажда истощает силы!':'Голод ослабляет вас','#f87171');}
  }
  function updateDayNight(dt){
    elapsed+=dt;const phase=(Math.sin(elapsed*.018)+1)/2;sun.intensity=.45+phase*1.35;hemi.intensity=.35+phase*.78;
    scene.background.set(phase<.18?'#050817':'#0b0716');$('fps').textContent=`${fpsValue} FPS`;
    const flame=world.getObjectByName('flame');if(flame)flame.scale.y=.8+Math.sin(elapsed*13)*.16;
    if(rain.visible){const a=rain.geometry.attributes.position.array;for(let i=1;i<a.length;i+=3){a[i]-=(state.weather==='storm'?27:18)*dt;if(a[i]<0)a[i]=25;}rain.geometry.attributes.position.needsUpdate=true;rain.position.set(player.x,0,player.z);}
    marker.rotation.y+=dt*2;marker.position.y=3.5+Math.sin(elapsed*2)*.2;
    const portal=world.children.find(x=>x.geometry?.type==='CircleGeometry'&&x.position.z===-57);if(portal)portal.rotation.z+=dt*.45;
  }
  const network={socket:null,room:'',id:Math.random().toString(36).slice(2,9),last:0,
    send(data){if(this.socket?.readyState===WebSocket.OPEN)this.socket.send(JSON.stringify({...data,room:this.room,id:this.id,name:'Охотник '+this.id}));},
    connect(){
      const address=$('lan-address').value.trim().replace(/^ws:\/\//,'').replace(/\/$/,'');if(!address){addToast('Введите IP компьютера');return;}
      const match=address.match(/^(\d{1,3}(?:\.\d{1,3}){3})(?::(\d{1,5}))?$/);
      if(!match){addToast('Укажите IPv4 компьютера в частной сети, например 192.168.1.10:8080','#f87171');return;}
      const octets=match[1].split('.').map(Number),port=Number(match[2]||8080);
      const privateAddress=octets.every(n=>n>=0&&n<=255)&&(
        octets[0]===10 ||
        (octets[0]===172&&octets[1]>=16&&octets[1]<=31) ||
        (octets[0]===192&&octets[1]===168) ||
        (octets[0]===127&&octets[1]===0&&octets[2]===0&&octets[3]===1)
      );
      if(!privateAddress||port<1||port>65535){addToast('Разрешён только адрес устройства в частной LAN-сети','#f87171');return;}
      try{this.room=$('lan-room').value.trim().toUpperCase().replace(/[^A-Z0-9_-]/g,'').slice(0,16)||'HUNTERS';$('lan-room').value=this.room;this.socket=new WebSocket(`ws://${match[1]}:${port}/`);$('lan-status').textContent='Подключение…';
        this.socket.onopen=()=>{this.send({type:'join'});$('lan-status').textContent=`В комнате ${this.room}`;addToast('Подключено к LAN-арене','#38d3f8');};
        this.socket.onmessage=e=>{let msg;try{msg=JSON.parse(e.data);}catch{return;}if(msg.id===this.id)return;
          if(msg.type==='state'){remotePlayers.set(msg.id,{id:msg.id,name:msg.name||'Охотник',x:+msg.x||0,z:+msg.z||0,yaw:+msg.yaw||0,hp:+msg.hp||100});syncRemotePlayers();}
          if(msg.type==='leave'){const p=remotePlayers.get(msg.id);if(p?.mesh)scene.remove(p.mesh);remotePlayers.delete(msg.id);}
          if(msg.type==='action'){
            const p=remotePlayers.get(msg.id);
            if(p&&invuln<=0){
              const dx=player.x-msg.x,dz=player.z-msg.z,distance=Math.hypot(dx,dz);
              if(msg.action==='shoot'){
                const range=msg.gun==='shotgun'?24:60,damage=msg.gun==='shotgun'?22:msg.gun==='pistol'?24:18;
                const along=dx*(-Math.sin(msg.yaw))+dz*(-Math.cos(msg.yaw)),across=Math.abs(dx*(-Math.cos(msg.yaw))+dz*Math.sin(msg.yaw));
                if(along>0&&along<range&&across<1.5){player.hp-=damage;invuln=.4;floatText(playerMesh.position.clone().add(new THREE.Vector3(0,2,0)),`PvP -${damage}`,'#38d3f8');}
              }else if(distance<(msg.action==='heavy'?5:3)){const damage=msg.action==='heavy'?28:14;player.hp-=damage;invuln=.4;floatText(playerMesh.position.clone().add(new THREE.Vector3(0,2,0)),`PvP -${damage}`,'#38d3f8');}
              if(player.hp<=0){player.hp=0;gameRunning=false;$('death').style.display='grid';}
            }
          }
        };
        this.socket.onclose=()=>{$('lan-status').textContent='Отключено';remotePlayers.forEach(p=>{if(p.mesh)scene.remove(p.mesh);});remotePlayers.clear();};
        this.socket.onerror=()=>{$('lan-status').textContent='Ошибка соединения';addToast('LAN-сервер недоступен. Проверьте IP и Wi-Fi.','#f87171');};
      }catch(e){$('lan-status').textContent='Неверный адрес';addToast('Введите адрес вида 192.168.1.10:8080');}
    }
  };
  function syncRemotePlayers(){
    remotePlayers.forEach(p=>{if(!p.mesh){p.mesh=createHumanoid('#10334a','#22d3ee',1,'sword');world.add(p.mesh);}p.mesh.position.set(p.x,0,p.z);p.mesh.rotation.y=p.yaw;});
  }
  $('lan-connect').onclick=()=>network.connect();
  $('menu-lan').addEventListener('click',()=>{try{$('lan-address').value=localStorage.getItem('shadow-lan-address')||'';}catch(e){}});
  $('lan-address').addEventListener('change',()=>{try{localStorage.setItem('shadow-lan-address',$('lan-address').value.trim());}catch(e){}});
  function updateNetwork(now){
    if(network.socket?.readyState===WebSocket.OPEN&&now-network.last>100){network.last=now;network.send({type:'state',x:+player.x.toFixed(2),z:+player.z.toFixed(2),yaw:playerMesh.rotation.y,hp:Math.round(player.hp)});}
  }
  function animate(now){
    requestAnimationFrame(animate);
    const frameInterval=1000/(Number(settings.fpsLimit)===30?30:60);
    if(now-lastFrameRender<frameInterval)return;
    const dt=Math.min(.05,(now-lastTime)/1000);lastTime=now;lastFrameRender=now;frameCount++;fpsTick+=dt;
    if(fpsTick>=1){fpsValue=Math.round(frameCount/fpsTick);fpsTick=0;frameCount=0;}
    updateDayNight(dt);
    if(gameRunning){
      Object.keys(cooldowns).forEach(k=>cooldowns[k]=Math.max(0,cooldowns[k]-dt));attackCd=Math.max(0,attackCd-dt);invuln=Math.max(0,invuln-dt);
      movePlayer(dt);updateSurvival(dt);updateEnemies(dt);
      if(state.mode==='survival'&&enemies.length&&enemies.every(e=>!e.alive)){
        survivalWave++;state.wave=survivalWave;const count=Math.min(14,4+survivalWave*2);
        for(let i=0;i<count;i++){const a=i/count*Math.PI*2,r=15+Math.random()*8;spawnEnemy(survivalWave%3===0&&i===0?'golem':i%3?'goblin':'orc',player.x+Math.cos(a)*r,player.z+Math.sin(a)*r,`wave-${survivalWave}-${i}`);}
        addToast(`Волна ${survivalWave} · врагов: ${count}`,'#f87171');
      }
      if(state.mode==='story'&&elapsed>=nextEncounter){nextEncounter=elapsed+75+Math.random()*40;if(enemies.filter(e=>e.alive&&!e.boss).length<9){const angle=Math.random()*Math.PI*2,dist=17+Math.random()*5;spawnEnemy(Math.random()<.72?'goblin':'orc',player.x+Math.cos(angle)*dist,player.z+Math.sin(angle)*dist,`event-${Math.floor(elapsed)}`);addToast('Случайная встреча: враги заметили охотника!','#fb7185');}}
      updateArmy(dt);updateParticles(dt);
      for(let i=telegraphs.length-1;i>=0;i--){const t=telegraphs[i];t.timer-=dt;t.mesh.material.opacity=.2+(1-t.timer/1.25)*.5;if(t.timer<=0){if(Math.hypot(player.x-t.x,player.z-t.z)<t.r&&invuln<=0){const damage=Math.max(5,Math.round(t.dmg-derived().def*.3));player.hp-=damage;floatText(playerMesh.position.clone().add(new THREE.Vector3(0,3,0)),`-${damage}!`,'#ef4444');if(player.hp<=0){player.hp=0;gameRunning=false;$('death').style.display='grid';}}scene.remove(t.mesh);telegraphs.splice(i,1);}}
      gunCooldown=Math.max(0,gunCooldown-dt);
      if(reloadTimer>0){reloadTimer-=dt;if(reloadTimer<=0){const spec=gunSpecs[activeGun],reserveKey=`reserve${activeGun[0].toUpperCase()}${activeGun.slice(1)}`,missing=spec.mag-(state.ammo[activeGun]??spec.mag),loaded=Math.min(missing,state.ammo[reserveKey]||0);state.ammo[activeGun]=(state.ammo[activeGun]??spec.mag)+loaded;state.ammo[reserveKey]-=loaded;refreshWeaponHud();}}
      firstPersonWeapon.position.y=THREE.MathUtils.lerp(firstPersonWeapon.position.y,-.28,Math.min(1,dt*12));
      camera.position.set(player.x,player.y+1.62,player.z);camera.rotation.order='YXZ';camera.rotation.set(-camPitch,camYaw,0);
      camera.fov=aiming&&state.mode!=='story'?43:68;camera.updateProjectionMatrix();
      if(now-hudTimer>140){updateHud();drawMiniMap();hudTimer=now;}
      if(now-lastSave>30000){save(true);lastSave=now;}
      updateNetwork(now);
    }else if(!$('menu').classList.contains('hidden')){
      const a=now*.00008;camera.position.set(Math.sin(a)*26,13,Math.cos(a)*26);camera.lookAt(0,2,-12);camera.fov=57;camera.updateProjectionMatrix();
    }
    renderer.render(scene,camera);
  }
  let lastSave=performance.now(),lastFrameRender=0;
  function resize(){camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(Math.min(devicePixelRatio||1,{low:.7,medium:1,high:1.3,ultra:1.65}[settings.gfx]||1));}
  addEventListener('resize',resize);
  $('continue').disabled=!saved;
  $('continue').onclick=()=>{if(loadSaved()){playerMesh.position.set(player.x,0,player.z);$('menu').classList.add('hidden');gameRunning=true;addToast('Сохранение загружено');}else addToast('Сохранение не найдено');};
  addEventListener('beforeunload',()=>save(true));
  setInterval(()=>{if(gameRunning)save(true);},30000);
  updateHud();requestAnimationFrame(animate);
})();
