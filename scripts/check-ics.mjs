#!/usr/bin/env node
import fs from 'node:fs';

const filePath = process.argv[2];
if (!filePath) {
  console.error('Usage: node scripts/check-ics.mjs <path-to-file.ics>');
  process.exit(2);
}

const raw = fs.readFileSync(filePath, 'utf8');
const hasCrlf = raw.includes('\r\n');
const physicalLines = raw.replace(/\r\n/g, '\n').split('\n');
const longLines = physicalLines.filter((l) => Buffer.byteLength(l, 'utf8') > 75);

const unfolded = raw.replace(/\r?\n[ \t]/g, '');
const logicalLines = unfolded
  .replace(/\r\n/g, '\n')
  .split('\n')
  .map((l) => l.trimEnd())
  .filter(Boolean);

const errors = [];
const warnings = [];

if (!logicalLines.some((l) => l.toUpperCase() === 'BEGIN:VCALENDAR')) {
  errors.push('Missing BEGIN:VCALENDAR');
}
if (!logicalLines.some((l) => l.toUpperCase() === 'END:VCALENDAR')) {
  errors.push('Missing END:VCALENDAR');
}
if (!hasCrlf) {
  warnings.push('Uses LF instead of RFC 5545 CRLF line endings');
}
if (longLines.length > 0) {
  warnings.push(`${longLines.length} physical line(s) exceed 75 UTF-8 octets without folding`);
}

let inEvent = false;
let cur = null;
let count = 0;

function parseStamp(v) {
  const m = v.match(/(\d{8})(?:T(\d{6}))?/);
  return m ? `${m[1]}${m[2] || '000000'}` : '';
}

for (const line of logicalLines) {
  const u = line.toUpperCase();
  if (u === 'BEGIN:VEVENT') {
    inEvent = true;
    count += 1;
    cur = { index: count, summary: '', dtstart: '', dtend: '', hasUid: false, hasStamp: false };
    continue;
  }
  if (u === 'END:VEVENT') {
    if (!inEvent || !cur) {
      errors.push('Orphan END:VEVENT');
      continue;
    }
    if (!cur.dtstart) errors.push(`Event #${cur.index} missing DTSTART`);
    if (!cur.hasUid) warnings.push(`Event #${cur.index} missing UID`);
    if (!cur.hasStamp) warnings.push(`Event #${cur.index} missing DTSTAMP`);
    const s = parseStamp(cur.dtstart);
    const e = parseStamp(cur.dtend);
    if (s && e && e < s) {
      errors.push(`Event #${cur.index} ("${cur.summary}") has DTEND (${cur.dtend}) before DTSTART (${cur.dtstart})`);
    }
    inEvent = false;
    cur = null;
    continue;
  }
  if (inEvent && cur) {
    const idx = line.indexOf(':');
    if (idx > 0) {
      const key = line.slice(0, idx).split(';')[0].toUpperCase();
      const val = line.slice(idx + 1).trim();
      if (key === 'SUMMARY') cur.summary = val;
      if (key === 'DTSTART') cur.dtstart = val;
      if (key === 'DTEND') cur.dtend = val;
      if (key === 'UID') cur.hasUid = true;
      if (key === 'DTSTAMP') cur.hasStamp = true;
    }
  }
}

if (inEvent) errors.push('Unclosed VEVENT block');
if (count === 0) errors.push('No VEVENT blocks found');

console.log(`Checked ${filePath}: ${count} event(s), ${errors.length} error(s), ${warnings.length} warning(s)`);
for (const e of errors) console.log(`  ERROR: ${e}`);
for (const w of warnings) console.log(`  WARN : ${w}`);
process.exit(errors.length > 0 ? 1 : 0);
