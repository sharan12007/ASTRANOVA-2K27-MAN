/* ==================================================================
   Syntax Speedway race (signed in; the service checks who may do what):
     GET  /api/speedway/open       (no sign-in) { open, racing }: open is false during the team test
     GET  /api/speedway/state      my gate; with a place in the race also cars, feed, my hand and question
     GET  /api/speedway/live       the same as a stream, then every change
     POST /api/speedway/answer     { question, heat, answer }
     POST /api/speedway/road       { question, heat, go: clue|detour|gamble } or { question, heat, pick }: the Crossroads
     POST /api/speedway/card       { do: buy|play|drop, card, target }
   Organisers (admins and the event's coordinators):
     GET  /api/speedway/control    everything, with the questions and their answers
     POST /api/speedway/control    { action: open|start|hold|pause|resume|extend|end|cut|shop|sale|car|reset|testers|test, … }
     POST /api/speedway/questions  save, move or delete a question, or load a file of them
   ================================================================== */
const speedway = require('../services/speedway.service');

const json = fn => (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  fn(req).then(out => res.json(out)).catch(next);
};

module.exports = {
  open: json(speedway.isOpen),
  state: json(speedway.state),
  live: (req, res, next) => speedway.stream(req, res).catch(next),
  answer: json(speedway.answer),
  road: json(speedway.road),
  card: json(speedway.card),
  control: json(speedway.control),
  act: json(speedway.act),
  saveQuestion: json(speedway.saveQuestion)
};
