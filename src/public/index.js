const username = "Rob-" + Math.floor(Math.random() * 100000);
const password = "x";
document.querySelector("#user-name").innerHTML = username;
const answerEl = document.getElementById("answer");

const socket = io.connect("http://localhost:3000/", {
  auth: {
    username,
    password,
  },
});

const localVideoEl = document.querySelector("#local-video");
const remoteVideoEl = document.querySelector("#remote-video");
const hangupBtn = document.querySelector("#hangup");

let localStream;
let remoteStream;
let peerConnection;
let didOfer = false;

let peerConfiguretion = {
  iceServers: [
    {
      urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"],
    },
  ],
};

const call = async (e) => {
  await fetchUserMedia();
  await createPeerConnection();
  try {
    const offer = await peerConnection.createOffer();
    peerConnection.setLocalDescription(offer);
    didOfer = true;
    socket.emit("newOffer", offer);
  } catch (error) {
    console.log(error);
  }
};

const answerOffer = async (offerObj) => {
  await fetchUserMedia();
  await createPeerConnection(offerObj);
  const answer = await peerConnection.createAnswer({});
  await peerConnection.setLocalDescription(answer);

  offerObj.answer = answer;

  const buttons = answerEl.querySelectorAll("button");
  buttons.forEach((btn) => {
    btn.remove();
  });

  const offerIceCandidates = await socket.emitWithAck("newAnswer", offerObj);
  offerIceCandidates.forEach((c) => {
    peerConnection.addIceCandidate(c);
  });
};

const addAnswer = async (offerObj) => {
  await peerConnection.setRemoteDescription(offerObj.answer);
  const buttons = answerEl.querySelectorAll("button");
  buttons.forEach((btn) => {
    btn.remove();
  });
};

const createPeerConnection = (offerObj) => {
  return new Promise(async (resolve, reject) => {
    peerConnection = await new RTCPeerConnection(peerConfiguretion);
    remoteStream = new MediaStream();
    remoteVideoEl.srcObject = remoteStream;

    localStream.getTracks().forEach((track) => {
      peerConnection.addTrack(track, localStream);
    });

    // peerConnection.addEventListener("signalingstatechange", (event) => {
    //   console.log(event);
    //   console.log(peerConnection.signalingState);
    // });

    peerConnection.addEventListener("icecandidate", (e) => {
      if (e.candidate) {
        socket.emit("sendIceCandidateToSignalingServer", {
          iceCandidate: e.candidate,
          iceUsername: username,
          didOfer,
        });
      }
    });

    peerConnection.addEventListener("track", (e) => {
      console.log("Got a track from the other peer!! How excting");
      e.streams[0].getTracks().forEach((track) => {
        remoteStream.addTrack(track, remoteStream);
        console.log("Here's an exciting moment... fingers cross");
      });
    });

    if (offerObj) {
      await peerConnection.setRemoteDescription(offerObj.offer);
    }

    resolve();
  });
};

const fetchUserMedia = () => {
  return new Promise(async (resolve, reject) => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: true,
      });

      localVideoEl.srcObject = stream;
      localStream = stream;
      resolve();
    } catch (error) {
      reject();
    }
  });
};

const addNewIceCandidate = (iceCandidate) => {
  peerConnection.addIceCandidate(iceCandidate);
};

document.querySelector("#call").addEventListener("click", call);

const hangup = () => {
  if (peerConnection) {
    peerConnection.close();
    peerConnection = null;
  }

  if (localStream) {
    localStream.getTracks().forEach((track) => track.stop());
    localVideoEl.srcObject = null;
  }

  if (remoteVideoEl.srcObject) {
    remoteVideoEl.srcObject.getTracks().forEach((track) => track.stop());
    remoteVideoEl.srcObject = null;
  }

  remoteStream = null;
  localStream = null;
  didOfer = false;

  socket.emit("hungUpPhone", { username: username });

  console.log("Connection has been closed");
};

hangupBtn.addEventListener("click", hangup);

socket.on("answerUserHangup", (str) => {

  if (peerConnection) {
    peerConnection.close();
    peerConnection = null;
  }

  if (remoteVideoEl.srcObject) {
    remoteVideoEl.srcObject.getTracks().forEach((track) => track.stop());
    remoteVideoEl.srcObject = null;
  }

  remoteStream = null;
  didOfer = false;
});
