const { isValidEmailAddress, normalizeEmailAddress } = require('../../utils/emailAddress');

class ProfileValidationError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ProfileValidationError';
  }
}

const resolveMealSummaryEmailPreferences = (existingUser, input) => {
  const hasEmail = Object.hasOwn(input, 'mealSummaryEmail');
  const hasOptIn = Object.hasOwn(input, 'mealSummaryEmailOptIn');

  if (hasEmail && typeof input.mealSummaryEmail !== 'string') {
    throw new ProfileValidationError('Delivery email must be a string');
  }

  if (hasOptIn && typeof input.mealSummaryEmailOptIn !== 'boolean') {
    throw new ProfileValidationError('Meal summary opt-in must be a boolean');
  }

  const email = hasEmail
    ? normalizeEmailAddress(input.mealSummaryEmail)
    : normalizeEmailAddress(existingUser.mealSummaryEmail);
  const optIn = hasOptIn
    ? input.mealSummaryEmailOptIn
    : existingUser.mealSummaryEmailOptIn === true;

  if (email && !isValidEmailAddress(email)) {
    throw new ProfileValidationError('Enter a valid delivery email address');
  }

  if (optIn && !isValidEmailAddress(email)) {
    throw new ProfileValidationError('Enter a valid delivery email before opting in');
  }

  return { mealSummaryEmail: email, mealSummaryEmailOptIn: optIn };
};

module.exports = { ProfileValidationError, resolveMealSummaryEmailPreferences };
