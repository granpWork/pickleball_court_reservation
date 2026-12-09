import { describe, it, expect } from 'vitest';
import {
  parseTimeStringToHour,
  formatHourTo12h,
  generateTimeSlots,
} from '../timeSlotUtils';
import { getSlotPrice } from '../../components/admin/adminTypes';

describe('timeSlotUtils & court slot pricing', () => {
  it('parses midnight and noon aliases accurately', () => {
    expect(parseTimeStringToHour('12:00 AM')).toBe(24);
    expect(parseTimeStringToHour('12:00 MN')).toBe(24);
    expect(parseTimeStringToHour('MIDNIGHT')).toBe(24);

    expect(parseTimeStringToHour('12:00 PM')).toBe(12);
    expect(parseTimeStringToHour('12:00 MD')).toBe(12);
    expect(parseTimeStringToHour('12:00 NN')).toBe(12);
    expect(parseTimeStringToHour('NOON')).toBe(12);

    expect(parseTimeStringToHour('05:00 AM')).toBe(5);
    expect(parseTimeStringToHour('10:00 PM')).toBe(22);
  });

  it('formats 24-hour integers into 12-hour strings', () => {
    expect(formatHourTo12h(0)).toBe('12:00 AM');
    expect(formatHourTo12h(5)).toBe('05:00 AM');
    expect(formatHourTo12h(12)).toBe('12:00 PM');
    expect(formatHourTo12h(18)).toBe('06:00 PM');
    expect(formatHourTo12h(24)).toBe('12:00 AM');
  });

  it('generates 1-hour slots between open and close hours', () => {
    const slots = generateTimeSlots(5, 8);
    expect(slots).toHaveLength(3);
    expect(slots.map((s) => s.time)).toEqual([
      '05:00 AM - 06:00 AM',
      '06:00 AM - 07:00 AM',
      '07:00 AM - 08:00 AM',
    ]);
  });

  it('applies dayPrice before 6:00 PM (hour 18) and nightPrice from hour 18 onward', () => {
    expect(getSlotPrice(17, 150, 250)).toBe(150);
    expect(getSlotPrice(18, 150, 250)).toBe(250);
    expect(getSlotPrice(21, 150, 250)).toBe(250);
  });
});
