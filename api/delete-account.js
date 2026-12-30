// Deletes the signed-in person's AI Router data: profile, questions, files and
// unfinished checkouts. A running paid plan has to be ended first, or it would
// keep charging with no account behind it.
import { deletePerson, personFrom, storeReady, subscriptionsOf } from './_lib/store.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  if (!storeReady()) return res.status(503).json({ error: 'Account deletion is not switched on here yet. Use the delete-account page and we will do it for you.' });
  const person = await personFrom(req);
  if (!person) return res.status(401).json({ error: 'Please sign in first.' });
  try {
    if ((await subscriptionsOf(person.email)).some((s) => s.status === 'active')) {
      return res.status(409).json({ error: 'You have a paid plan. Press Support to end it first, then delete your account.' });
    }
    await deletePerson(person);
    return res.status(200).json({ success: true, message: 'Your AI Router account data is deleted. To remove your sign-in too, email ucp@omegaui.com.' });
  } catch (error) {
    console.error('delete-account', error.message);
    return res.status(502).json({ error: 'Deletion did not finish. Please try again.' });
  }
}
