const quranLockTarget = require('../quranLockTarget');

/** @type {import('@bacons/apple-targets/app.plugin').Config} */
module.exports = { ...quranLockTarget('shield-action', ['UserNotifications']), bundleIdentifier: '.QuranLockShieldAction' };
