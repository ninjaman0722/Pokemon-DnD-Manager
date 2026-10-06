import { render, screen, fireEvent, act } from '@testing-library/react';
import { describe, it, expect, afterEach } from 'vitest';
import { DialogHost } from '../DialogHost';
import { showAlert, showConfirm, showPrompt, useDialogStore } from '../../../store/zustand/useDialogStore';

describe('DialogHost', () => {
  afterEach(() => act(() => useDialogStore.getState().close(null)));

  it('shows an alert and resolves when closed', async () => {
    render(<DialogHost />);
    let done: Promise<void>;
    act(() => { done = showAlert('Party is full!', 'Party Full'); });
    expect(screen.getByText('Party is full!')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    await expect(done!).resolves.toBeUndefined();
    expect(useDialogStore.getState().dialog).toBeNull();
  });

  it('resolves confirm with true on confirm and false on cancel', async () => {
    render(<DialogHost />);
    let yes: Promise<boolean>;
    act(() => { yes = showConfirm('Release?', { confirmText: 'Release' }); });
    fireEvent.click(screen.getByRole('button', { name: 'Release' }));
    expect(await yes!).toBe(true);

    let no: Promise<boolean>;
    act(() => { no = showConfirm('Release?', { cancelText: 'Keep' }); });
    fireEvent.click(screen.getByRole('button', { name: 'Keep' }));
    expect(await no!).toBe(false);
  });

  it('resolves prompt with the typed text, or null when cancelled', async () => {
    render(<DialogHost />);
    let text: Promise<string | null>;
    act(() => { text = showPrompt('New Trainer', 'Name...'); });
    fireEvent.change(screen.getByPlaceholderText('Name...'), { target: { value: 'Gary' } });
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    expect(await text!).toBe('Gary');

    let cancelled: Promise<string | null>;
    act(() => { cancelled = showPrompt('New Trainer'); });
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(await cancelled!).toBeNull();
  });

  it('a new dialog cancels the open one', async () => {
    let first: Promise<boolean>;
    act(() => { first = showConfirm('First?'); });
    act(() => { showAlert('Second'); });
    expect(await first!).toBe(false);
    expect(useDialogStore.getState().dialog?.message).toBe('Second');
  });
});
