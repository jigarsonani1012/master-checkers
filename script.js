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

function resize(){const w=window.innerWidth,h=window.innerHeight;renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2));renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();}
window.addEventListener('resize',resize);resize();camera.position.set(0,11,11);camera.lookAt(0,0,0);
function frame(){requestAnimationFrame(frame);renderer.render(scene,camera);}
requestAnimationFrame(frame);