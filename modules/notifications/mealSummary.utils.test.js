const assert = require('node:assert/strict');
const test = require('node:test');
const { renderMealSummaryEmail } = require('./mealSummary.email');
const {
  createConfiguredTransporter,
  createMealSummaryService,
  EmailConfigurationError
} = require('./mealSummary.service');
const { getMealSummaryRows, getNextDhakaDate } = require('./mealSummary.utils');

const getRenderedStatusBadgeTexts = html => [...html.matchAll(
  /<p class="meal-summary-status-[^"]+"[^>]*>(.*?)<\/p>/g
)].map(match => match[1]);

test('tomorrow is calculated in Asia/Dhaka and stored as a UTC-midnight key', () => {
  const target = getNextDhakaDate(new Date('2026-11-27T18:30:00.000Z'));
  assert.equal(target.date, '2026-11-29');
  assert.equal(target.dateKey.toISOString(), '2026-11-29T00:00:00.000Z');
});

test('the Dhaka target date rolls over at local midnight', () => {
  const beforeMidnight = getNextDhakaDate(new Date('2026-11-28T17:59:59.999Z'));
  const afterMidnight = getNextDhakaDate(new Date('2026-11-28T18:00:00.000Z'));
  assert.equal(beforeMidnight.date, '2026-11-29');
  assert.equal(afterMidnight.date, '2026-11-30');
});

test('meal summary contains breakfast, lunch, and dinner status, quantities, and menu', () => {
  const meals = getMealSummaryRows({
    schedule: {
      isHoliday: false,
      availableMeals: [
        { mealType: 'morning', isAvailable: true, menu: 'Rice and eggs' },
        { mealType: 'evening', isAvailable: false, menu: '' },
        { mealType: 'night', isAvailable: true, menu: 'Fish and rice' }
      ]
    },
    registrations: [
      { mealType: 'morning', numberOfMeals: 2 },
      { mealType: 'night', numberOfMeals: 1 }
    ]
  });

  assert.deepEqual(meals.map(meal => meal.label), ['Breakfast', 'Lunch', 'Dinner']);
  assert.deepEqual(meals.map(meal => meal.status), ['Registered', 'Unavailable', 'Registered']);
  assert.deepEqual(meals.map(meal => meal.quantity), [2, null, 1]);
  assert.deepEqual(meals.map(meal => meal.menu), ['Rice and eggs', 'Menu not set', 'Fish and rice']);
});

test('meal summary shows schedule-not-published and holiday states for all meals', () => {
  assert.deepEqual(getMealSummaryRows({ schedule: null }).map(meal => meal.status), [
    'Schedule not published', 'Schedule not published', 'Schedule not published'
  ]);

  assert.deepEqual(getMealSummaryRows({ schedule: { isHoliday: true, availableMeals: [] } }).map(meal => meal.status), [
    'Holiday', 'Holiday', 'Holiday'
  ]);
});

test('React Email renders styled HTML and a readable text alternative for all meals', async () => {
  const result = await renderMealSummaryEmail({
    targetDate: '2026-11-29',
    meals: getMealSummaryRows({
      schedule: {
        isHoliday: false,
        availableMeals: [
          { mealType: 'morning', isAvailable: true, menu: 'Rice, egg, and tea' },
          { mealType: 'evening', isAvailable: true, menu: 'Noodles' },
          { mealType: 'night', isAvailable: false, menu: '' }
        ]
      },
      registrations: [{ mealType: 'morning', numberOfMeals: 2 }]
    })
  });

  assert.match(result.html, /<html[^>]*lang="en"/);
  assert.match(result.html, /Breakfast/);
  assert.match(result.html, /Lunch/);
  assert.match(result.html, /Dinner/);
  assert.match(result.html, /Registered quantity/);
  const headerRows = [...result.html.matchAll(/<table\b[^>]*class="meal-summary-header-row"[^>]*>([\s\S]*?)<\/table>/g)];
  assert.equal(headerRows.length, 3);
  assert.match(
    headerRows[0][1],
    /<td[^>]*padding-right:\s*8px[^>]*>[\s\S]*?meal-summary-heading[\s\S]*?<\/td>\s*<td[^>]*>[\s\S]*?meal-summary-status-registered/
  );
  assert.match(result.html, /#f5f5f5/i);
  assert.match(result.html, /prefers-color-scheme:\s*dark/i);
  assert.match(result.html, /#1e151d/i);
  assert.match(result.html, /meal-summary-status-registered/);
  assert.match(result.html, /meal-summary-status-info/);
  assert.match(result.html, /meal-summary-status-warning/);
  assert.deepEqual(getRenderedStatusBadgeTexts(result.html), ['On', 'Off', 'N/A']);
  assert.equal((result.html.match(/>Menu<\/p>/g) || []).length, 2);
  assert.match(result.html, /Noodles/);
  assert.doesNotMatch(result.html, /Menu not set/);
  assert.match(result.text, /\bOn\b/);
  assert.match(result.text, /\bOff\b/);
  assert.match(result.text, /N\/A/);
  assert.doesNotMatch(result.text, /Available, not registered|Unavailable/);
  assert.match(result.text, /Rice, egg, and tea/);
});

test('React Email hides menu labels and entries for holidays and unpublished schedules', async () => {
  const scenarios = [
    { schedule: null, hiddenMenu: 'Menu not set' },
    {
      schedule: {
        isHoliday: true,
        availableMeals: [{ mealType: 'morning', isAvailable: true, menu: 'Holiday menu' }]
      },
      hiddenMenu: 'Holiday menu'
    }
  ];

  for (const scenario of scenarios) {
    const result = await renderMealSummaryEmail({
      targetDate: '2026-11-29',
      meals: getMealSummaryRows({ schedule: scenario.schedule })
    });

    assert.deepEqual(getRenderedStatusBadgeTexts(result.html), ['N/A', 'N/A', 'N/A']);
    assert.doesNotMatch(result.html, />Menu<\/p>/);
    assert.doesNotMatch(result.html, new RegExp(scenario.hiddenMenu));
    assert.doesNotMatch(result.text, new RegExp(scenario.hiddenMenu));
  }
});

test('Gmail App Password configuration uses the Gmail preset and authenticated sender address', () => {
  assert.throws(() => createConfiguredTransporter({}), EmailConfigurationError);
  assert.throws(() => createConfiguredTransporter({
    SMTP_HOST: 'smtp.gmail.com',
    SMTP_USER: 'sender@gmail.com',
    SMTP_PASS: 'app-password',
    SMTP_FROM_NAME: 'Township Dining App'
  }), EmailConfigurationError);

  const configured = createConfiguredTransporter({
    SMTP_HOST: 'gmail',
    SMTP_USER: 'sender@gmail.com',
    SMTP_PASS: 'app-password',
    SMTP_FROM_NAME: 'Township Dining App'
  });
  assert.deepEqual(configured.from, { name: 'Township Dining App', address: 'sender@gmail.com' });
  assert.equal(typeof configured.transporter.sendMail, 'function');
  assert.equal(configured.transporter.transporter.options.service, 'gmail');
  assert.equal(configured.transporter.transporter.options.host, 'smtp.gmail.com');
  assert.equal(configured.transporter.transporter.options.port, 465);
  assert.equal(configured.transporter.transporter.options.secure, true);
});

const makeServiceHarness = ({ users, sendMail, schedule = null, registrations = [] }) => {
  const attempts = new Map();
  const deliveryCollection = {
    async createIndex() {},
    async insertOne(document) {
      const key = `${document.userId}:${document.targetDate.toISOString()}`;
      if (attempts.has(key)) {
        const duplicate = new Error('duplicate attempt');
        duplicate.code = 11000;
        throw duplicate;
      }
      attempts.set(key, { ...document, _id: key });
      return { insertedId: key };
    },
    async updateOne(filter, { $set }) {
      const record = [...attempts.values()].find(attempt => filter._id
        ? attempt._id === filter._id
        : attempt.userId === filter.userId
          && attempt.targetDate.getTime() === filter.targetDate.getTime());
      if (!record) return { matchedCount: 0 };
      Object.assign(record, $set);
      return { matchedCount: 1 };
    }
  };

  const service = createMealSummaryService({
    collectionsProvider: async () => ({
      users: {
        find: () => ({
          toArray: async () => users.filter(user => user.isActive === true
            && user.mealSummaryEmailOptIn === true
            && typeof user.mealSummaryEmail === 'string'
            && user.mealSummaryEmail !== '')
        })
      },
      mealSchedules: { findOne: async () => schedule },
      mealRegistrations: { find: () => ({ toArray: async () => registrations }) },
      mealSummaryDeliveryAttempts: deliveryCollection
    }),
    transporterFactory: () => ({
      from: 'Dining <meals@example.com>',
      transporter: { sendMail }
    }),
    renderer: async () => ({ subject: 'summary', html: '<p>summary</p>', text: 'summary' }),
    logger: { error() {} },
    clock: () => new Date('2026-11-27T18:30:00.000Z')
  });

  return { service, attempts };
};

test('concurrent triggers each send and reuse one daily delivery row', async () => {
  let sendCount = 0;
  const { service, attempts } = makeServiceHarness({
    users: [
      { _id: 'user-1', role: 'admin', email: 'login@example.com', isActive: true, mealSummaryEmailOptIn: true, mealSummaryEmail: 'custom@example.com' },
      { _id: 'inactive', isActive: false, mealSummaryEmailOptIn: true, mealSummaryEmail: 'inactive@example.com' },
      { _id: 'opted-out', isActive: true, mealSummaryEmailOptIn: false, mealSummaryEmail: 'off@example.com' }
    ],
    sendMail: async options => {
      assert.equal(options.to, 'custom@example.com');
      sendCount += 1;
      return { accepted: ['custom@example.com'], rejected: [] };
    }
  });

  const [first, second] = await Promise.all([service(), service()]);
  assert.equal(sendCount, 2);
  assert.equal(attempts.size, 1);
  assert.equal(first.targetDate, '2026-11-29');
  assert.equal(first.sent, 1);
  assert.equal(second.sent, 1);
  assert.equal(first.attempted, 1);
  assert.equal(second.attempted, 1);
  assert.equal(first.skipped + second.skipped, 0);
  assert.equal([...attempts.values()][0].status, 'sent');
  assert.deepEqual(Object.keys(first).sort(), ['attempted', 'failed', 'sent', 'skipped', 'targetDate', 'unknown'].sort());
});

test('a later trigger resends after a successful delivery and refreshes the daily row', async () => {
  let sendCount = 0;
  const { service, attempts } = makeServiceHarness({
    users: [{ _id: 'user-1', isActive: true, mealSummaryEmailOptIn: true, mealSummaryEmail: 'custom@example.com' }],
    sendMail: async () => {
      sendCount += 1;
      return { accepted: ['custom@example.com'], rejected: [] };
    }
  });

  const first = await service();
  const second = await service();
  assert.equal(first.sent, 1);
  assert.equal(second.sent, 1);
  assert.equal(first.attempted, 1);
  assert.equal(second.attempted, 1);
  assert.equal(sendCount, 2);
  assert.equal(attempts.size, 1);
  assert.equal([...attempts.values()][0].status, 'sent');
});

test('invalid saved custom addresses are skipped without falling back to login email', async () => {
  let sendCount = 0;
  const { service } = makeServiceHarness({
    users: [{
      _id: 'user-1',
      email: 'login@example.com',
      isActive: true,
      mealSummaryEmailOptIn: true,
      mealSummaryEmail: 'not-an-email'
    }],
    sendMail: async () => { sendCount += 1; }
  });

  const result = await service();
  assert.equal(result.skipped, 1);
  assert.equal(result.attempted, 0);
  assert.equal(sendCount, 0);
});

test('failed sends can be retried by a later trigger for the same target date', async () => {
  let sendCount = 0;
  const { service, attempts } = makeServiceHarness({
    users: [{ _id: 'user-1', isActive: true, mealSummaryEmailOptIn: true, mealSummaryEmail: 'custom@example.com' }],
    sendMail: async () => {
      sendCount += 1;
      const error = new Error('SMTP rejected recipient');
      error.responseCode = 550;
      throw error;
    }
  });

  const first = await service();
  const second = await service();
  assert.equal(first.failed, 1);
  assert.equal(second.failed, 1);
  assert.equal(second.attempted, 1);
  assert.equal(sendCount, 2);
  assert.equal(attempts.size, 1);
  assert.equal([...attempts.values()][0].status, 'failed');
});

test('ambiguous SMTP errors can be retried by a later trigger and remain counted as unknown', async () => {
  let sendCount = 0;
  const { service, attempts } = makeServiceHarness({
    users: [{ _id: 'user-1', isActive: true, mealSummaryEmailOptIn: true, mealSummaryEmail: 'custom@example.com' }],
    sendMail: async () => {
      sendCount += 1;
      const error = new Error('SMTP socket timeout');
      error.code = 'ETIMEDOUT';
      throw error;
    }
  });

  const first = await service();
  const second = await service();
  assert.equal(first.unknown, 1);
  assert.equal(second.unknown, 1);
  assert.equal(second.attempted, 1);
  assert.equal(sendCount, 2);
  assert.equal(attempts.size, 1);
  assert.equal([...attempts.values()][0].status, 'unknown');
});
