const router = require('express').Router();
const { adminRequired } = require('../middleware/auth');
const { getRecipient, setRecipient, sendTest } = require('../lib/purchase-notifications');

router.use(adminRequired);
router.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

router.get('/', async (req, res, next) => {
  try {
    res.json({ email: await getRecipient() });
  } catch (error) {
    next(error);
  }
});

router.put('/', async (req, res, next) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ error: 'Enter a valid purchase notification email.' });
  }
  try {
    await setRecipient(email);
    res.json({ email });
  } catch (error) {
    next(error);
  }
});

router.post('/test', async (req, res, next) => {
  try {
    const email = await getRecipient();
    if (!email) return res.status(400).json({ error: 'Save a purchase notification email first.' });
    await sendTest(email);
    res.json({ email });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
