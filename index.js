const socket = io();

const localVideo = document.querySelector("#localVideo");
const remoteVideo = document.getElementById("remoteVideo");
let peer;
let remoteSocketId = null;

socket.on('you-are-initiator', async({ targetPeerId }) => {
  console.log('You are the initiator, sending offer to:', targetPeerId);
  remoteSocketId = targetPeerId; // Kimga offer yuborishni belgilaymiz
  await createOffer(); // Offer yaratish funksiyasini chaqirish
});

socket.on('user-disconnected', (disconnectedSocketId) => {
  if (disconnectedSocketId === remoteSocketId) { // Agar uzilgan foydalanuvchi bizning peerimiz bo'lsa
    console.log('Your peer disconnected!');
    remoteVideo.srcObject = null; // Uzoqdagi videoni tozalash
    if (peer) { // PeerConnection mavjudligini tekshirish
      peer.close(); // RTCPeerConnection ni yopish
      peer = null; // Peer ob'ektini nullga qaytarish
    }
    remoteSocketId = null; // remoteSocketId ni tozalash
    console.log('Call ended.');
  }
});

navigator.mediaDevices.getUserMedia({ video: true, audio: true })
  .then(stream => {
    localVideo.srcObject = stream; 

    peer = new RTCPeerConnection();

    stream.getTracks().forEach(track => {
      peer.addTrack(track, stream);
    });

    peer.onicecandidate = event => {
      if (event.candidate && remoteSocketId) { // Agar kandidat topilsa va remoteSocketId mavjud bo'lsa
        socket.emit("ice-candidate", { candidate: event.candidate, targetSocketId: remoteSocketId }); // Server orqali remote peer ga yuborish
      }
    };

    // Boshqa foydalanuvchidan stream kelganda
    peer.ontrack = event => {
      const [remoteStream] = event.streams; // Kelgan streamni olish
      remoteVideo.srcObject = remoteStream; // Uzoqdagi videoni remote video elementiga ko'rsatish
    };
  })
  .catch(error => { // Media qurilmalariga kirishda xato bo'lsa
    console.error("Error accessing media devices:", error);
  });

// Offer yaratish funksiyasi (faqat initiator tomonidan chaqiriladi)
async function createOffer() {
  try {
    const offer = await peer.createOffer(); // WebRTC offer yaratish
    await peer.setLocalDescription(offer); // O'zimizning mahalliy tavsifimizni o'rnatish
    socket.emit("offer", { offer: peer.localDescription, targetSocketId: remoteSocketId }); // Server orqali remote peer ga offer yuborish
    console.log('Offer sent to:', remoteSocketId);
  } catch (error) {
    console.error('Error creating or sending offer:', error);
  }
}

// Kelayotgan offerlarni qabul qilish (faqat recipient tomonidan chaqiriladi)
socket.on("offer", async ({ offer, senderSocketId }) => {
  console.log('Received offer from:', senderSocketId);
  remoteSocketId = senderSocketId; // Yuboruvchini bizning uzoqdagi peer deb belgilaymiz

  // Agar PeerConnection allaqachon mavjud bo'lsa, uni yopib, yangisini yaratish
  // Bu qo'ng'iroqni qayta boshlash yoki bir nechta qo'ng'iroq holatlarini boshqarish uchun muhim
  if (peer && peer.connectionState !== 'closed') {
    console.log('Closing existing peer connection before accepting new offer.');
    peer.close();
    peer = null; // Eski peer ni nullga sozlash
  }

  if (!peer) { // Agar PeerConnection mavjud bo'lmasa (yoki yangilangan bo'lsa), yangisini yaratish
      peer = new RTCPeerConnection();
      // O'z streamimizni yangi PeerConnection ga qayta qo'shish
      const currentLocalStream = localVideo.srcObject;
      if (currentLocalStream) {
          currentLocalStream.getTracks().forEach(track => {
              peer.addTrack(track, currentLocalStream);
          });
      } else {
          // Agar local stream hali yuklanmagan bo'lsa, uni qayta yuklash
          const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
          localVideo.srcObject = stream;
          stream.getTracks().forEach(track => {
              peer.addTrack(track, stream);
          });
      }

      // Yangi PeerConnection uchun onicecandidate va ontrack ni qayta sozlash
      peer.onicecandidate = event => {
          if (event.candidate && remoteSocketId) {
              socket.emit("ice-candidate", { candidate: event.candidate, targetSocketId: remoteSocketId });
          }
      };
      peer.ontrack = event => {
          const [remoteStream] = event.streams;
          remoteVideo.srcObject = remoteStream;
      };
  }

  try {
    await peer.setRemoteDescription(offer); // Remote peer'dan kelgan offerni o'rnatish
    const answer = await peer.createAnswer(); // Javob yaratish
    await peer.setLocalDescription(answer); // O'zimizning mahalliy javobimizni o'rnatish
    socket.emit("answer", { answer: peer.localDescription, targetSocketId: senderSocketId }); // Server orqali remote peer ga javob yuborish
    console.log('Answer sent to:', senderSocketId);
  } catch (error) {
    console.error('Error handling offer:', error);
  }
});

// Kelayotgan javoblarni qabul qilish (faqat initiator tomonidan chaqiriladi)
socket.on("answer", ({ answer, senderSocketId }) => {
  console.log('Received answer from:', senderSocketId);
  // Javobni faqat siz offer yuborgan peer'dan kelganligini tekshirish
  if (senderSocketId === remoteSocketId && peer && peer.localDescription) {
    peer.setRemoteDescription(answer) // Remote peer'dan kelgan javobni o'rnatish
      .catch(e => console.error('Error setting remote description for answer:', e));
  }
});

// Kelayotgan ICE kandidatlarini qabul qilish
socket.on("ice-candidate", ({ candidate, senderSocketId }) => {
  console.log('Received ICE candidate from:', senderSocketId);
  // Kandidatni siz ulangan peer'dan kelganligini tekshirish
  if (senderSocketId === remoteSocketId && peer && peer.remoteDescription) {
    peer.addIceCandidate(new RTCIceCandidate(candidate)) // Kandidatni PeerConnection ga qo'shish
      .catch(e => console.error('Error adding received ICE candidate:', e));
  }
});