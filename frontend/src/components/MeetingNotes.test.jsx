import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import MeetingNotes from './MeetingNotes';
import SavedRecaps from './SavedRecaps';
import { AuthContext } from '../contexts/AuthContext';

jest.mock('axios', () => ({ create: () => ({}) }));
const entry = { id: 'item1', text: 'Confirm the venue', author: 'Alex', kind: 'next' };
const board = { entries: [entry], sessionId: 'meeting1', revision: 1 };
afterEach(() => localStorage.clear());

test('explicit save handles failure, success and subsequent board changes', () => {
    localStorage.setItem('token', 'test-token');
    const emit = jest.fn().mockImplementationOnce((event, token, ack) => ack(null, { error: 'Please retry.' }))
        .mockImplementationOnce((event, token, ack) => ack(null, { sessionId: 'meeting1', revision: 1 }));
    const socket = { connected: true, timeout: () => ({ emit }) };
    const view = revision => <MeetingNotes visible board={{ ...board, revision }} socket={socket} />;
    const { rerender } = render(view(1));
    expect(emit).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Save recap to my history' }));
    expect(screen.getByRole('status')).toHaveTextContent('Please retry.');
    fireEvent.click(screen.getByRole('button', { name: 'Save recap to my history' }));
    expect(screen.getByRole('button', { name: 'Saved to my history' })).toBeDisabled();
    rerender(view(2));
    expect(screen.getByRole('button', { name: 'Save recap to my history' })).toBeEnabled();
});

test('personal history groups saved items by their meeting purpose', async () => {
    const getMyRecaps = async () => [{ _id: 'recap1', roomCode: 'Friday', savedAt: new Date().toISOString(), entries: [entry] }];
    render(<AuthContext.Provider value={{ getMyRecaps }}><SavedRecaps /></AuthContext.Provider>);
    fireEvent.click(await screen.findByText('Friday'));
    expect(screen.getByRole('heading', { name: 'Next steps' })).toBeInTheDocument();
    expect(screen.getByText('Confirm the venue')).toBeVisible();
});
