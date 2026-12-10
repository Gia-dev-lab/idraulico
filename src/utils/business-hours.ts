export interface BusinessHour {
  day: number;
  opens: string;
  closes: string;
}

export type AvailabilityState = 'open' | 'closed' | 'unconfigured';

export interface Availability {
  state: AvailabilityState;
  label: string;
}

const WEEKDAYS: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

function toMinutes(value: string): number | undefined {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value);
  return match ? Number(match[1]) * 60 + Number(match[2]) : undefined;
}

export function getAvailability(
  hours: BusinessHour[],
  now: Date = new Date(),
): Availability {
  if (hours.length === 0) {
    return { state: 'unconfigured', label: 'Orari da confermare' };
  }
  if (hours.some(({ day, opens, closes }) => (
    !Number.isInteger(day)
    || day < 0
    || day > 6
    || toMinutes(opens) === undefined
    || toMinutes(closes) === undefined
    || opens === closes
  ))) {
    return { state: 'unconfigured', label: 'Orari da confermare' };
  }

  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Rome',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  const day = WEEKDAYS[values.weekday];
  const minute = Number(values.hour) * 60 + Number(values.minute);

  const isOpen = hours.some(({ day: openingDay, opens, closes }) => {
    const opening = toMinutes(opens);
    const closing = toMinutes(closes);
    if (opening === undefined || closing === undefined) return false;
    if (closing > opening) {
      return day === openingDay && minute >= opening && minute < closing;
    }

    return (day === openingDay && minute >= opening)
      || (day === (openingDay + 1) % 7 && minute < closing);
  });

  return isOpen
    ? { state: 'open', label: 'Pronto intervento attivo' }
    : { state: 'closed', label: 'Fuori orario · scrivici' };
}
