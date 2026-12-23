'use strict';
const one = s => document.querySelector(s);
const all = s => [...document.querySelectorAll(s)];
const compact = matchMedia('(max-width:760px)');
const motion = matchMedia('(prefers-reduced-motion:no-preference)');
const svgNS = 'http://www.w3.org/2000/svg';

// Only anonymous totals are included. Each of the ten questions has the same distribution.
const votes = [0,0,0,0,2,11];
const respondents = votes.reduce((a,b)=>a+b);
const average = votes.reduce((sum,n,i)=>sum + i*n,0)/respondents;
const questions = [
  ["Content clarity","The contents were clear and easy to understand.","Kandungan program adalah jelas dan mudah difahami."],
  ["Course objectives","The course objectives were successfully achieved.","Objektif kursus telah berjaya dicapai."],
  ["Learning materials","The course materials were enough and helpful.","Bahan kursus mencukupi dan mudah difahami."],
  ["Class environment","The class environment enabled me to learn.","Persekitaran kelas membolehkan saya untuk belajar dengan baik."],
  ["Trainer expertise","The trainer's expertise enriched my learning experience.","Pembelajaran saya dipertingkatkan dengan pengetahuan dan pengalaman yang dikongsi oleh jurulatih."],
  ["Participant engagement","I was well engaged during the session by the trainer.","Saya dapat melibatkan diri dalam aktiviti dalam program yang diaturkan oleh jurulatih."],
  ["New knowledge and practices","The course expanded my knowledge and introduced new practices.","Kursus ini mendedahkan saya kepada pengetahuan dan amalan baharu."],
  ["Applying the learning","I understand how to apply what I learned.","Saya faham cara mengaplikasikan apa yang dipelajari."],
  ["Course length","The course length was perfect.","Tempoh kursus adalah mencukupi."],
  ["Recommending the course","I would recommend this course to my colleagues.","Saya akan mengesyorkan program ini kepada rakan sekerja saya."]
];
const icon = name => '<svg aria-hidden="true"><use href="#'+name+'"/></svg>';
const setPressed = (el, state) => el.setAttribute('aria-pressed',String(state));

function makeDial() {
  const arc = one('#progress'), hand = one('#hand');
  for(let i=0;i<=80;i++){
    const tick = document.createElementNS(svgNS,'line');
    const major = i%8 === 0;
    Object.entries({x1:major?405:408,x2:415,y1:220,y2:220,transform:'rotate('+(134+i*3.4)+' 220 220)',stroke:major?'#729eff':'#aecbff','stroke-width':major?2.7:1.15}).forEach(([k,v])=>tick.setAttribute(k,v));
    one('#marks').append(tick);
  }
  const render = t => {
    const angle=272*average/5*t;
    arc.setAttribute('stroke-dasharray',angle+' 360');
    hand.setAttribute('transform','rotate('+(134+angle)+' 220 220)');
  };
  if(motion.matches){
    const start=performance.now();
    function draw(now){
      const t=Math.min(1,Math.max(0,now-start)/1000);
      render(1-Math.pow(1-t,3.4));
      if(t<1)requestAnimationFrame(draw);
    }
    render(0);requestAnimationFrame(draw);
  } else render(1);
  function change(pct){
    setPressed(one('#five'),!pct);setPressed(one('#percent'),pct);
    one('#readout').classList.toggle('percent',pct);
    one('#readout strong').textContent=pct?(average*20).toFixed(1):average.toFixed(2);
    one('#readout span').textContent=pct?'%':'/ 5';
    one('#score-title').textContent=pct?'Of maximum score':'Overall rating';
    one('#end-value').textContent=pct?'100':'5';
  }
  one('#percent').onclick=()=>change(true);
  one('#five').onclick=()=>change(false);
}

// Curves follow the pointer across the hero. Static on touch screens and for reduced motion.
function backdrop(){
  const canvas=one('#waves'), ctx=canvas.getContext('2d');
  if(!ctx)return;
  let width,height,ratio,goal=0,current=0,frame=0;
  function draw(){
    frame=0;
    current+=(goal-current)*.105;
    ctx.setTransform(ratio,0,0,ratio,0,0);
    ctx.clearRect(0,0,width,height);
    const small=compact.matches;
    const start=small ? -.12 : .14, y=small ? .71 : 1.1;
    const grad=ctx.createLinearGradient(start*width,0,width,0);
    grad.addColorStop(0,small?'#4e8fff4d':'#4e8fff00');
    grad.addColorStop(.42,small?'#3b73fe1a':'#4e8fff44');
    grad.addColorStop(.82,'#276bfd35');grad.addColorStop(1,'#307afe70');
    ctx.strokeStyle=grad;ctx.lineWidth=.95;
    for(let i=0;i<65;i++){
      const f=i/64, bob=Math.sin(f*Math.PI)*current*.07;
      ctx.beginPath();
      ctx.moveTo(width*start,height*(y-.22*f));
      ctx.bezierCurveTo(width*(small ? .19:.48),height*((small ? .4:1.29)-.17*f+bob),width*(small ? .72:.61),height*((small ? .97:.5)+.48*f-bob),width*1.1,height*((small ? .70:.16)-.56*f+current*.07));
      ctx.stroke();
    }
    ctx.lineWidth=.7;
    for(let i=0;i<43;i++){
      const f=i/42;
      ctx.beginPath();ctx.moveTo(width*(small?-.1:.37),height*(small ? .52+.22*f:1.22-.14*f));
      ctx.bezierCurveTo(width*.64,height*(small ? .99:.75+f*.28),width*.92,height*(.03+.65*f+current*.066),width*1.1,height*(.48+.37*f));ctx.stroke();
    }
    if(Math.abs(goal-current)>.002)frame=requestAnimationFrame(draw);
  }
  function resize(){
    width=canvas.clientWidth;height=canvas.clientHeight;
    ratio=Math.min(devicePixelRatio||1,2);
    canvas.width=Math.round(width*ratio);canvas.height=Math.round(height*ratio);
    if(frame)cancelAnimationFrame(frame);draw();
  }
  const move=t=>{if(!motion.matches||compact.matches)return;goal=t;if(!frame)frame=requestAnimationFrame(draw)};
  new ResizeObserver(resize).observe(canvas);resize();
  one('.hero').addEventListener('pointermove',e=>{if(e.pointerType==='mouse')move((e.clientY-canvas.getBoundingClientRect().top)/height*2-1)});
  one('.hero').addEventListener('pointerleave',()=>move(0));
}

function setupQuestions(){
  const list=one('#questions'),detail=one('#detail'),language=one('#lang');
  let selected=0,bm=false;
  const buttons=questions.map(([title],i)=>{
    const button=document.createElement('button');
    button.className='q';button.setAttribute('aria-controls','detail');
    button.innerHTML='<span>'+String(i+1).padStart(2,'0')+'</span>'+title+'<b>'+average.toFixed(2)+'</b>'+icon('right');
    button.addEventListener('click',()=>{
      const close=compact.matches&&i===selected&&!detail.hidden;
      selected=i;show(close);
      if(compact.matches&&!close)button.scrollIntoView({block:'start',behavior:motion.matches?'smooth':'instant'});
    });
    button.addEventListener('keydown',e=>{
      if(!['ArrowDown','ArrowUp','Home','End'].includes(e.key))return;
      e.preventDefault();
      const k=e.key==='Home'?0:e.key==='End'?buttons.length-1:(i+(e.key==='ArrowUp'?-1:1)+buttons.length)%buttons.length;
      buttons[k].focus();if(!compact.matches)buttons[k].click();
    });
    list.append(button);return button;
  });
  for(let score=5;score>=0;score--){
    const row=document.createElement('div'), n=votes[score], pct=(100*n/respondents).toFixed(n?1:0)+'%';
    row.className='vote';
    row.innerHTML='<span>'+score+icon('star')+'</span><i style="--value:'+pct+'"></i><b>'+n+'</b><em>'+pct+'</em>';
    row.setAttribute('aria-label',score+' out of 5, '+n+' votes, '+pct);
    one('#distribution').append(row);
  }
  function statement(){
    one('#q-no').textContent='Question '+String(selected+1).padStart(2,'0')+' / 10';
    one('#statement').textContent=questions[selected][bm?2:1];
    one('#statement').lang=bm?'ms':'en';
    language.textContent=bm?'EN':'BM';
    language.setAttribute('aria-label',bm?'Show question in English':'Show question in Bahasa Melayu');
  }
  function show(hide=false){
    buttons.forEach((btn,i)=>{
      setPressed(btn,i===selected&&!hide);
      if(compact.matches)btn.setAttribute('aria-expanded',String(i===selected&&!hide));
      else btn.removeAttribute('aria-expanded');
    });
    detail.hidden=hide;
    if(compact.matches)buttons[selected].after(detail);
    else list.after(detail);
    statement();
  }
  language.addEventListener('click',()=>{bm=!bm;statement()});
  compact.addEventListener('change',()=>show(compact.matches));
  show(compact.matches);
}

function setupFeedback(){
  const comments=[
    ['Everyday work','I enjoyed learning how AI can be used to make everyday work easier, faster and more efficient.'],
    ['Hands-on practice','New knowledge. Hands-on, immediate result.'],
    ['New skills','Learn to talk to the AI, use voice.'],
    ['Trainers','Helpful trainers.'],
    ['Hands-on practice','Practical and easy to understand the content.'],
    ['Everyday work','I learn more details how to use ChatGPT to help me do my work easily.'],
    ['New skills','Belajar benda baru.','Learning new things.'],
    ['Course experience','We are having fun.'],
    ['Trainers','Overall, it was a good learning experience. Thank you to the trainer and organiser for the informative and well-delivered course.'],
    ['Hands-on practice','Practical session.'],
    ['Everyday work','I learn something new to improve my work.'],
    ['New skills','Can learn new things.'],
    ['Everyday work','Improve my work.'],
    ['Course experience','Overall, it was a useful and informative course.']
  ];
  const box=one('.quotes'),comment=one('#comment'),translation=one('#translation');
  const filters=['All',...new Set(comments.map(c=>c[0]))];
  let shown=comments,index=0;
  const tabs=filters.map((label,i)=>{
    const button=document.createElement('button');
    button.textContent=label;setPressed(button,i===0);
    button.addEventListener('click',()=>{
      tabs.forEach(b=>setPressed(b,b===button));
      shown=i?comments.filter(c=>c[0]===label):comments;
      index=0;display();
    });
    one('#topics').append(button);return button;
  });
  function display(){
    const [topic,words,english]=shown[index];
    one('#topic').textContent=topic;
    comment.lang=english?'ms':'en';comment.textContent=words;
    translation.hidden=!english;
    translation.textContent=english?'English translation · '+english:'';
    one('#position').textContent=(index+1)+' / '+shown.length;
    if(motion.matches)one('.quote-text').animate([{opacity:.3,transform:'translateX(6px)'},{opacity:1,transform:'none'}],{duration:230});
  }
  function step(dir){index=(index+dir+shown.length)%shown.length;display()}
  one('.back').onclick=()=>step(-1);one('.next').onclick=()=>step(1);
  box.addEventListener('keydown',e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();step(e.key==='ArrowLeft'?-1:1)}});
  let origin;
  box.addEventListener('touchstart',e=>{origin=e.touches[0]},{passive:true});
  box.addEventListener('touchend',e=>{
    if(!origin)return;
    const t=e.changedTouches[0],dx=t.clientX-origin.clientX,dy=t.clientY-origin.clientY;
    if(Math.abs(dx)>50&&Math.abs(dx)>Math.abs(dy)*1.4)step(dx<0?1:-1);
    origin=null;
  },{passive:true});
  const list=one('#comments'),toggle=one('#show-all');
  for(const [topic,words,english] of comments){
    const li=document.createElement('li'),label=document.createElement('small');
    label.textContent=topic;li.append(label,words+(english?' ('+english+')':''));list.append(li);
  }
  toggle.onclick=()=>{
    list.hidden=!list.hidden;
    toggle.setAttribute('aria-expanded',String(!list.hidden));
    toggle.innerHTML=(list.hidden?'View all comments':'Hide all comments')+icon('plus');
  };
  display();
}
function setupNavigation(){
  const links=all('nav a'),sections=links.map(a=>one(a.hash));
  let previous=-1;
  function current(){
    const index=sections.reduce((v,s,i)=>s.getBoundingClientRect().top<=window.innerHeight*.33?i:v,0);
    if(previous===index)return;
    previous=index;
    links.forEach((a,i)=>i===index?a.setAttribute('aria-current','location'):a.removeAttribute('aria-current'));
  }
  window.addEventListener('scroll',current,{passive:true});
  window.addEventListener('resize',current);current();
  one('#how').onclick=()=>one('#method').showModal();
  const sharing=one('#sharing'), input=one('#sharing input'),status=one('#copied');
  one('[data-share]').onclick=()=>{status.textContent='';sharing.showModal()};
  all('dialog').forEach(d=>{
    d.querySelector('.close').onclick=()=>d.close();
    d.addEventListener('click',e=>{
      const r=d.getBoundingClientRect();
      if(e.target===d&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom))d.close();
    });
  });
  input.onclick=()=>input.select();
  one('#copy').onclick=async()=>{
    try{await navigator.clipboard.writeText(input.value);status.textContent='Link copied.'}
    catch{input.focus();input.select();status.textContent='The link is selected. Copy it from the field above.'}
  };
  if(navigator.share){
    one('#native').hidden=false;
    one('#native').onclick=async()=>{
      try{await navigator.share({title:document.title,url:input.value})}
      catch(e){if(e.name!=='AbortError')status.textContent='Use Copy link to share this report.'}
    };
  }
}
makeDial();
setupQuestions();
setupFeedback();
setupNavigation();
backdrop();
