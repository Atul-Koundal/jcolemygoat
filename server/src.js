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
const code=()=>Array.from({length:5},()=> 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[randomInt(0,32)]).join('');
const publicRoom=r=>({code:r.code,players:[...r.players.values()].map(p=>({id:p.id,name:p.name,score:p.score,ready:p.ready})),started:r.started});
io.on('connection',socket=>{
 socket.on('room:create',({name},ack=()=>{})=>{
  let c=code();while(rooms.has(c))c=code();
  const room={code:c,host:socket.id,players:new Map(),started:false,questions:[],index:0,answers:new Map(),awaitingNext:false};
  room.players.set(socket.id,{id:socket.id,name:String(name||'Host').slice(0,20),score:0,ready:true});
  rooms.set(c,room);socket.join(c);ack({code:c});io.to(c).emit('room:update',publicRoom(room));
 });
 socket.on('room:join',({code:c,name},ack=()=>{})=>{
  const room=rooms.get(String(c||'').toUpperCase());if(!room)return ack({error:'Room not found. Check that code.'});
  if(room.started)return ack({error:'This game has already started.'});
  if(room.players.size>=12)return ack({error:'Room is full (12 players max).'});
  room.players.set(socket.id,{id:socket.id,name:String(name||'Guest').slice(0,20),score:0,ready:true});socket.join(room.code);ack({ok:true});io.to(room.code).emit('room:update',publicRoom(room));
 });
 socket.on('game:start',(_,ack=()=>{})=>{
  const room=[...rooms.values()].find(r=>r.host===socket.id);if(!room)return ack({error:'Only the host can start.'});
  if(room.players.size<2)return ack({error:'Invite at least one other player first.'});
  room.questions=[...bank].sort(()=>Math.random()-.5).slice(0,10);room.index=0;room.started=true;room.answers.clear();room.awaitingNext=false;
  io.to(room.code).emit('game:started',{questions:room.questions.map(({answer,...q})=>q)});io.to(room.code).emit('room:update',publicRoom(room));ack({ok:true});
 });
 socket.on('game:answer',({questionId,answer})=>{
  const room=[...rooms.values()].find(r=>r.players.has(socket.id));if(!room||!room.started)return;
  const q=room.questions[room.index];if(!q||q.id!==questionId||room.answers.has(socket.id))return;
  const p=room.players.get(socket.id);if(Number(answer)===q.answer)p.score+=q.points;room.answers.set(socket.id,Number(answer));
  io.to(room.code).emit('game:score',{players:[...room.players.values()].map(p=>({id:p.id,name:p.name,score:p.score}))});
  if(room.answers.size===room.players.size){
   io.to(room.code).emit('game:reveal',{index:room.index,answer:q.answer,explanation:q.explanation});
   room.awaitingNext=true;
  }
 });
 socket.on('game:next',(_,ack=()=>{})=>{
  const room=[...rooms.values()].find(r=>r.players.has(socket.id));if(!room||room.host!==socket.id)return ack({error:'Only the host can continue.'});
  if(!room.awaitingNext)return ack({error:'Waiting for every player to answer.'});
  if(room.index>=room.questions.length-1){room.started=false;room.awaitingNext=false;io.to(room.code).emit('game:ended');ack({ok:true});return;}
  room.index++;room.answers.clear();room.awaitingNext=false;
  io.to(room.code).emit('game:question',{index:room.index,question:(({answer,...rest})=>rest)(room.questions[room.index])});ack({ok:true});
 });
 socket.on('disconnect',()=>{
  for(const [c,r] of rooms){if(r.players.delete(socket.id)){if(r.players.size===0)rooms.delete(c);else{if(r.host===socket.id)r.host=r.players.keys().next().value;io.to(c).emit('room:update',publicRoom(r));}}}
 });
});
const PORT=process.env.PORT||3001;httpServer.listen(PORT,()=>console.log(`J. Cole quiz server listening on ${PORT}`));
