/* Icons, the cord and small shared pieces of the interface. */
const $ = i => document.getElementById(i), esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
// What went wrong, without the words that Electron puts in front.
const errorText = e => String(e?.message || e).replace(/^Error invoking remote method '[^']+': (\w*Error: )?/, '');
const sizeText = n => { const say = (x, d = 0) => x.toLocaleString(locale(), { minimumFractionDigits: d, maximumFractionDigits: d }); return n < 1000 ? t('{n} B', { n: say(n) }) : n < 1e6 ? t('{n} KB', { n: say(Math.round(n / 1e3)) }) : t('{n} MB', { n: say(n / 1e6, n < 1e7 ? 1 : 0) }); };
// The companies' own programs, as they call them.
const PROG = { claude: 'Claude Code', chatgpt: 'Codex', gemini: 'Antigravity CLI', opencode: 'OpenCode' };
// Icon set: one 1.7 stroke, and lines pass over and under each other like cord.
const I={sync:'M5 10.500C6 7 9 5 12 5c2.500 0 4.700 1.200 6 3M18.500 4v4.300H14M19 13.500C18 17 15 19 12 19c-2.500 0-4.700-1.200-6-3M5.500 20v-4.300H10',grip:'M9 5v14M15 5v3.500M15 11v8',tune:'M4 8h8.500M17.500 8H20M12.500 8a2.500 2.500 0 1 0 5 0 2.500 2.500 0 1 0-5 0M4 16h2.500M11.500 16H20M6.500 16a2.500 2.500 0 1 0 5 0 2.500 2.500 0 1 0-5 0',
claude:'M4 19C10 19 17 14 17 9A5 5 0 0 0 7 9c0 2.300 1.500 4.600 3.600 6.400M13.800 17.500C15.800 18.500 17.800 19 20 19',
chatgpt:'M13.150 8.390A5.500 5.500 0 1 1 10.610 6.740M10.850 15.610A5.500 5.500 0 1 1 13.390 17.260',
gemini:'M13.500 11.100C18 8.600 16.800 3.500 12 3.500S6 8.800 12 12s4.800 8.500 0 8.500-6-5.100-1.500-7.600',
pen:'M4 20c.4-2.500 1.400-4 3-5.500l9-8.900a2.100 2.100 0 0 1 3 3l-9 9.200C8.600 19.200 7 19.800 4 20zM14 20h6',
into:'M4 7h8M4 12h6M4 17h8M17 6.500v11M14.800 5c1.300 0 2.200.500 2.200 1.500 0-1 .9-1.500 2.200-1.500M14.800 19c1.300 0 2.200-.5 2.200-1.500 0 1 .9 1.500 2.200 1.500',find:'M10.500 4a6.500 6.500 0 1 0 4.600 11.100M17 10.500a6.500 6.500 0 0 0-2.200-4.900M15.100 15.100 20 20',
send:'M12 20V5M6 10.500C8.500 9.500 11 7.500 12 5c1 2.500 3.500 4.500 6 5.500',
clip:'M19 11l-7.500 7.500a4.200 4.200 0 0 1-6-6L13 5a2.800 2.800 0 0 1 4 4l-7.300 7.300a1.400 1.400 0 0 1-2-2L14 8',
plus:'M12 5v14M5 12h14',more:'M5.500 12h.01M12 12h.01M18.500 12h.01',
chev:'M6 9.500c2.500 1 5 3 6 5 1-2 3.500-4 6-5',back:'M10 7c-1 2-2.500 3.700-5 5 2.500 1.300 4 3 5 5M5.500 12H19',
side:'M4 14V7c0-1.500 1-2.500 2.500-2.500h11C19 4.500 20 5.500 20 7v10c0 1.500-1 2.500-2.500 2.500h-11C5 19.500 4 18.500 4 17M9.500 8v8',
who:'M4 7h4c5.500 0 5.500 10 11 10h1M4 17h4c1.700 0 2.800-.9 3.800-2.200M14.200 9.700C15.300 8 16.500 7 18.500 7H20',
moon:'M19 14.500A7.500 7.500 0 1 1 9.500 5a6 6 0 0 0 9.500 9.500z',ok:'M5 12.500c2 1 3.500 2.500 4.500 4.500 2-5 5-8.500 9.500-10.500',
file:'M6 14V6c0-1.500 1-2.500 2.500-2.500H14l4 4V18c0 1.500-1 2.500-2.500 2.500h-7C7 20.500 6 19.500 6 18M14 4v4h4',
copy:'M9 8.500h8.500A1.500 1.500 0 0 1 19 10v8.500a1.500 1.500 0 0 1-1.500 1.500H9a1.500 1.500 0 0 1-1.500-1.500V10A1.500 1.500 0 0 1 9 8.500M4.500 15V5.500A1.500 1.500 0 0 1 6 4h9',
tray:'M4 13l2-7.500h12L20 13v5.500H4V13h4.500c.5 2 1.700 3 3.500 3s3-1 3.500-3H20',bin:'M5 7h14M9 7V4.500h6V7M7 10l.6 9.500h8.800L17 10',
clock:'M12 4a8 8 0 1 0 8 8M12 8v4.500l3 2M15.500 4.800c1.700.8 3 2.100 3.700 3.700',tag:'M4 12V5.500C4 4.600 4.600 4 5.500 4H12l8 8-7.500 8L7 14.500M8.500 8.500h.01',
up:'M12 19V5M6 10.500C8.500 9.500 11 7.500 12 5c1 2.500 3.500 4.500 6 5.500',down:'M12 5v14M6 13.500c2.500 1 5 3 6 5.500 1-2.500 3.500-4.500 6-5.500',
leaf:'M5 20C5 10 10 5 19.500 4.500 19.500 14 15 18.500 8.500 17.500M5 20c2-5 5-8 9-10',column:'M5 20h14M6 4.500h12M8 8v9M12 8v9M16 8v9',
code:'M8 7c-1.500 2.500-3 4-5 5 2 1 3.500 2.500 5 5M16 7c1.500 2.500 3 4 5 5-2 1-3.500 2.500-5 5M13.500 5l-3 14',
flask:'M10 4v6l-5 8c-.6 1.200.2 2 1.500 2h11c1.300 0 2.100-.8 1.500-2l-5-8V4M8.500 4h7M8.500 15H13',
book:'M12 7c-2-1.600-4.500-2-8-2v13c3.500 0 6 .4 8 2 2-1.600 4.500-2 8-2V5c-3.500 0-6 .4-8 2M12 11v5',
compass:'M12 4a8 8 0 1 0 8 8M18.900 8A8 8 0 0 0 15.500 4.800M15.200 8.800l-2 4.400-4.400 2 2-4.400z',
chart:'M4 19c5 0 4.500-7 8.500-7S16 5 20 5M12 19h8M4 5v7',music:'M9 17.500A2.500 2.500 0 1 1 6.500 15c1.400 0 2.500 1 2.500 2.500V6l10-2v11.500a2.500 2.500 0 1 1-2.500-2.500',
case:'M10 13H4V9h16v4h-6M4 16v3h16v-3M9 9V5.500h6V9',bulb:'M9 17c0-2.500-3-3.500-3-7.500a6 6 0 0 1 12 0c0 4-3 5-3 7.500zM10 20h4',
globe:'M12 4a8 8 0 1 0 8 8M18.900 8A8 8 0 0 0 15.500 4.800M4.500 12H16M12 4c-4 5-4 11 0 16 1.700-2.100 2.700-4.500 3-7',plug:'M9 4v4M15 4v4M6.500 8H17.500v3a5.500 5.500 0 0 1-8.500 4.600M12 16.500V20M6.500 11.500c.1 1 .4 1.900 1 2.600',shut:'M7 7l10 10M17 7l-3.500 3.500M10.500 13.500 7 17',stop:'M8 7h8c.6 0 1 .4 1 1v8c0 .6-.4 1-1 1H8c-.6 0-1-.4-1-1V8.500',slash:'M15.500 4.500l-7 15M4.500 9l-1 3 1 3M19.500 9l1 3-1 3',heart:'M12 20C6.500 16 4 13 4 9.500A4 4 0 0 1 12 8a4 4 0 0 1 8 1.500c0 2-.9 3.900-2.500 5.700'};
const SP=['leaf','column','code','flask','book','compass','chart','music','case','bulb','globe','heart'],HUE=[145,255,300,25,110,225];
// One shield, open like the other icons. The mark inside says what happens: a question, a tick, or the shield crossed out.
I.shield='M9.500 4.500 12 3.500l6.500 2.500v5.500c0 4.500-2.800 7.700-6.500 9-3.700-1.300-6.500-4.500-6.500-9V6.800M10 10a2 2 0 1 1 3 1.700c-.7.400-1 .8-1 1.500M12 16h.01';
I.fold='M4 5.500c5-.6 11 .5 16 0M4 18.500c5-.6 11 .5 16 0M12 8v3M9.500 9.500 12 11.500l2.500-2M12 16v-3M9.500 14.500 12 12.500l2.500 2';
I.shieldOk='M9.500 4.500 12 3.500l6.500 2.500v5.500c0 4.500-2.800 7.700-6.500 9-3.700-1.300-6.500-4.500-6.500-9V6.800M9 12c1.300.600 2.100 1.400 2.700 2.600.900-2.400 2-3.900 3.800-5.100';
I.shieldOff='M9 4.700 12 3.500l6.500 2.500v5.500c0 1.300-.2 2.500-.7 3.500M14.800 18.900c-.8.700-1.800 1.200-2.800 1.600-3.700-1.300-6.500-4.500-6.500-9V9M4.500 4.500l15 15';
const ic=(n,c='')=>`<svg class="i ${c}" viewBox="0 0 24 24" aria-hidden="true"${n==='more'?' style="stroke-width:2.8"':''}><path d="${I[n]}"/></svg>`;
const LOGO='<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path class="s1" d="M5 3C5 9 19 9 19 15c0 3-2 5-4 6"/><path class="s2" d="M19 3c0 2.500-1.900 4.100-4.300 5.400M9.600 11C7 12.200 5 13.300 5 15c0 3 2 5 4 6"/><path class="s3" d="M12 3v2.300M12 13.300V21"/></svg>';
const AI={claude:'Claude',chatgpt:'ChatGPT',gemini:'Gemini'},BUILT=Object.keys(AI);
// The symbols an AI can have. The first three belong to the AIs that come with Plait, and an added AI gets the next free one until the user chooses.
// Added AIs also get a colour for each theme and their name. Removed ones keep them, because old work shows them.
const MARKS={claude:I.claude,chatgpt:I.chatgpt,gemini:I.gemini,loop:'M4 12c0-5 8-5 8 0s8 5 8 0-8-5-8 0M4 12c0 3.500 3.500 4.600 6 3',helix:'M12 4c5 3 5 6 0 8s-5 5 0 8M12 4c-3.200 2-4.300 3.800-3.400 5.400M12 20c3.200-2 4.300-3.800 3.400-5.400',bow:'M6 19V9a6 6 0 0 1 12 0c0 4-9 3-9 7a3 3 0 0 0 6 0',cross:'M5 7c5 0 9 10 14 10M5 17c2.200 0 4.100-1.900 5.900-4M13.200 10.800C15 8.700 16.800 7 19 7M12 4v2.500M12 17.500V20',wave:'M3 9c3-4 6-4 9 0s6 4 9 0M3 15.500c3-4 6-4 9 0s6 4 9 0',spiral:'M12 12c0-1.600 2.600-1.500 2.600.8 0 2.700-4.800 3.200-5.500-.3C8.200 8 13 5.800 16 8c4.200 3 2.500 10-3.500 10.800C7 19.500 3.500 16 4 11',drop:'M12 3c3 4.500 6 7.500 6 11.500a6 6 0 0 1-12 0C6 10.500 9 7.500 12 3M9.300 14.500a2.700 2.700 0 0 0 2.700 2.700',flame:'M12 3c.5 4 5.500 6 5.500 11.500a5.500 5.500 0 0 1-11 0c0-2.500 1.300-4 2.500-5 .3 1.800 1 2.700 2 3 .8-3-.5-6.500 1-9.500',moon:'M19.500 14.500A8 8 0 1 1 9.500 4.500a6.500 6.500 0 0 0 10 10M17.500 4v4M15.500 6h4',sun:'M12 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8M12 2.500v2M12 19.500v2M2.500 12h2M19.500 12h2M5.300 5.300l1.400 1.400M17.300 17.300l1.400 1.400M5.300 18.700l1.400-1.400M17.300 6.700l1.400-1.400',peak:'M2.500 19 9 6.500l4 7.500 2.500-4 6 9zM7 10.500l2 1.700 2-1.700',leaf:'M7 17.500C3.500 10 9 4 20 4c0 11-6 16.500-13 13.500M4.500 20.500C6.500 15.500 10 12 14 10',sprout:'M12 21v-9M12 12c0-4-3-6-8-6 0 4 3 6 8 6M12 15c0-3.500 3-5.500 8-5.500 0 4-3 5.500-8 5.500',feather:'M4 20 15 9M7 17v-5.500l7-7c2-2 5-1.500 5.500 0s0 3.500-2 5.500L10.500 17z',bolt:'M13 3 5.500 13.500H12L11 21l7.500-10.500H12z',planet:'M12 7a5 5 0 1 1 0 10 5 5 0 0 1 0-10M6 13.800c-2.300 1.700-3.400 3.200-3 4 .9 1.500 6.200-.5 11.500-4S22.300 7.200 21.500 6c-.5-.8-2.300-.5-4.500.5',comet:'M15.500 12a3.500 3.500 0 1 1 0 7 3.500 3.500 0 0 1 0-7M11.500 12 4 4.500M15 8.500l-4-4M8.500 16.500l-4-4',shell:'M12 20C6 18 3 14 3.500 9.500 6 4 18 4 20.500 9.500 21 14 18 18 12 20M12 20 8 6.500M12 20l4-13.500',eye:'M2.500 12C6 6.500 18 6.500 21.500 12 18 17.500 6 17.500 2.500 12M12 9.500a2.500 2.500 0 1 1 0 5 2.500 2.500 0 0 1 0-5',fish:'M3 12c3-5 10-6 14-1.500L21 7v10l-4-3.500C13 18 6 17 3 12M7.500 11v.5',gull:'M2.500 14c3.500-7 7-5.500 9.500 2 2.500-7.500 6-9 9.500-2',cup:'M5 9h11v6a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5zM16 10.500h1.500a2.700 2.700 0 0 1 0 5.500H16M8 3.500V6M12.500 3.500V6',heart:'M12 20C6 16 3.500 12.500 3.500 9A4.300 4.300 0 0 1 12 7.800 4.300 4.300 0 0 1 20.500 9c0 3.500-2.500 7-8.500 11',hourglass:'M6.500 3.500h11M6.500 20.500h11M8 3.500c0 6 8 9 8 17M16 3.500c0 3-1.300 5-2.700 6.700M10.700 13.300C9.300 15 8 17 8 20.500',crown:'M4.500 19h15M4.800 15.500 3.500 7l5 3.500L12 5l3.500 5.500 5-3.500-1.300 8.500z',boat:'M3 15.500h18c-1 3-3 4.500-5 4.500H8c-2 0-4-1.500-5-4.500M11.500 12.500v-9c4 2 6.500 5 7 9zM8.500 12.500V7L5 12.500z',cat:'M5 12V4.500L9 8h6l4-3.500V13a7 7 0 0 1-14 0zM9.500 12v.5M14.500 12v.5M11 16h2',mushroom:'M3.500 12.500C4 7 7.500 4 12 4s8 3 8.500 8.500zM9.500 12.500 9 18c0 2.700 6 2.700 6 0l-.5-5.500',gem:'M7 4h10l4 5.500L12 20.500 3 9.500zM3 9.500h18M9 9.500l3 11 3-11',tree:'M12 21v-5.500M12 3 7 9.500h3l-4.500 6h13l-4.500-6h3z',key:'M8 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8M12 12h9M17 12v3M20.500 12v3.500',note:'M9 17.500V5.500l10-2v12M9 17.500a2.500 2.500 0 1 1-5 0 2.500 2.500 0 0 1 5 0M19 15.500a2.500 2.500 0 1 1-5 0 2.500 2.500 0 0 1 5 0',cube:'M12 3l8 4.500v9L12 21l-8-4.500v-9zM4 7.500l8 4.500 8-4.500M12 12v9'},SPARE=Object.keys(MARKS).slice(3);
const aiCss=new CSSStyleSheet;document.adoptedStyleSheets=[aiCss];
// What a model costs, where its maker says so.
const modelName=m=>m.name+(m.cost==='free'?m.learns?t(' · free, may train on chats'):t(' · free, no training'):m.cost==='go'?t(' · OpenCode Go plan'):m.cost==='paid'?t(' · costs credit'):'');
function setAIs(custom,hues={},marks={}){for(const a in AI)if(!BUILT.includes(a))delete AI[a];let l='',d='',c='';const mark=(a,i)=>MARKS[marks[a]]||MARKS[BUILT.includes(a)?a:SPARE[i%SPARE.length]];
 custom.forEach((x,i)=>{const h=Number(hues[x.id]??x.hue)||0;AI[x.id]=String(x.name).replace(/[<>&"'`]/g,'');I[x.id]=mark(x.id,i);l+=`--${x.id}:oklch(.5 .12 ${h});`;d+=`--${x.id}:oklch(.78 .11 ${h});`;c+=`.${x.id}{--ai:var(--${x.id})}`});
 for(const a of BUILT){I[a]=mark(a);if(hues[a]!=null){l+=`--${a}:oklch(.5 .13 ${+hues[a]||0});`;d+=`--${a}:oklch(.78 .12 ${+hues[a]||0});`}}aiCss.replaceSync(`:root{${l}}:root[data-theme=dark]{${d}}${c}`)}
// Lanes: the AI at work runs in the centre, the others wait at the sides and swap in.
function lanes(segs){const used=[...new Set(segs.map(s=>s.ai))],pos={};pos[segs[0].ai]=0;used.filter(a=>a!==segs[0].ai).forEach((a,i)=>pos[a]=i?1:-1);
 return segs.map((s,i)=>{if(i&&pos[s.ai]!==0){const o=segs[i-1].ai,p=pos[s.ai];pos[s.ai]=0;pos[o]=p}return{...pos}})}
// One unbroken ribbon along points [along, across, width]. Its width changes smoothly, so a thin strand grows into a thick one without a seam.
const ease=t=>t*t*(3-2*t),bend=(a,b,p,q,v,w)=>Array.from({length:13},(_,i)=>{const t=i/12,e=ease(t);return[a+(b-a)*t,p+(q-p)*e,v+(w-v)*e]});
function ribbon(P,o={}){const f=v=>+v.toFixed(2),A=[],B=[],at=(x,y)=>o.down?`${f(y)} ${f(x)}`:`${f(x)} ${f(y)}`,cap=(i,to)=>`A${f(P[i][2]/2)} ${f(P[i][2]/2)} 0 0 ${o.down?0:1} ${to}`;
 P.forEach(([x,y,w],i)=>{const a=P[i-1]||P[i],b=P[i+1]||P[i],dx=b[0]-a[0],dy=b[1]-a[1],l=Math.hypot(dx,dy)||1,h=w/2;A.push(at(x+dy/l*h,y-dx/l*h));B.unshift(at(x-dy/l*h,y+dx/l*h))});
 return`<path class="${o.cls||'a'}" fill="var(--${o.ai})" stroke="var(--${o.ai})" stroke-width="0" d="M${A.join('L')}${o.round?cap(P.length-1,B[0]):'L'+B[0]}${B.length>1?'L'+B.slice(1).join('L'):''}${o.round?cap(0,A[0]):''}Z"/>`}
// Each AI is one strand from end to end. Where two cross, the one taking over passes on top.
function cord(w,live){const segs=w.segs.slice(-5),n=segs.length,L=lanes(segs),W=120,x=n>3?17:22,sw=(W-(n-1)*x)/n,y=v=>13+v*8,wd=v=>v?1.6:4.5,from=i=>i*(sw+x)+2;let all='',top='';
 for(const k of Object.keys(L[0]).sort((a,b)=>(L[n-1][a]===0)-(L[n-1][b]===0))){const P=[[2+wd(L[0][k])/2,y(L[0][k]),wd(L[0][k])]];
  for(let i=0;i<n-1;i++){const p=L[i][k],q=L[i+1][k],b=from(i)+sw;if(p===q)continue;const c=bend(b,b+x,y(p),y(q),wd(p),wd(q));P.push(...c);if(q===0)top+=ribbon(c,{ai:k})}
  const e=L[n-1][k];P.push([W+2-wd(e)/2,y(e),wd(e)]);all+=ribbon(P,{ai:k,round:true})}
 return `<svg class="cord" viewBox="0 0 148 26" role="img" aria-label="${names(w)}">${all}${top}${live?`<path class="flow" d="M${from(n-1)+2} 13H${W}"/>`:''}<svg x="129" y="4" width="18" height="18" viewBox="0 0 24 24" stroke="var(--${last(w)})" stroke-width="2"><path d="${I[last(w)]}"/></svg></svg>`}
// Replaces only what follows the first changed part. Streaming and new messages change the end.
function sync(el,parts){if(!el._p)el.textContent='';const old=el._p||[],at=el._a||=[];let i=0;while(i<parts.length&&parts[i]===old[i])i++;if(i<old.length)while(el.childNodes.length>at[i])el.lastChild.remove();const from=i;for(;i<parts.length;i++){at[i]=el.childNodes.length;el.insertAdjacentHTML('beforeend',parts[i])}at.length=parts.length;el._p=parts;return from}
function pop(el,html,fn){const same=pop.anchor===el&&$('pop').classList.contains('open');shut();if(same)return;pop.anchor=el;pop.fn=fn;const p=$('pop');p.innerHTML=html;
 const near=el.getBoundingClientRect(),r=near.width||near.left||near.top?near:document.querySelector('.ph,.top')?.getBoundingClientRect()||near,w=p.offsetWidth,h=p.offsetHeight,x=Math.max(8,Math.min(r.left,innerWidth-w-8)),below=r.bottom+8+h<innerHeight,y=below?r.bottom+6:r.top-h-6>=44?r.top-h-6:Math.max(8,innerHeight-h-12);
 p.style.left=x+'px';p.style.top=y+'px';p.style.transformOrigin=`${r.left+r.width/2-x}px ${below?'top':'bottom'}`;p.classList.add('open');(p.querySelector('input')||p.querySelector('button'))?.focus({preventScroll:true,focusVisible:pop.keys})}
function shut(focus){const p=$('pop');if(!p.classList.contains('open'))return;p.classList.remove('open');if(focus&&pop.anchor?.isConnected)pop.anchor.focus()}
const op=(v,icon,t,sub,on)=>`<button class="op" data-p="${v}">${icon}<span>${t}${sub?`<small>${sub}</small>`:''}</span>${on?ic('ok','ok'):''}</button>`;
// A length of cord that opens a section. Lines below it are parted by hairlines, and small headings hold together what belongs together.
const rule='<svg class="rule" viewBox="0 0 400 12" preserveAspectRatio="none" aria-hidden="true"><path d="M0 6C90 -2 150 14 230 6S340 6 400 6"/><path d="M0 6C90 14 150 -2 230 6S340 6 400 6"/></svg>',sec=(t,n='')=>`<h2 class="sct">${t}${n?` <span class="soft">${n}</span>`:''}${rule}</h2>`;
function toast(text,u,name=t('Undo')){toast.undo=u||null;$('toast').innerHTML=`<span>${esc(text)}</span>${u?`<button class="b" data-a="undo">${esc(name)}</button>`:'<span style="width:8px"></span>'}`;$('toast').classList.add('on');clearTimeout(toast.t);toast.t=setTimeout(()=>$('toast').classList.remove('on'),u?7000:2600)}
// Drag to reorder spaces: tracks the pointer 1:1, neighbours slide out of the way.
document.addEventListener('pointerdown',e=>{const li=e.target.closest('#spaces li,#ais li');window.dragged=false;if(!li||e.button||e.target.closest('.edit,.fold,.kids')||li.parentElement.id==='ais'&&!e.target.closest('.grip'))return;const y0=e.clientY,ul=li.parentElement;let base=li.offsetTop,on=false;
 const mv=v=>{const d=v.clientY-y0;if(!on&&Math.abs(d)<6)return;if(!on){on=true;li.classList.add('drag')}
  const at=base+d;for(const o of[...ul.children]){if(o===li)continue;const up=o.offsetTop<li.offsetTop;if(up?at<o.offsetTop+o.offsetHeight/2:at+li.offsetHeight>o.offsetTop+o.offsetHeight/2){const was=o.offsetTop;up?o.before(li):o.after(li);const dy=was-o.offsetTop;if(dy)o.animate([{transform:`translateY(${dy}px)`},{transform:'none'}],{duration:reduced.matches?0:260,easing:'cubic-bezier(.2,.8,.2,1)'});break}}
  li.style.transform=`translateY(${at-li.offsetTop}px)`};
 const end=()=>{removeEventListener('pointermove',mv);removeEventListener('pointerup',end);removeEventListener('pointercancel',end);if(!on)return;window.dragged=true;setTimeout(()=>window.dragged=false,0);const from=li.style.transform;li.style.transform='';li.classList.remove('drag');li.animate([{transform:from},{transform:'none'}],{duration:reduced.matches?0:260,easing:'cubic-bezier(.2,.8,.2,1)'});
  const ids=[...ul.children].map(x=>x.dataset.id);if(ul.id==='ais'){S.settings.order=ids;changed('order')}else{S.settings.spaces.sort((a,b)=>ids.indexOf(a.id)-ids.indexOf(b.id));saveSettings()}};
 addEventListener('pointermove',mv);addEventListener('pointerup',end);addEventListener('pointercancel',end)});
// Draws a part again without replacing what stays the same, so that a highlight, a running animation and the focus are not lost.
// whole: html is the element itself, not what is in it.
const keyOf = n => n.nodeType === 1 ? `${n.tagName}|${n.id || n.dataset.k || n.dataset.id || `${n.dataset.a || ''}|${n.dataset.v || ''}`}` : '#' + n.nodeType;
function same(a, b) {
  if (a.isEqualNode(b) || a.classList?.contains('comp')) return; // the message box is filled by paint() in app.js, and you may be typing in it
  if (a.nodeType !== 1) { if (a.data !== b.data) a.data = b.data; return; }
  const aim = a.classList.contains('aim');
  const tip = a.dataset.tip !== undefined && b.title; // settings.js took the title away while it is pointed at
  if (tip) { a.dataset.tip = b.title; b.removeAttribute('title'); }
  for (const { name } of [...a.attributes]) if (!b.hasAttribute(name) && !(a.dataset.tip !== undefined && ['data-tip', 'aria-label'].includes(name))) a.removeAttribute(name);
  for (const { name, value } of [...b.attributes]) if (a.getAttribute(name) !== value) a.setAttribute(name, value);
  if (aim) a.classList.add('aim'); // a chat is held above it
  if (a.tagName === 'TEXTAREA') { if (a.defaultValue !== b.defaultValue) a.value = a.defaultValue = b.defaultValue; return; }
  sameKids(a, b);
}
function sameKids(a, b) {
  const A = [...a.childNodes], B = [...b.childNodes], left = new Map(); for (const n of A) { const q = keyOf(n); left.has(q) ? left.get(q).push(n) : left.set(q, [n]); }
  let at = a.firstChild;
  for (const n of B) {
    let old = left.get(keyOf(n))?.shift(); if (old?.nodeType === 1 && old.tagName === 'LI' && old.getAttribute('style') && !n.getAttribute('style')) { if (at === old) at = old.nextSibling; old.remove(); old = null; } // it was just dragged here
    if (old) { same(old, n); if (old === at) at = at.nextSibling; else a.insertBefore(old, at); } else a.insertBefore(n, at);
  }
  for (const L of left.values()) for (const n of L) n.remove();
}
function blend(el, html, whole) { const t = document.createElement(whole ? 'div' : el.tagName); t.innerHTML = html; whole ? same(el, t.firstElementChild) : sameKids(el, t); }
