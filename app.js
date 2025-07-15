const express = require('express');
const http = require('http')
const cors = require('cors');
const path = require('path');
const { Server } = require('socket.io'); 
const app = express(); 
const server = http.createServer(app);
const io = new Server(server, { 
  cors: {
    origin: "*", 
    methods: ["GET", "POST"]
  }
});

app.use(express.json()); 
app.use(express.urlencoded({extended: true}));

app.use(express.static(path.join(__dirname, "public")));

app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

const users = {}; 
let connectedUsersCount = 0;
io.on("connection", socket => {
  console.log(`User connected: ${socket.id}`);

  if (connectedUsersCount < 2) {
    users[socket.id] = socket;
    connectedUsersCount++;

    if (connectedUsersCount === 2) {
      const userIds = Object.keys(users);
      const initiatorId = userIds[0];
      const recipientId = userIds[1];

      users[initiatorId].emit('you-are-initiator', { targetPeerId: recipientId });

    }
  } else { 
    socket.emit('call-unavailable', 'Another call is in progress. Please try again later.'); // Xato xabari yuborish
    socket.disconnect();
    return;
  }

  socket.on("offer", ({ offer, targetSocketId }) => {
    if (users[targetSocketId]) {
      console.log(`Offer from ${socket.id} to ${targetSocketId}`);
      // ASOSIY TUZATISH: xabarni faqat maqsadli foydalanuvchiga yuborish
      io.to(targetSocketId).emit("offer", { offer, senderSocketId: socket.id });
    } else {
      console.warn(`Target socket ${targetSocketId} not found for offer from ${socket.id}`);
    }
  });

  socket.on("answer", ({ answer, targetSocketId }) => { // "answer" hodisasini qabul qilish
    // Javobni faqat ko'rsatilgan maqsadli soketga yuborish
    if (users[targetSocketId]) {
      console.log(`Answer from ${socket.id} to ${targetSocketId}`);
      // ASOSIY TUZATISH: xabarni faqat maqsadli foydalanuvchiga yuborish
      io.to(targetSocketId).emit("answer", { answer, senderSocketId: socket.id });
    } else {
      console.warn(`Target socket ${targetSocketId} not found for answer from ${socket.id}`);
    }
  });

  socket.on("ice-candidate", ({ candidate, targetSocketId }) => { // "ice-candidate" hodisasini qabul qilish
    // ICE kandidatini faqat ko'rsatilgan maqsadli soketga yuborish
    if (users[targetSocketId]) {
      console.log(`ICE candidate from ${socket.id} to ${targetSocketId}`);
      // ASOSIY TUZATISH: xabarni faqat maqsadli foydalanuvchiga yuborish
      io.to(targetSocketId).emit("ice-candidate", { candidate, senderSocketId: socket.id });
    } else {
      console.warn(`Target socket ${targetSocketId} not found for ICE candidate from ${socket.id}`);
    }
  });

  socket.on("disconnect", () => { // Foydalanuvchi uzilganda ishlaydigan hodisa
    console.log(`User disconnected: ${socket.id}`);
    delete users[socket.id]; // Uzilgan foydalanuvchini 'users' ob'ektidan olib tashlash
    connectedUsersCount--;

    // Agar faqat bitta foydalanuvchi qolsa, qolganiga xabar berish
    if (connectedUsersCount === 1) {
      const remainingSocketId = Object.keys(users)[0];
      if (remainingSocketId) {
        users[remainingSocketId].emit('user-disconnected', socket.id); // Kim uzilganini qolganiga xabar berish
      }
    }
    // Agar hech kim qolmasa, konsolga xabar
    if (connectedUsersCount === 0) {
        console.log('All users disconnected. Call ended.');
    }
  });
});

module.exports = server; // Server ob'ektini eksport qilish