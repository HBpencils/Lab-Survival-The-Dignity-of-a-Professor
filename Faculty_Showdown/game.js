
'use strict';
const data=GAME_DATA,images={}, ids=['z','x','a','s'];
const $=s=>document.querySelector(s), cv=$('#screen'),ctx=cv.getContext('2d'), menu=$('#menu'),controls=$('#controls'),pad=$('#pad'),knob=$('.knob');
const names={z:'약공격',x:'강공격',a:'전공',s:'특수'}, buttons={}, pointers=new Map(), keyboard=new Set(),queued=new Set();
let notice=null,echoes=[],mode='load',index=0,stage=0,player,enemy,shots=[],bursts=[],tick=0,stick=null,sx=0,sy=0,jumpBuffer=0,guardBuffer=0,last=0,acc=0;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)), ground=465, rgba=(c,a)=>'rgba('+c.join(',')+','+a+')';
// [SOUND] ───────── 사운드 연결부 (sound.js가 없거나 오류가 나도 게임은 그대로 동작) ─────────
const snd=window.GameSound||{play(){},bgm(){},duck(){},setIntensity(){}};
const panOf=f=>clamp((f.x-500)/600,-1,1);                       // 캐릭터 x 위치 → 좌우 스테레오
function sceneMusic(state){                                      // 화면 상태 → BGM
  if(state==='home'||state==='select')snd.bgm('title');
  else if(state==='intro')snd.bgm(stage>=2?'boss':'battle');     // 1~2단계 battle, 3~4단계 boss
  snd.duck(state==='pause');                                     // 일시정지면 BGM을 작고 먹먹하게
}
function soundWatch(f){                                          // 매 프레임 상태 변화 감지 → 이동/점프/착지/가드 소리
  const air=f.y>0,o={pan:panOf(f),vol:f.ai?.75:1};
  if(air&&!f.sAir)snd.play('jump',o);
  if(!air&&f.sAir)snd.play('land',o);
  if(f.guard&&!f.sGuard)snd.play('guard',Object.assign({gap:90},o));
  if(f.walk&&!air&&!f.action&&tick%15===0)snd.play('step',Object.assign({gap:0},o));
  f.sAir=air;f.sGuard=f.guard;
}
// [SOUND] ───────── 끝 ─────────
function clearInput(){stick=null;sx=sy=0;jumpBuffer=guardBuffer=0;pointers.clear();keyboard.clear();queued.clear();knob.style.transform='';for(const b of Object.values(buttons))b.classList.remove('down')}
function button(label,action,secondary=false){const b=document.createElement('button');b.className='action'+(secondary?' plain':'');b.textContent=label;b.onclick=()=>{snd.play(secondary?'ui_back':'ui_confirm');action()}; /* [SOUND] */$('#choices').append(b)}
function panel(state,title,hint){clearInput();mode=state;menu.hidden=false;controls.hidden=true;$('#heading').textContent=title;$('#hint').textContent=hint;$('.cards').hidden=state!=='select';$('#selInfo').hidden=state!=='select';$('#choices').replaceChildren();sceneMusic(state)/* [SOUND] */}
function choose(i){index=i;[...$('.cards').children].forEach((c,j)=>c.classList.toggle('on',i===j));const p=data.profs[i];$('#selInfo').textContent=p.desc_a+'   ·   '+p.desc_s}
function select(){panel('select','교수 선택','');choose(index);button('대결 시작',()=>start(0))}
function welcome(){panel('home','','왼손으로 이동 · 위로 점프 · 아래로 방어   |   오른손으로 공격');button('캐릭터 선택',select)}
function fighter(i,ai){const d=data.profs[i],e=data.enemies[stage], hp=ai?e[0]:d.hp;return {id:ai?'e'+(stage+1):d.id,name:ai?data.stageNames[stage]:d.name,hp,max:hp,atk:ai?e[1]:d.atk,speed:ai?e[2]:d.speed,range:ai?e[3]:d.range,w:ai?75:d.w,color:ai?[[247,219,162],[107,241,140],[153,213,165],[219,98,255]][stage]:d.accent,x:ai?765:215,y:0,vy:0,face:ai?-1:1,ai,action:'',timer:0,total:0,cd:0,a:0,s:0,stun:0,guard:false,walk:0,rest:0,combo:0,poison:0,armor:0,carbon:0,ghost:0,serial:0,seen:-1,hold:0,decision:0,jumpCheck:180,airStep:0}}
function start(n){stage=n;player=fighter(index,false);enemy=fighter(0,true);shots=[];bursts=[];echoes=[];notice=null;tick=0;panel('intro','STAGE '+(n+1)+' · '+enemy.name,data.arenas[n].name+' · '+player.name+' 출전');button('전투 시작',fight);draw()}
function fight(){const fromIntro=mode==='intro';/* [SOUND] */clearInput();mode='fight';menu.hidden=true;controls.hidden=false;last=0;acc=0;updateKeys();snd.duck(false);if(fromIntro)snd.play('fight_start')/* [SOUND] */}
function pause(){if(mode!=='fight')return;snd.play('ui_pause');/* [SOUND] */panel('pause','일시정지','');button('계속하기',fight);button('캐릭터 선택',select,true)}
function result(){const win=enemy.hp<=0&&player.hp>0;panel('result',win?(stage===3?'최종 스테이지 클리어!':'스테이지 클리어!'):'패배',player.name+' · STAGE '+(stage+1));
/* [SOUND] */snd.play(win?(stage===3?'final_clear':'stage_clear'):'defeat',{delay:.45});snd.bgm(win?(stage===3?'ending':'victory'):'defeat',{delay:2});snd.setIntensity(0);
if(win&&stage<3)button('다음 스테이지',()=>start(stage+1));else if(!win)button('다시 도전',()=>start(stage));button('캐릭터 선택',select,true)}
$('#pause').onclick=pause;
for(const id of ['a','s','z','x']){const b=document.createElement('button');buttons[id]=b;b.className='key'+('as'.includes(id)?' skill':'');b.innerHTML=id.toUpperCase()+'<small>'+names[id]+'</small>';$('#actions').append(b);
b.onpointerdown=e=>{if(mode!=='fight')return;e.preventDefault();b.setPointerCapture(e.pointerId);pointers.set(e.pointerId,id);queued.add(id);b.classList.add('down')};
b.onlostpointercapture=b.onpointercancel=b.onpointerup=e=>{pointers.delete(e.pointerId);if(![...pointers.values()].includes(id))b.classList.remove('down')}}

// Keep native zoom gestures from taking over the two-thumb controls.
const cancelZoom = event => { if (event.cancelable) event.preventDefault() }
const captureTouch = {capture:true, passive:false}
for (const name of ['gesturestart','gesturechange','gestureend']) {
  document.addEventListener(name, cancelZoom, captureTouch)
}
for (const name of ['touchstart','touchmove']) {
  document.addEventListener(name, event => {
    if (event.touches.length > 1) cancelZoom(event)
  }, captureTouch)
}
document.addEventListener('touchend', event => {
  // Combat buttons consume pointerdown. Menu and pause buttons use native click.
  if (mode === 'fight' && !event.target.closest('button:not(.key)')) cancelZoom(event)
}, captureTouch)
document.addEventListener('dblclick', cancelZoom, captureTouch)

function moveStick(e){const rect=pad.getBoundingClientRect(),rx=(e.clientX-rect.left-rect.width/2)/(rect.width*.40),ry=(e.clientY-rect.top-rect.height/2)/(rect.height*.40);let x=rx,y=ry;if(matchMedia('(orientation:portrait)').matches){x=ry;y=-rx}const length=Math.max(1,Math.hypot(x,y)),old=sy;sx=x/length;sy=y/length;if(sy<-.55&&old>=-.55){jumpBuffer=8;guardBuffer=0}if(sy>.55&&old<=.55)guardBuffer=5;knob.style.transform='translate('+sx*73+'%,'+sy*73+'%)'}
pad.onpointerdown=e=>{if(stick!==null||mode!=='fight')return;e.preventDefault();stick=e.pointerId;pad.setPointerCapture(stick);moveStick(e)};pad.onpointermove=e=>{if(stick===e.pointerId)moveStick(e)};pad.onpointerup=pad.onpointercancel=pad.onlostpointercapture=e=>{if(stick!==e.pointerId)return;stick=null;sx=sy=0;knob.style.transform=''};
onkeydown=e=>{const k=e.key.toLowerCase();if(['arrowup','arrowdown','arrowleft','arrowright',...ids,'escape'].includes(k)&&mode==='fight'){e.preventDefault();if(!keyboard.has(k)){if(ids.includes(k))queued.add(k);if(k==='arrowup'){jumpBuffer=8;guardBuffer=0}if(k==='arrowdown')guardBuffer=5}keyboard.add(k);if(k==='escape')pause()}};
onkeyup=e=>keyboard.delete(e.key.toLowerCase());onblur=()=>{if(mode==='fight')pause()};document.onvisibilitychange=()=>{if(document.hidden&&mode==='fight')pause()};document.oncontextmenu=e=>e.preventDefault();
function pose(f,key,time){f.action=key;f.timer=f.total=time;f.guard=false;f.serial++}
function attack(f,key){snd.play(key==='z'?'swing_light':'swing_heavy',{pan:panOf(f),vol:f.ai?.75:1});/* [SOUND] */pose(f,key==='z'?'LIGHT':'HEAVY',key==='z'?(f.ai?11:10):(f.ai?21:18));f.cd=f.ai?(key==='z'?20:32):(key==='z'?data.light[f.id]:data.heavy[f.id]);if(f.ai)afterAttack(f)}
function afterAttack(f){f.combo++;f.rest=stage>=2&&f.combo%2?[0,0,18,15][stage]:[38,33,28,24][stage]}
function spark(x,y,color,label=''){bursts.push({x,y,color,label,t:20})}
function hit(from,to,dmg,push=12,poison=false,kind='light'){if(to.ghost>0)return;const hpBefore=to.hp;/* [SOUND] kind: light|heavy|shot */let n=to.armor?Math.max(1,Math.round(dmg*.65)):dmg;n=to.guard?Math.max(1,Math.floor(n/5)):Math.max(1,Math.floor(n));to.hp=Math.max(0,to.hp-n);to.x=clamp(to.x+from.face*push*(to.guard?.35:1),35,965);if(!to.guard){to.stun=to.ai?[9,8,7,7][stage]:12;to.timer=0;to.action='';if(poison&&!to.poison)to.poison=210}spark(to.x,ground-to.y-114,from.color,to.guard?'방어':'−'+n);
/* [SOUND] */const so={pan:panOf(to)};if(to.guard)snd.play('block',so);else{snd.play(kind==='heavy'?'hit_heavy':kind==='shot'?'hit_shot':'hit_light',so);if(!to.ai)snd.play('hurt',so)}if(hpBefore>0&&to.hp===0)snd.play('ko')}
function power(f){return Math.round(f.atk*(f.armor?1.1:f.carbon?1.3:1))}
function cast(f,t,key){const a=key==='a';/* [SOUND] */const so={pan:panOf(f),vol:f.ai?.8:1};pose(f,a?'A':'S',f.ai?24:20);if(a)f.a=f.ai?[195,185,172,160][stage]:60*data.acd[f.id];else f.s=60*data.scd[f.id];
if(!a){snd.play({jeong:'dash',jang:'backstep',seol:'backstep',lee:'powerup',eun:'powerup',bae:'teleport'}[f.id]||'dash',so);/* [SOUND] */const old=f.x;if(f.id==='lee')f.armor=300;else if(f.id==='eun')f.carbon=300;else if(f.id==='bae'){const gap=(f.w+t.w)/2+12;let x=t.x-t.face*gap;if(x<35||x>965)x=t.x+t.face*gap;f.x=clamp(x,35,965);f.face=t.x>=f.x?1:-1;f.ghost=36}else f.x=clamp(f.x+(f.id==='jeong'?95:f.id==='jang'?-85:-95)*f.face,35,965);if(f.id==='jeong'){for(let i=0;i<5;i++)echoes.push({kind:'dash',f,x:old+(f.x-old)*i/5,face:f.face,t:14+i*2,max:24})}
if(f.id==='lee')echoes.push({kind:'armor',f,x:f.x,t:36,max:36});
spark(old,ground-f.y-65,f.color);spark(f.x,ground-f.y-95,f.color);return}
const cfg={jeong:['slash',1.85,7],jang:['flask',1,0],seol:['pillar',1.8,15],lee:['led',1.6,7],bae:['wave',1.65,0],eun:['carbon',f.carbon?1.5:1.35,0],e1:['book',1.15,0],e2:['arc',1.3,0],e3:['smoke',.85,0],e4:['burst',1.9,18]}[f.id];
const kind=cfg[0];snd.play('skill_'+kind,so);/* [SOUND] */const area=['slash','pillar','smoke','burst'].includes(kind);shots.push({owner:f,target:t,kind,x:kind==='pillar'?t.x:kind==='burst'?f.x:f.x+f.face*(area?92:f.w/2+15),y:kind==='pillar'?ground-55:ground-f.y-113,dir:f.face,wait:cfg[2],life:area?16:90,dmg:Math.floor(power(f)*cfg[1]),age:0,done:false});if(f.ai)afterAttack(f)}
function tryCrossJump(f,t,gap){
  if(f.jumpCheck || t.y>0 || gap>65 || gap< -45) return false;
  const targetX=t.x+f.face*((t.w+f.w)/2+10);
  f.jumpCheck=75;
  if(targetX<35 || targetX>965 || Math.random()>[.14,.18,.22,.26][stage]) return false;
  f.vy=18.5;
  // With gravity 0.9 the 43rd tick reaches the floor again.
  f.airStep=(targetX-f.x)/43;
  f.jumpCheck=360+Math.floor(Math.random()*120);
  return true;
}
function updateActor(f,t){if(!f.ai)for(const k of ['a','s'])if(queued.has(k)&&f[k]>0)denySkill(k);f.walk=0;for(const k of ['a','s','cd','stun','armor','carbon','ghost','hold'])if(f[k]>0)f[k]--;if(f.poison>0&&--f.poison%50===0){f.hp=Math.max(1,f.hp-2);snd.play('poison',{pan:panOf(f)})/* [SOUND] */}
f.y=Math.max(0,f.y+f.vy);f.vy=f.y>0?f.vy-.9:0;f.x=clamp(f.x,35,965);
if(f.ai && f.jumpCheck>0)f.jumpCheck--;
if(f.ai && f.airStep){
  if(f.stun)f.airStep=0;
  f.x=clamp(f.x+f.airStep,35,965);
  f.face=t.x>=f.x?1:-1;
  if(!f.y){f.airStep=0;f.rest=Math.max(f.rest,22)}
  return;
}
if(f.ai && f.y>0)return;
if(f.stun){f.guard=false;return}if(f.timer){f.timer--;if((f.action==='LIGHT'&&f.timer===6)||(f.action==='HEAVY'&&f.timer===10)){const h=f.action==='HEAVY';if((t.x-f.x)*f.face>=-10&&Math.abs(t.x-f.x)<(f.w+t.w)/2+f.range*(h?1.1:1)*(f.carbon?1.35:1)&&Math.abs(t.y-f.y)<120)hit(f,t,h?Math.round(power(f)*(f.ai?1.45:data.mult[f.id])):power(f),h?24:12,false,h?'heavy':'light')/* [SOUND] */}if(!f.timer)f.action='';return}
f.face=t.x>=f.x?1:-1;f.guard=false;
if(f.ai){const gap=Math.abs(t.x-f.x)-(f.w+t.w)/2;f.decision++;if(f.rest){f.rest--;if(f.rest>10&&gap<42)f.x-=f.face;return}if(f.hold){f.guard=true;return}
if(t.timer&&['LIGHT','HEAVY'].includes(t.action)&&gap<t.range+8&&f.seen!==t.serial){f.seen=t.serial;if(Math.random()<[.36,.43,.49,.55][stage]){f.guard=true;f.hold=11;return}}
if(tryCrossJump(f,t,gap))return;
if(!f.a&&f.decision%[15,13,11,9][stage]===0&&gap<(stage===3?50:stage===2?135:340)&&Math.random()<.32+stage*.1){cast(f,t,'a');return}if(gap>f.range*.7){f.walk=f.face;f.x+=f.face*f.speed*.95}else if(!f.cd&&f.decision>=[15,13,11,9][stage]){f.decision=0;if(Math.random()<.85+.03*stage)attack(f,Math.random()<.15+.1*stage?'x':'z')}return}
const dx=keyboard.has('arrowright')?1:keyboard.has('arrowleft')?-1:Math.abs(sx)>.27?Math.sign(sx):0;
if(jumpBuffer && f.y===0){f.vy=15.5;jumpBuffer=0}
f.guard=(guardBuffer>0||sy>.55||keyboard.has('arrowdown'))&&f.y===0&&!f.vy;
if(!f.guard){f.x+=dx*f.speed;f.walk=dx;const held=new Set([...queued,...pointers.values(),...keyboard]);for(const k of ['a','s','z','x']){if(!held.has(k))continue;if(k==='a'||k==='s'){if(f[k])continue;cast(f,t,k)}else{if(f.cd)continue;attack(f,k)}break}}}
function updateShots(){for(const s of shots){if(s.wait){if(s.kind==='pillar'&&s.wait>4)s.x=s.target.x;s.wait--;continue}s.age++;s.life--;const area=['slash','smoke','burst','pillar'].includes(s.kind);
if(!area){s.x+=s.dir*(s.kind==='wave'?13:s.kind==='book'?8.5:s.kind==='arc'?7:11);if(s.kind==='arc')s.y+=-3+s.age*.3}
const t=s.target;if(!s.done&&Math.abs(t.x-s.x)<t.w/2+(area?(s.kind==='burst'?104:s.kind==='pillar'?32:68):15)&&s.y>=ground-t.y-193&&s.y<=ground-t.y+6){hit(s.owner,t,s.dmg,14,['flask','arc','smoke'].includes(s.kind),'shot');/* [SOUND] */s.done=true;if(!area)s.life=0}}
shots=shots.filter(s=>s.life>0&&s.x>-80&&s.x<1080&&s.y<ground+18)}
function skillName(k){return (data.profs[index]['desc_'+k]||'').replace(/^[A-Z]:\s*/,'')}
function denySkill(k){snd.play('deny',{gap:150});/* [SOUND] */notice={key:k,t:75};const b=buttons[k];b.classList.remove('denied');void b.offsetWidth;b.classList.add('denied')}
function updateKeys(){for(const id of ['a','s']){const b=buttons[id],sec=Math.ceil(player[id]/60),label=sec?sec+'초':names[id];if(b.last!==label){b.querySelector('small').textContent=label;b.last=label;b.classList.toggle('cool',!!sec)}
const total=60*(id==='a'?data.acd:data.scd)[player.id],pct=player[id]>0?Math.round(player[id]/total*100):0;if(b.pct!==pct){b.pct=pct;b.style.setProperty('--p',pct)}}}
function step(){tick++;updateActor(player,enemy);updateActor(enemy,player);updateShots();queued.clear();if(jumpBuffer)jumpBuffer--;if(guardBuffer)guardBuffer--;for(const b of bursts)b.t--;bursts=bursts.filter(b=>b.t>0);if(notice&&--notice.t<=0)notice=null;for(const e of echoes)e.t--;echoes=echoes.filter(e=>e.t>0);updateKeys();
/* [SOUND] */soundWatch(player);soundWatch(enemy);snd.setIntensity(player.hp/player.max<.3||enemy.hp/enemy.max<.3);
if(!player.hp||!enemy.hp)result()}
function ellipse(x,y,rx,ry,col){ctx.fillStyle=col;ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2);ctx.fill()}
const actionAnchors = {
  eun:{LIGHT:.41, HEAVY:.41, A:.40, S:.50},
  seol:{LIGHT:.37, HEAVY:.36, A:.38, S:.51},
  lee:{LIGHT:.40, HEAVY:.30, A:.37, S:.49},
  bae:{LIGHT:.40, HEAVY:.36, A:.41, S:.60},
  jang:{LIGHT:.43, HEAVY:.33, A:.28, S:.24}
};
// Grounded heights and torso anchors keep wide weapons from shifting the fighter.
const opponentFrames = {
  e1:{idle:[194,.5],LIGHT:[176,.50],HEAVY:[194,.49],A:[170,.39],guard:[143,.47],jump:[152,.46]},
  e2:{idle:[194,.5],LIGHT:[177,.45],HEAVY:[182,.36],A:[169,.39],guard:[142,.46],jump:[151,.39]},
  e3:{idle:[194,.5],LIGHT:[178,.51],HEAVY:[170,.39],A:[167,.36],guard:[141,.49],jump:[150,.48]},
  e4:{idle:[194,.5],LIGHT:[178,.44],HEAVY:[204,.47],A:[156,.43],guard:[145,.49],jump:[154,.52]}
};
function fighterArt(f){
  const base = f.guard ? 'guard' : (f.y > 0 || f.vy > 0) ? 'jump' :
    f.walk ? (f.walk*f.face > 0 ? 'forward' : 'back') : 'idle';
  const phase = f.action && f.total ? 1-f.timer/f.total : 0;
  const posing = !!f.action;
  // Use the actual move on contact. The first and last few ticks show anticipation and recovery.
  const prepared = posing && phase < .14;
  const recovering = posing && phase >= .88;
  let pose = posing ? f.action : base;
  if(prepared || recovering) pose = base === 'jump' ? 'jump' : 'idle';
  const img = images[f.id+'_'+pose] || images[f.id+'_idle'];
  if(!img) return;

  const stride = Math.sin(tick*.33);
  const grounded = f.y === 0 && f.vy === 0;
  const bob = !posing && grounded ? (f.walk ? -2.8*Math.abs(stride) : 1.15*Math.sin(tick*.065)) : 0;
  let dx = 0, lean = 0, squash = 1;
  if(posing){
    const windup = prepared ? Math.sin(Math.PI*phase/.14) : 0;
    const reach = prepared || recovering ? 0 : Math.sin(Math.PI*(phase-.14)/.74);
    const direction = f.action==='S' && ['jang','seol'].includes(f.id) ? -1 : 1;
    dx = direction*(reach*(f.action==='HEAVY'?7:4)-windup*3);
    lean = direction*(reach*.024-windup*.028);
    if(f.id==='jeong' && f.action==='A'){ dx = reach*14-windup*6; lean = reach*.05-windup*.04; }      // 가위를 크게 내밀며 베기
    if(f.id==='jeong' && f.action==='S'){ dx = reach*26-windup*10; lean = reach*.07; }                  // 런웨이를 미끄러지듯 질주
    if(f.id==='lee' && f.action==='A'){ dx = reach*3-windup*8; lean = -windup*.03+reach*.012; }          // 손을 모아 에너지를 쏘기
    if(f.id==='lee' && f.action==='S'){ dx = 0; lean = 0; squash -= windup*.05; squash += reach*.025; } // 몸을 웅크렸다 갑옷 장착
    squash -= windup*.028;
  }else if(f.walk && grounded){
    lean = stride*.013;
    squash -= .012*Math.abs(stride);
  }else if(!grounded){
    lean = Math.max(-.028,Math.min(.028,f.vy*.002));
  }
  ellipse(f.x+7,ground,Math.max(19,f.w*.7-f.y*.14),Math.max(3,8-f.y*.023),'#171c3155');
  ctx.save();
  ctx.translate(f.x,ground-f.y+bob);
  ctx.scale(f.face,1);
  ctx.translate(dx,0);
  ctx.rotate(lean);
  ctx.scale(1/squash,squash);
  if(f.ghost)ctx.globalAlpha=.77;
  if(f.stun>5&&f.stun%3===0)ctx.globalAlpha=.65;
  const frame = f.ai ? opponentFrames[f.id][pose] || opponentFrames[f.id].idle : null;
  const anchor = frame ? frame[1] : f.id==='jeong' ? data.anchors[pose]??.5 : actionAnchors[f.id]?.[pose]??.5;
  const highResAction = ['eun','seol','lee'].includes(f.id) && ['LIGHT','HEAVY','A','S'].includes(pose);
  const height = frame ? frame[0] : highResAction ? (pose==='A' && f.id==='eun' ? 215 : pose==='A' && f.id!=='lee' ? 156 : 194) : img.height;
  const guardCompression = f.guard && !posing ? .97 : 1;
  const width = img.width*height/img.height;
  ctx.scale(1,guardCompression);
  ctx.drawImage(img,-width*anchor,-height+(f.id==='eun'&&pose==='A'?25:0),width,height);
  if(f.guard||f.armor||f.carbon){
    ctx.strokeStyle=f.guard?'#bbecff':f.armor?'#53faff':'#ff774e';
    ctx.lineWidth=3;ctx.beginPath();ctx.ellipse(0,-92,52,91,0,-1.32,1.32);ctx.stroke();
  }
  ctx.restore();
}
function effect(s){const c=s.owner.color;ctx.save();ctx.translate(s.x,s.y);ctx.scale(s.dir,1);ctx.lineWidth=4;ctx.strokeStyle=rgba(c,.95);ctx.fillStyle=rgba(c,.8);
if(s.wait){ctx.globalAlpha=.5;ctx.beginPath();ctx.ellipse(0,40,24+s.wait,7,0,0,2*Math.PI);ctx.stroke()}
else if(s.kind==='led'){const g=ctx.createRadialGradient(0,0,2,0,0,26);g.addColorStop(0,'#ffffff');g.addColorStop(.35,'#6bffef');g.addColorStop(1,'#6bffef00');ctx.fillStyle=g;ctx.beginPath();ctx.arc(0,0,26+Math.sin(s.age*.6)*3,0,2*Math.PI);ctx.fill();for(let i=1;i<=4;i++){ctx.fillStyle=i%2?'#6bffef':'#af8dff';ctx.globalAlpha=.8-i*.17;ctx.fillRect(-i*13-3,-3+Math.sin(s.age*.5+i)*5,7,7)}}
else if(s.kind==='wave'){for(let i=0;i<3;i++){ctx.strokeStyle=i%2?'#af8dff':'#6bffef';ctx.beginPath();ctx.ellipse(-i*10,0,6+i,20-i*4,0,0,2*Math.PI);ctx.stroke()}}
else if(s.kind==='flask'||s.kind==='arc'){ctx.rotate(s.age*.11);ctx.fillStyle='#77f452';ellipse(0,0,13,13,'#64ed61');ctx.fillRect(-4,-19,8,12)}
else if(s.kind==='book'){ctx.rotate(s.age*.14);ctx.fillStyle='#218890';ctx.fillRect(-16,-10,32,20);ctx.fillStyle='#f5ecce';ctx.fillRect(-13,5,26,3)}
else if(s.kind==='pillar'){ctx.fillRect(-23,54-110*Math.min(1,s.age/5),46,110*Math.min(1,s.age/5));ctx.strokeRect(-23,-51,46,104)}
else if(s.kind==='smoke'){for(let i=0;i<5;i++)ellipse(i*18-40,22*Math.sin(i+s.age*.13),26,24,'#91b4a799')}
else if(s.kind==='slash'){const open=Math.max(.04,.85-s.age*.11),snip=s.age>=7;ctx.lineCap='round';for(const side of[-1,1]){ctx.save();ctx.translate(-48,0);ctx.rotate(side*open);ctx.fillStyle='#e8eef5';ctx.strokeStyle='#8fa0b4';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(0,-4*side);ctx.lineTo(104,0);ctx.lineTo(0,5*side);ctx.closePath();ctx.fill();ctx.stroke();ctx.restore()}
ctx.fillStyle='#ffd572';ctx.beginPath();ctx.arc(-48,0,7,0,2*Math.PI);ctx.fill();if(snip){ctx.strokeStyle='#ffffffcc';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(48,-22);ctx.lineTo(72,22);ctx.moveTo(58,-26);ctx.lineTo(86,10);ctx.stroke()}}
else if(s.kind==='burst'){for(let i=0;i<2;i++){ctx.beginPath();ctx.ellipse(0,100,20+s.age*5+i*16,9+i*7,0,0,2*Math.PI);ctx.stroke()}}
else{ctx.beginPath();ctx.moveTo(25,0);ctx.lineTo(-20,-15);ctx.lineTo(-12,0);ctx.lineTo(-20,15);ctx.closePath();ctx.fill()}ctx.restore()}
function hud(f,x,reverse){const w=352;ctx.fillStyle='#121f31d9';ctx.fillRect(x-6,14,w+12,49);ctx.fillStyle='#344454';ctx.fillRect(x,40,w,14);const fill=w*f.hp/f.max;ctx.fillStyle=f.hp/f.max<.3?'#ff665e':reverse?'#ffb556':'#72e7c4';ctx.fillRect(reverse?x+w-fill:x,40,fill,14);ctx.fillStyle='white';ctx.textAlign=reverse?'right':'left';ctx.font='bold 16px system-ui';ctx.fillText(f.name+'   '+f.hp+' / '+f.max,reverse?x+w:x,34)}
function draw(){const ratio=Math.min(2,window.devicePixelRatio||1);
const pixelWidth=Math.round(1000*ratio),pixelHeight=Math.round(560*ratio);
if(cv.width!==pixelWidth||cv.height!==pixelHeight){cv.width=pixelWidth;cv.height=pixelHeight}
ctx.setTransform(pixelWidth/1000,0,0,pixelHeight/560,0,0);ctx.clearRect(0,0,1000,560);const bg=images[data.arenas[player ? stage : 0].art];
if(bg){
  const sourceWidth=Math.min(bg.width,bg.height*1000/560);
  const sourceHeight=sourceWidth*560/1000;
  const center=player?(player.x+enemy.x)/2:500;
  const pan=clamp((center-500)/500,-1,1)*Math.min(12,(bg.width-sourceWidth)/2);
  ctx.drawImage(bg,(bg.width-sourceWidth)/2+pan,(bg.height-sourceHeight)/2,sourceWidth,sourceHeight,0,0,1000,560);
}
if(!player)return;for(const e of echoes){if(e.kind==='dash'){const im=images.jeong_S;if(!im)continue;ctx.save();ctx.globalAlpha=Math.max(0,e.t/e.max)*.45;ctx.translate(e.x,ground);ctx.scale(e.face,1);ctx.drawImage(im,-im.width*.57,-im.height,im.width,im.height);ctx.restore();ctx.save();ctx.globalAlpha=Math.max(0,e.t/e.max)*.5;ctx.strokeStyle='#dce6f5';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(e.x-e.face*30,ground-30);ctx.lineTo(e.x-e.face*95,ground-30);ctx.moveTo(e.x-e.face*20,ground-70);ctx.lineTo(e.x-e.face*80,ground-70);ctx.stroke();ctx.restore()}
else if(e.kind==='armor'){const a=1-e.t/e.max,x=e.f.x,y=ground-e.f.y;ctx.save();ctx.globalAlpha=1-a;ctx.strokeStyle='#53faff';ctx.lineWidth=4;for(let i=0;i<2;i++){ctx.beginPath();ctx.ellipse(x,y-90,30+a*(55+i*25),50+a*(70+i*25),0,0,2*Math.PI);ctx.stroke()}ctx.fillStyle='#53faff';for(let i=0;i<8;i++){const ang=i*Math.PI/4,r=30+a*70;ctx.beginPath();ctx.moveTo(x+Math.cos(ang)*r,y-90+Math.sin(ang)*r*1.4);ctx.lineTo(x+Math.cos(ang+.2)*(r+14),y-90+Math.sin(ang+.2)*(r+14)*1.4);ctx.lineTo(x+Math.cos(ang-.2)*(r+14),y-90+Math.sin(ang-.2)*(r+14)*1.4);ctx.closePath();ctx.fill()}ctx.restore()}}
fighterArt(player);fighterArt(enemy);shots.forEach(effect);for(const b of bursts){const age=20-b.t;ctx.strokeStyle=rgba(b.color,b.t/20);ctx.lineWidth=3;ctx.beginPath();ctx.arc(b.x,b.y,8+age*1.7,0,Math.PI*2);ctx.stroke();if(b.label){ctx.font='bold 23px system-ui';ctx.textAlign='center';ctx.lineWidth=3;ctx.strokeStyle='#171e28';ctx.strokeText(b.label,b.x,b.y-30-age);ctx.fillStyle='white';ctx.fillText(b.label,b.x,b.y-30-age)}}
hud(player,18,false);hud(enemy,630,true);ctx.font='bold 14px system-ui';ctx.textAlign='center';ctx.fillStyle='white';ctx.fillText('STAGE '+(stage+1)+' / 4',500,64);
if(notice){const k=notice.key,left=(player[k]/60).toFixed(1),line1=(k.toUpperCase())+' · '+skillName(k),line2='쿨타임이 차는 중입니다 · '+left+'초 후 사용 가능',tot=60*(k==='a'?data.acd:data.scd)[player.id],al=Math.min(1,notice.t/15);ctx.save();ctx.globalAlpha=al;ctx.fillStyle='#0d182bee';ctx.strokeStyle='#ffd572';ctx.lineWidth=2;ctx.beginPath();ctx.roundRect(300,84,400,70,10);ctx.fill();ctx.stroke();ctx.textAlign='center';ctx.fillStyle='#ffd572';ctx.font='bold 17px system-ui';ctx.fillText(line1,500,108);ctx.fillStyle='white';ctx.font='bold 15px system-ui';ctx.fillText(line2,500,130);ctx.fillStyle='#344454';ctx.fillRect(320,140,360,6);ctx.fillStyle='#72e7c4';ctx.fillRect(320,140,360*(1-player[k]/tot),6);ctx.restore()}}
function loop(now){if(mode==='fight'){acc+=last?Math.min(100,now-last):0;last=now;while(acc>=1000/60&&mode==='fight'){step();acc-=1000/60}draw()}else{last=0;acc=0}requestAnimationFrame(loop)}
async function boot(){await Promise.all(Object.entries(data.art).map(([k,v])=>new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>{images[k]=img;resolve()};img.onerror=reject;img.src=v})));
data.profs.forEach((d,i)=>{const card=document.createElement('button');card.className='card';const picture=new Image();picture.src=data.art[d.id+'_card'];picture.alt='';const name=document.createElement('span');name.textContent=d.name;card.append(picture,name);card.onclick=()=>{snd.play('ui_select');choose(i)};/* [SOUND] */$('.cards').append(card)});welcome();draw();requestAnimationFrame(loop)}
boot().catch(()=>{$('#heading').textContent='게임 이미지를 열 수 없어.';$('#hint').textContent='파일을 다시 다운로드한 뒤 HTML 실행을 지원하는 브라우저에서 열어 줘.'});
