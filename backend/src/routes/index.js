/* All API routes, mounted under /api by app.js. */
const express = require('express');
const passes = require('../controllers/passes.controller');
const regs = require('../controllers/registrations.controller');
const teams = require('../controllers/teams.controller');
const staff = require('../controllers/staff.controller');
const admin = require('../controllers/admin.controller');
const arcade = require('../controllers/arcade.controller');
const pays = require('../controllers/payments.controller');
const live = require('../services/live.service');
const speedway = require('../controllers/speedway.controller');

const router = express.Router();

router.get('/health', (req, res) => res.json({ ok: true }));

// Live updates: open pages hear "something changed" and load again (Server-Sent Events)
router.get('/live', (req, res, next) => live.stream(req, res).catch(next));

// Passes (prices) and registrations from the Google Forms
router.get('/passes', passes.list);
router.post('/forms/submission', regs.submission);   // Apps Script, X-Form-Secret
router.get('/forms/decisions', regs.decisions);      // Apps Script, X-Form-Secret
router.get('/forms/event-teams', regs.eventTeamLists); // Apps Script, X-Form-Secret: per-event tabs
router.get('/forms/site-payments', regs.sitePayments);              // Apps Script, X-Form-Secret: SITE PAYMENTS tab
router.get('/forms/site-payments/:id/screenshot', regs.sitePaymentShot); // … the screenshot, saved to Drive
router.post('/forms/site-payments/:id/saved', regs.sitePaymentSaved);    // … its Drive link
router.get('/me/registrations', regs.mine);

// Arcade (home page game): leaderboard for pass holders
router.get('/arcade/leaderboard', arcade.leaderboard);
router.post('/arcade/score', arcade.score);

// Syntax Speedway race: players registered for the event, and its organisers
router.get('/speedway/open', speedway.open);
router.get('/speedway/state', speedway.state);
router.get('/speedway/live', speedway.live);
router.post('/speedway/answer', speedway.answer);
router.post('/speedway/road', speedway.road);
router.post('/speedway/card', speedway.card);
router.get('/speedway/control', speedway.control);
router.post('/speedway/control', speedway.act);
router.post('/speedway/questions', speedway.saveQuestion);

// Teams: one team QR; captain invites up to 3; planner per event
router.post('/me/hello', teams.hello);
router.get('/me/teams', teams.myTeams);
router.post('/teams', teams.create);
router.get('/me/invites', teams.myInvites);
router.get('/teams/:team_id', teams.view);
router.patch('/teams/:team_id', teams.rename);
router.post('/teams/:team_id/invite', teams.invite);
router.post('/teams/:team_id/remove', teams.remove);
router.post('/teams/:team_id/accept', teams.accept);
router.post('/teams/:team_id/decline', teams.decline);
router.post('/teams/:team_id/leave', teams.leave);            // anyone not paid for; the captain hands over
router.put('/teams/:team_id/plan', teams.plan);
router.post('/teams/:team_id/cancel-invite', teams.cancelInvite);
router.post('/teams/:team_id/mode', teams.mode);                // { solo }: play alone / with a team
router.post('/teams/:team_id/entries', teams.addEntry);
router.delete('/teams/:team_id/entries/:entry_id', teams.removeEntry);
router.post('/teams/:team_id/payments', teams.createPayment);
router.delete('/teams/:team_id/payments/:payment_id', teams.cancelPayment);
router.post('/teams/:team_id/payments/:payment_id/submit', teams.submitPayment); // { utr, screenshot }
router.get('/teams/:team_id/invite-link', teams.inviteLink);   // captain: link + QR for WhatsApp
router.post('/teams/:team_id/invite-link', teams.inviteLink);  // { reset: true }: a new link, the old one stops
router.post('/join', teams.join);                               // { team_id, code } from an invite link

// Event-day staff: scanner and results
router.get('/staff/me', staff.me);
router.get('/staff/search', staff.search);
router.post('/scan/lookup', staff.lookup);
router.post('/scan/gate', staff.gate);
router.post('/scan/event', staff.event);
router.post('/scan/create-entry', staff.createEntry);
router.post('/scan/undo-event', staff.undoEvent);
router.post('/scan/undo-gate', staff.undoGate);
router.get('/results/:event_id/:round_no', staff.results);
router.post('/results/:event_id/:round_no', staff.setResult);
router.post('/results/:event_id/:round_no/publish', staff.publish);

// Admin
router.get('/admin/overview', admin.overview);
router.get('/admin/staff', admin.listStaff);
router.post('/admin/staff', admin.saveStaff);
router.delete('/admin/staff/:email', admin.deleteStaff);
router.get('/admin/teams', admin.teamList);
router.get('/admin/export.csv', admin.exportCsv);
router.get('/admin/event-teams', admin.eventTeamLists);
router.get('/admin/hackathon', admin.hackathonView);
router.post('/admin/hackathon', admin.hackathonAct);
router.post('/admin/hackathon/statements', admin.statementAdd);          // { file_name, file (base64), title, theme, sponsor }
router.post('/admin/hackathon/statements/:id', admin.statementEdit);     // the same; without a file, only the words change
router.delete('/admin/hackathon/statements/:id', admin.statementRemove);
router.get('/admin/hackathon/statements/:id/file', admin.statementFile);
router.get('/admin/registrations', regs.adminList);
router.post('/admin/registrations/:id/approve', regs.approve);
router.post('/admin/registrations/:id/reject', regs.reject);
router.post('/admin/registrations/:id/reopen', regs.reopen);
router.get('/admin/payments', pays.list);
router.post('/admin/payments/statement', pays.statement);
router.get('/admin/payments/:id/screenshot', pays.shot);
router.post('/admin/payments/:id/approve', pays.approve);
router.post('/admin/payments/:id/reject', pays.reject);
router.post('/admin/payments/:id/reopen', pays.reopen);
router.post('/admin/settings/upi', pays.saveUpi);

module.exports = router;
