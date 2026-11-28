const {
  EmailConfigurationError,
  createMealSummaryService
} = require('./mealSummary.service');

const sendNextDayMealSummary = createMealSummaryService();

const triggerNextDayMealSummary = async (req, res) => {
  try {
    const summary = await sendNextDayMealSummary();
    return res.status(200).json(summary);
  } catch (error) {
    if (error instanceof EmailConfigurationError) {
      return res.status(503).json({ error: 'Email delivery is not configured' });
    }

    console.error('Failed to process next-day meal summary batch', { code: error?.code || 'UNKNOWN' });
    return res.status(500).json({ error: 'Failed to process meal summary emails' });
  }
};

module.exports = { triggerNextDayMealSummary };
