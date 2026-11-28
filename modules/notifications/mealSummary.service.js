const nodemailer = require('nodemailer');
const { getCollections } = require('../../config/connectMongodb');
const { isValidEmailAddress, normalizeEmailAddress } = require('../../utils/emailAddress');
const { renderMealSummaryEmail } = require('./mealSummary.email');
const { getMealSummaryRows, getNextDhakaDate } = require('./mealSummary.utils');

const DELIVERY_INDEX_NAME = 'uniq_mealSummaryDeliveryAttempts_userId_targetDate';
const SEND_CONCURRENCY = 5;

class EmailConfigurationError extends Error {
  constructor(message) {
    super(message);
    this.name = 'EmailConfigurationError';
  }
}

const createConfiguredTransporter = (env = process.env) => {
  const service = env.SMTP_HOST?.trim().toLowerCase();
  const user = env.SMTP_USER?.trim();
  const pass = env.SMTP_PASS;
  const fromName = env.SMTP_FROM_NAME?.trim();

  if (service !== 'gmail' || !user || !pass || !fromName) {
    throw new EmailConfigurationError('SMTP configuration is incomplete');
  }

  return {
    from: { name: fromName, address: user },
    transporter: nodemailer.createTransport({
      service,
      auth: { user, pass },
      pool: true,
      maxConnections: SEND_CONCURRENCY,
      maxMessages: 100
    })
  };
};

const isDuplicateKeyError = error => error?.code === 11000;

const classifySendFailure = error => {
  if (Number.isInteger(error?.responseCode) && error.responseCode >= 400) return 'failed';
  if (['EAUTH', 'EENVELOPE', 'EMESSAGE'].includes(error?.code)) return 'failed';
  return 'unknown';
};

const mapWithConcurrency = async (items, concurrency, worker) => {
  let nextIndex = 0;
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (nextIndex < items.length) {
      const item = items[nextIndex++];
      await worker(item);
    }
  });
  await Promise.all(workers);
};

const createMealSummaryService = ({
  collectionsProvider = getCollections,
  transporterFactory = createConfiguredTransporter,
  renderer = renderMealSummaryEmail,
  logger = console,
  clock = () => new Date()
} = {}) => async () => {
  const target = getNextDhakaDate(clock());
  const { from, transporter } = transporterFactory();
  const {
    users,
    mealSchedules,
    mealRegistrations,
    mealSummaryDeliveryAttempts
  } = await collectionsProvider();

  await mealSummaryDeliveryAttempts.createIndex(
    { userId: 1, targetDate: 1 },
    { unique: true, name: DELIVERY_INDEX_NAME }
  );

  const eligibleUsers = await users.find({
    isActive: true,
    mealSummaryEmailOptIn: true,
    mealSummaryEmail: { $type: 'string', $ne: '' }
  }, {
    projection: { _id: 1, name: 1, mealSummaryEmail: 1 }
  }).toArray();

  const recipients = eligibleUsers
    .map(user => ({ ...user, recipientEmail: normalizeEmailAddress(user.mealSummaryEmail) }))
    .filter(user => isValidEmailAddress(user.recipientEmail));

  const invalidAddressCount = eligibleUsers.length - recipients.length;
  const schedulePromise = mealSchedules.findOne({ date: target.dateKey });
  const registrationsPromise = recipients.length
    ? mealRegistrations.find({
      date: target.dateKey,
      userId: { $in: recipients.map(user => user._id) }
    }).toArray()
    : Promise.resolve([]);
  const [schedule, registrations] = await Promise.all([schedulePromise, registrationsPromise]);

  const registrationsByUser = new Map();
  for (const registration of registrations) {
    const userKey = registration.userId.toString();
    if (!registrationsByUser.has(userKey)) registrationsByUser.set(userKey, []);
    registrationsByUser.get(userKey).push(registration);
  }

  const preparedRecipients = await Promise.all(recipients.map(async user => {
    const meals = getMealSummaryRows({
      schedule,
      registrations: registrationsByUser.get(user._id.toString()) || []
    });
    const message = await renderer({ targetDate: target.date, meals });
    return { user, meals, message };
  }));

  const result = {
    targetDate: target.date,
    attempted: 0,
    sent: 0,
    failed: 0,
    unknown: 0,
    skipped: invalidAddressCount
  };

  try {
    await mapWithConcurrency(preparedRecipients, SEND_CONCURRENCY, async ({ user, message }) => {
      const attemptedAt = new Date();
      let attemptFilter;

      try {
        const attempt = await mealSummaryDeliveryAttempts.insertOne({
          userId: user._id,
          targetDate: target.dateKey,
          status: 'sending',
          attemptedAt,
          updatedAt: attemptedAt
        });
        attemptFilter = { _id: attempt.insertedId };
      } catch (error) {
        if (!isDuplicateKeyError(error)) throw error;

        attemptFilter = { userId: user._id, targetDate: target.dateKey };
        const refreshResult = await mealSummaryDeliveryAttempts.updateOne(
          attemptFilter,
          { $set: { status: 'sending', attemptedAt, updatedAt: attemptedAt } }
        );
        if (refreshResult.matchedCount !== 1) {
          throw new Error('Existing meal summary delivery attempt could not be refreshed');
        }
      }

      result.attempted += 1;

      let status;
      try {
        const sendResult = await transporter.sendMail({
          from,
          to: user.recipientEmail,
          subject: message.subject,
          html: message.html,
          text: message.text
        });
        status = sendResult?.rejected?.length && !sendResult?.accepted?.length ? 'failed' : 'sent';
      } catch (error) {
        status = classifySendFailure(error);
        logger.error('Meal summary email delivery failed', {
          code: error?.code || 'UNKNOWN',
          responseCode: error?.responseCode || null
        });
      }

      try {
        await mealSummaryDeliveryAttempts.updateOne(
          attemptFilter,
          { $set: { status, updatedAt: new Date() } }
        );
      } catch (error) {
        status = 'unknown';
        logger.error('Meal summary delivery status could not be saved', { code: error?.code || 'UNKNOWN' });
      }

      result[status] += 1;
    });
  } finally {
    transporter.close?.();
  }

  return result;
};

module.exports = {
  DELIVERY_INDEX_NAME,
  EmailConfigurationError,
  createConfiguredTransporter,
  createMealSummaryService
};
