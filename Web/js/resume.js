import { save, load } from '../lamp-game.js';

// Lamp: the player character's résumé (DESIGN.md), kept between plays: the shifts they've worked (in all, and in each
// job), who they work for, and their record (rob-pedestrian.js, rob-store.js, gun.js add to it). `review` is the
// hiring decision for a job (jobs.js, job-application.js): a chance from the job's tier, experience raising it and
// the record lowering it, with a few flat noes.

const TIERS = {
  entry: { base: 0.85, wants: 0, says: 'No experience needed' },
  skilled: { base: 0.55, wants: 2, says: 'Some experience wanted (2+ shifts)' },
  trusted: { base: 0.4, wants: 5, says: '5+ shifts and a clean record' }
};
const CRIMES = { robbery: 'Robbery', storeRobbery: 'Armed robbery', assault: 'Assault' };

function createResume() {
  const blank = () => ({ shifts: {}, employers: {}, record: {}, leftEarly: {} });
  const r = Object.assign(blank(), load('resume') || {});
  const keep = () => save('resume', r);

  const totalShifts = () => Object.values(r.shifts).reduce((a, b) => a + b, 0);
  const crimes = () => Object.values(r.record).reduce((a, b) => a + b, 0);

  function crime(kind) { r.record[kind] = (r.record[kind] || 0) + 1; keep(); }
  function workedShift(title) { r.shifts[title] = (r.shifts[title] || 0) + 1; keep(); }
  function hire(sign, title, name) { r.employers[sign] = { title, name }; keep(); }
  const employerAt = (sign) => r.employers[sign] || null;
  // left a shift early at `sign`: fired? (a 30% chance, 15% more for each time before; fired, they're no longer employed)
  function leaveEarly(sign) {
    const before = r.leftEarly[sign] || 0;
    r.leftEarly[sign] = before + 1;
    const fired = Math.random() < Math.min(0.85, 0.3 + 0.15 * before);
    if (fired) { delete r.employers[sign]; delete r.leftEarly[sign]; }
    keep();
    return fired;
  }

  // the lines of the résumé, for the card
  function lines() {
    const out = [];
    const total = totalShifts();
    const jobs = Object.entries(r.shifts).sort((a, b) => b[1] - a[1]);
    out.push(total ? `Experience: ${total} shift${total === 1 ? '' : 's'} (${jobs.slice(0, 3).map(([t, n]) => `${t} ×${n}`).join(', ')})` : 'Experience: none yet');
    const where = Object.values(r.employers);
    out.push(where.length ? `Works at: ${where.slice(0, 3).map((e) => `${e.name} (${e.title})`).join(', ')}${where.length > 3 ? '…' : ''}` : 'Works at: nowhere yet');
    const rec = Object.entries(r.record).filter(([, n]) => n);
    out.push(rec.length ? `Record: ${rec.map(([k, n]) => `${CRIMES[k] || k} ×${n}`).join(', ')}` : 'Record: clean');
    return out;
  }

  // { hired, chance, reason } for `job` ({ title, tier }), `wanted` the stars now
  function review(job, wanted) {
    const tier = TIERS[job.tier] || TIERS.entry;
    const total = totalShifts(), same = r.shifts[job.title] || 0, bad = crimes();
    if (wanted) return { hired: false, chance: 0, reason: 'The police are after you. Nobody is hiring you today.' };
    if (job.tier === 'trusted' && (r.record.storeRobbery || r.record.robbery)) {
      return { hired: false, chance: 0, reason: 'You failed the background check.' };
    }
    if (total < tier.wants) {
      return { hired: false, chance: 0, reason: `They want ${tier.wants}+ shifts of experience. You have ${total}.` };
    }
    let chance = tier.base + Math.min(0.25, total * 0.03) + Math.min(0.2, same * 0.1) - bad * 0.12;
    chance = Math.max(0.05, Math.min(0.95, chance));
    const hired = Math.random() < chance;
    const reason = hired
      ? same ? 'Your experience in the job won them over.' : total ? 'Your work history checked out.' : 'They liked you. Welcome aboard.'
      : bad ? 'They looked you up. Your record worried them.' : 'They went with another applicant.';
    return { hired, chance, reason };
  }

  return { crime, workedShift, hire, employerAt, leaveEarly, lines, review, tierText: (t) => (TIERS[t] || TIERS.entry).says };
}

export { createResume };
