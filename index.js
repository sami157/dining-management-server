const express = require('express')
const cors = require('cors')
require('dotenv').config()
const { connectMongoDB } = require('./config/connectMongodb');
const managersRouter = require('./modules/managers/managers.route');
const usersRouter = require('./modules/users/users.route');
const financeRouter = require('./modules/finance/finance.routes');
const authRouter = require('./modules/auth/auth.routes');
const statsRouter = require('./modules/stats/stats.route');
const notificationsRouter = require('./modules/notifications/notifications.route');

const app = express()
const port = process.env.PORT || 5000

app.use(cors());
app.use(express.json());

app.use('/managers', managersRouter);
app.use('/users', usersRouter);
app.use('/finance', financeRouter);
app.use('/auth', authRouter);
app.use('/stats', statsRouter);
app.use('/notifications', notificationsRouter);

app.get('/', (req, res) => {
  res.send('Welcome to dining management server')
})

connectMongoDB().then(() => {
  app.listen(port, () => {
    // console.log(`Server running on port ${port}`)
  })
})
