import express from 'express';
import cors from 'cors';
import { createServer } from 'node:http';
import { Server } from 'socket.io';
import { randomInt } from 'node:crypto';
import bank from '../shared/questions.json' with { type: 'json' };

const app=express(); app.use(cors({origin:true}));
app.get('/health',(_,res)=>res.json({ok:true,service:'howgoodiknowjcole'}));
// Small in-memory cache keeps repeat searches away from Apple's public endpoint.
const musicCache=new Map();
app.get('/api/music/search',async(req,res)=>{
  const term=String(req.query.term||'J Cole').slice(0,100);
  const key=term.toLowerCase();
  const cached=musicCache.get(key);
  if(cached && Date.now()-cached.at<5*60*1000)return res.json(cached.data);
  try{
    const url=new URL('https://itunes.apple.com/search');
    url.searchParams.set('term',term);url.searchParams.set('entity','song');
    url.searchParams.set('limit','25');url.searchParams.set('country','US');
    const response=await fetch(url,{headers:{'User-Agent':'howgoodiknowjcole/1.0'}});
    if(!response.ok)throw new Error(`Catalog returned ${response.status}`);
    const data=await response.json();musicCache.set(key,{at:Date.now(),data});
    res.set('Cache-Control','public, max-age=300');res.json(data);
  }catch(error){res.status(502).json({error:'Music catalog temporarily unavailable',detail:error.message});}
});
const httpServer=createServer(app);
const io=new Server(httpServer,{cors:{origin:true,methods:['GET','POST']}});
const rooms=new Map();
const queue=[]; // players waiting for a random duel opponent: {id,socket,name}
const DUEL_PAUSE_MS=Number(process.env.DUEL_PAUSE_MS)||5000; // time to read the answer before the next question
const code=()=>Array.from({length:5},()=> 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[randomInt(0,32)]).join('');
const cleanName=(n,fallback)=>String(n||'').trim().slice(0,20)||fallback;
const publicRoom=r=>({code:r.code,duel:r.duel,max:r.max,players:[...r.players.values()].map(p=>({id:p.id,name:p.name,score:p.score,ready:p.ready})),started:r.started});
const scores=r=>({players:[...r.players.values()].map(p=>({id:p.id,name:p.name,score:p.score}))});
const roomOf=id=>[...rooms.values()].find(r=>r.players.has(id));
const uniqueName=(room,name)=>{const taken=new Set([...room.players.values()].map(p=>p.name.toLowerCase()));let n=name,i=2;while(taken.has(n.toLowerCase()))n=`${name.slice(0,17)} ${i++}`;return n;};
const leaveQueue=id=>{const i=queue.findIndex(q=>q.id===id);if(i>-1)queue.splice(i,1);};

function makeRoom(socket,name,duel){
  let c=code();while(rooms.has(c))c=code();
  const room={code:c,host:socket.id,duel,max:duel?2:12,players:new Map(),started:false,questions:[],index:0,answers:new Map(),awaitingNext:false,timer:null};
  room.players.set(socket.id,{id:socket.id,name:cleanName(name,duel?'Player 1':'Host'),score:0,ready:true});
  rooms.set(c,room);socket.join(c);return room;
}
function startGame(room){
  room.questions=[...bank].sort(()=>Math.random()-.5).slice(0,10);room.index=0;room.started=true;room.answers.clear();room.awaitingNext=false;
  room.players.forEach(p=>{p.score=0;});
  io.to(room.code).emit('game:started',{questions:room.questions.map(({answer,...q})=>q)});
  io.to(room.code).emit('room:update',publicRoom(room));
}
function reveal(room){
  const q=room.questions[room.index];
  io.to(room.code).emit('game:reveal',{index:room.index,answer:q.answer,explanation:q.explanation});
  room.awaitingNext=true;
  if(room.duel){clearTimeout(room.timer);room.timer=setTimeout(()=>advance(room),DUEL_PAUSE_MS);}
}
function advance(room){
  clearTimeout(room.timer);
  if(!room.started)return;
  if(room.index>=room.questions.length-1){room.started=false;room.awaitingNext=false;io.to(room.code).emit('game:ended');return;}
  room.index++;room.answers.clear();room.awaitingNext=false;
  io.to(room.code).emit('game:question',{index:room.index,question:(({answer,...rest})=>rest)(room.questions[room.index])});
}

io.on('connection',socket=>{
 socket.on('room:create',({name,duel}={},ack=()=>{})=>{
  const room=makeRoom(socket,name,!!duel);
  ack({code:room.code});io.to(room.code).emit('room:update',publicRoom(room));
 });
 socket.on('room:join',({code:c,name}={},ack=()=>{})=>{
  const room=rooms.get(String(c||'').toUpperCase());if(!room)return ack({error:'Room not found. Check that code.'});
  if(room.players.has(socket.id))return ack({ok:true});
  if(room.started)return ack({error:'This game has already started.'});
  if(room.players.size>=room.max)return ack({error:room.duel?'This duel already has two players.':'Room is full (12 players max).'});
  room.players.set(socket.id,{id:socket.id,name:uniqueName(room,cleanName(name,room.duel?'Player 2':'Guest')),score:0,ready:true});
  socket.join(room.code);ack({ok:true});io.to(room.code).emit('room:update',publicRoom(room));
  if(room.duel&&room.players.size===2)startGame(room); // duels start by themselves
 });
 socket.on('queue:join',({name}={},ack=()=>{})=>{
  leaveQueue(socket.id);
  if(roomOf(socket.id))return ack({error:'You are already in a game.'});
  let opp;while(queue.length&&!opp){const c=queue.shift();if(c.socket.connected&&c.id!==socket.id)opp=c;}
  if(!opp){queue.push({id:socket.id,socket,name:cleanName(name,'Player')});return ack({queued:true});}
  const room=makeRoom(opp.socket,opp.name,true);
  room.players.set(socket.id,{id:socket.id,name:uniqueName(room,cleanName(name,'Player 2')),score:0,ready:true});
  socket.join(room.code);
  io.to(room.code).emit('match:found',{code:room.code});
  ack({matched:true,code:room.code});
  io.to(room.code).emit('room:update',publicRoom(room));
  startGame(room);
 });
 socket.on('queue:leave',()=>leaveQueue(socket.id));
 socket.on('game:start',(_,ack=()=>{})=>{
  const room=[...rooms.values()].find(r=>r.host===socket.id);if(!room)return ack({error:'Only the host can start.'});
  if(room.duel)return ack({error:'Duels start automatically.'});
  if(room.players.size<2)return ack({error:'Invite at least one other player first.'});
  startGame(room);ack({ok:true});
 });
 socket.on('game:answer',({questionId,answer})=>{
  const room=roomOf(socket.id);if(!room||!room.started)return;
  const q=room.questions[room.index];if(!q||q.id!==questionId||room.answers.has(socket.id))return;
  const p=room.players.get(socket.id);if(Number(answer)===q.answer)p.score+=q.points;room.answers.set(socket.id,Number(answer));
  io.to(room.code).emit('game:score',scores(room));
  if(room.answers.size===room.players.size)reveal(room);
 });
 socket.on('game:next',(_,ack=()=>{})=>{
  const room=roomOf(socket.id);if(!room||room.host!==socket.id)return ack({error:'Only the host can continue.'});
  if(room.duel)return ack({error:'The next question comes up automatically.'});
  if(!room.awaitingNext)return ack({error:'Waiting for every player to answer.'});
  advance(room);ack({ok:true});
 });
 socket.on('disconnect',()=>{
  leaveQueue(socket.id);
  for(const [c,r] of rooms){
   if(!r.players.delete(socket.id))continue;
   if(r.players.size===0){clearTimeout(r.timer);rooms.delete(c);continue;}
   if(r.host===socket.id)r.host=r.players.keys().next().value;
   if(r.duel&&r.started){ // a duel cannot continue with one player
    clearTimeout(r.timer);r.started=false;r.awaitingNext=false;
    io.to(c).emit('room:error',{message:'Your opponent left the duel.'});io.to(c).emit('game:ended');
   }else if(r.started&&!r.awaitingNext&&r.answers.size>=r.players.size){reveal(r);}
   io.to(c).emit('room:update',publicRoom(r));
  }
 });
});
const PORT=process.env.PORT||3001;httpServer.listen(PORT,()=>console.log(`J. Cole quiz server listening on ${PORT}`));
