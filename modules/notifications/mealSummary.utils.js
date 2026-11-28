const { DateTime } = require('luxon');

const TARGET_TIME_ZONE = 'Asia/Dhaka';
const MEALS = [
  { mealType: 'morning', label: 'Breakfast' },
  { mealType: 'evening', label: 'Lunch' },
  { mealType: 'night', label: 'Dinner' }
];

const getNextDhakaDate = (now = new Date()) => {
  const targetDate = DateTime.fromJSDate(now, { zone: 'utc' })
    .setZone(TARGET_TIME_ZONE)
    .plus({ days: 1 })
    .toISODate();

  return {
    date: targetDate,
    dateKey: new Date(`${targetDate}T00:00:00.000Z`)
  };
};

const getMealSummaryRows = ({ schedule, registrations = [] }) => {
  const registrationByType = new Map(registrations.map(registration => [registration.mealType, registration]));
  const scheduleMeals = new Map((schedule?.availableMeals || []).map(meal => [meal.mealType, meal]));

  return MEALS.map(({ mealType, label }) => {
    const meal = scheduleMeals.get(mealType);
    const registration = registrationByType.get(mealType);
    let status;

    if (!schedule) status = 'Schedule not published';
    else if (schedule.isHoliday) status = 'Holiday';
    else if (!meal || !meal.isAvailable) status = 'Unavailable';
    else if (registration) status = 'Registered';
    else status = 'Available, not registered';

    return {
      mealType,
      label,
      status,
      quantity: registration ? (registration.numberOfMeals || 1) : null,
      menu: typeof meal?.menu === 'string' && meal.menu.trim() ? meal.menu.trim() : 'Menu not set'
    };
  });
};

const formatTargetDate = date => DateTime.fromISO(date, { zone: TARGET_TIME_ZONE })
  .setLocale('en')
  .toLocaleString({ weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });

module.exports = { MEALS, TARGET_TIME_ZONE, formatTargetDate, getMealSummaryRows, getNextDhakaDate };
