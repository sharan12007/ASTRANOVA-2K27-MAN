/* ==================================================================
   Hackathon problem statements: files the admin uploads on the ADMIN page.
   They stay hidden from teams until PUBLISH (hackathon_state
   'statements_mode' = released); the hackathon site reads both from the
   shared database and decides what a team may see.
   ================================================================== */
const db = require('../db');
const { HttpError } = require('../utils/errors');

const FILE_MAX = 10 * 1024 * 1024;
const COUNT_MAX = 60;

const ZIP = [0x50, 0x4b, 0x03, 0x04], OLE = [0xd0, 0xcf, 0x11, 0xe0];
// ending → [type, how the file must begin]. Nothing a browser could run (no HTML, no SVG).
const TYPES = {
  pdf: ['application/pdf', [0x25, 0x50, 0x44, 0x46]],
  docx: ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', ZIP],
  pptx: ['application/vnd.openxmlformats-officedocument.presentationml.presentation', ZIP],
  doc: ['application/msword', OLE],
  ppt: ['application/vnd.ms-powerpoint', OLE],
  png: ['image/png', [0x89, 0x50, 0x4e, 0x47]],
  jpg: ['image/jpeg', [0xff, 0xd8, 0xff]],
  jpeg: ['image/jpeg', [0xff, 0xd8, 0xff]]
};

const line = (v, max) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, max);

function words(b) {
  const title = line(b.title, 140);
  if (!title) throw new HttpError(400, 'title: please write a title');
  return [title, line(b.theme, 60), line(b.sponsor, 80), String(b.description == null ? '' : b.description).trim().slice(0, 2000)];
}

// { file_name, file: base64 } → a checked file
function readFile(b) {
  const name = line(b.file_name, 150).replace(/[\\/]/g, '_');
  const type = TYPES[(/\.([a-z]+)$/i.exec(name) || ['', ''])[1].toLowerCase()];
  if (!type) throw new HttpError(400, `${name || 'file'}: upload a PDF, Word, PowerPoint, PNG or JPG file`);
  const data = Buffer.from(String(b.file || ''), 'base64');
  if (!data.length) throw new HttpError(400, `${name}: the file is empty`);
  if (data.length > FILE_MAX) throw new HttpError(400, `${name}: at most 10 MB`);
  if (!type[1].every((x, i) => data[i] === x)) throw new HttpError(400, `${name}: this file is damaged or is not what its name says`);
  return { name, type: type[0], data };
}

const saveData = (c, id, data) => c.query(
  `insert into hackathon_statement_files (statement_id, data) values ($1, $2)
   on conflict (statement_id) do update set data = excluded.data`, [id, data]);

async function list() {
  return (await db.query(
    `select id, title, theme, sponsor, description, file_name, file_size, updated_at from hackathon_statements order by id`)).rows;
}

async function add(body, email) {
  const b = body || {};
  const f = readFile(b);
  const w = words(b);
  return db.tx(async c => {
    await db.lockName(c, 'hackathon_statements');
    // Never a number a team has already submitted for, even if that statement was deleted.
    const { rows } = await c.query(
      `select id from hackathon_statements union select statement_id from hackathon_submissions`);
    const nums = rows.map(r => /^PS-(\d+)$/.exec(r.id)).filter(Boolean).map(m => Number(m[1]));
    const count = (await c.query('select count(*)::int as n from hackathon_statements')).rows[0].n;
    if (count >= COUNT_MAX) throw new HttpError(409, `at most ${COUNT_MAX} problem statements`);
    const id = 'PS-' + String(Math.max(0, ...nums) + 1).padStart(2, '0');
    await c.query(
      `insert into hackathon_statements (id, title, theme, sponsor, description, file_name, file_type, file_size, created_by)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9)`, [id, ...w, f.name, f.type, f.data.length, email]);
    await saveData(c, id, f.data);
    return { id, file_name: f.name };
  });
}

async function edit(id, body) {
  const b = body || {};
  const w = words(b);
  const f = b.file ? readFile(b) : null;
  return db.tx(async c => {
    const r = await c.query(
      `update hackathon_statements set title = $2, theme = $3, sponsor = $4, description = $5, updated_at = now() where id = $1`, [id, ...w]);
    if (!r.rowCount) throw new HttpError(404, 'this problem statement was deleted');
    if (f) {
      await c.query('update hackathon_statements set file_name = $2, file_type = $3, file_size = $4 where id = $1', [id, f.name, f.type, f.data.length]);
      await saveData(c, id, f.data);
    }
    return { id, file_name: f ? f.name : undefined };
  });
}

async function remove(id) {
  const { rows } = await db.query('delete from hackathon_statements where id = $1 returning file_name', [id]);
  if (!rows[0]) throw new HttpError(404, 'this problem statement was already deleted');
  return { id, file_name: rows[0].file_name };
}

async function file(id) {
  const { rows } = await db.query(
    `select s.file_type, f.data from hackathon_statements s join hackathon_statement_files f on f.statement_id = s.id where s.id = $1`, [id]);
  if (!rows[0]) throw new HttpError(404, 'no such file');
  return rows[0];
}

module.exports = { list, add, edit, remove, file };
