import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { StatusBadge } from '../components/common/StatusBadge';

const STATUSES = [
  ['running', 'Running'],
  ['success', 'Succeeded'],
  ['failed', 'Failed'],
] as const;

const RAW_PALETTE =
  /\b(?:bg|text|border|ring|from|to|via|fill|stroke)-(?:red|green|blue|yellow|amber|emerald|slate|gray|grey|zinc|neutral|orange|sky|indigo|violet|purple|pink|rose|teal|cyan|lime|stone|white|black)(?:-\d{2,3})?\b/;
const DECORATIVE_MOTION = /\bblur|gradient|backdrop|glow|animate-(?:bounce|ping)|(?:fade|slide|zoom)-in/;

function allClasses(container: HTMLElement): string {
  return Array.from(container.querySelectorAll('*'))
    .concat(container.firstElementChild ? [container.firstElementChild] : [])
    .map((el) => el.getAttribute('class') ?? '')
    .join(' ');
}

describe('StatusBadge', () => {
  it.each(STATUSES)('renders the %s label', (status, label) => {
    const { container } = render(<StatusBadge status={status} />);
    expect(container.textContent).toContain(label);
  });

  it('uses theme token classes, never raw palette colours', () => {
    for (const [status] of STATUSES) {
      const { container, unmount } = render(<StatusBadge status={status} />);
      expect(allClasses(container)).not.toMatch(RAW_PALETTE);
      unmount();
    }
  });

  it('has no entrance animations, glows, blurs or gradients', () => {
    for (const [status] of STATUSES) {
      const { container, unmount } = render(<StatusBadge status={status} />);
      expect(allClasses(container)).not.toMatch(DECORATIVE_MOTION);
      unmount();
    }
  });

  it('still distinguishes the three states visually or textually', () => {
    const html = STATUSES.map(([s]) => render(<StatusBadge status={s} />).container.innerHTML);
    expect(new Set(html).size).toBe(3);
  });
});
