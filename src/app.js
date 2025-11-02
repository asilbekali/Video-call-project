const express = require("express");
const https = require("https");
const fs = require("fs");
const path = require("path");
const http = require("http");
const { Server } = require("socket.io");
const socketio = require("socket.io");
const app = express();

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, "public")));

const keyPath = path.join(process.cwd(), "cert.key");
const certPath = path.join(process.cwd(), "cert.crt");
const key = fs.readFileSync(keyPath);
const cert = fs.readFileSync(certPath);

const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"],
  },
});

const offers = [];
const connectedSockets = [];

app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

io.on("connection", (socket) => {
  const username = socket.handshake.auth.username;
  const password = socket.handshake.auth.password;

  socket.on("disconnect", (reason) => {
    console.log(reason, `tark etdi ${username}`);

    const deleteConnected = connectedSockets.findIndex(
      (s) => s.socketId === socket.id
    );
    if (deleteConnected !== -1) {
      connectedSockets.splice(deleteConnected, 1);
    }

    const deleteOffer = offers.findIndex((of) => of.socketId === socket.id);
    if (deleteOffer !== -1) {
      offers.splice(deleteOffer, 1);
    }

    socket.broadcast.emit("disconnectOffers", username);
  });

  if (password !== "x") {
    socket.disconnect(true);
    return;
  }

  connectedSockets.push({
    socketId: socket.id,
    username,
  });

  if (offers.length) {
    const newOffers = offers.filter((of) => !of.answererUsername);
    socket.emit("availableOffers", newOffers);
  }

  socket.on("newOffer", (newOffer) => {
    offers.push({
      offererUsername: username,
      offer: newOffer,
      offerIceCandidates: [],
      answererUsername: null,
      answer: null,
      answererIceCandidates: [],
      socketId: socket.id,
    });

    socket.broadcast.emit("newOfferAwaiting", offers.slice(-1));
  });

  socket.on("newAnswer", (offerObj, ackFunction) => {
    const socketToAnswer = connectedSockets.find(
      (s) => s.username === offerObj.offererUsername
    );
    if (!socketToAnswer) {
      console.log("No matching socket");
      return;
    }

    const socketIdToAnswer = socketToAnswer.socketId;

    const offerToUpdate = offers.find(
      (o) => o.offererUsername === offerObj.offererUsername
    );
    if (!offerToUpdate) {
      console.log("No OfferToUpdate");
      return;
    }

    ackFunction(offerToUpdate.offerIceCandidates);
    offerToUpdate.answer = offerObj.answer;
    offerToUpdate.answererUsername = username;

    // ✅ TUZATILGAN QISM — endi xatolik chiqmaydi
    const foundUser = offers.find(
      (offer) => offer.answererUsername === username
    );
    if (foundUser) {
      foundUser.answererUsername = offerToUpdate.offererUsername;
    }

    io.emit("connectedUsers", {
      user1: offerToUpdate.answererUsername,
      user2: offerToUpdate.offererUsername,
    });

    socket.to(socketIdToAnswer).emit("answerResponse", offerToUpdate);
  });

  socket.on("sendIceCandidateToSignalingServer", (iceCandidateObj) => {
    const { didOfer, iceUsername, iceCandidate } = iceCandidateObj;

    if (didOfer) {
      const offerInOffers = offers.find(
        (o) => o.offererUsername === iceUsername
      );

      if (offerInOffers) {
        offerInOffers.offerIceCandidates.push(iceCandidate);

        if (offerInOffers.answererUsername) {
          const socketToSendTo = connectedSockets.find(
            (s) => s.username === offerInOffers.answererUsername
          );

          if (socketToSendTo) {
            socket
              .to(socketToSendTo.socketId)
              .emit("receivedIceCandidateFromServer", iceCandidate);
          } else {
            console.log("Ice candidate recieved but could not find answerer");
          }
        }
      }
    } else {
      const offerInOffers = offers.find(
        (o) => o.answererUsername === iceUsername
      );
      if (!offerInOffers) {
        console.log("no offers available");
        return;
      }

      const socketToSendTo = connectedSockets.find(
        (s) => s.username === offerInOffers.offererUsername
      );

      if (socketToSendTo) {
        socket
          .to(socketToSendTo.socketId)
          .emit("receivedIceCandidateFromServer", iceCandidate);
      } else {
        console.log("Ice candidate recieved but could not find offerer");
      }
    }
  });

  socket.on("hungUpPhone", (data) => {
    let sokketIdAnswer;

    const index = offers.findIndex(
      (item) => item.offererUsername === data.username
    );

    if (index !== -1) {
      offers.forEach((item) => {
        if (item.offererUsername == offers[index].answererUsername) {
          item.answererUsername = null;
          sokketIdAnswer = item.socketId;
        }
      });

      console.log(sokketIdAnswer);
      socket.to(sokketIdAnswer).emit("answerUserHangup", "check");
      offers.splice(index, 1);
    }
  });
});

module.exports = server;
