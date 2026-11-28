const assert = require('node:assert/strict');
const test = require('node:test');
const {
  ProfileValidationError,
  resolveMealSummaryEmailPreferences
} = require('./emailPreferences.utils');

test('meal summary email preference defaults to off with no delivery address', () => {
  assert.deepEqual(resolveMealSummaryEmailPreferences({}, {}), {
    mealSummaryEmail: '',
    mealSummaryEmailOptIn: false
  });
});

test('a valid custom address can be saved while opted out', () => {
  assert.deepEqual(resolveMealSummaryEmailPreferences({}, {
    mealSummaryEmail: '  dining@example.com  ',
    mealSummaryEmailOptIn: false
  }), {
    mealSummaryEmail: 'dining@example.com',
    mealSummaryEmailOptIn: false
  });
});

test('opting in requires a valid custom delivery address', () => {
  assert.throws(
    () => resolveMealSummaryEmailPreferences({}, { mealSummaryEmailOptIn: true }),
    error => error instanceof ProfileValidationError && /valid delivery email/i.test(error.message)
  );
});

test('existing delivery address can be enabled without resubmitting it', () => {
  assert.deepEqual(resolveMealSummaryEmailPreferences({ mealSummaryEmail: 'saved@example.com' }, {
    mealSummaryEmailOptIn: true
  }), {
    mealSummaryEmail: 'saved@example.com',
    mealSummaryEmailOptIn: true
  });
});

test('a malformed non-empty address is rejected even while opted out', () => {
  assert.throws(
    () => resolveMealSummaryEmailPreferences({}, { mealSummaryEmail: 'not-an-email' }),
    error => error instanceof ProfileValidationError && /valid delivery email/i.test(error.message)
  );
});

test('email preferences accept only string addresses and boolean opt-in values', () => {
  assert.throws(
    () => resolveMealSummaryEmailPreferences({}, { mealSummaryEmail: 42 }),
    ProfileValidationError
  );
  assert.throws(
    () => resolveMealSummaryEmailPreferences({}, { mealSummaryEmailOptIn: 'yes' }),
    ProfileValidationError
  );
});
