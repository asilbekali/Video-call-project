
socket.on('availableOffers', (offers) => {
  createOfferEls(offers);
});


socket.on('newOfferAwaiting', (offers) => {
  createOfferEls(offers);

});

socket.on('answerResponse', (offerObj) => {
  addAnswer(offerObj);
});

socket.on('receivedIceCandidateFromServer', (iceCandidate) => {
  addNewIceCandidate(iceCandidate);
})

socket.on('disconnectOffers', (username) => {
  disconnectFn(username);
});

socket.on('connectedUsers', (data) => {
  disconnectFn(data.user1);
  disconnectFn(data.user2);
});

function createOfferEls(offers){
  const answerEl = document.querySelector('#answer');
  offers.forEach((o) => {
    const newOfferEl = document.createElement('div');
    newOfferEl.id = o.offererUsername;
    newOfferEl.innerHTML = `<button class="btn btn-success btn-user-cal col-1">Answer ${o.offererUsername}</button>`
    newOfferEl.addEventListener('click', () => answerOffer(o));
    answerEl.appendChild(newOfferEl);
  });
};

function disconnectFn(username){
  const data = document.getElementById(username);
  if(data){
    document.getElementById(username).remove();
  }
}
