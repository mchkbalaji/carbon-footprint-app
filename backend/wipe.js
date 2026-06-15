'use strict';

const mongoose = require('mongoose');
require('dotenv').config();

const User = require('./models/User');
const Activity = require('./models/Activity');
const WeeklyRecord = require('./models/WeeklyRecord');
const WrappedReport = require('./models/WrappedReport');

async function wipe() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('Connected to DB...');

    await Activity.deleteMany({});
    console.log('Cleared Activities');
    
    await WeeklyRecord.deleteMany({});
    console.log('Cleared WeeklyRecords');
    
    await WrappedReport.deleteMany({});
    console.log('Cleared WrappedReports');
    
    // Also delete all users to be absolutely sure no cached budget mismatches exist
    await User.deleteMany({});
    console.log('Cleared Users');

    console.log('Wipe complete!');
    process.exit(0);
  } catch (err) {
    console.error(err);
    process.exit(1);
  }
}

wipe();
