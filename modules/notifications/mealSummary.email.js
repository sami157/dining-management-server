const React = require('react');
const {
  Body,
  Column,
  Container,
  Head,
  Heading,
  Hr,
  Html,
  Preview,
  Row,
  Section,
  Text,
  render,
  toPlainText
} = require('react-email');
const { formatTargetDate } = require('./mealSummary.utils');

const h = React.createElement;
const fontFamily = 'Google Sans, sans-serif';
const darkModeStyles = `
  @media (prefers-color-scheme: dark) {
    .meal-summary-body { background-color: #1e151d !important; color: #c59f61 !important; }
    .meal-summary-container { background-color: #261b25 !important; border-color: #120a11 !important; border-top-color: #db924c !important; }
    .meal-summary-meal { background-color: #1e151d !important; border-color: #120a11 !important; }
    .meal-summary-brand { color: #db924c !important; }
    .meal-summary-title, .meal-summary-heading, .meal-summary-value { color: #c59f61 !important; }
    .meal-summary-date, .meal-summary-label, .meal-summary-footer { color: #d0d5d5 !important; }
    .meal-summary-rule { border-color: #120a11 !important; }
    .meal-summary-status-registered { background-color: #9db787 !important; color: #090c0700 !important; }
    .meal-summary-status-info { background-color: #8ecac1 !important; color: #070f0e !important; }
    .meal-summary-status-warning { background-color: #ffd260 !important; color: #161003 !important; }
  }
`;

const styles = {
  body: {
    backgroundColor: '#f5f5f5',
    color: '#161616',
    fontFamily,
    margin: '0',
    padding: '0px 0px'
  },
  container: {
    backgroundColor: '#ffffff',
    border: '0px dashed #e4e4e4',
    borderRadius: '12px',
    fontFamily,
    margin: '0 auto',
    maxWidth: '600px',
    padding: '18px 18px'
  },
  brand: {
    color: '#733e0a',
    fontFamily,
    fontSize: '12px',
    fontWeight: '700',
    letterSpacing: '1.4px',
    margin: '0 0 12px',
    textTransform: 'uppercase'
  },
  title: { color: '#161616', fontFamily, fontSize: '26px', lineHeight: '32px', margin: '0 0 8px' },
  date: { color: '#433f3a', fontFamily, fontSize: '16px', lineHeight: '24px', margin: '0' },
  meal: {
    backgroundColor: '#f5f5f5',
    border: '0px solid #e4e4e4',
    borderRadius: '8px',
    margin: '0 0 12px',
    padding: '16px'
  },
  mealHeading: { color: '#161616', fontFamily, display: 'inline-block', fontSize: '18px', lineHeight: '12px', margin: '0 0 12px' },
  label: { color: '#433f3a', fontFamily, fontSize: '11px', fontWeight: '700', margin: '12px 4px 4px', textTransform: 'uppercase' },
  value: { color: '#161616', fontFamily, fontSize: '14px', lineHeight: '18px', margin: '0', overflowWrap: 'anywhere' },
  status: { borderRadius: '6px', display: 'inline-block', fontFamily, fontSize: '11px', fontWeight: '800', margin: '0', padding: '0px 8px', textTransform: 'uppercase' },
  footer: { color: '#433f3a', fontFamily, fontSize: '12px', lineHeight: '19px', margin: '0' },
  rule: { borderColor: '#e4e4e4', margin: '20px 0 16px' }
};

const getStatusStyle = status => {
  if (status === 'Registered') return { ...styles.status, backgroundColor: '#fcb700', color: '#793205' };
  if (status === 'Available, not registered') return { ...styles.status, backgroundColor: '#00bafe00', color: '#014a70' };
  return { ...styles.status, backgroundColor: '#fcb70000', color: '#004c39' };
};

const getStatusClassName = status => {
  if (status === 'Registered') return 'meal-summary-status-registered';
  if (status === 'Available, not registered') return 'meal-summary-status-info';
  return 'meal-summary-status-warning';
};

const getStatusLabel = status => {
  if (status === 'Registered') return 'On';
  if (status === 'Available, not registered') return 'Off';
  return 'N/A';
};

const isMenuAvailable = status => ['Registered', 'Available, not registered'].includes(status);

const MealSummaryEmail = ({ targetDateLabel, meals }) => h(
  Html,
  { lang: 'en' },
  h(Head, null,
    h('meta', { name: 'color-scheme', content: 'light dark' }),
    h('meta', { name: 'supported-color-schemes', content: 'light dark' }),
    h('style', { dangerouslySetInnerHTML: { __html: darkModeStyles } })
  ),
  h(Preview, null, `Your breakfast, lunch, and dinner summary for ${targetDateLabel}.`),
  h(Body, { className: 'meal-summary-body', style: styles.body },
    h(Container, { className: 'meal-summary-container', style: styles.container },
      h(Section, { style: { marginBottom: '24px' } },
        h(Text, { className: 'meal-summary-brand', style: styles.brand }, 'Dining Management'),
        h(Heading, { as: 'h1', className: 'meal-summary-title', style: styles.title }, 'Meal Summary'),
        h(Text, { className: 'meal-summary-date', style: styles.date }, targetDateLabel)
      ),
      ...meals.map(meal => h(Section, { key: meal.mealType, className: 'meal-summary-meal', style: styles.meal },
        h(Row, { className: 'meal-summary-header-row' },
          h(Column, { style: { paddingRight: '8px', verticalAlign: 'middle' } },
            h(Heading, {
              as: 'h2',
              className: 'meal-summary-heading',
              style: { ...styles.mealHeading, margin: '0', whiteSpace: 'nowrap' }
            }, meal.label)
          ),
          h(Column, { style: { verticalAlign: 'middle', whiteSpace: 'nowrap', width: '1%' } },
            h(Text, {
              className: getStatusClassName(meal.status),
              style: { ...getStatusStyle(meal.status), margin: '0', whiteSpace: 'nowrap' }
            }, getStatusLabel(meal.status))
          )
        ),
        meal.quantity === null ? null : h(React.Fragment, null,
          h(Text, { className: 'meal-summary-label', style: styles.label }, 'Registered quantity'),
          h(Text, { className: 'meal-summary-value', style: styles.value }, String(meal.quantity))
        ),
        isMenuAvailable(meal.status) ? h(React.Fragment, null,
          h(Text, { className: 'meal-summary-label', style: styles.label }, 'Menu'),
          h(Text, { className: 'meal-summary-value', style: styles.value }, meal.menu)
        ) : null
      )),
      h(Hr, { className: 'meal-summary-rule', style: styles.rule }),
      h(Text, { className: 'meal-summary-footer', style: styles.footer }, 'You are receiving this email because meal summaries are enabled in your profile. You can change this preference from your profile page.')
    )
  )
);

const renderMealSummaryEmail = async ({ targetDate, meals }) => {
  const targetDateLabel = formatTargetDate(targetDate);
  const element = h(MealSummaryEmail, { targetDateLabel, meals });
  const html = await render(element);
  const text = toPlainText(html);

  return {
    subject: `Your meal summary for ${targetDateLabel}`,
    html,
    text
  };
};

module.exports = { MealSummaryEmail, renderMealSummaryEmail };
