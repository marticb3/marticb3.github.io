// Avisos d'àpats de l'app Dieta d'esportista.
// S'executa cada 15 minuts (GitHub Actions). Per a cada usuari amb avisos actius,
// si ja és l'hora d'un àpat i encara no l'ha apuntat, li envia una notificació push.
import admin from 'firebase-admin';

const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
if (!raw) { console.log('Falta el secret FIREBASE_SERVICE_ACCOUNT: no s\'envia res.'); process.exit(0); }
admin.initializeApp({ credential: admin.credential.cert(JSON.parse(raw)) });
const db = admin.firestore();
const fcm = admin.messaging();

const TZ = 'Europe/Madrid';
const P = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
  .formatToParts(new Date()).map(p => [p.type, p.value]));
const today = `${P.year}-${P.month}-${P.day}`;
const nowMin = Number(P.hour) * 60 + Number(P.minute);
const DEF = { esm: '10:30', din: '15:30', ber: '18:30', sop: '22:00' };
const TEXT = {
  esm: ['Has esmorzat?', "Encara no has apuntat l'esmorzar."],
  din: ['Has dinat?', 'Encara no has apuntat el dinar.'],
  ber: ['Has berenat?', 'Encara no has apuntat el berenar.'],
  sop: ['Has sopat?', 'Encara no has apuntat el sopar.'],
};
const WINDOW = 180; // minuts després de l'hora en què encara té sentit avisar
const toMin = t => { const [h, m] = String(t || '').split(':').map(Number); return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : null; };

const users = await db.collection('users').listDocuments();
for (const u of users) {
  const [pushS, planS, dayS, sentS] = await Promise.all([
    u.collection('config').doc('push').get(),
    u.collection('config').doc('plan').get(),
    u.collection('days').doc(today).get(),
    u.collection('config').doc('pushsent').get(),
  ]);
  const push = pushS.data() || {};
  const tokens = Object.keys(push.tokens || {});
  if (!push.enabled || !tokens.length) continue;
  const n = Number(planS.data()?.prefs?.meals) || 4;
  const slots = n === 3 ? ['esm', 'din', 'sop'] : ['esm', 'din', 'ber', 'sop'];
  const logged = new Set((dayS.data()?.food || []).map(f => f.meal));
  const sent = sentS.data()?.sent || {};
  const times = { ...DEF, ...(push.times || {}) };
  const due = slots.filter(m => { const t = toMin(times[m]); return t !== null && nowMin >= t && nowMin < t + WINDOW && !logged.has(m) && !sent[`${today}_${m}`]; });
  if (!due.length) continue;

  const m = due[due.length - 1];
  const [title, body] = TEXT[m];
  const res = await fcm.sendEachForMulticast({
    tokens,
    data: { title, body: `${body} Toca per afegir-lo.`, url: './#menjar', tag: `dieta-${m}` },
    webpush: { headers: { Urgency: 'high', TTL: '10800' } },
  });

  const keep = Object.fromEntries(Object.entries(sent).filter(([k]) => k >= today));
  for (const mm of due) keep[`${today}_${mm}`] = true;
  await u.collection('config').doc('pushsent').set({ sent: keep });

  const bad = [];
  res.responses.forEach((r, i) => { const c = r.error?.code || ''; if (!r.success && /not-registered|invalid-registration-token|invalid-argument/.test(c)) bad.push(tokens[i]); });
  if (bad.length) { const t = { ...push.tokens }; bad.forEach(b => delete t[b]); await u.collection('config').doc('push').update({ tokens: t }); }
  console.log(`avís ${m}: ${res.successCount} enviats, ${res.failureCount} errors`);
}
