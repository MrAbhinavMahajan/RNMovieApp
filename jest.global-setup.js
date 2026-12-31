// A time zone west of UTC, so a date that is read in local time fails a test.
module.exports = async () => {
  process.env.TZ = 'America/Los_Angeles';
};
