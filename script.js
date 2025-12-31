(()=>{
  const headline = document.getElementById('headline');
  const daysEl = document.getElementById('days');
  const hoursEl = document.getElementById('hours');
  const minutesEl = document.getElementById('minutes');
  const secondsEl = document.getElementById('seconds');
  const startBtn = document.getElementById('startFireworks');
  const canvas = document.getElementById('fireworks');
  const ctx = canvas.getContext('2d');
  // (particles canvas removed) starry background is handled via CSS
  // audio: richer layered firework sound with small reverb
  let audioCtx = null;
  let masterGain = null;
  let convolver = null;
  let sampleBuffer = null;
  const samplePath = 'fireworks-13-419033.mp3'; // use uploaded file in project root
  function ensureAudio(){
    if(!audioCtx){
      try{ audioCtx = new (window.AudioContext || window.webkitAudioContext)(); }catch(e){ audioCtx = null }
      if(audioCtx){
        masterGain = audioCtx.createGain(); masterGain.gain.value = 0.9; masterGain.connect(audioCtx.destination);
        // create a small impulse for light reverb
        const len = audioCtx.sampleRate * 1.2; // 1.2s impulse
        const impulse = audioCtx.createBuffer(2, len, audioCtx.sampleRate);
        for(let c=0;c<2;c++){
          const ch = impulse.getChannelData(c);
          for(let i=0;i<len;i++) ch[i] = (Math.random()*2-1) * Math.pow(1 - i/len, 3) * 0.35;
        }
        convolver = audioCtx.createConvolver(); convolver.buffer = impulse; convolver.normalize = true;
        convolver.connect(masterGain);
      }
    }
  }

  // If an external sample is available, play that; otherwise fall back to synth
  async function loadSample(path){
    try{
      ensureAudio();
      if(!audioCtx) return;
      const res = await fetch(path, {cache: 'no-cache'});
      if(!res.ok) return;
      const ab = await res.arrayBuffer();
      sampleBuffer = await audioCtx.decodeAudioData(ab);
      // keep sampleBuffer for playback
    }catch(e){ /* fail silently, sampleBuffer remains null */ }
  }

  function playSample(x){
    if(!audioCtx || !sampleBuffer) return false;
    try{
      const now = audioCtx.currentTime;
      const src = audioCtx.createBufferSource();
      src.buffer = sampleBuffer;
      // small random playback rate for variety
      src.playbackRate.value = 0.95 + Math.random()*0.12;
      const pan = audioCtx.createStereoPanner(); pan.pan.value = (x / Math.max(1, innerWidth)) * 2 - 1;
      const g = audioCtx.createGain(); g.gain.value = 0.9;
      src.connect(g).connect(pan).connect(convolver || masterGain);
      if(convolver) pan.connect(masterGain);
      src.start(now);
      return true;
    }catch(e){return false}
  }

  function playFireworkSound(x){
    // try sample first
    if(sampleBuffer){ const ok = playSample(x); if(ok) return; }
    // fallback to synthesized layered sound
    try{
      ensureAudio();
      if(!audioCtx) return;
      const now = audioCtx.currentTime;
      const panVal = (x / Math.max(1, innerWidth)) * 2 - 1;
      const panner = audioCtx.createStereoPanner(); panner.pan.value = panVal;

      // per-launch gain -> panner -> convolver + direct mix
      const launchGain = audioCtx.createGain(); launchGain.gain.value = 1.0;
      launchGain.connect(panner);
      panner.connect(convolver);
      panner.connect(masterGain);

      // deep sub 'boom' with slight downward sweep
      const boom = audioCtx.createOscillator(); const boomGain = audioCtx.createGain();
      boom.type = 'sine';
      const baseFreq = 80 + Math.random()*80;
      boom.frequency.setValueAtTime(baseFreq * 1.4, now);
      boom.frequency.exponentialRampToValueAtTime(baseFreq * 0.9, now + 0.7);
      boomGain.gain.setValueAtTime(0.0001, now);
      boomGain.gain.linearRampToValueAtTime(0.7, now + 0.01);
      boomGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.0);
      boom.connect(boomGain).connect(launchGain);
      boom.start(now); boom.stop(now + 1.05);

      // mid body: detuned sawtooth for warmth
      const body = audioCtx.createOscillator(); const bodyGain = audioCtx.createGain();
      body.type = 'sawtooth'; body.frequency.setValueAtTime(baseFreq*3.5, now);
      body.detune.setValueAtTime((Math.random()-0.5)*40, now);
      bodyGain.gain.setValueAtTime(0.0001, now);
      bodyGain.gain.linearRampToValueAtTime(0.28, now + 0.01);
      bodyGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.8);
      body.connect(bodyGain).connect(launchGain);
      body.start(now); body.stop(now + 0.9);

      // bright sparkle: short noise filtered
      const bufferSize = Math.floor(audioCtx.sampleRate * 0.12);
      const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
      const data = buffer.getChannelData(0);
      for(let i=0;i<bufferSize;i++){ data[i] = (Math.random()*2 - 1) * Math.pow(1 - i/bufferSize, 1.5); }
      const noise = audioCtx.createBufferSource(); noise.buffer = buffer;
      const nf = audioCtx.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 1800 + Math.random()*1600; nf.Q.value = 1.2;
      const ng = audioCtx.createGain(); ng.gain.setValueAtTime(0.0001, now); ng.gain.linearRampToValueAtTime(0.18, now + 0.006); ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);
      noise.connect(nf).connect(ng).connect(launchGain);
      noise.start(now); noise.stop(now + 0.26);

    }catch(e){/* ignore audio errors */}
  }

  function resize(){
    canvas.width = innerWidth;
    canvas.height = innerHeight;
  }
  addEventListener('resize',resize);
  resize();

  const target = new Date(new Date().getFullYear()+1,0,1,0,0,0);

  function pad(n){return String(n).padStart(2,'0')}

  // store previous values to animate only on change
  const prev = {days:'', hours:'', minutes:'', seconds:''};
  let celebrated = false;

  function animateDigit(el){
    if(!el) return;
    el.classList.add('pop');
    setTimeout(()=>el.classList.remove('pop'), 280);
  }

  function updateCountdown(){
    const now = new Date();
    const diff = Math.max(0, target - now);
    const s = Math.floor(diff/1000);
    const days = Math.floor(s/86400);
    const hours = Math.floor((s%86400)/3600);
    const minutes = Math.floor((s%3600)/60);
    const seconds = s%60;
    const dStr = pad(days), hStr = pad(hours), mStr = pad(minutes), sStr = pad(seconds);
    if(prev.days !== dStr){ daysEl.textContent = dStr; animateDigit(daysEl); prev.days = dStr }
    if(prev.hours !== hStr){ hoursEl.textContent = hStr; animateDigit(hoursEl); prev.hours = hStr }
    if(prev.minutes !== mStr){ minutesEl.textContent = mStr; animateDigit(minutesEl); prev.minutes = mStr }
    if(prev.seconds !== sStr){ secondsEl.textContent = sStr; animateDigit(secondsEl); prev.seconds = sStr }
    // trigger celebration as soon as time is up (use <= 0 to be robust) and only once
    if(diff <= 0 && !celebrated){
      celebrated = true;
      celebrate();
      clearInterval(timer);
    }
  }
  const timer = setInterval(updateCountdown,1000);
  updateCountdown();

  // entry transitions: stagger play class on elements with .enter
  function playEntry(){
    const list = document.querySelectorAll('.enter');
    list.forEach((el,i)=>{
      el.style.animationDelay = `${i*110}ms`;
      requestAnimationFrame(()=> el.classList.add('play'));
    });
  }
  // run on next tick
  requestAnimationFrame(playEntry);

  // Simple fireworks particle system
  const particles = [];
  function rand(min,max){return Math.random()*(max-min)+min}
  function launch(x,y){
    const hue = Math.floor(rand(0,360));
    for(let i=0;i<120;i++){
      particles.push({x,y,vx:Math.cos(i)*rand(1,6),vy:Math.sin(i)*rand(1,6),life:rand(60,140),age:0,alpha:1,hue})
    }
    // play sound for this launch (stereo pan based on x)
    playFireworkSound(x);
  }
  function step(){
    ctx.globalCompositeOperation='destination-out';
    ctx.fillStyle='rgba(0,0,0,0.3)';
    ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.globalCompositeOperation='lighter';
    for(let i=particles.length-1;i>=0;i--){
      const p = particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.05; // gravity
      p.age++;
      p.alpha = Math.max(0,1 - p.age/p.life);
      if(p.alpha<=0){particles.splice(i,1);continue}
      ctx.fillStyle = `hsla(${p.hue},100%,60%,${p.alpha})`;
      ctx.beginPath();
      ctx.arc(p.x,p.y,Math.max(1,2*p.alpha),0,Math.PI*2);
      ctx.fill();
    }
    requestAnimationFrame(step);
  }
  requestAnimationFrame(step);

  // try loading external sample (non-blocking)
  loadSample(samplePath);

  function celebrate(){
    headline.textContent = `Happy ${target.getFullYear()}!`;
    // burst a few fireworks
    const cx = canvas.width/2;
    const cy = canvas.height/2;
    for(let i=0;i<6;i++){
      setTimeout(()=>{
        const lx = rand(100,cx*2-100), ly = rand(100,cy*2-100);
        launch(lx, ly);
      }, i*300);
    }
  }

  startBtn.addEventListener('click',()=>{
    // resume audio on user gesture then celebrate
    try{ ensureAudio(); if(audioCtx && audioCtx.state === 'suspended') audioCtx.resume(); }catch(e){}
    celebrate();
  });
})();
