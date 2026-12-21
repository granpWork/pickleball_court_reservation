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
});
