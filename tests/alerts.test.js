const test = require("node:test");
const assert = require("node:assert");
const {upcomingEvents, channelKey} = require("../alerts.js");

const ics = events => "BEGIN:VCALENDAR\r\n" + events.map(e => "BEGIN:VEVENT\r\n" + e.join("\r\n") + "\r\nEND:VEVENT\r\n").join("") + "END:VCALENDAR\r\n";
const from = Date.UTC(2026, 11, 7), span = 14 * 86400000;  // Mon 7 Dec 2026 00:00 UTC, two weeks
const starts = rows => rows.map(r => new Date(r.start).toISOString().slice(0, 16));

test("single events: zone, UTC, all-day, folded and escaped summary, cancelled", () => {
  const rows = upcomingEvents(ics([
    ["UID:a", "SUMMARY:ประชุม\\, ทีม", "DTSTART;TZID=Asia/Bangkok:20261210T100000"],
    ["UID:b", "SUMMARY:Long", " title", "DTSTART:20261211T013000Z"],  // a folded line continues after CRLF + space
    ["UID:c", "SUMMARY:Holiday", "DTSTART;VALUE=DATE:20261212"],
    ["UID:d", "SUMMARY:Gone", "STATUS:CANCELLED", "DTSTART:20261210T010000Z"],
    ["UID:e", "SUMMARY:Last year", "DTSTART:20251210T010000Z"]
  ]), from, span);
  assert.deepEqual(rows.map(r => r.title), ["ประชุม, ทีม", "Longtitle", "Holiday"]);
  assert.equal(rows[0].start, Date.UTC(2026, 11, 10, 3));
  assert.equal(rows[1].start, Date.UTC(2026, 11, 11, 1, 30));
  assert.deepEqual([rows[2].start, rows[2].allDay], [new Date(2026, 11, 12).getTime(), true]);
});

test("repeats: weekly days, skipped dates, moved instance, count, monthly Nth weekday", () => {
  const rows = upcomingEvents(ics([
    ["UID:w", "SUMMARY:Gym", "DTSTART:20261123T120000Z", "RRULE:FREQ=WEEKLY;BYDAY=MO,WE,FR", "EXDATE:20261209T120000Z"],
    ["UID:w", "SUMMARY:Gym moved", "RECURRENCE-ID:20261211T120000Z", "DTSTART:20261211T150000Z"],
    ["UID:n", "SUMMARY:Three days", "DTSTART:20261206T080000Z", "RRULE:FREQ=DAILY;COUNT=3"],
    ["UID:m", "SUMMARY:First Monday", "DTSTART:20261102T020000Z", "RRULE:FREQ=MONTHLY;BYDAY=1MO"],
    ["UID:l", "SUMMARY:Second last Friday", "DTSTART:20261120T020000Z", "RRULE:FREQ=MONTHLY;BYDAY=-2FR"],
    ["UID:x", "SUMMARY:Unsupported", "DTSTART:20261201T020000Z", "RRULE:FREQ=MONTHLY;BYSETPOS=2;BYDAY=TU"]
  ]), from, span);
  const by = title => starts(rows.filter(r => r.title === title));
  assert.deepEqual(by("Gym"), ["2026-12-07T12:00", "2026-12-14T12:00", "2026-12-16T12:00", "2026-12-18T12:00"]);
  assert.deepEqual(by("Gym moved"), ["2026-12-11T15:00"]);
  assert.deepEqual(by("Three days"), ["2026-12-06T08:00", "2026-12-07T08:00", "2026-12-08T08:00"]);
  assert.deepEqual(by("First Monday"), ["2026-12-07T02:00"]);
  assert.deepEqual(by("Second last Friday"), ["2026-12-18T02:00"]);
  assert.deepEqual(by("Unsupported"), []);
});

test("channel links, handles and ids", () => {
  assert.equal(channelKey("https://www.youtube.com/@MKBHD/videos"), "@MKBHD");
  assert.equal(channelKey("@ช่องของฉัน"), "@ช่องของฉัน");
  assert.equal(channelKey("https://www.youtube.com/channel/UCBJycsmduvYEL83R_U4JriQ"), "UCBJycsmduvYEL83R_U4JriQ");
  assert.equal(channelKey("https://example.com/"), "");
});
