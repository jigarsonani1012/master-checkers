import * as THREE from 'three';

/* =========================================================================
   MASTER CHECKERS — single file 3D recreation
   ========================================================================= */

/* ----------------------------- tiny helpers ---------------------------- */
const $ = id => document.getElementById(id);
const clamp = (v,a,b)=>v<a?a:v>b?b:v;
const lerp = (a,b,t)=>a+(b-a)*t;
const easeInOut = t => t<.5 ? 4*t*t*t : 1-Math.pow(-2*t+2,3)/2;
const easeOut = t => 1-Math.pow(1-t,3);
const rnd = (a,b)=>a+Math.random()*(b-a);

/* ======================== UNIFIED LOCAL STORAGE ========================= */
const STORE = (()=>{
  const KEY = 'mc_store';
  const defaults = {
    board: 'walnut',
    hints: true,
    coords: true,
    autoRotate: true,
    sound: true,
    view: '3d'
  };
  let data = { ...defaults };
  try {
    const raw = localStorage.getItem(KEY);
    if(raw){
      Object.assign(data, JSON.parse(raw));
    }
    // Delete any legacy / unwanted keys from previous versions
    ['p1','p2','anim','sideFirst','pieces'].forEach(k => delete data[k]);

    // Auto-migrate any remaining legacy individual keys
    const legSettings = localStorage.getItem('mc_settings');
    if(legSettings) try{ Object.assign(data, JSON.parse(legSettings)); }catch(e){}
    const legSound = localStorage.getItem('mc_sound');
    if(legSound !== null) data.sound = legSound !== '0';
    const legView = localStorage.getItem('mc_view');
    if(legView) data.view = legView;
    
    // Always remove legacy keys from browser localStorage
    ['mc_settings','mc_sound','mc_view','mc_p1','mc_p2'].forEach(k => {
      try{ localStorage.removeItem(k); }catch(e){}
    });
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch(e){}

  return {
    get: (k) => data[k],
    getAll: () => data,
    set: (k, v) => {
      data[k] = v;
      try { localStorage.setItem(KEY, JSON.stringify(data)); } catch(e){}
    },
    save: (obj) => {
      Object.assign(data, obj);
      try { localStorage.setItem(KEY, JSON.stringify(data)); } catch(e){}
    }
  };
})();

/* ============================== AUDIO ================================== */
const Audio2 = (()=>{
  let ctx=null, master=null;
  let on = STORE.get('sound') !== false;
  function init(){
    if(ctx) return;
    const AC = window.AudioContext||window.webkitAudioContext; if(!AC) return;
    ctx = new AC(); master = ctx.createGain(); master.gain.value = .55; master.connect(ctx.destination);
  }
  function env(node,g,a,d){ const gain=ctx.createGain(); gain.gain.setValueAtTime(0,ctx.currentTime);
    gain.gain.linearRampToValueAtTime(g,ctx.currentTime+a);
    gain.gain.exponentialRampToValueAtTime(.0001,ctx.currentTime+a+d);
    node.connect(gain); gain.connect(master); return gain; }
  function noise(dur){ const n=Math.floor(ctx.sampleRate*dur); const buf=ctx.createBuffer(1,n,ctx.sampleRate);
    const d=buf.getChannelData(0); for(let i=0;i<n;i++) d[i]=(Math.random()*2-1)*(1-i/n); const s=ctx.createBufferSource(); s.buffer=buf; return s; }
  function tone(f,type,g,a,d,slide){ const o=ctx.createOscillator(); o.type=type||'sine'; o.frequency.setValueAtTime(f,ctx.currentTime);
    if(slide) o.frequency.exponentialRampToValueAtTime(slide,ctx.currentTime+a+d);
    env(o,g,a,d); o.start(); o.stop(ctx.currentTime+a+d+.05); return o; }
  const api = {
    get on(){return on;},
    toggle(){ on=!on; STORE.set('sound', on); if(on){init(); api.ui();} return on; },
    resume(){ init(); if(ctx && ctx.state==='suspended') ctx.resume(); },
    place(){ if(!on)return; init(); if(!ctx)return;
      const s=noise(.08); const bp=ctx.createBiquadFilter(); bp.type='bandpass'; bp.frequency.value=1500; bp.Q.value=1.2;
      s.connect(bp); env(bp,.5,.002,.08); s.start();
      tone(196,'sine',.35,.004,.16,110); },
    pick(){ if(!on)return; init(); if(!ctx)return; tone(620,'triangle',.12,.003,.08); },
    capture(){ if(!on)return; init(); if(!ctx)return;
      const s=noise(.13); const bp=ctx.createBiquadFilter(); bp.type='bandpass'; bp.frequency.value=1300; bp.Q.value=.9;
      s.connect(bp); env(bp,.42,.002,.13); s.start();
      tone(190,'sine',.34,.003,.19,75);
      tone(660,'triangle',.09,.002,.075,350); },
    crown(){ if(!on)return; init(); if(!ctx)return;
      [523,659,784,1047].forEach((f,i)=>setTimeout(()=>{ if(!ctx)return; tone(f,'triangle',.22,.01,.32); },i*85)); },
    win(){ if(!on)return; init(); if(!ctx)return;
      [392,523,659,784,1047].forEach((f,i)=>setTimeout(()=>{ if(!ctx)return; tone(f,'triangle',.26,.01,.5); },i*120)); },
    lose(){ if(!on)return; init(); if(!ctx)return;
      [392,330,262,196].forEach((f,i)=>setTimeout(()=>{ if(!ctx)return; tone(f,'sine',.26,.02,.55); },i*160)); },
    ui(){ if(!on)return; init(); if(!ctx)return; tone(430,'square',.07,.002,.06); }
  };
  return api;
})();

/* ========================= PROCEDURAL TEXTURES ========================== */
function cnv(w,h){ const c=document.createElement('canvas'); c.width=w; c.height=h; return c; }

/* simple value noise */
function makeNoise(seed){ let s=seed||1; return ()=> (s=(s*1664525+1013904223)>>>0)/4294967296; }

function woodGrain(ctx,x,y,w,h,base,dark,light,lines,angle,seed){
  const r=makeNoise(seed||7);
  ctx.save(); ctx.beginPath(); ctx.rect(x,y,w,h); ctx.clip();
  ctx.translate(x+w/2,y+h/2); ctx.rotate(angle||0); ctx.translate(-w/2,-h/2);
  ctx.fillStyle=base; ctx.fillRect(-w,-h,w*3,h*3);
  const L=lines||46;
  for(let i=0;i<L;i++){
    const yy=-h*0.5+ (i/L)*h*2;
    const amp=2+r()*9, freq=0.004+r()*0.012, ph=r()*10;
    ctx.beginPath();
    for(let px=-w*0.6; px<=w*1.6; px+=6){
      const py=yy+Math.sin(px*freq+ph)*amp+Math.sin(px*freq*2.7+ph*2)*amp*.35;
      px===-w*0.6?ctx.moveTo(px,py):ctx.lineTo(px,py);
    }
    ctx.strokeStyle = r()>.55?dark:light;
    ctx.globalAlpha = .06+r()*.14;
    ctx.lineWidth = .6+r()*2.4;
    ctx.stroke();
  }
  ctx.globalAlpha=1; ctx.restore();
}

function tableTexture(){
  const S=1024,c=cnv(S,S),x=c.getContext('2d');
  // Rich polished mahogany wood base & continuous vertical grain
  woodGrain(x,0,0,S,S,'#5a230a','#280b02','#964516',100,0,13);
  const t=new THREE.CanvasTexture(c);
  t.wrapS=t.wrapT=THREE.ClampToEdgeWrapping;
  t.repeat.set(1,1);
  t.colorSpace=THREE.SRGBColorSpace;
  t.anisotropy=16;
  return t;
}

/* board top: frame + 64 inlaid squares + coordinates. Mapped over 10x10 units */
/* ---------------------------- theme catalogue --------------------------- */
const BOARD_THEMES={
  walnut:  {name:'Walnut',  frame:['#4a2b13','#200f05','#70431f'], dark:['#7d2a20','#4a130d','#a8483a'], light:['#e3c88f','#bf9b59','#f6e6bd'], line:'rgba(226,186,104,.85)', label:'rgba(235,201,132,.75)', side:0x6b4523, grain:true,  hl:0x38bdf8},
  oak:     {name:'Oak',     frame:['#6b4a24','#3a2510','#96703c'], dark:['#6a4526','#3e2611','#8d6238'], light:['#efdcb4','#c9ad7e','#fbf1d8'], line:'rgba(236,208,150,.8)',  label:'rgba(250,228,180,.8)',  side:0x8a6535, grain:true,  hl:0x38bdf8},
  ebony:   {name:'Ebony',   frame:['#121316','#08090a','#1f2228'], dark:['#14161a','#0a0b0d','#22262e'], light:['#f6f8fb','#e1e6ee','#ffffff'], line:'rgba(240,245,255,.85)', label:'rgba(242,246,255,.90)', side:0x0d0e12, grain:true,  hl:0x38bdf8},
  cherry:  {name:'Cherry',  frame:['#5a2418','#2f0f08','#84392a'], dark:['#8f3a26','#5d2213','#b45a42'], light:['#f3d9b2','#d3b586','#fbead0'], line:'rgba(240,200,140,.8)',  label:'rgba(250,215,160,.8)',  side:0x6e2f1f, grain:true,  hl:0x38bdf8},
};
const PIECE_SETS={
  classic:{name:'Wood & Ebony', a:{col:0xdfb065,metal:.08,rough:.22,emb:['#dfb065','#351806','#fff8e7'],sprite:['#fae8c0','#d6b377','#a68042','#6b4f24'],ui:['#fae8c0','#d6b377','#8a622c']},
                                  b:{col:0x525b6c,metal:.18,rough:.24,emb:['#586275','#080a0e','#e6eeff'],sprite:['#858794','#3d3e48','#1e1f23','#0a0a0c'],ui:['#858794','#1e1f23','#0a0a0c']}},
};
const SETTINGS=STORE.getAll();
if(!BOARD_THEMES[SETTINGS.board]) SETTINGS.board='walnut';
if(!PIECE_SETS[SETTINGS.pieces]) SETTINGS.pieces='classic';
function saveSettings(){ STORE.save(SETTINGS); }

function flatFill(ctx,x,y,w,h,cols,seed){
  // subtle stone / felt mottling for non-wood themes
  const r=makeNoise(seed||5);
  ctx.fillStyle=cols[0]; ctx.fillRect(x,y,w,h);
  for(let i=0;i<70;i++){
    const rx=x+r()*w, ry=y+r()*h, rr=w*(0.08+r()*0.22);
    const g=ctx.createRadialGradient(rx,ry,0,rx,ry,rr);
    g.addColorStop(0, r()>.5?cols[1]:cols[2]); g.addColorStop(1,'rgba(0,0,0,0)');
    ctx.globalAlpha=0.05+r()*0.08; ctx.fillStyle=g; ctx.fillRect(x,y,w,h);
  }
  ctx.globalAlpha=1;
}
function boardTexture(themeKey){
  const T=BOARD_THEMES[themeKey||SETTINGS.board];
  const S=2048, c=cnv(S,S), x=c.getContext('2d');
  const U=S/10;                       // pixels per world unit (texture spans 10 units)
  if(T.grain) woodGrain(x,0,0,S,S,T.frame[0],T.frame[1],T.frame[2],120,0,3); else flatFill(x,0,0,S,S,T.frame,3);
  const m=U;                          // playing area starts 1 unit in (frame 1u wide in tex space)
  const cell=U*0.8;                   // 8 units of play mapped into 6.4 tex-units? -> recompute below
  // Playing area is 8x8 world units centered => from 1..9 in tex-space units
  const P0=U*1, PS=U*8, CS=PS/8;
  // recess shadow around playing area
  x.save();
  const sg=x.createLinearGradient(0,P0-U*0.35,0,P0+U*0.2);
  x.restore();
  // squares
  for(let r=0;r<8;r++) for(let col=0;col<8;col++){
    const dark=(r+col)%2===1;
    const px=P0+col*CS, py=P0+r*CS;
    const cols=dark?T.dark:T.light;
    if(T.grain) woodGrain(x,px,py,CS,CS,cols[0],cols[1],cols[2],28,0,r*8+col+1+(dark?0:100));
    else        flatFill(x,px,py,CS,CS,cols,r*8+col+1);
    // subtle clean square separation
    x.strokeStyle='rgba(40,20,8,.18)'; x.lineWidth=1.5; x.strokeRect(px+0.5,py+0.5,CS-1,CS-1);
  }
  // gold inlay line around board
  x.strokeStyle=T.line; x.lineWidth=S*0.0045;
  x.strokeRect(P0-U*0.13,P0-U*0.13,PS+U*0.26,PS+U*0.26);
  x.strokeStyle='rgba(30,14,4,.4)'; x.lineWidth=S*0.0025;
  x.strokeRect(P0-U*0.2,P0-U*0.2,PS+U*0.4,PS+U*0.4);
  // coordinates on frame (properly oriented for both sides of the board)
  const files='ABCDEFGH', ranks='87654321';
  x.fillStyle=T.label; x.textAlign='center'; x.textBaseline='middle';
  x.font=`bold ${Math.round(U*0.25)}px Georgia, serif`;
  if(SETTINGS.coords){
    for(let i=0;i<8;i++){
      const cx=P0+CS*(i+.5);
      const cy=P0+CS*(i+.5);

      // Bottom: Player 1 files (A-H) facing bottom player
      x.save();
      x.translate(cx, P0+PS+U*0.5);
      x.fillText(files[i], 0, 0);
      x.restore();

      // Top: Player 2 files (A-H) rotated 180deg facing opponent
      x.save();
      x.translate(cx, P0-U*0.5);
      x.rotate(Math.PI);
      x.fillText(files[i], 0, 0);
      x.restore();

      // Left: Player 1 ranks (8-1) facing bottom player
      x.save();
      x.translate(P0-U*0.5, cy);
      x.fillText(ranks[i], 0, 0);
      x.restore();

      // Right: Player 2 ranks (8-1) rotated 180deg facing opponent
      x.save();
      x.translate(P0+PS+U*0.5, cy);
      x.rotate(Math.PI);
      x.fillText(ranks[i], 0, 0);
      x.restore();
    }
  }
  const t=new THREE.CanvasTexture(c); t.colorSpace=THREE.SRGBColorSpace; t.anisotropy=16; return t;
}

function emblemTexture(king,pal){
  const S=1024;
  const c=cnv(S,S), x=c.getContext('2d');
  const bc=cnv(S,S), bx=bc.getContext('2d');
  const base=pal[0], dk=pal[1], lt=pal[2];
  const cx=S/2, cy=S/2;

  // Detect dark piece palette
  const hex = base.replace('#','');
  const rVal = parseInt(hex.substr(0,2),16)||0;
  const gVal = parseInt(hex.substr(2,2),16)||0;
  const bVal = parseInt(hex.substr(4,2),16)||0;
  const isDark = (0.299*rVal + 0.587*gVal + 0.114*bVal) < 130;

  // 1. BASE DISC WITH PURE, UNIFORM SATIN TONE (Zero white glare or hot-spots)
  x.save();
  x.beginPath(); x.arc(cx, cy, S*0.495, 0, Math.PI*2); x.clip();
  
  // Solid rich base color
  x.fillStyle = base;
  x.fillRect(0, 0, S, S);

  // Soft subtle perimeter edge shading only (completely free of center white glare)
  const edgeVignette = x.createRadialGradient(cx, cy, S*0.35, cx, cy, S*0.495);
  edgeVignette.addColorStop(0, 'rgba(0,0,0,0)');
  edgeVignette.addColorStop(0.85, isDark ? 'rgba(0,0,0,0.22)' : 'rgba(0,0,0,0.10)');
  edgeVignette.addColorStop(1.0, isDark ? 'rgba(0,0,0,0.50)' : 'rgba(0,0,0,0.28)');
  x.fillStyle = edgeVignette;
  x.beginPath(); x.arc(cx, cy, S*0.495, 0, Math.PI*2); x.fill();
  x.restore();

  // 2. BUMP MAP ELEVATION BASE (Flat neutral 50% gray baseline)
  bx.fillStyle = '#808080'; bx.fillRect(0, 0, S, S);

  // 3. TOURNAMENT CONCENTRIC LATHE-TURNED GROOVES (Maximum clarity & contrast)
  const rOuter = S * 0.435;
  const rMid   = S * 0.300;
  const rInner = S * 0.170;

  const darkGroove = '#06070a';
  const darkRib = lt || '#e6eeff';

  // Outer perimeter rim framing
  x.beginPath(); x.arc(cx, cy, S * 0.485, 0, Math.PI*2);
  x.lineWidth = S * 0.010;
  x.strokeStyle = isDark ? darkRib : (dk || 'rgba(30,12,3,0.70)');
  x.stroke();

  // Outer ring groove
  x.beginPath(); x.arc(cx, cy, rOuter, 0, Math.PI*2);
  x.lineWidth = S * 0.030;
  x.strokeStyle = isDark ? darkGroove : (dk || 'rgba(30,12,3,0.85)');
  x.stroke();

  x.beginPath(); x.arc(cx, cy, rOuter - S*0.010, 0, Math.PI*2);
  x.lineWidth = S * 0.012;
  x.strokeStyle = isDark ? darkRib : 'rgba(50,20,5,0.40)';
  x.stroke();

  // Mid ring groove
  x.beginPath(); x.arc(cx, cy, rMid, 0, Math.PI*2);
  x.lineWidth = S * 0.026;
  x.strokeStyle = isDark ? darkGroove : (dk || 'rgba(30,12,3,0.80)');
  x.stroke();

  x.beginPath(); x.arc(cx, cy, rMid - S*0.009, 0, Math.PI*2);
  x.lineWidth = S * 0.011;
  x.strokeStyle = isDark ? darkRib : 'rgba(50,20,5,0.35)';
  x.stroke();

  // Bump for outer & mid rings
  [rOuter, rMid].forEach((r, idx) => {
    bx.beginPath(); bx.arc(cx, cy, r, 0, Math.PI*2);
    bx.lineWidth = S * (idx===0?0.020:0.016);
    bx.strokeStyle = '#282828';
    bx.stroke();

    bx.beginPath(); bx.arc(cx, cy, r - S*(idx===0?0.010:0.009), 0, Math.PI*2);
    bx.lineWidth = S * (idx===0?0.012:0.010);
    bx.strokeStyle = '#a0a0a0';
    bx.stroke();
  });

  if(!king){
    // =========================================================================
    // REGULAR PIECE: AUTHENTIC TOURNAMENT CONCENTRIC BULLSEYE (Clean & High Contrast)
    // =========================================================================
    
    // Inner center dish groove
    x.beginPath(); x.arc(cx, cy, rInner, 0, Math.PI*2);
    x.lineWidth = S * 0.022;
    x.strokeStyle = isDark ? darkGroove : (dk || 'rgba(30,12,3,0.75)');
    x.stroke();

    x.beginPath(); x.arc(cx, cy, rInner - S*0.008, 0, Math.PI*2);
    x.lineWidth = S * 0.010;
    x.strokeStyle = isDark ? darkRib : 'rgba(50,20,5,0.30)';
    x.stroke();

    // Bump for inner ring
    bx.beginPath(); bx.arc(cx, cy, rInner, 0, Math.PI*2);
    bx.lineWidth = S * 0.014;
    bx.strokeStyle = '#282828';
    bx.stroke();

    bx.beginPath(); bx.arc(cx, cy, rInner - S*0.008, 0, Math.PI*2);
    bx.lineWidth = S * 0.010;
    bx.strokeStyle = '#a0a0a0';
    bx.stroke();

    // Clean center pip (solid recessed matte tone, zero glare)
    const rCenter = S * 0.065;
    x.fillStyle = isDark ? '#0c0e14' : 'rgba(0,0,0,0.12)';
    x.beginPath(); x.arc(cx, cy, rCenter, 0, Math.PI*2); x.fill();
    x.lineWidth = S * 0.010;
    x.strokeStyle = isDark ? darkRib : 'rgba(40,15,3,0.45)';
    x.stroke();

    // Bump for center
    bx.fillStyle = '#454545';
    bx.beginPath(); bx.arc(cx, cy, rCenter, 0, Math.PI*2); bx.fill();

  } else {
    // =========================================================================
    // KING PIECE: EMBOSSED ROYAL SOVEREIGN CROWN (Rich, Matte Velvet & Gold)
    // =========================================================================
    const trayR = S * 0.220;
    
    // Royal velvet backdrop
    const vGrad = x.createRadialGradient(cx, cy, 0, cx, cy, trayR);
    vGrad.addColorStop(0, isDark ? '#6b0f27' : '#3b1275');
    vGrad.addColorStop(0.75, isDark ? '#430415' : '#240a50');
    vGrad.addColorStop(1.0, isDark ? '#140207' : '#0c041c');
    x.fillStyle = vGrad;
    x.beginPath(); x.arc(cx, cy, trayR, 0, Math.PI*2); x.fill();

    x.lineWidth = S * 0.010;
    x.strokeStyle = isDark ? 'rgba(217,119,6,0.85)' : '#d97706';
    x.stroke();

    // Crown geometry
    const crownHalfW = S * 0.155;
    const bTopY = cy + S * 0.045;
    const bBotY = cy + S * 0.105;
    const leftX = cx - crownHalfW;
    const rightX = cx + crownHalfW;

    const p0 = { x: cx - S*0.130, y: cy - S*0.050, r: S*0.020 };
    const v0 = { x: cx - S*0.065, y: cy + S*0.015 };
    const p1 = { x: cx,           y: cy - S*0.135, r: S*0.026 };
    const v1 = { x: cx + S*0.065, y: cy + S*0.015 };
    const p2 = { x: cx + S*0.130, y: cy - S*0.050, r: S*0.020 };

    // Drop shadow behind crown
    x.save();
    x.shadowColor = 'rgba(0,0,0,0.80)';
    x.shadowBlur = S * 0.020;
    x.shadowOffsetX = 0;
    x.shadowOffsetY = S * 0.006;

    function traceSovereignCrown(ctx){
      ctx.beginPath();
      ctx.moveTo(leftX, bTopY);
      ctx.lineTo(p0.x, p0.y);
      ctx.lineTo(v0.x, v0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.lineTo(v1.x, v1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.lineTo(rightX, bTopY);
      ctx.lineTo(rightX, bBotY);
      ctx.quadraticCurveTo(cx, bBotY + S*0.016, leftX, bBotY);
      ctx.closePath();
    }

    const crownGrad = x.createLinearGradient(cx, p1.y, cx, bBotY);
    crownGrad.addColorStop(0, '#fbbf24');
    crownGrad.addColorStop(0.35, '#f59e0b');
    crownGrad.addColorStop(0.75, '#d97706');
    crownGrad.addColorStop(1.0, '#78350f');
    traceSovereignCrown(x);
    x.fillStyle = crownGrad;
    x.fill();
    x.restore();

    // Headband Rim
    const bandGrad = x.createLinearGradient(leftX, bTopY, rightX, bBotY);
    bandGrad.addColorStop(0, '#b45309');
    bandGrad.addColorStop(0.5, '#f59e0b');
    bandGrad.addColorStop(1.0, '#78350f');
    x.fillStyle = bandGrad;
    x.beginPath();
    x.moveTo(leftX, bTopY);
    x.quadraticCurveTo(cx, bTopY + S*0.012, rightX, bTopY);
    x.lineTo(rightX, bBotY);
    x.quadraticCurveTo(cx, bBotY + S*0.012, leftX, bBotY);
    x.closePath();
    x.fill();

    // Crown Outline
    traceSovereignCrown(x);
    x.lineWidth = S * 0.008;
    x.strokeStyle = '#281203';
    x.stroke();

    x.beginPath();
    x.moveTo(leftX, bTopY);
    x.quadraticCurveTo(cx, bTopY + S*0.012, rightX, bTopY);
    x.lineWidth = S * 0.005;
    x.strokeStyle = '#451a03';
    x.stroke();

    // Three Jewels on Headband (Ruby, Emerald, Sapphire)
    const crownJewels = [
      { x: cx - S*0.085, y: (bTopY+bBotY)/2 + S*0.002, col: '#dc2626' },
      { x: cx,           y: (bTopY+bBotY)/2 + S*0.006, col: '#059669' },
      { x: cx + S*0.085, y: (bTopY+bBotY)/2 + S*0.002, col: '#2563eb' }
    ];
    crownJewels.forEach(j => {
      const jw = S * 0.014, jh = S * 0.016;
      x.fillStyle = '#f59e0b';
      x.beginPath(); x.arc(j.x, j.y, jw * 1.35, 0, Math.PI*2); x.fill();
      x.lineWidth = S * 0.002;
      x.strokeStyle = '#451a03';
      x.stroke();

      x.fillStyle = j.col;
      x.beginPath();
      x.moveTo(j.x, j.y - jh);
      x.lineTo(j.x + jw, j.y);
      x.lineTo(j.x, j.y + jh);
      x.lineTo(j.x - jw, j.y);
      x.closePath();
      x.fill();
    });

    // Spire Finial Pearls
    [p0, p1, p2].forEach(p => {
      const pGrad = x.createRadialGradient(p.x, p.y, 1, p.x, p.y, p.r);
      pGrad.addColorStop(0, '#fef08a');
      pGrad.addColorStop(0.70, '#f59e0b');
      pGrad.addColorStop(1.0, '#92400e');
      x.fillStyle = pGrad;
      x.beginPath(); x.arc(p.x, p.y, p.r, 0, Math.PI*2); x.fill();
      x.lineWidth = S * 0.0035;
      x.strokeStyle = '#281203';
      x.stroke();
    });

    // Imperial Cross atop center spire
    const crX = p1.x, crY = p1.y - p1.r - S*0.018;
    const crW = S*0.012, crH = S*0.026;
    x.fillStyle = '#fbbf24';
    x.fillRect(crX - crW/2, crY - crH/2, crW, crH);
    x.fillRect(crX - crH/2, crY - crW/2, crH, crW);
    x.lineWidth = S * 0.002;
    x.strokeStyle = '#451a03';
    x.strokeRect(crX - crW/2, crY - crH/2, crW, crH);
    x.strokeRect(crX - crH/2, crY - crW/2, crH, crW);

    // Bump map for King Crown
    traceSovereignCrown(bx);
    bx.fillStyle = '#9e9e9e';
    bx.fill();
    [p0, p1, p2].forEach(p => {
      bx.fillStyle = '#b0b0b0';
      bx.beginPath(); bx.arc(p.x, p.y, p.r, 0, Math.PI*2); bx.fill();
    });
    crownJewels.forEach(j => {
      bx.fillStyle = '#b8b8b8';
      bx.beginPath(); bx.arc(j.x, j.y, S*0.012, 0, Math.PI*2); bx.fill();
    });
    bx.fillStyle = '#b0b0b0';
    bx.fillRect(crX - crW/2, crY - crH/2, crW, crH);
    bx.fillRect(crX - crH/2, crY - crW/2, crH, crW);
  }

  const map=new THREE.CanvasTexture(c);
  map.colorSpace=THREE.SRGBColorSpace;
  map.minFilter=THREE.LinearMipmapLinearFilter;
  map.magFilter=THREE.LinearFilter;
  map.generateMipmaps=true;
  map.anisotropy=16;

  const bump=new THREE.CanvasTexture(bc);
  bump.minFilter=THREE.LinearMipmapLinearFilter;
  bump.magFilter=THREE.LinearFilter;
  bump.generateMipmaps=true;
  bump.anisotropy=16;
  return { map, bump };
}

function sparkTexture(){
  const S=64,c=cnv(S,S),x=c.getContext('2d');
  const g=x.createRadialGradient(S/2,S/2,0,S/2,S/2,S/2);
  g.addColorStop(0,'rgba(255,245,210,1)'); g.addColorStop(.35,'rgba(255,206,110,.75)');
  g.addColorStop(1,'rgba(255,170,60,0)');
  x.fillStyle=g; x.fillRect(0,0,S,S);
  return new THREE.CanvasTexture(c);
}

function envTexture(){
  const W=1024,H=512,c=cnv(W,H),x=c.getContext('2d');
  const g=x.createLinearGradient(0,0,0,H);
  g.addColorStop(0,'#1c1814'); g.addColorStop(.42,'#14100c'); g.addColorStop(.62,'#0c0805'); g.addColorStop(1,'#080503');
  x.fillStyle=g; x.fillRect(0,0,W,H);
  // soft uniform diffuse ambient fill without spotlight discs
  const t=new THREE.CanvasTexture(c); t.mapping=THREE.EquirectangularReflectionMapping;
  t.colorSpace=THREE.SRGBColorSpace; return t;
}

/* ============================== RENDERER ================================ */
const canvas=$('c');
const renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2.0));
renderer.shadowMap.enabled=true; renderer.shadowMap.type=THREE.PCFShadowMap;
renderer.outputColorSpace=THREE.SRGBColorSpace;
renderer.toneMapping=THREE.ACESFilmicToneMapping; renderer.toneMappingExposure=0.96;

const scene=new THREE.Scene();
scene.background=new THREE.Color(0x241006);
scene.fog=new THREE.Fog(0x241006,75,175);

const camera=new THREE.PerspectiveCamera(42,1,0.1,200);

const pmrem=new THREE.PMREMGenerator(renderer);
const envRT=pmrem.fromEquirectangular(envTexture());
scene.environment=envRT.texture;

/* ------------------------------ lights --------------------------------- */
scene.add(new THREE.AmbientLight(0xffffff,0.72));
scene.add(new THREE.HemisphereLight(0xfff8ee,0x555566,0.38));
const key=new THREE.DirectionalLight(0xfff5e6,0.42);
key.position.set(-5,24,9); key.castShadow=true;
key.shadow.mapSize.set(1024,1024);
key.shadow.camera.left=-8.6; key.shadow.camera.right=8.6;
key.shadow.camera.top=8.6; key.shadow.camera.bottom=-8.6;
key.shadow.camera.near=6; key.shadow.camera.far=38;
key.shadow.bias=-0.0002; key.shadow.normalBias=0.01;
scene.add(key);
const fillL=new THREE.DirectionalLight(0xf5f5fa,0.16); fillL.position.set(-10,18,-4); scene.add(fillL);
const fillR=new THREE.DirectionalLight(0xf5f5fa,0.16); fillR.position.set(10,18,-4); scene.add(fillR);
const fillB=new THREE.DirectionalLight(0xffeedd,0.14); fillB.position.set(0,18,-10); scene.add(fillB);

/* ============================ WORLD GEOMETRY ============================ */
const BOARD_TOP=0.44;                  // y of playing surface
const world=new THREE.Group(); scene.add(world);

let TABLE_IMG=null,BOARD_IMG=null; const BOARD_REF={};
/* table */
{
  const tex=tableTexture(); TABLE_IMG=tex.image;
  const mat=new THREE.MeshBasicMaterial({map:tex});
  const g=new THREE.PlaneGeometry(70,70);
  const m=new THREE.Mesh(g,mat); m.rotation.x=-Math.PI/2; world.add(m);
}

/* board body: extruded rounded square with bevel */
{
  const half=4.8, rad=0.28;
  const sh=new THREE.Shape();
  sh.moveTo(-half+rad,-half);
  sh.lineTo(half-rad,-half); sh.quadraticCurveTo(half,-half,half,-half+rad);
  sh.lineTo(half,half-rad);  sh.quadraticCurveTo(half,half,half-rad,half);
  sh.lineTo(-half+rad,half); sh.quadraticCurveTo(-half,half,-half,half-rad);
  sh.lineTo(-half,-half+rad);sh.quadraticCurveTo(-half,-half,-half+rad,-half);
  const geo=new THREE.ExtrudeGeometry(sh,{depth:0.34,bevelEnabled:true,bevelThickness:0.07,bevelSize:0.07,bevelSegments:2,curveSegments:6});
  geo.rotateX(-Math.PI/2);
  const btex=boardTexture(); BOARD_IMG=btex.image;
  btex.repeat.set(1/10,1/10); btex.offset.set(0.5,0.5); btex.wrapS=btex.wrapT=THREE.ClampToEdgeWrapping;
  const capMat=new THREE.MeshBasicMaterial({map:btex});
  BOARD_REF.capMat=capMat;
  const sideTex=tableTexture(); sideTex.repeat.set(2,0.5);
  const sideMat=new THREE.MeshBasicMaterial({map:sideTex,color:BOARD_THEMES[SETTINGS.board].side});
  BOARD_REF.sideMat=sideMat;
  const board=new THREE.Mesh(geo,[capMat,sideMat]);
  board.position.y=BOARD_TOP-0.41;
  world.add(board);
}

/* -------------------------- piece construction ------------------------- */
function pieceProfile(){
  // lathe profile of a solid luxury tournament checkers stone (x = radius, y = height)
  const R=0.395, H=0.200, pts=[];
  pts.push(new THREE.Vector2(0.0, 0.002));
  pts.push(new THREE.Vector2(R-0.045, 0.002));
  // bottom bevel
  for(let i=0;i<=4;i++){
    const a=-Math.PI/2+ (i/4)*(Math.PI/2);
    pts.push(new THREE.Vector2(R-0.045+Math.cos(a)*0.042, 0.042+Math.sin(a)*0.042));
  }
  // 4 precision CNC milled knurled grip grooves on side perimeter
  pts.push(new THREE.Vector2(R, H*0.22));
  pts.push(new THREE.Vector2(R-0.012, H*0.30));
  pts.push(new THREE.Vector2(R, H*0.38));
  pts.push(new THREE.Vector2(R-0.012, H*0.46));
  pts.push(new THREE.Vector2(R, H*0.54));
  pts.push(new THREE.Vector2(R-0.012, H*0.62));
  pts.push(new THREE.Vector2(R, H*0.70));
  pts.push(new THREE.Vector2(R-0.012, H*0.78));
  pts.push(new THREE.Vector2(R, H*0.84));
  // bullnose upper rim bevel
  for(let i=0;i<=4;i++){
    const a=(i/4)*(Math.PI/2);
    pts.push(new THREE.Vector2(R-0.040+Math.cos(a)*0.038, H-0.038+Math.sin(a)*0.038));
  }
  // deep carved recess well (drops well below inlay plane to eliminate Z-fighting)
  pts.push(new THREE.Vector2(R-0.050, H-0.012));
  pts.push(new THREE.Vector2(R-0.070, H-0.036));
  pts.push(new THREE.Vector2(0.0, H-0.036));
  return pts;
}
const PROFILE=pieceProfile();
const bodyGeo=new THREE.LatheGeometry(PROFILE,44);
const inlayGeo=new THREE.CircleGeometry(0.338,44).rotateX(-Math.PI/2);

const crownRimGeo=new THREE.TorusGeometry(0.355, 0.015, 16, 44).rotateX(Math.PI/2);
const crownRimMat=new THREE.MeshPhysicalMaterial({color:0xd97706,metalness:0.25,roughness:0.65,clearcoat:0.0,clearcoatRoughness:1.0,reflectivity:0.10});

const pieceShadowTex=makeContactShadowTexture();
const pieceShadowMat=new THREE.MeshBasicMaterial({map:pieceShadowTex,transparent:true,opacity:0.55,depthWrite:false});
const pieceShadowGeo=new THREE.PlaneGeometry(0.88,0.88).rotateX(-Math.PI/2);

const matGold=new THREE.MeshPhysicalMaterial({color:0xffffff,metalness:0.0,roughness:0.80,clearcoat:0.0,clearcoatRoughness:1.0,reflectivity:0.05,envMapIntensity:0.05});
const matDark=new THREE.MeshPhysicalMaterial({color:0x111111,metalness:0.0,roughness:0.80,clearcoat:0.0,clearcoatRoughness:1.0,reflectivity:0.05,envMapIntensity:0.05});
const emblemTex={g0:null,g1:null,d0:null,d1:null};
const inlayMat={
  g0:new THREE.MeshPhysicalMaterial({metalness:0.0,roughness:0.82,clearcoat:0.0,clearcoatRoughness:1.0,reflectivity:0.05}),
  g1:new THREE.MeshPhysicalMaterial({metalness:0.0,roughness:0.82,clearcoat:0.0,clearcoatRoughness:1.0,reflectivity:0.05}),
  d0:new THREE.MeshPhysicalMaterial({metalness:0.0,roughness:0.82,clearcoat:0.0,clearcoatRoughness:1.0,reflectivity:0.05}),
  d1:new THREE.MeshPhysicalMaterial({metalness:0.0,roughness:0.82,clearcoat:0.0,clearcoatRoughness:1.0,reflectivity:0.05})
};
function applyPieceSet(){
  const P=PIECE_SETS[SETTINGS.pieces];
  matGold.color.setHex(P.a.col); matGold.metalness=0.0; matGold.roughness=0.80;
  matDark.color.setHex(P.b.col); matDark.metalness=0.0; matDark.roughness=0.80;
  matGold.envMapIntensity = 0.05; matDark.envMapIntensity = 0.05;
  for(const k of ['g0','g1','d0','d1']){
    if(emblemTex[k]){
      if(emblemTex[k].map) emblemTex[k].map.dispose();
      if(emblemTex[k].bump) emblemTex[k].bump.dispose();
    }
  }
  emblemTex.g0=emblemTexture(false,P.a.emb); emblemTex.g1=emblemTexture(true,P.a.emb);
  emblemTex.d0=emblemTexture(false,P.b.emb); emblemTex.d1=emblemTexture(true,P.b.emb);
  for(const k of ['g0','g1','d0','d1']){
    inlayMat[k].map=emblemTex[k].map;
    inlayMat[k].bumpMap=emblemTex[k].bump;
    inlayMat[k].bumpScale=0.0015;
    inlayMat[k].metalness=0.0;
    inlayMat[k].roughness=0.82;
    inlayMat[k].clearcoat=0.0;
    inlayMat[k].needsUpdate=true;
  }
  // HUD discs
  const css=(pal)=>`radial-gradient(circle at 34% 30%,${pal[0]},${pal[1]} 50%,${pal[2]})`;
  if($('youDisc')) $('youDisc').style.background=css(P.a.ui);
  if($('oppDisc')) $('oppDisc').style.background=css(P.b.ui);
  document.documentElement.style.setProperty('--pa',P.a.ui[1]);
  document.documentElement.style.setProperty('--pb',P.b.ui[1]);
}
applyPieceSet();

function makePiece(side){                       // side: 1 gold, -1 dark
  const g=new THREE.Group();
  const mat = side>0?matGold:matDark;

  // Contact ambient occlusion shadow
  const pShadow=new THREE.Mesh(pieceShadowGeo,pieceShadowMat);
  pShadow.position.y=0.002;
  g.add(pShadow);

  const body=new THREE.Mesh(bodyGeo,mat); body.castShadow=true; body.receiveShadow=true; g.add(body);

  const inlay=new THREE.Mesh(inlayGeo, side>0?inlayMat.g0:inlayMat.d0);
  inlay.position.y=0.186; inlay.castShadow=false; inlay.receiveShadow=true; g.add(inlay);
  g.userData={side,king:false,body,inlay};
  return g;
}

/* ----------------------------- highlights ------------------------------ */
const hlGroup=new THREE.Group(); world.add(hlGroup);

function makeSelTileTexture(){
  const S=512, c=cnv(S,S), x=c.getContext('2d');
  
  // 1. Full square luminous color wash base
  x.fillStyle = 'rgba(255, 255, 255, 0.40)';
  x.fillRect(0, 0, S, S);

  // 2. Soft glowing halo bloom in center radiating past the piece silhouette
  const halo = x.createRadialGradient(S/2, S/2, S*0.05, S/2, S/2, S*0.48);
  halo.addColorStop(0, 'rgba(255, 255, 255, 0.58)');
  halo.addColorStop(0.35, 'rgba(255, 255, 255, 0.42)');
  halo.addColorStop(0.70, 'rgba(255, 255, 255, 0.18)');
  halo.addColorStop(1, 'rgba(255, 255, 255, 0.0)');
  x.fillStyle = halo;
  x.fillRect(0, 0, S, S);

  // 3. Crisp outer beveled border rim
  x.lineWidth = 6;
  x.strokeStyle = 'rgba(255, 255, 255, 0.95)';
  x.strokeRect(3, 3, S-6, S-6);

  // 4. Subtle elegant inset framing
  x.lineWidth = 2;
  x.strokeStyle = 'rgba(255, 255, 255, 0.40)';
  x.strokeRect(10, 10, S-20, S-20);

  // 5. Polished corner brackets
  const cr = 28;
  x.lineWidth = 4;
  x.strokeStyle = 'rgba(255, 255, 255, 0.90)';
  // Top-left
  x.beginPath(); x.moveTo(6, 6+cr); x.lineTo(6, 6); x.lineTo(6+cr, 6); x.stroke();
  // Top-right
  x.beginPath(); x.moveTo(S-6-cr, 6); x.lineTo(S-6, 6); x.lineTo(S-6, 6+cr); x.stroke();
  // Bottom-left
  x.beginPath(); x.moveTo(6, S-6-cr); x.lineTo(6, S-6); x.lineTo(6+cr, S-6); x.stroke();
  // Bottom-right
  x.beginPath(); x.moveTo(S-6-cr, S-6); x.lineTo(S-6, S-6); x.lineTo(S-6, S-6-cr); x.stroke();

  const t=new THREE.CanvasTexture(c);
  t.colorSpace=THREE.SRGBColorSpace;
  t.anisotropy=8;
  return t;
}

function makeContactShadowTexture(){
  const S=128, c=cnv(S,S), x=c.getContext('2d');
  const g=x.createRadialGradient(S/2,S/2,0,S/2,S/2,S/2);
  g.addColorStop(0,'rgba(0,0,0,0.68)');
  g.addColorStop(0.5,'rgba(0,0,0,0.28)');
  g.addColorStop(1,'rgba(0,0,0,0)');
  x.fillStyle=g;
  x.fillRect(0,0,S,S);
  const t=new THREE.CanvasTexture(c);
  t.colorSpace=THREE.SRGBColorSpace;
  return t;
}

const selTileTex=makeSelTileTexture();
const selTileMat=new THREE.MeshBasicMaterial({map:selTileTex,color:0x38bdf8,transparent:true,opacity:.85,depthWrite:false});
const selTile=new THREE.Mesh(new THREE.PlaneGeometry(0.992,0.992).rotateX(-Math.PI/2), selTileMat);
selTile.visible=false; selTile.position.y=BOARD_TOP+0.005; world.add(selTile);

const selShadowTex=makeContactShadowTexture();
const selShadowMat=new THREE.MeshBasicMaterial({map:selShadowTex,transparent:true,opacity:.55,depthWrite:false});
const selShadow=new THREE.Mesh(new THREE.PlaneGeometry(0.86,0.86).rotateX(-Math.PI/2), selShadowMat);
selShadow.visible=false; selShadow.position.y=BOARD_TOP+0.004; world.add(selShadow);

function makeLastMoveTexture(isDest){
  const S=512, c=cnv(S,S), x=c.getContext('2d');
  
  // 1. Soft glowing gradient radial halo
  const halo = x.createRadialGradient(S/2, S/2, S*0.05, S/2, S/2, S*0.48);
  halo.addColorStop(0, isDest ? 'rgba(255, 255, 255, 0.50)' : 'rgba(255, 255, 255, 0.35)');
  halo.addColorStop(0.50, isDest ? 'rgba(255, 255, 255, 0.28)' : 'rgba(255, 255, 255, 0.18)');
  halo.addColorStop(0.85, 'rgba(255, 255, 255, 0.08)');
  halo.addColorStop(1, 'rgba(255, 255, 255, 0.0)');
  x.fillStyle = halo;
  x.fillRect(0, 0, S, S);

  // 2. Base perimeter soft tint
  x.fillStyle = isDest ? 'rgba(255, 255, 255, 0.16)' : 'rgba(255, 255, 255, 0.10)';
  x.fillRect(0, 0, S, S);

  // 3. Subtle outer border rim
  x.lineWidth = 4;
  x.strokeStyle = isDest ? 'rgba(255, 255, 255, 0.70)' : 'rgba(255, 255, 255, 0.45)';
  x.strokeRect(3, 3, S-6, S-6);

  // 4. Delicate corner brackets
  const cr = 20;
  x.lineWidth = 3;
  x.strokeStyle = isDest ? 'rgba(255, 255, 255, 0.88)' : 'rgba(255, 255, 255, 0.60)';
  // Top-left
  x.beginPath(); x.moveTo(6, 6+cr); x.lineTo(6, 6); x.lineTo(6+cr, 6); x.stroke();
  // Top-right
  x.beginPath(); x.moveTo(S-6-cr, 6); x.lineTo(S-6, 6); x.lineTo(S-6, 6+cr); x.stroke();
  // Bottom-left
  x.beginPath(); x.moveTo(6, S-6-cr); x.lineTo(6, S-6); x.lineTo(6+cr, S-6); x.stroke();
  // Bottom-right
  x.beginPath(); x.moveTo(S-6-cr, S-6); x.lineTo(S-6, S-6); x.lineTo(S-6, S-6-cr); x.stroke();

  const t=new THREE.CanvasTexture(c);
  t.colorSpace=THREE.SRGBColorSpace;
  t.anisotropy=8;
  return t;
}

const lastFromTex=makeLastMoveTexture(false);
const lastToTex=makeLastMoveTexture(true);

const lastFromMat=new THREE.MeshBasicMaterial({map:lastFromTex,color:0xf59e0b,transparent:true,opacity:.75,depthWrite:false});
const lastToMat=new THREE.MeshBasicMaterial({map:lastToTex,color:0xfbbf24,transparent:true,opacity:.85,depthWrite:false});

const lastFrom=new THREE.Mesh(new THREE.PlaneGeometry(0.992,0.992).rotateX(-Math.PI/2), lastFromMat);
const lastTo=new THREE.Mesh(new THREE.PlaneGeometry(0.992,0.992).rotateX(-Math.PI/2), lastToMat);
lastFrom.visible=lastTo.visible=false;
lastFrom.position.y=lastTo.position.y=BOARD_TOP+0.004; world.add(lastFrom,lastTo);

function makeDotTexture(){
  const S=128, c=cnv(S,S), x=c.getContext('2d');
  const cx=S/2, cy=S/2, r=S*0.44;
  
  // Clean, uniform emerald green disc with smooth antialiased edge
  const g=x.createRadialGradient(cx, cy, r - 2.5, cx, cy, r + 1);
  g.addColorStop(0, '#22c55e');
  g.addColorStop(0.88, '#22c55e');
  g.addColorStop(1.0, 'rgba(34, 197, 94, 0)');
  
  x.fillStyle=g;
  x.beginPath();
  x.arc(cx, cy, r + 1, 0, Math.PI * 2);
  x.fill();

  const t=new THREE.CanvasTexture(c);
  t.colorSpace=THREE.SRGBColorSpace;
  t.anisotropy=8;
  return t;
}

const dotTex=makeDotTexture();
const dotGeo=new THREE.PlaneGeometry(0.38,0.38).rotateX(-Math.PI/2);
const dotMat=new THREE.MeshBasicMaterial({map:dotTex,transparent:true,opacity:0.88,depthWrite:false});

function makeCapTileTexture(){
  const S=512, c=cnv(S,S), x=c.getContext('2d');
  
  // 1. Full square luminous ruby color wash base
  x.fillStyle = 'rgba(255, 255, 255, 0.36)';
  x.fillRect(0, 0, S, S);

  // 2. Soft glowing halo bloom radiating from center
  const halo = x.createRadialGradient(S/2, S/2, S*0.05, S/2, S/2, S*0.48);
  halo.addColorStop(0, 'rgba(255, 255, 255, 0.65)');
  halo.addColorStop(0.35, 'rgba(255, 255, 255, 0.44)');
  halo.addColorStop(0.70, 'rgba(255, 255, 255, 0.18)');
  halo.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
  x.fillStyle = halo;
  x.fillRect(0, 0, S, S);

  // 3. Crisp outer beveled border rim
  x.lineWidth = 6;
  x.strokeStyle = 'rgba(255, 255, 255, 0.95)';
  x.strokeRect(3, 3, S-6, S-6);

  // 4. Subtle elegant inset framing
  x.lineWidth = 2;
  x.strokeStyle = 'rgba(255, 255, 255, 0.45)';
  x.strokeRect(10, 10, S-20, S-20);

  // 5. Polished corner brackets
  const cr = 28;
  x.lineWidth = 4;
  x.strokeStyle = 'rgba(255, 255, 255, 0.95)';
  // Top-left
  x.beginPath(); x.moveTo(6, 6+cr); x.lineTo(6, 6); x.lineTo(6+cr, 6); x.stroke();
  // Top-right
  x.beginPath(); x.moveTo(S-6-cr, 6); x.lineTo(S-6, 6); x.lineTo(S-6, 6+cr); x.stroke();
  // Bottom-left
  x.beginPath(); x.moveTo(6, S-6-cr); x.lineTo(6, S-6); x.lineTo(6+cr, S-6); x.stroke();
  // Bottom-right
  x.beginPath(); x.moveTo(S-6-cr, S-6); x.lineTo(S-6, S-6); x.lineTo(S-6, S-6-cr); x.stroke();

  // 6. Central delicate landing diamond pip
  const cx = S/2, cy = S/2, dSize = 14;
  x.fillStyle = 'rgba(255, 255, 255, 0.95)';
  x.beginPath();
  x.moveTo(cx, cy - dSize);
  x.lineTo(cx + dSize, cy);
  x.lineTo(cx, cy + dSize);
  x.lineTo(cx - dSize, cy);
  x.closePath();
  x.fill();

  const t=new THREE.CanvasTexture(c);
  t.colorSpace=THREE.SRGBColorSpace;
  t.anisotropy=8;
  return t;
}

const capTileTex=makeCapTileTexture();
const capTileMat=new THREE.MeshBasicMaterial({map:capTileTex,color:0xff2a55,transparent:true,opacity:.85,depthWrite:false});
const capTileGeo=new THREE.PlaneGeometry(0.992,0.992).rotateX(-Math.PI/2);

const markers=[];
function clearMarkers(){ markers.forEach(m=>{hlGroup.remove(m);}); markers.length=0; }
function addMarker(idx,isCap){
  const p=sqPos(idx);
  if(isCap){
    const m=new THREE.Mesh(capTileGeo, capTileMat.clone());
    m.position.set(p.x, BOARD_TOP + 0.006, p.z);
    m.userData={base:BOARD_TOP + 0.006, t:Math.random()*6, isCap:true};
    hlGroup.add(m);
    markers.push(m);
  } else {
    const m=new THREE.Mesh(dotGeo,dotMat.clone());
    m.position.set(p.x, BOARD_TOP + (G.view==='2d'?0.014:0.016), p.z);
    m.userData={base:BOARD_TOP + 0.016, t:Math.random()*6, isCap:false};
    hlGroup.add(m);
    markers.push(m);
  }
}

/* ----------------------------- particles ------------------------------- */
const sparkTex=sparkTexture(); const SPARK_IMG=sparkTex.image;
class Burst{
  constructor(n,color,size){
    const pos=new Float32Array(n*3);
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.BufferAttribute(pos,3));
    this.mat=new THREE.PointsMaterial({size:size,map:sparkTex,color:color,transparent:true,
      blending:THREE.AdditiveBlending,depthWrite:false,opacity:0});
    this.pts=new THREE.Points(geo,this.mat); this.pts.frustumCulled=false; world.add(this.pts);
    this.n=n; this.v=[]; this.life=0; this.dur=1;
  }
  fire(x,y,z,spread,up,dur,dx=0,dz=0){
    const p=this.pts.geometry.attributes.position.array; this.v.length=0;
    for(let i=0;i<this.n;i++){
      p[i*3]=x; p[i*3+1]=y; p[i*3+2]=z;
      const a=Math.random()*Math.PI*2, s=rnd(0.3,1)*spread;
      this.v.push(Math.cos(a)*s+dx*1.2, rnd(.4,1.3)*up, Math.sin(a)*s+dz*1.2);
    }
    this.pts.geometry.attributes.position.needsUpdate=true;
    this.life=0; this.dur=dur||0.85; this.mat.opacity=1;
  }
  update(dt){
    if(this.mat.opacity<=0) return;
    this.life+=dt; const t=this.life/this.dur;
    if(t>=1){ this.mat.opacity=0; return; }
    const p=this.pts.geometry.attributes.position.array;
    for(let i=0;i<this.n;i++){
      p[i*3]+=this.v[i*3]*dt; p[i*3+1]+=this.v[i*3+1]*dt; p[i*3+2]+=this.v[i*3+2]*dt;
      this.v[i*3+1]-=5.2*dt;
    }
    this.pts.geometry.attributes.position.needsUpdate=true;
    this.mat.opacity=1-t*t;
  }
}
const bursts=[];
const impactPool=[];
function burstAt(x,y,z,spread,up,dur,color,dx=0,dz=0){}
function impactAt(x,z,side,dx,dz){}
function updateImpacts(dt){}

/* =============================== RULES ================================= */
const EMPTY=0;
function idx(r,c){return r*8+c;}
function rowOf(i){return i>>3;} function colOf(i){return i&7;}
function sqPos(i){ return {x:(colOf(i)-3.5), z:(rowOf(i)-3.5)}; }

function newBoard(){
  const b=new Int8Array(64);
  for(let r=0;r<8;r++)for(let c=0;c<8;c++){
    if((r+c)%2!==1) continue;
    if(r<3) b[idx(r,c)]=-1;          // dark (top, moves down / +r)
    else if(r>4) b[idx(r,c)]=1;      // gold (bottom, moves up / -r)
  }
  return b;
}
const DIRS=[[-1,-1],[-1,1],[1,-1],[1,1]];
function dirsFor(p){
  if(Math.abs(p)===2) return DIRS;
  return p>0?[DIRS[0],DIRS[1]]:[DIRS[2],DIRS[3]];
}
function promoRow(side){ return side>0?0:7; }

function genMoves(b,side){
  const caps=[],quiet=[];
  for(let i=0;i<64;i++){
    const p=b[i]; if(p===0||Math.sign(p)!==side) continue;
    jumpSearch(b,i,i,p,side,[],[],caps);
  }
  if(caps.length) return caps;
  for(let i=0;i<64;i++){
    const p=b[i]; if(p===0||Math.sign(p)!==side) continue;
    const r=rowOf(i),c=colOf(i);
    for(const[dr,dc]of dirsFor(p)){
      const nr=r+dr,nc=c+dc;
      if(nr<0||nr>7||nc<0||nc>7) continue;
      const j=idx(nr,nc);
      if(b[j]===0){
        const crown = Math.abs(p)===1 && nr===promoRow(side);
        quiet.push({from:i,to:j,caps:[],path:[j],crown});
      }
    }
  }
  return quiet;
}
function jumpSearch(b,start,cur,p,side,captured,path,out){
  const r=rowOf(cur),c=colOf(cur);
  let found=false;
  for(const[dr,dc]of dirsFor(p)){
    const mr=r+dr,mc=c+dc,lr=r+2*dr,lc=c+2*dc;
    if(lr<0||lr>7||lc<0||lc>7) continue;
    const mi=idx(mr,mc),li=idx(lr,lc);
    const mv=b[mi];
    if(mv===0||Math.sign(mv)===side) continue;
    if(captured.indexOf(mi)>=0) continue;
    if(b[li]!==0 && li!==start) continue;
    found=true;
    const crowning = Math.abs(p)===1 && lr===promoRow(side);
    const np=crowning?p*2:p;
    // temporarily apply
    const savedM=b[mi], savedL=b[li], savedC=b[cur];
    b[cur]=0; b[mi]=0; b[li]=np;
    const ncap=captured.concat([mi]), npath=path.concat([li]);
    let extended=false;
    if(!crowning) extended=jumpSearch(b,start,li,np,side,ncap,npath,out);
    if(!extended) out.push({from:start,to:li,caps:ncap,path:npath,crown:crowning});
    b[cur]=savedC; b[mi]=savedM; b[li]=savedL;
  }
  return found;
}
function applyMove(b,m){
  const p=b[m.from];
  b[m.from]=0;
  for(const ci of m.caps) b[ci]=0;
  b[m.to]= m.crown? p*2 : p;
}

/* ================================ AI =================================== */
const AI={
  depthFor(d){ return d===0?2:d===1?4:6; },
  budget(d){ return d===0?35:d===1?70:130; },
  nodes:0, deadline:0, stop:false,

  evaluate(b){
    let s=0, goldMob=0, darkMob=0;
    for(let i=0;i<64;i++){
      const p=b[i]; if(!p) continue;
      const r=rowOf(i), c=colOf(i);
      const king=Math.abs(p)===2, side=Math.sign(p);
      let v=king?205:110;
      if(!king) v += side>0 ? (7-r)*5 : r*5;             // advancement
      // centre control
      const cd=Math.abs(3.5-c)+Math.abs(3.5-r);
      v += (7-cd)*1.6;
      // edge safety
      if(c===0||c===7) v+=6;
      // keep back row early
      if(!king && ((side>0&&r===7)||(side<0&&r===0))) v+=10;
      s += side*v;
    }
    // mobility (cheap: count simple diagonal freedoms)
    for(let i=0;i<64;i++){
      const p=b[i]; if(!p) continue;
      const r=rowOf(i),c=colOf(i),side=Math.sign(p);
      for(const[dr,dc]of dirsFor(p)){
        const nr=r+dr,nc=c+dc;
        if(nr<0||nr>7||nc<0||nc>7) continue;
        if(b[idx(nr,nc)]===0){ side>0?goldMob++:darkMob++; }
      }
    }
    s += (goldMob-darkMob)*1.4;
    return s;                                             // + = good for gold
  },

  search(b,side,depth,alpha,beta,ply){
    if((++this.nodes & 127)===0 && performance.now()>this.deadline) this.stop=true;
    const moves=genMoves(b,side);
    if(!moves.length) return -100000+ply;                 // side to move loses
    const forced = moves.length===1;
    if(depth<=0 && !(moves[0].caps.length && ply<16) && !forced) return side*this.evaluate(b);
    if(this.stop) return side*this.evaluate(b);
    if(ply>20) return side*this.evaluate(b);
    // move ordering: most captures first
    if(moves.length>1) moves.sort((x,y)=>y.caps.length-x.caps.length);
    let best=-1e9;
    const nb=_boardStack[ply]||new Int8Array(64);
    for(const m of moves){
      nb.set(b); applyMove(nb,m);
      const sc=-this.search(nb,-side,depth-1,-beta,-alpha,ply+1);
      if(sc>best) best=sc;
      if(best>alpha) alpha=best;
      if(alpha>=beta) break;
      if(this.stop) break;
    }
    return best;
  },

  pick(b,side,level){
    const moves=genMoves(b,side);
    if(!moves.length) return null;
    if(moves.length===1) return moves[0];
    if(level===0 && Math.random()<0.35) return moves[Math.floor(Math.random()*moves.length)];
    this.nodes=0; this.stop=false;
    this.deadline=performance.now()+this.budget(level);
    const maxD=this.depthFor(level);
    let best=moves[0], bestScore=-1e9;
    const nb=_boardStack[0];
    for(let d=2; d<=maxD; d+=1){
      let localBest=null, localScore=-1e9;
      const ordered = moves.slice().sort((x,y)=>y.caps.length-x.caps.length);
      let alpha=-1e9;
      for(const m of ordered){
        nb.set(b); applyMove(nb,m);
        let sc=-this.search(nb,-side,d-1,-1e9,-alpha,1);
        sc += (Math.random()-0.5)*(level===2?1.5:level===1?5:14);
        if(sc>localScore){ localScore=sc; localBest=m; }
        if(sc>alpha) alpha=sc;
        if(this.stop) break;
      }
      if(localBest){ best=localBest; bestScore=localScore; }
      if(this.stop || performance.now()>this.deadline) break;
    }
    return best;
  }
};
const _boardStack=Array.from({length:36},()=>new Int8Array(64));


const G={view:'3d'};
function resize(){const w=window.innerWidth,h=window.innerHeight;renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2));renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();}
window.addEventListener('resize',resize);resize();camera.position.set(0,11,11);camera.lookAt(0,0,0);
function frame(){requestAnimationFrame(frame);renderer.render(scene,camera);}
requestAnimationFrame(frame);