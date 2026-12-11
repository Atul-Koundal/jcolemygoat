import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, ArrowRight, Check, ChevronRight, Crown, Headphones, Music2, PartyPopper, Play, Plus, Radio, RotateCcw, Share2, Sparkles, Swords, Volume2, VolumeX, X } from 'lucide-react';
import { io, Socket } from 'socket.io-client';
import { questions, Question } from './questions';

type Mode = 'solo'|'duel'|'party';
type Player = {name:string; score:number; answers:number[]};
const SERVER = import.meta.env.VITE_SERVER_URL || `http://${window.location.hostname}:3001`;
const pick = (arr:Question[], n:number) => [...arr].sort(()=>Math.random()-.5).slice(0,n);
const rank = (score:number) => score>=1500?'Cole World Historian':score>=1050?'Dreamville Disciple':score>=650?'Friday Night Fan':'Casual Listener';
const quips = ['You know the deep cuts. Suspicious behaviour.','Your aux privileges are officially under review.','Cole would probably let you pick the next track.','You know the hooks. The lore? We need to talk.'];

const navItems:{label:string;mode:Mode}[]=[{label:'Solo',mode:'solo'},{label:'Duel',mode:'duel'},{label:'Party',mode:'party'},{label:'Online room',mode:'party'}];
function Vinyl({className=''}:{className?:string}){
 return <svg className={`vinyl ${className}`} viewBox="0 0 200 200" aria-hidden="true" focusable="false">
  <circle cx="100" cy="100" r="100" fill="#0c0c0c"/>
  {[88,80,72,64,56].map(r=><circle key={r} cx="100" cy="100" r={r} fill="none" stroke="#ffffff" strokeOpacity=".09" strokeWidth="1"/>)}
  <circle cx="100" cy="100" r="36" fill="#dc2626"/>
  <circle cx="100" cy="100" r="36" fill="none" stroke="#0c0c0c" strokeWidth="2" strokeOpacity=".35"/>
  <circle cx="100" cy="100" r="4" fill="#0c0c0c"/>
  <path id="vinylArc" d="M 100 100 m -26 0 a 26 26 0 1 1 52 0 a 26 26 0 1 1 -52 0" fill="none"/>
  <text fontSize="7" fontWeight="700" fill="#fff"><textPath href="#vinylArc" textLength="158" lengthAdjust="spacing">KNOW THE WORK · FAN MADE ·</textPath></text>
 </svg>
}
export default function App(){
 const [screen,setScreen]=useState<'home'|'setup'|'mode'|'game'|'result'|'room'>('home');
 const [mode,setMode]=useState<Mode>('solo');
 const [names,setNames]=useState('You');
 const [players,setPlayers]=useState<Player[]>([]);
 const [round,setRound]=useState<Question[]>([]);
 const [qIndex,setQIndex]=useState(0);
 const [turn,setTurn]=useState(0);
 const [selected,setSelected]=useState<number|null>(null);
 const [revealed,setRevealed]=useState(false);
 const [onlineAnswered,setOnlineAnswered]=useState(false);
 const [roomCode,setRoomCode]=useState('');
 const [roomInput,setRoomInput]=useState('');
 const [socket,setSocket]=useState<Socket|null>(null);
 const [host,setHost]=useState(false);
 const [online,setOnline]=useState(false);
 const [searching,setSearching]=useState(false);
 const [inviteCode,setInviteCode]=useState('');
 const [toast,setToast]=useState('');
 const [sound,setSound]=useState(true);
 const [music,setMusic]=useState<any[]>([]);
 const [musicLoading,setMusicLoading]=useState(false);
 const current=round[qIndex];
 const player=players[turn];
 const total=round.reduce((a,q)=>a+q.points,0);
 const answered=players.reduce((a,p)=>a+p.answers.length,0);
 const percent=round.length?Math.round((qIndex/round.length)*100):0;
 useEffect(()=>{if(!toast)return;const t=setTimeout(()=>setToast(''),2600);return()=>clearTimeout(t)},[toast]);
 useEffect(()=>{return()=>{socket?.disconnect()}},[socket]);
 useEffect(()=>{const c=new URLSearchParams(window.location.search).get('room');if(c){setInviteCode(c.toUpperCase().slice(0,5));setMode('duel');setScreen('mode')}},[]);
 useEffect(()=>{if(screen!=='mode'&&screen!=='room')setSearching(false)},[screen]);
 const start=(m:Mode)=>{
   setOnline(false);setHost(false);setOnlineAnswered(false);setMode(m);const entered=names.split(',').map(s=>s.trim()).filter(Boolean);
   const list=m==='solo'?[entered[0]||'You']:entered.slice(0,12);
   if(m==='duel'&&list.length<2)list.push('Your Opp');
   if(m==='party'&&list.length<2)list.push('Friend 2');
   setPlayers(list.map(name=>({name,score:0,answers:[]})));
   setRound(pick(questions,10));setQIndex(0);setTurn(0);setSelected(null);setRevealed(false);setScreen('game');
 };
 const answer=(i:number)=>{
   if(revealed)return;setSelected(i);setRevealed(true);
   const q=current;const correct=i===q.answer;const updated=players.map((p,idx)=>idx===turn?{...p,score:p.score+(correct?q.points:0),answers:[...p.answers,i]}:p);
   setPlayers(updated);
   if(sound&&correct){/* subtle feedback can be added here */}
 };
 const next=()=>{
   if(online){socket?.emit('game:next',{},(res:any)=>{if(res?.error)setToast(res.error)});return}
   if(mode==='solo' && qIndex===round.length-1){setScreen('result');return}
   if(mode!=='solo' && turn < players.length-1){setTurn(turn+1)}
   else if(qIndex===round.length-1){setScreen('result');return}
   else {setQIndex(qIndex+1);setTurn(0)}
   setSelected(null);setRevealed(false);
 };
 const reset=()=>{socket?.disconnect();setSocket(null);setScreen('home');setOnline(false);setHost(false);setOnlineAnswered(false);setSelected(null);setRevealed(false);setQIndex(0)};
 const createRoom=()=>{
   setMode('party');setOnline(true);setOnlineAnswered(false);
   const s=io(SERVER,{transports:['websocket','polling']});setSocket(s);setHost(true);setOnline(true);
   s.emit('room:create',{name:names.split(',')[0]?.trim()||'Host'},(res:any)=>{if(res?.error){setToast(res.error);return}setRoomCode(res.code);setScreen('room')});
   s.on('room:update',(data:any)=>{setPlayers(data.players.map((p:any)=>({name:p.name,score:p.score,answers:[]})))});
   s.on('game:started',(data:any)=>{setRound(data.questions);setQIndex(0);setScreen('game')});
   s.on('game:question',(data:any)=>{setRound(prev=>prev.map((q,i)=>i===data.index?{...data.question}:q));setQIndex(data.index);setSelected(null);setRevealed(false);setOnlineAnswered(false)});
   s.on('game:reveal',(data:any)=>{setRound(prev=>prev.map((q,i)=>i===data.index?{...q,answer:data.answer,explanation:data.explanation||'The correct answer has been revealed.'}:q));setRevealed(true)});
   s.on('game:score',(data:any)=>setPlayers(data.players.map((p:any)=>({...p,answers:[]}))));
   s.on('game:ended',()=>setScreen('result'));
   s.on('room:error',(e:any)=>setToast(e.message));
 };
 const joinRoom=()=>{
   setMode('party');setOnline(true);setOnlineAnswered(false);
   const s=io(SERVER,{transports:['websocket','polling']});setSocket(s);setHost(false);setOnline(true);
   s.emit('room:join',{code:roomInput.toUpperCase(),name:names.split(',')[0]?.trim()||'Guest'},(res:any)=>{if(res?.error){setToast(res.error);return}setRoomCode(roomInput.toUpperCase());setScreen('room')});
   s.on('room:update',(data:any)=>setPlayers(data.players.map((p:any)=>({...p,answers:[]}))));
   s.on('game:started',(data:any)=>{setRound(data.questions);setQIndex(0);setScreen('game')});
   s.on('game:question',(data:any)=>{setRound(prev=>prev.map((q,i)=>i===data.index?{...data.question}:q));setQIndex(data.index);setSelected(null);setRevealed(false);setOnlineAnswered(false)});
   s.on('game:reveal',(data:any)=>{setRound(prev=>prev.map((q,i)=>i===data.index?{...q,answer:data.answer,explanation:data.explanation||'The correct answer has been revealed.'}:q));setRevealed(true)});
   s.on('game:score',(data:any)=>setPlayers(data.players.map((p:any)=>({...p,answers:[]}))));
   s.on('game:ended',()=>setScreen('result'));
   s.on('room:error',(e:any)=>setToast(e.message));
 };
 const inviteUrl=`${window.location.origin}${window.location.pathname}?room=${roomCode}`;
 const wire=(s:Socket)=>{
   s.on('room:update',(d:any)=>setPlayers(d.players.map((p:any)=>({...p,answers:[]}))));
   s.on('game:started',(d:any)=>{setSearching(false);setRound(d.questions);setQIndex(0);setSelected(null);setRevealed(false);setOnlineAnswered(false);setScreen('game')});
   s.on('game:question',(d:any)=>{setRound(prev=>prev.map((q,i)=>i===d.index?{...d.question}:q));setQIndex(d.index);setSelected(null);setRevealed(false);setOnlineAnswered(false)});
   s.on('game:reveal',(d:any)=>{setRound(prev=>prev.map((q,i)=>i===d.index?{...q,answer:d.answer,explanation:d.explanation||'The correct answer has been revealed.'}:q));setRevealed(true)});
   s.on('game:score',(d:any)=>setPlayers(d.players.map((p:any)=>({...p,answers:[]}))));
   s.on('game:ended',()=>setScreen('result'));
   s.on('match:found',(d:any)=>setRoomCode(d.code));
   s.on('room:error',(e:any)=>setToast(e.message));
   s.on('connect_error',()=>{setToast('Can’t reach the game server. Is it running?');setSearching(false)});
 };
 const openDuelSocket=()=>{socket?.disconnect();const s=io(SERVER,{transports:['websocket','polling']});setSocket(s);setOnline(true);setOnlineAnswered(false);setMode('duel');wire(s);return s};
 const duelName=()=>names.split(',')[0]?.trim()||'';
 const createDuelInvite=()=>{const s=openDuelSocket();setHost(true);s.emit('room:create',{name:duelName(),duel:true},(res:any)=>{if(res?.error){setToast(res.error);return}setRoomCode(res.code);setScreen('room')})};
 const findMatch=()=>{const s=openDuelSocket();setHost(false);setSearching(true);s.emit('queue:join',{name:duelName()},(res:any)=>{if(res?.error){setToast(res.error);setSearching(false)}else if(res?.code)setRoomCode(res.code)})};
 const cancelSearch=()=>{socket?.emit('queue:leave');socket?.disconnect();setSocket(null);setSearching(false);setOnline(false)};
 const joinDuelInvite=()=>{const s=openDuelSocket();setHost(false);s.emit('room:join',{code:inviteCode,name:duelName()},(res:any)=>{if(res?.error){setToast(res.error);return}setRoomCode(inviteCode);setScreen('room')})};
 const me=online&&socket?.id?players.find(p=>(p as any).id===socket.id)||player:player;
 const startOnline=()=>socket?.emit('game:start',{},(res:any)=>{if(res?.error)setToast(res.error)});
 const fetchMusic=async()=>{
   setMusicLoading(true);
   try{const r=await fetch(`${SERVER}/api/music/search?term=J%20Cole`);const d=await r.json();setMusic(d.results||[])}
   catch{setToast('Music lookup is taking a breather. Try again.')}finally{setMusicLoading(false)}
 };
 const submitOnline=(i:number)=>{if(onlineAnswered)return;setSelected(i);setOnlineAnswered(true);socket?.emit('game:answer',{questionId:current.id,answer:i})};
 const progress=round.length?((qIndex+1)/round.length)*100:0;

 const goSetup=(m:Mode)=>{setMode(m);setScreen('mode')};
 const marqueeGroup=(hidden:boolean)=><div className="marquee-group" aria-hidden={hidden||undefined}>{[0,1].flatMap(rep=>navItems.map(n=><span className="marquee-item" key={`${rep}-${n.label}`}><button tabIndex={hidden?-1:0} onClick={()=>goSetup(n.mode)}>{n.label}</button><Vinyl className="marquee-vinyl"/></span>))}</div>;
 return <div className="app-shell">
  <nav className="marquee" aria-label="Game modes"><div className="marquee-track">{marqueeGroup(false)}{marqueeGroup(true)}</div></nav>
  <header className="topbar"><button className="brand" onClick={reset}><Vinyl className="brand-vinyl"/><span className="brand-wordmark">howgoodiknowjcole</span></button><div className="top-actions"><span className="top-label">Fan project</span><button className="icon-btn" title={sound?'Mute sound':'Turn sound on'} aria-label={sound?'Mute sound':'Turn sound on'} onClick={()=>setSound(!sound)}>{sound?<Volume2 size={18}/>:<VolumeX size={18}/>}</button></div></header>
  <main>
  <AnimatePresence mode="wait">
  {screen==='home'&&<motion.section key="home" className="hero page" initial={{opacity:0,y:18}} animate={{opacity:1,y:0}} exit={{opacity:0,y:-12}}>
    <div className="hero-copy">
      <h1>How well do you know J. Cole?</h1>
      <p className="hero-quote">Every verse. Every feature. Every era.</p>
      <p className="hero-sub">Ten questions. Play solo, duel a friend, or bring the whole group chat. This is where casual listeners get found out.</p>
      <div className="hero-buttons"><button className="btn-primary" onClick={()=>setScreen('setup')}>Start the test <ArrowRight size={18}/></button><button className="btn-ghost" onClick={()=>goSetup('duel')}><Swords size={17}/> Test a friend</button></div>
      <p className="hero-foot">Fan-made, from Fayetteville to the world.</p>
    </div>
    <div className="hero-art"><div className="record"><Vinyl className="record-disc"/></div></div>
  </motion.section>}
  {screen==='setup'&&<motion.section key="setup" className="page setup-page" initial={{opacity:0,x:20}} animate={{opacity:1,x:0}} exit={{opacity:0}}>
    <button className="back-link" onClick={()=>setScreen('home')}><ArrowLeft size={16}/> Back to home</button><h2 className="section-title">Pick your mode</h2>
    <div className="mode-grid">
      <button className="mode-card" onClick={()=>{setMode('solo');setScreen('mode')}}><div className="mode-icon"><Headphones/></div><h3>Solo</h3><p>Just you, Cole, and the uncomfortable truth about your listening habits.</p><span className="mode-tag">1 player</span></button>
      <button className="mode-card" onClick={()=>{setMode('duel');setScreen('mode')}}><div className="mode-icon"><Swords/></div><h3>Duel</h3><p>Two fans enter. One gets the aux. Friendship is a side quest.</p><span className="mode-tag">1 vs 1</span></button>
      <button className="mode-card" onClick={()=>{setMode('party');setScreen('mode')}}><div className="mode-icon"><PartyPopper/></div><h3>Party</h3><p>Bring the whole group chat. Expose the fake fans in HD.</p><span className="mode-tag">Up to 12 players</span></button>
    </div>
  </motion.section>}
  {screen==='mode'&&<motion.section key={`mode-${mode}`} className="page setup-page" initial={{opacity:0,x:20}} animate={{opacity:1,x:0}} exit={{opacity:0}}>
    <button className="back-link" onClick={()=>setScreen('setup')}><ArrowLeft size={16}/> Back to modes</button><h2 className="section-title">{mode==='solo'?'Solo':mode==='duel'?'Duel':'Party'}</h2>
    {mode==='duel'?<>
    {inviteCode?<div className="setup-panel"><div className="field-wrap"><label htmlFor="names">Your name</label><input id="names" value={names} onChange={e=>setNames(e.target.value)} placeholder="Your name" /></div><div className="setup-note">You’ve been invited to a duel. You both get the same ten questions at the same time.</div><button className="btn-primary" onClick={joinDuelInvite}>Join duel <ArrowRight size={18}/></button></div>
    :searching?<div className="online-panel"><div><span className="online-kicker"><Radio size={15}/> Matchmaking</span><h3>Looking for an opponent…</h3><p>Keep this page open. The duel starts as soon as another player hits Quick match.</p></div><button className="btn-outline" onClick={cancelSearch}>Cancel <X size={16}/></button></div>
    :<>
    <div className="setup-panel"><div className="field-wrap"><label htmlFor="names">Your name</label><input id="names" value={names} onChange={e=>setNames(e.target.value)} placeholder="Your name" /></div><div className="setup-note">Both players get the same ten questions at the same time, each on their own device.</div></div>
    <div className="online-panel"><div><span className="online-kicker"><Plus size={15}/> Play a friend</span><h3>Send an invite link</h3><p>Create a link and share it. The duel starts the moment they open it.</p></div><button className="btn-outline" onClick={createDuelInvite}>Create invite link <Plus size={16}/></button></div>
    <div className="online-panel"><div><span className="online-kicker"><Radio size={15}/> Play a stranger</span><h3>Quick match</h3><p>Get paired with another player who is waiting right now.</p></div><button className="btn-outline" onClick={findMatch}>Find opponent <Swords size={16}/></button></div>
    </>}
    </>:<>
    <div className="setup-panel"><div className="field-wrap"><label htmlFor="names">{mode==='solo'?'Your player name':'Player names'}</label><input id="names" value={names} onChange={e=>setNames(e.target.value)} placeholder={mode==='solo'?'Cole enthusiast':'You, Friend 1, Friend 2'} /></div><div className="setup-note">{mode==='solo'?'One player. Ten questions. Zero excuses.':'Enter names separated by commas. Up to 12 players, one shared screen.'}</div><button className="btn-primary" onClick={()=>start(mode)}>Let's run it <ArrowRight size={18}/></button></div>
    {mode==='party'&&<>
    <div className="online-panel"><div><span className="online-kicker"><Radio size={15}/> Different devices</span><h3>Not in the same room?</h3><p>Create a room code and invite your people to join remotely.</p></div><button className="btn-outline" onClick={createRoom}>Create online room <Plus size={16}/></button></div>
    <div className="online-panel join-panel"><div><h3>Got a room code?</h3><p>Jump into somebody else's arena.</p></div><div className="join-controls"><input aria-label="Room code" value={roomInput} onChange={e=>setRoomInput(e.target.value.toUpperCase())} placeholder="Room code" maxLength={5}/><button className="btn-outline" onClick={joinRoom}>Join <ChevronRight size={16}/></button></div></div>
    </>}
    </>}
  </motion.section>}
  {screen==='room'&&<motion.section key="room" className="page room-page" initial={{opacity:0}} animate={{opacity:1}}><h2 className="section-title">The green room</h2><div className="room-code-card"><span>{mode==='duel'?'Send this link to your opponent':'Share this room code'}</span><strong>{roomCode}</strong>{mode==='duel'&&<small className="invite-link">{inviteUrl}</small>}<button className="btn-outline" onClick={()=>{navigator.clipboard?.writeText(mode==='duel'?inviteUrl:roomCode);setToast(mode==='duel'?'Invite link copied. Send it to your opponent.':'Room code copied. Go recruit.')}}><Share2 size={15}/> {mode==='duel'?'Copy invite link':'Copy code'}</button></div><div className="lobby-list"><h3>In the room <span>{players.length} {players.length===1?'player':'players'}</span></h3>{players.map((p,i)=><div className="lobby-player" key={p.name}><span className="avatar">{p.name.slice(0,1).toUpperCase()}</span>{p.name}{i===0&&<span className="host-label">Host</span>}<span className="ready-label">Connected</span></div>)}</div>{mode==='duel'?<div className="waiting">Waiting for your opponent. The duel starts by itself as soon as they join.</div>:host?<button className="btn-primary" onClick={startOnline}>Start the game <Play size={17}/></button>:<div className="waiting">Waiting for the host to press play. Hydrate. Stretch. Prepare.</div>}</motion.section>}
  {screen==='game'&&current&&<motion.section key={`game-${qIndex}-${turn}`} className="page game-page" initial={{opacity:0,y:16}} animate={{opacity:1,y:0}} exit={{opacity:0,y:-12}}>
    <div className="game-top"><button className="back-link" onClick={reset}><X size={16}/> Quit game</button><div className="round-label">Round <b>{qIndex+1}</b><span>of {round.length}</span></div><div className="game-mode-pill">{mode==='solo'?'Solo session':mode==='duel'?'Head to head':'The group chat'}</div></div>
    <div className="progress-track" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress)}><div className="progress-fill" style={{width:`${progress}%`}}/></div>
    <div className="question-layout"><div className="question-main"><div className="game-meta"><span>{current.category}</span><span className="difficulty">{current.difficulty}</span><span>+{current.points} pts</span></div><div className="question-count">{online||mode==='solo'?'Your turn':`${player?.name}'s turn`}</div><h2 className="question-text">{current.prompt}</h2><div className="answer-grid">{current.options.map((option,i)=><button key={i} disabled={revealed||(online&&onlineAnswered)} onClick={()=>online?submitOnline(i):answer(i)} className={`answer-option ${revealed&&i===current.answer?'correct':revealed&&selected===i?'wrong':''} ${!revealed&&selected===i?'picked':''}`}><span className="option-letter">{String.fromCharCode(65+i)}</span><span className="option-text">{option}</span>{revealed&&i===current.answer&&<Check size={20}/>}{revealed&&selected===i&&i!==current.answer&&<X size={20}/>}</button>)}</div>
    {revealed&&<motion.div className={`feedback ${selected===current.answer?'feedback-good':'feedback-bad'}`} initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}><div className="feedback-title">{selected===current.answer?"Boom boom!":'No you punk bitch.'}</div><p>{current.explanation}</p></motion.div>}
    <div className="question-footer">{revealed?(mode==='duel'&&online?<span className="select-hint">Next question in a few seconds…</span>:!online||host?<button className="btn-primary" onClick={next}>{qIndex===round.length-1?'See the damage':'Next question'} <ArrowRight size={17}/></button>:<span className="select-hint">Waiting for the host to continue…</span>):<span className="select-hint">{online&&onlineAnswered?'Answer locked. Waiting for the room.':'Select your answer. Trust your instincts.'}</span>}</div></div>
    <aside className="score-sidebar"><div className="score-card"><span className="score-label">Your score</span><strong>{(me?.score||0).toLocaleString()}</strong><span className="score-unit">points</span></div><div className="score-list"><h4>Leaderboard</h4>{[...players].sort((a,b)=>b.score-a.score).map((p,i)=><div className="score-row" key={p.name}><span className="rank-num">{i+1}</span><span className="score-name">{p.name}</span><b>{p.score}</b></div>)}</div><div className="sidebar-quote">“You either know it or you don't.”<small>The internet, probably</small></div></aside></div>
  </motion.section>}
  {screen==='result'&&<motion.section key="result" className="page result-page" initial={{opacity:0,scale:.97}} animate={{opacity:1,scale:1}}><div className="result-confetti"><Sparkles size={26}/></div><h2 className="section-title">The aftermath</h2>{mode==='solo'?<div className="result-card"><div className="result-score">{players[0]?.score||0}<small> / {total} points</small></div><div className="result-rank">{rank(players[0]?.score||0)}</div><p>{quips[Math.floor((players[0]?.score||0)/100)%quips.length]}</p><div className="result-stats"><div><b>{players[0]?.answers.filter((a,i)=>a===round[i]?.answer).length||0}</b><span>Correct</span></div><div><b>{Math.round(((players[0]?.answers.filter((a,i)=>a===round[i]?.answer).length||0)/Math.max(round.length,1))*100)}%</b><span>Accuracy*</span></div><div><b>{round.length}</b><span>Questions</span></div></div></div>:<div className="final-leaderboard">{[...players].sort((a,b)=>b.score-a.score).map((p,i)=><div className={`final-player ${i===0?'winner':''}`} key={p.name}><span className="final-rank">{i===0?<Crown size={20}/>:i+1}</span><span>{p.name}{i===0&&<small> The aux is yours</small>}</span><b>{p.score.toLocaleString()}</b></div>)}</div>}<div className="result-actions">{!online&&<button className="btn-primary" onClick={()=>start(mode)}><RotateCcw size={17}/> Run it back</button>}<button className="btn-ghost" onClick={reset}>Back to home <ArrowRight size={17}/></button></div><p className="fine-print">*Score-based accuracy estimate. Questions are from our curated fan-made bank.</p></motion.section>}
  </AnimatePresence>
  </main>
  <footer className="footer"><span>© 2026 howgoodiknowjcole</span><span>Fan-made. Not affiliated with J. Cole or Dreamville.</span><button onClick={fetchMusic}><Music2 size={14}/> {musicLoading?'Looking up tracks…':'Test music API'}</button></footer>
  {music.length>0&&<div className="music-drawer"><button className="drawer-close" aria-label="Close" onClick={()=>setMusic([])}><X size={16}/></button><h3>J. Cole catalog lookup</h3><p>Metadata returned by Apple iTunes Search API. Previews are not embedded in the quiz.</p><div className="music-list">{music.slice(0,8).map((t:any)=><div key={t.trackId}><img src={t.artworkUrl60} alt=""/><span>{t.trackName}<small>{t.collectionName}</small></span><a href={t.trackViewUrl} target="_blank" rel="noreferrer">Apple Music ↗</a></div>)}</div><small className="apple-credit">Catalog results provided by Apple. Preview and artwork use is subject to Apple's promotional-content terms.</small></div>}
  {toast&&<div className="toast" role="status">{toast}</div>}
 </div>
}
