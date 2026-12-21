import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { FormattedText } from '../formattedTextUtils';

describe('FormattedText', () => {
  it('renders paragraphs, headings, lists, bold, and italic instead of raw plain text', () => {
    const content = [
      '## Check-in Rules',
      '',
      'Please arrive **30 minutes** before *match time*.',
      '',
      '- Bring your own paddle',
      '- Valid ID required',
      '',
      '1. Check in at desk',
      '2. Warm up on Court 1',
    ].join('\n');

    const { container } = render(<FormattedText content={content} />);

    expect(container.querySelector('h4')?.textContent).toBe('Check-in Rules');
    expect(container.querySelector('strong')?.textContent).toBe('30 minutes');
    expect(container.querySelector('em')?.textContent).toBe('match time');
    expect(container.querySelectorAll('ul li').length).toBe(2);
    expect(container.querySelectorAll('ol li').length).toBe(2);
    expect(screen.getByText('Bring your own paddle')).toBeTruthy();
  });

  it('preserves exact numbering (no 1. 1. 1. reset) across blank lines and nested indented sub-bullets', () => {
    const content = [
      '1. Check-in starts at 7:00 AM',
      '  - Bring valid ID',
      '  - Confirm DUPR rating',
      '',
      '2. Match format is best of 3',
      '',
      '3. Respect referee decisions',
    ].join('\n');

    const { container } = render(<FormattedText content={content} />);
    const topOlItems = Array.from(container.querySelectorAll('ol > li'));
    expect(topOlItems.length).toBe(3);
    expect(topOlItems.map((li) => li.getAttribute('value'))).toEqual(['1', '2', '3']);

    const nestedUlItems = container.querySelectorAll('ol > li > ul > li');
    expect(nestedUlItems.length).toBe(2);
    expect(screen.getByText('Bring valid ID')).toBeTruthy();
  });

  it('preserves indentation on indented regular lines and supports 1) ordered syntax', () => {
    const content = [
      '1) First rule',
      '2) Second rule',
      '',
      '  Indented note line',
    ].join('\n');

    const { container } = render(<FormattedText content={content} />);
    const olItems = Array.from(container.querySelectorAll('ol > li'));
    expect(olItems.map((li) => li.getAttribute('value'))).toEqual(['1', '2']);
    expect(screen.getByText('Indented note line')).toBeTruthy();
  });
});
