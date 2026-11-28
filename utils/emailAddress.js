const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const normalizeEmailAddress = value => typeof value === 'string' ? value.trim() : '';

const isValidEmailAddress = value => {
  const normalized = normalizeEmailAddress(value);
  return normalized.length <= 254 && EMAIL_PATTERN.test(normalized);
};

module.exports = { normalizeEmailAddress, isValidEmailAddress };
