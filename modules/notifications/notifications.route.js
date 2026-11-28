const express = require('express');
const { triggerNextDayMealSummary } = require('./notifications.controller');

const router = express.Router();

router.post('/next-day-meal-summary', triggerNextDayMealSummary);

module.exports = router;
