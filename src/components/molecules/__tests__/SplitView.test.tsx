import { render } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { SplitView } from '../SplitView';

describe('SplitView - Responsive Breakpoint Layout Classes Verification', () => {
  const defaultProps = {
    leftPanel: <div data-testid="left-panel">Left Panel Content</div>,
    rightPanel: <div data-testid="right-panel">Right Panel Content</div>,
    isOpen: false,
    closeRight: vi.fn(),
  };

  it('verifies aside panel has correct classes when closed (isOpen=false)', () => {
    const { container } = render(<SplitView {...defaultProps} />);

    // When isOpen is false, the aside panel is rendered with specific classes
    const aside = container.querySelector('aside');
    expect(aside).toBeDefined();
    expect(aside).not.toBeNull();

    const className = aside!.className;

    // Must be hidden on md viewports and visible on lg viewports
    expect(className).toContain('md:hidden');
    expect(className).toContain('lg:flex');

    // Ensure there are no conflicting classes when closed
    // Specifically, no md:flex is present when isOpen is false
    expect(className).not.toContain('md:flex');

    // Check translation classes (translated offscreen on mobile)
    expect(className).toContain('translate-x-full');
    expect(className).toContain('md:translate-x-0');
  });

  it('verifies aside panel has correct classes when open (isOpen=true)', () => {
    const { container } = render(<SplitView {...defaultProps} isOpen={true} />);

    const aside = container.querySelector('aside');
    expect(aside).toBeDefined();
    expect(aside).not.toBeNull();

    const className = aside!.className;

    // Must have md:flex and translate-x-0 when open
    expect(className).toContain('md:flex');
    expect(className).toContain('translate-x-0');

    // Ensure it does not have md:hidden or lg:flex when open
    expect(className).not.toContain('md:hidden');
    expect(className).not.toContain('lg:flex');
  });

  it('verifies left panel has correct classes depending on isOpen', () => {
    // When isOpen is false, left panel is 'flex'
    const { container: containerClosed } = render(<SplitView {...defaultProps} isOpen={false} />);
    const leftPanelClosed = containerClosed.querySelector('[data-testid="left-panel"]')?.parentElement;
    expect(leftPanelClosed?.className).toContain('flex');
    expect(leftPanelClosed?.className).not.toContain('hidden');

    // When isOpen is true, left panel has 'hidden md:flex'
    const { container: containerOpen } = render(<SplitView {...defaultProps} isOpen={true} />);
    const leftPanelOpen = containerOpen.querySelector('[data-testid="left-panel"]')?.parentElement;
    expect(leftPanelOpen?.className).toContain('hidden');
    expect(leftPanelOpen?.className).toContain('md:flex');
  });
});
