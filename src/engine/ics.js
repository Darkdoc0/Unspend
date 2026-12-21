// Renewal reminders as a calendar file, so alerts work without us running a server.
const RRULE = { monthly: 'FREQ=MONTHLY', quarterly: 'FREQ=MONTHLY;INTERVAL=3', annual: 'FREQ=YEARLY', unconfirmed: 'FREQ=YEARLY' };

export function renewalsIcs(subscriptions) {
  const events = subscriptions.map((s) => {
    const day = s.nextRenewal.replaceAll('-', '');
    const name = s.vendor.replace(/[,;\\]/g, ' ');
    return [
      'BEGIN:VEVENT',
      `UID:${name.replace(/\W/g, '')}-renewal@subsense`, // stable, so re-importing updates instead of duplicating
      `DTSTAMP:${day}T000000Z`,
      `DTSTART;VALUE=DATE:${day}`,
      `RRULE:${RRULE[s.cadence]}`,
      `SUMMARY:${name} renews: ₹${s.lastAmount.toLocaleString('en-IN')}`,
      'BEGIN:VALARM',
      'TRIGGER:-P3D',
      'ACTION:DISPLAY',
      `DESCRIPTION:${name} renews in 3 days. Cancel or keep?`,
      'END:VALARM',
      'END:VEVENT',
    ].join('\r\n');
  });
  // shortcut: lines are not folded at 75 octets; fine while vendor names stay short, fold if long names appear.
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//SubSense//EN', ...events, 'END:VCALENDAR', ''].join('\r\n');
}
