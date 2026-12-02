import { fireEvent, render, screen } from '@testing-library/react';
import App from './App';
import { newRoom, parseRoom, roomPath } from './utils/rooms';

jest.mock('axios', () => ({ create: () => ({}) }));

test('new codes are short and existing UUID invites still resolve', () => {
    const crypto = window.crypto || require('crypto').webcrypto;
    if (!window.crypto) Object.defineProperty(window, 'crypto', { configurable: true, value: crypto });
    const code = newRoom();
    expect(code).toMatch(/^[2-9A-HJ-NP-Z]{5}-[2-9A-HJ-NP-Z]{5}$/);
    expect(parseRoom(window.location.origin + roomPath(code))).toBe(code);
    const legacy = '6ee9f722-8387-4e2f-9b25-1f03d3276435';
    expect(parseRoom(window.location.origin + roomPath(legacy))).toBe(legacy);
});

test('register action opens the registration form', () => {
    window.history.replaceState({}, '', '/');
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Register' }));
    expect(screen.getByLabelText('Full name')).toBeRequired();
});

test('links and codes identify the same room', () => {
    const code = 'team planning';
    expect(parseRoom(window.location.origin + roomPath(code) + '?source=resume#demo')).toBe(code);
    expect(parseRoom(code)).toBe(code);
    expect(parseRoom('https://other.example/team')).toBe('');
    expect(parseRoom('auth')).toBe('');
});
