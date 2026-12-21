const quranLockTarget = require('../quranLockTarget');

/** @type {import('@bacons/apple-targets/app.plugin').Config} */
module.exports = { ...quranLockTarget('device-activity-monitor', []), bundleIdentifier: '.QuranLockMonitor' };
