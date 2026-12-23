(() => {
  'use strict';
  const find = selector => document.querySelector(selector);
  const card = find('#card');
  const cover = find('.cover');
  const greeting = find('#greeting');
  const open = find('#open');
  const replay = find('#replay');
  const music = find('#music');
  const sky = find('#sky');
  const jewel = find('#jewel');
  const ctx = sky.getContext('2d');
  const foil = jewel.getContext('2d');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const tau = Math.PI * 2;
  const clamp = n => Math.max(0, Math.min(1, n));
  const ease = n => { n = clamp(n); return n*n*(3-2*n); };
  const pointer = { x: 0, y: 0, toX: 0, toY: 0 };
  const orientationAPI = window.DeviceOrientationEvent;
  const canTilt = window.isSecureContext && !!orientationAPI &&
    (navigator.maxTouchPoints > 0 || matchMedia('(any-pointer: coarse)').matches);
  const tilt = { x: 0, y: 0, origin: null };
  let permission = 'unavailable';
  if (canTilt) permission = typeof orientationAPI.requestPermission === 'function' ? 'prompt' : 'granted';
  let pointing = false;
  let width, height, frame, last = 0, openedAt = null;
  let sound = true, soundRequest = 0;

  function resetTilt() {
    tilt.origin = null;
    tilt.x = tilt.y = 0;
  }

  // Ignore hand tremor. A tilt of about 17 degrees reaches full travel.
  const travel = value => Math.sign(value)*clamp((Math.abs(value)-.009)/.28);

  function followTilt({alpha, beta, gamma}) {
    if (!Number.isFinite(beta) || !Number.isFinite(gamma)) return;
    const angle = screen.orientation?.angle ?? window.orientation ?? 0;
    const rad = Math.PI / 180;
    const a = Number.isFinite(alpha) ? alpha * rad : 0;
    const b = beta * rad, g = gamma * rad;
    const ca = Math.cos(a), sa = Math.sin(a);
    const cb = Math.cos(b), sb = Math.sin(b);
    const cg = Math.cos(g), sg = Math.sin(g);

    // Device orientation uses Z-X-Y rotations. Project the screen normal onto
    // the original screen axes so an upright phone and angle wrap work too.
    const nx = ca*sg + sa*sb*cg, ny = sa*sg - ca*sb*cg, nz = cb*cg;
    if (!tilt.origin || tilt.origin.angle !== angle) {
      tilt.origin = {
        angle, cos: Math.cos(angle*rad), sin: Math.sin(angle*rad),
        right: [ca*cg - sa*sb*sg, sa*cg + ca*sb*sg, -cb*sg],
        down: [sa*cb, -ca*cb, -sb]
      };
    }
    const {right, down, cos, sin} = tilt.origin;
    const x = nx*right[0] + ny*right[1] + nz*right[2];
    const y = nx*down[0] + ny*down[1] + nz*down[2];
    tilt.x = travel(x*cos + y*sin);
    tilt.y = travel(y*cos - x*sin);
  }

  function syncTilt() {
    resetTilt();
    window.removeEventListener('deviceorientation', followTilt);
    if (permission === 'granted' && !reduced.matches && !document.hidden) {
      window.addEventListener('deviceorientation', followTilt, {passive:true});
    }
  }

  async function requestTilt() {
    try {
      permission = await orientationAPI.requestPermission();
    } catch {
      permission = 'denied';
    }
    syncTilt();
  }

  function setSound(on) {
    sound = on;
    music.setAttribute('aria-pressed', on);
    music.title = on ? 'Mute music' : 'Turn music on';
    music.querySelector('span').textContent = on ? 'Music on' : 'Music off';
    music.classList.toggle('playing', on && openedAt !== null);
    if (!on) {
      soundRequest++;
      window.chimes?.disable();
    } else if (openedAt !== null) {
      // Resume while still inside the tap gesture, including in iOS Safari.
      const serial = ++soundRequest;
      window.chimes?.enable().then(ok => {
        if (serial !== soundRequest) return;
        if (ok) window.chimes.reveal();
        else setSound(false);
      }).catch(() => { if (serial === soundRequest) setSound(false); });
    }
  }

  async function openCard() {
    if (openedAt !== null || permission === 'asking') return;
    if (permission === 'prompt' && !reduced.matches) {
      permission = 'asking';
      // Unlock audio on the same tap, but let the permission sheet close
      // before playing the reveal. A stalled webview must not trap the card.
      if (sound) window.chimes?.enable();
      let timeout;
      const fallback = new Promise(done => { timeout = setTimeout(done, 8000); });
      await Promise.race([requestTilt(), fallback]);
      clearTimeout(timeout);
      if (permission === 'asking') permission = 'unavailable';
    }
    // Re-centre if the phone has been picked up since loading the cover.
    if (Math.abs(tilt.x) === 1 || Math.abs(tilt.y) === 1) resetTilt();
    openedAt = performance.now();
    cover.inert = true;
    cover.setAttribute('aria-hidden', 'true');
    greeting.hidden = false;
    replay.hidden = false;
    card.classList.add('opened');
    greeting.focus({ preventScroll: true });
    setSound(sound);
    animate();
  }

  function closeCard() {
    soundRequest++;
    window.chimes?.reset();
    music.classList.remove('playing');
    openedAt = null;
    card.classList.remove('opened');
    cover.inert = false;
    cover.removeAttribute('aria-hidden');
    greeting.hidden = true;
    replay.hidden = true;
    open.focus({ preventScroll: true });
    animate();
  }

  card.classList.add('ready');
  cover.hidden = false;
  greeting.hidden = true;
  music.hidden = !window.chimes || !(window.AudioContext || window.webkitAudioContext);
  music.addEventListener('click', () => setSound(!sound));
  open.addEventListener('click', openCard);
  find('.star').addEventListener('click', openCard);
  replay.addEventListener('click', closeCard);
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && openedAt !== null) closeCard();
  });

  // The points on the rim and the two central peaks form 32 triangular
  // facets. Rotate them in 3D and light the outward faces individually.
  const rim = Array.from({length:16}, (_, i) => {
    const angle = tau * i / 16;
    const radius = i%2 ? 13 : i%4 ? 45 : i===0 ? 94 : i===8 ? 136 : 75;
    return [Math.sin(angle)*radius, -Math.cos(angle)*radius, 0];
  });
  const face = (a,b,c) => {
    const [x,y,z] = b.map((v,i) => v-a[i]);
    const [u,v,w] = c.map((p,i) => p-a[i]);
    return [y*w-z*v, z*u-x*w, x*v-y*u];
  };

  function star(t, elapsed, x, y) {
    const sweep = ease(elapsed / 1.56);
    const turn = x*.47 + Math.sin(t*.95)*.14 + tau*sweep;
    const tilt = y*.27 + Math.cos(t*.73)*.09;
    const cs = Math.cos(turn), sn = Math.sin(turn);
    const ct = Math.cos(tilt), st = Math.sin(tilt);
    function rotate([a,b,c]) {
      const z = c*cs-a*sn;
      return [a*cs+c*sn, b*ct-z*st, z*ct+b*st];
    }
    foil.setTransform(2,0,0,2,280,237);
    foil.clearRect(-140,-119,280,281);
    foil.save();
    foil.rotate(t*.016 + sweep*.4);
    for (let i=0; i<48; i++) {
      foil.rotate(tau/48);
      const start = i%3===0 ? 50 : 53;
      const end = i%3===0 ? 76 : 62;
      foil.globalAlpha = .4 + .14*Math.sin(t + i*.47);
      foil.strokeStyle = '#ffda8b';
      foil.lineWidth = 1.3;
      foil.beginPath();
      foil.moveTo(start,0);
      foil.lineTo(end,0);
      foil.stroke();
    }
    foil.restore();
    const points = rim.map(rotate);
    for (const side of [1,-1]) {
      const tip = rotate([0,0,side*16]);
      for (let i=0; i<16; i++) {
        const a=points[i], b=points[(i+1)%16];
        const normal=face(tip,a,b);
        if (normal[2]*side <= 0) continue;
        const [nx,ny,nz]=normal.map(v => side*v/Math.hypot(...normal));
        const light=clamp(.46 - .53*nx - .38*ny + .25*nz);
        const shine=Math.pow(Math.max(0, nx*.65 - ny*.18 + nz*.735), 20);
        const end=i%2 ? b : a;
        const metal=foil.createLinearGradient(tip[0],tip[1],end[0],end[1]);
        metal.addColorStop(0, '#fffac8');
        metal.addColorStop(.17, 'hsl(41,94%,'+(38+light*44+shine*27)+'%)');
        metal.addColorStop(.58, 'hsl(38,89%,'+(30+light*54+shine*25)+'%)');
        metal.addColorStop(1, '#ffe0a2');
        foil.fillStyle=metal;
        foil.strokeStyle='#ffde8d';
        foil.lineWidth=.65;
        foil.beginPath();
        foil.moveTo(tip[0],tip[1]);
        foil.lineTo(a[0],a[1]);
        foil.lineTo(b[0],b[1]);
        foil.closePath();
        foil.fill();
        foil.stroke();
      }
    }
    const flash = Math.sin(sweep*Math.PI);
    glow(foil,0,0,27 + 104*flash, .52+flash*.47);
  }

  function glow(context, x, y, r, opacity) {
    const gradient = context.createRadialGradient(x,y,0,x,y,r);
    gradient.addColorStop(0,'#fffbd4');
    gradient.addColorStop(.18,'#ffdc87a0');
    gradient.addColorStop(1,'#ffa93c00');
    context.save();
    context.globalAlpha=opacity;
    context.fillStyle=gradient;
    context.fillRect(x-r,y-r,r*2,r*2);
    context.restore();
  }

  // A fixed pattern keeps the printed constellations in place on rotation.
  let seed=1230;
  function random() {
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/4294967296;
  }
  const sparks = Array.from({length:360}, () => ({
    x:random(), y:random(), depth:random(), phase:random()*tau
  }));
  const guides = [[.097,.36,5],[.18,.55,8],[.25,.23,6],[.39,.14,3],
    [.6,.18,4],[.76,.31,8],[.91,.21,4],[.86,.49,5],[.79,.672,4],[.274,.68,4]];
  function twinkle(x,y,size,alpha) {
    ctx.globalAlpha=clamp(alpha);
    ctx.fillStyle='#ffdc91';
    ctx.beginPath();
    ctx.moveTo(x,y-size*1.32);
    ctx.quadraticCurveTo(x+size*.08,y-size*.1,x+size,y);
    ctx.quadraticCurveTo(x+size*.08,y+size*.1,x,y+size*1.32);
    ctx.quadraticCurveTo(x-size*.08,y+size*.1,x-size,y);
    ctx.quadraticCurveTo(x-size*.08,y-size*.1,x,y-size*1.32);
    ctx.fill();
  }

  function skyLight(t, elapsed, x, y) {
    ctx.clearRect(0,0,width,height);
    const zoom = ease(elapsed/2.15)*.18;
    const count = Math.min(sparks.length, Math.max(78,width*height/4600));
    ctx.fillStyle='#ffe09d';
    for (let i=0;i<count;i++) {
      const s = sparks[i];
      const d = s.depth;
      const posX = width*(.5+(s.x-.5)*(1+d*zoom)) + x*d*29 + Math.sin(t*.2+s.phase)*d*8;
      const posY = height*(.46+(s.y-.46)*(1+d*zoom)) + y*d*16 + Math.cos(t*.16+s.phase)*d*7;
      const fade = Math.abs(posX/width-.5)<.28 && posY/height>.23 && posY/height<.72 ? .28 : 1;
      ctx.globalAlpha = fade*(.29+d*.24+.25*Math.sin(s.phase+t*1.25));
      ctx.beginPath();
      ctx.arc(posX,posY,.35+d*d*1.05,0,tau);
      ctx.fill();
    }
    guides.forEach(([u,v,r],i)=>{
      const phase = .47+.34*Math.sin(t*.94+i*1.62);
      if(width<650 && v>.3 && u>.15 && u<.85) u = u<.5 ? .065 : .932;
      const px = width*(u+(u-.5)*zoom)+x*r*2;
      const py = height*(v+(v-.5)*zoom)+y*r;
      twinkle(px,py,r*(.82+phase*.3),phase);
    });
    ctx.globalAlpha=1;
    if (!reduced.matches && elapsed>0 && elapsed<3.75) {
      // Two arcs of stardust trace the journey from the star to the manger.
      const box = jewel.getBoundingClientRect();
      const page = card.getBoundingClientRect();
      const target = find('.stable').getBoundingClientRect();
      const x0 = box.left+box.width/2-page.left;
      const y0 = box.top+box.height*.423-page.top;
      const x1 = target.left+target.width*.45-page.left;
      const y1 = target.top+target.height*.62-page.top;
      const intensity = Math.sin(ease(elapsed/1.5)*Math.PI);
      glow(ctx,x0,y0,width*.25, intensity*.53);
      for (let i=0; i<sparks.length; i++) {
        const s=sparks[i];
        const p=(elapsed-.18-s.depth*.84)/1.62;
        if (p<=0 || p>=1) continue;
        const a=Math.sin(p*Math.PI);
        const arc=(width*.33 + (s.x-.5)*width*.13) * a;
        const px=x0+(x1-x0)*p + (i%2 ? 1 : -1)*arc;
        const py=y0+(y1-y0)*ease(p)+a*(s.y-.5)*height*.09;
        twinkle(px,py,(i%19===0?5:1.9)*(.55+s.y),a*(1-s.depth*.74));
      }
      glow(ctx,x1,y1,Math.min(width*.3,height*.23), Math.sin(ease((elapsed-1.35)/2.35)*Math.PI)*.78);
    }
  }

  function draw(now) {
    if (document.hidden) return;
    const still = reduced.matches;
    if (!still && now-last < 1000/42) {
      frame=requestAnimationFrame(draw);
      return;
    }
    const delta=Math.min(.2, (now-last)/1000);
    last=now;
    const elapsed=openedAt===null ? 0 : still ? 4 : Math.max(0,(now-openedAt)/1000);
    const t=still ? 0 : now/1000;
    const sensor = tilt.origin && !pointing;
    const tx = sensor ? tilt.x : pointer.toX;
    const ty = sensor ? tilt.y : pointer.toY;
    const blend = 1 - Math.exp(-(sensor ? 11 : 7)*delta);
    pointer.x = still ? 0 : pointer.x + (tx-pointer.x)*blend;
    pointer.y = still ? 0 : pointer.y + (ty-pointer.y)*blend;
    const x=pointer.x, y=pointer.y;
    card.style.setProperty('--x', x.toFixed(3));
    card.style.setProperty('--y', y.toFixed(3));
    star(t,elapsed,x,y);
    skyLight(t,elapsed,x,y);
    if (!still) frame=requestAnimationFrame(draw);
  }

  function animate() {
    cancelAnimationFrame(frame);
    frame=requestAnimationFrame(draw);
  }

  function resize() {
    width=card.clientWidth;
    height=card.clientHeight;
    const ratio=Math.min(window.devicePixelRatio || 1,2);
    sky.width=Math.round(width*ratio);
    sky.height=Math.round(height*ratio);
    ctx.setTransform(ratio,0,0,ratio,0,0);
    animate();
  }

  card.addEventListener('pointermove', e => {
    pointing=true;
    pointer.toX=2*clamp(e.clientX/width)-1;
    pointer.toY=2*clamp((e.clientY+window.scrollY)/height)-1;
  });
  const centre = () => { pointing=false; pointer.toX=pointer.toY=0; };
  card.addEventListener('pointerleave',centre);
  card.addEventListener('pointercancel',centre);
  card.addEventListener('pointerup',e=>{ if(e.pointerType==='touch') centre(); });
  function refreshMotion() {
    centre();
    syncTilt();
    animate();
  }
  screen.orientation?.addEventListener?.('change', resetTilt);
  window.addEventListener('orientationchange', resetTilt);
  document.addEventListener('visibilitychange',refreshMotion);
  reduced.addEventListener('change',refreshMotion);
  window.addEventListener('resize',resize);
  syncTilt();
  resize();
})();
