const deleteVotesButton = document.querySelector('#delete-votes-button');
const deleteVotesDialog = document.querySelector('#delete-votes-dialog');
const closeBallotButton = document.querySelector('#close-ballot-button');
const closeBallotDialog = document.querySelector('#close-ballot-dialog');

deleteVotesButton.addEventListener('click', () => deleteVotesDialog.showModal());
closeBallotButton?.addEventListener('click', () => closeBallotDialog.showModal());
