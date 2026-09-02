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

function envTexture(){const c=document.createElement('canvas');c.width=4;c.height=4;return new THREE.CanvasTexture(c);}
const camera_init=()=>{camera.position.set(0,11,11);camera.lookAt(0,0,0);};
function resize(){const w=window.innerWidth,h=window.innerHeight;renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2));renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();}
window.addEventListener('resize',resize);resize();camera_init();
function frame(){requestAnimationFrame(frame);renderer.render(scene,camera);}
requestAnimationFrame(frame);