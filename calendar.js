import ical from "node-ical";

// Downloads one calendar. Accepts https://, webcal:// (iCloud share links) or a local .ics path.
async function loadCalendar(source) {
  if(source.startsWith("webcal://")) {
    source = "https://" + source.slice("webcal://".length);
  }

  if(/^https?:\/\//.test(source)) {
    return ical.async.fromURL(source);
  }

  return ical.async.parseFile(source);
}

// Returns the next event that starts after `now` across all calendars, or null.
export async function getNextEvent(sources, { now = new Date(), lookaheadDays = 60 } = {}) {
  const to = new Date(now.getTime() + lookaheadDays * 24 * 60 * 60 * 1000);

  const results = await Promise.allSettled(sources.map(loadCalendar));
  const instances = [];

  results.forEach((result, i) => {
    if(result.status === "rejected") {
      console.warn(`Could not read calendar #${i + 1}: ${result.reason.message}`);
      return;
    }

    for(const event of Object.values(result.value)) {
      // Moved/edited occurrences of repeating events are applied via their parent's `recurrences`.
      if(event.type !== "VEVENT" || event.recurrenceid) {
        continue;
      }

      if(event.status === "CANCELLED") {
        continue;
      }

      for(const instance of ical.expandRecurringEvent(event, { from: now, to })) {
        if(instance.start > now && instance.event?.status !== "CANCELLED") {
          instances.push(instance);
        }
      }
    }
  });

  instances.sort((a, b) => a.start - b.start);

  return instances[0] ?? null;
}
