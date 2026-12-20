/**
 * Rebuilds README.md from HireOrbit's live fresher jobs.
 *
 *   node scripts/update.mjs
 *
 * Runs every morning in GitHub Actions. Reads the public jobs list a page at a time,
 * with a pause between pages, and writes one table per kind of work. Jobs from
 * Himalayas are left out: its terms ask that its jobs are not passed on to other lists.
 */
import { writeFileSync } from 'node:fs';

const API = 'https://api-candidate.hireorbit.net/api/v1/fresher-jobs';
const SITE = 'https://hireorbit.net';
const UTM = 'utm_source=github&utm_medium=readme&utm_campaign=fresher-jobs-list';

const SECTIONS = [
  { title: '💻 Tech jobs and internships', note: 'Software, data, design, product and core engineering.', roles: ['software', 'data', 'design', 'product', 'core_engineering'] },
  {
    title: '📈 Non-tech jobs and internships',
    note: 'Sales, marketing, HR, finance, operations, support and content. Good for B.Com, BBA, BA and B.Sc freshers.',
    roles: ['sales', 'marketing', 'hr', 'finance', 'operations', 'support', 'content'],
  },
  { title: '🏥 Healthcare, teaching and more', note: 'Everything else that is open to freshers.', roles: null },
];
const TYPE = { internship: 'Internship', full_time: 'Full-time', apprenticeship: 'Apprenticeship', contract: 'Contract' };

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchAll() {
  const jobs = [];
  for (let page = 0; page <= 50; page++) {
    const res = await fetch(`${API}?page=${page}`, { headers: { 'User-Agent': 'fresher-jobs-india-list' } });
    if (!res.ok) throw new Error(`Jobs API ${res.status} on page ${page}`);
    const body = await res.json();
    jobs.push(...body.jobs);
    if (body.jobs.length < body.pageSize || jobs.length >= body.total) break;
    await sleep(1500);
  }
  return jobs;
}

const cell = (s) => String(s ?? '').replace(/\|/g, '/').replace(/\s+/g, ' ').trim();
const istDay = (d) => new Date(new Date(d).getTime() + 330 * 60_000);
const fmt = (d) => istDay(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });

function place(j) {
  const cities = (j.locations ?? []).filter((c) => c && c !== 'India').slice(0, 2);
  if (j.workMode === 'remote') return cities.length ? `Remote · ${cities.join(', ')}` : 'Remote';
  return cities.length ? cities.join(', ') : 'India';
}

function row(j, now) {
  const isNew = now - new Date(j.addedAt).getTime() < 2 * 24 * 3600 * 1000;
  const link = `${SITE}/fresher-jobs/${j.id}?${UTM}`;
  const pay = j.pay ? cell(j.pay) : '—';
  return `| **${cell(j.company)}** | [${cell(j.title)}](${link})${isNew ? ' 🆕' : ''} | ${cell(place(j))} | ${TYPE[j.type] ?? '—'} | ${pay} | ${fmt(j.addedAt)} |`;
}

function table(jobs, now) {
  return ['| Company | Role | Location | Type | Pay | Added |', '| --- | --- | --- | --- | --- | --- |', ...jobs.map((j) => row(j, now))].join('\n');
}

function readme(all, now) {
  const jobs = all
    .filter((j) => j.open !== false && j.sourceLabel !== 'Himalayas')
    .sort((a, b) => new Date(b.addedAt) - new Date(a.addedAt));
  const used = new Set();
  const parts = [];
  for (const s of SECTIONS) {
    const list = jobs.filter((j) => !used.has(j.id) && (s.roles ? s.roles.includes(j.role) : true));
    list.forEach((j) => used.add(j.id));
    if (!list.length) continue;
    parts.push(`## ${s.title} (${list.length})\n\n${s.note}\n\n${table(list, now)}`);
  }
  const fresh = jobs.filter((j) => now - new Date(j.addedAt).getTime() < 2 * 24 * 3600 * 1000).length;
  const today = istDay(now).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

  return `# Fresher jobs and internships in India

**${jobs.length} open jobs and internships for freshers** · ${fresh} added in the last 2 days · updated ${today}

Off-campus jobs and internships open to freshers in India, gathered every day from company career pages and job sites. Closed jobs and listings with scam signs are left out. Tap a role for the full job description and the link to apply.

- 🔔 **New jobs on Telegram, 3 times a day:** [Tech jobs](https://t.me/hireorbit_tech_jobs) · [Non-tech jobs](https://t.me/hireorbit_nontech_jobs)
- 📄 **Will your resume get shortlisted?** [Check it free against any job](${SITE}/resume-check?${UTM}), like an ATS does
- 🔎 **Filter by city, role and batch:** [hireorbit.net/fresher-jobs](${SITE}/fresher-jobs?${UTM})

> **No fee, ever.** A real job never asks you to pay for a form, training or "registration". If a job here asks for money, open it and tap **Fake / asks for money**, and we take it down.

${parts.join('\n\n')}

---

**How this list is made.** HireOrbit reads company career pages and job sites every night, keeps the openings a fresher can apply to, and takes a job down when it closes or its last date passes. This file is rebuilt from that list every morning.

⭐ **Star this repo** to keep it handy, and share it with your batch.
`;
}

const now = Date.now();
const jobs = await fetchAll();
if (jobs.length < 50) throw new Error(`Only ${jobs.length} jobs came back; keeping the old list`);
writeFileSync('README.md', readme(jobs, now));
console.log(`README.md: ${jobs.length} jobs read`);
