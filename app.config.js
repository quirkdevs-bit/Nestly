const fs = require('fs');

/** app.json, plus Firebase's file once it is in this folder. Without it the app still builds, but gets no alerts. */
module.exports = ({ config }) => (fs.existsSync('./google-services.json') ? { ...config, android: { ...config.android, googleServicesFile: './google-services.json' } } : config);
