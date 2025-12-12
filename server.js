// Minimal Express + Socket.IO server (starter)
// This server manages rooms and forwards game events.
// For full game logic (UNO/Ludo) see server-side scaffolds in the project canvas.
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static(path.join(__dirname, 'public')));

const rooms = {}; // in-memory rooms

function makeId(len = 6) {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let s = '';
  for (let i = 0; i < len; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return s;
}

io.on('connection', socket => {
  console.log('conn', socket.id);

  socket.on('createRoom', ({ name }, cb) => {
    const roomId = makeId(6);
    const maxPlayers = 20;
    rooms[roomId] = { roomId, hostId: socket.id, game: null, players: [], state: {}, maxPlayers };
    socket.join(roomId);
    const player = { id: socket.id, name: name || 'Host' };
    rooms[roomId].players.push(player);
    socket.data.roomId = roomId;
    socket.data.playerName = player.name;
    io.to(roomId).emit('roomUpdate', rooms[roomId]);
    cb && cb({ roomId });
  });

  socket.on('joinRoom', ({ roomId, name }, cb) => {
    const room = rooms[roomId];
    if (!room) return cb && cb({ error: 'Room not found' });
    if (room.players.length >= (room.maxPlayers || 20)) return cb && cb({ error: 'Room is full' });
    socket.join(roomId);
    const player = { id: socket.id, name: name || 'Player' };
    rooms[roomId].players.push(player);
    socket.data.roomId = roomId;
    socket.data.playerName = player.name;
    io.to(roomId).emit('roomUpdate', rooms[roomId]);
    cb && cb({ ok: true });
  });

  socket.on('leaveRoom', (_, cb) => {
    const roomId = socket.data.roomId;
    if (!roomId || !rooms[roomId]) return cb && cb({ ok: true });
    rooms[roomId].players = rooms[roomId].players.filter(p => p.id !== socket.id);
    socket.leave(roomId);
    if (rooms[roomId].hostId === socket.id) {
      const next = rooms[roomId].players[0];
      rooms[roomId].hostId = next ? next.id : null;
    }
    io.to(roomId).emit('roomUpdate', rooms[roomId]);
    if (rooms[roomId].players.length === 0) delete rooms[roomId];
    cb && cb({ ok: true });
  });

  socket.on('selectGame', ({ roomId, game }, cb) => {
    const room = rooms[roomId];
    if (!room) return cb && cb({ error: 'Room not found' });
    if (room.hostId !== socket.id) return cb && cb({ error: 'Only host can select the game' });
    room.game = game;
    io.to(roomId).emit('roomUpdate', rooms[roomId]);
    cb && cb({ ok: true });
  });

  socket.on('gameEvent', payload => {
    const roomId = socket.data.roomId;
    if (!roomId) return;
    const room = rooms[roomId];
    if (!room) return;
    // Forward to room (server-side logic can be added per game)
    io.to(roomId).emit('gameEvent', payload);
  });

  socket.on('disconnect', () => {
    const roomId = socket.data.roomId;
    if (roomId && rooms[roomId]) {
      rooms[roomId].players = rooms[roomId].players.filter(p => p.id !== socket.id);
      if (rooms[roomId].hostId === socket.id) {
        const next = rooms[roomId].players[0];
        rooms[roomId].hostId = next ? next.id : null;
      }
      io.to(roomId).emit('roomUpdate', rooms[roomId]);
      if (rooms[roomId].players.length === 0) delete rooms[roomId];
    }
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log('listening on', PORT));
