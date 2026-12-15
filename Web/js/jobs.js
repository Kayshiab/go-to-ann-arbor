import { shopFrontAt, SHOP } from './shop-types.js';

// Lamp: working, Sims style (DESIGN.md). At a named business's front with the gun away, E: where the player isn't
// hired yet, the "Help wanted" card for the job its kind gives (job-application.js), decided on their résumé
// (resume.js); where they are, a shift, watched inside the shop (work-shift.js). Every TICK seconds of it pays
// (money.js), a full SHIFT a BONUS more and a line on the résumé. Leaving early keeps what was earned but may get them
// fired (resume.js leaveEarly). Turned down, they can't apply there again for REAPPLY seconds.

const SHIFT = 40, TICK = 5, BONUS = 0.25, REAPPLY = 60;
// the job a shop's kind gives, what each TICK of it pays, and its tier (resume.js TIERS)
const JOBS = {
  [SHOP.cafe]: ['Barista', 9, 'entry'], [SHOP.restaurant]: ['Line cook', 10, 'skilled'], [SHOP.fast_food]: ['Fry cook', 8, 'entry'],
  [SHOP.bakery]: ['Baker', 9, 'skilled'], [SHOP.bar]: ['Bartender', 12, 'skilled'], [SHOP.books]: ['Bookseller', 8, 'entry'],
  [SHOP.grocery]: ['Cashier', 8, 'entry'], [SHOP.bank]: ['Teller', 14, 'trusted'], [SHOP.salon]: ['Stylist', 12, 'skilled'],
  [SHOP.medical]: ['Receptionist', 11, 'skilled'], [SHOP.dispensary]: ['Budtender', 11, 'skilled'], [SHOP.gallery]: ['Gallery guide', 10, 'skilled'],
  [SHOP.theatre]: ['Usher', 9, 'entry'], [SHOP.jewelry_gift]: ['Sales clerk', 10, 'entry'], [SHOP.apparel]: ['Sales clerk', 9, 'entry']
};
const DEFAULT_JOB = ['Clerk', 8, 'entry'];

function createJobs({ cm, traffic, gun, money, resume, application, workShift, notice }) {
  let shop = null, checkAt = 0, hinted = -1;
  const turnedDown = new Map(); // sign -> when (s)
  const now = () => performance.now() / 1000;
  const onFoot = () => cm.activeMode === 'person' && !cm.entities.person.fallen;
  const jobAt = (s) => { const [title, rate, tier] = JOBS[s.type] || DEFAULT_JOB; return { ...s, title, rate, tier }; };

  function start(job) {
    gun.holster();
    hinted = job.sign;
    let earned = 0;
    notice(`Clocked in: ${job.title} at ${job.name}`, 2);
    workShift.start({
      job, shop: job, secs: SHIFT, tick: TICK,
      onTick: () => { earned += job.rate; money.pay(job.rate, `${job.title} at ${job.name}`); return earned; },
      onEnd: (early) => {
        if (!early) {
          const bonus = Math.round(earned * BONUS);
          money.pay(bonus, `shift bonus at ${job.name}`);
          resume.workedShift(job.title);
          notice(`Shift done at ${job.name}: ${money.usd(earned + bonus)} (with a ${money.usd(bonus)} bonus)`, 3.5);
        } else if (resume.leaveEarly(job.sign)) {
          notice(`You left early and ${job.name} fired you. Earned ${money.usd(earned)}`, 4);
        } else notice(`You left early with ${money.usd(earned)}. Your manager noticed. Don't make a habit of it.`, 4);
      }
    });
  }

  function apply(job) {
    const last = turnedDown.get(job.sign);
    if (last != null && now() - last < REAPPLY) {
      notice(`${job.name} turned you down. Try again in ${Math.ceil(REAPPLY - (now() - last))} s`, 2.5);
      return;
    }
    application.open({
      job: { title: job.title, name: job.name, pay: `${money.usd(job.rate)} every ${TICK} s, bonus for a full shift`, needs: resume.tierText(job.tier) },
      lines: resume.lines(),
      decide: () => {
        const r = resume.review(job, traffic.wanted?.stars || 0);
        if (!r.hired) turnedDown.set(job.sign, now());
        return r;
      },
      onHired: () => resume.hire(job.sign, job.title, job.name),
      onStart: () => { if (onFoot()) start(job); }
    });
  }

  // E with the gun away: a shift where they're hired, else apply
  function toggle() {
    if (!onFoot() || gun.out || application.isOpen || workShift.active || !shop) return false;
    const job = jobAt(shop);
    if (resume.employerAt(job.sign)) start(job);
    else apply(job);
    return true;
  }

  function update(dt) {
    workShift.update(dt);
    if (workShift.active) return;
    const p = cm.entities.person;
    if (!onFoot()) shop = null;
    else if (now() - checkAt > 0.25) { checkAt = now(); shop = shopFrontAt(p.position.x, p.position.z); }
    // (said once each time they come up to a shop with the gun away)
    if (shop && !gun.out && !application.isOpen && hinted !== shop.sign) {
      hinted = shop.sign;
      const j = jobAt(shop);
      notice(resume.employerAt(j.sign) ? `E: start your shift at ${j.name}` : `E: apply to be a ${j.title.toLowerCase()} at ${j.name}`, 2.5);
    }
    if (!shop) hinted = -1;
  }

  return { toggle, update, quit: () => { workShift.stop(null); application.close(); } };
}

export { createJobs };
