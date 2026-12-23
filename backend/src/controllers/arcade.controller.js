/* ==================================================================
   Arcade leaderboard (signed in):
     GET  /api/arcade/leaderboard   pass holders: top 5 + my rank; others: { registered: false, review }
     POST /api/arcade/score         { score }  my run; only my best is kept
   ================================================================== */
const arcade = require('../services/arcade.service');

const wrap = fn => (req, res, next) => fn(req, res, next).catch(next);

const leaderboard = wrap(async (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json(await arcade.leaderboard(req));
});

const score = wrap(async (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json(await arcade.submit(req));
});

module.exports = { leaderboard, score };
