import { describe, it, expect } from '@jest/globals';
import { NetworkError } from '../errors/NetworkError';
import { ParseError }   from '../errors/ParseError';
import { NotFoundError } from '../errors/NotFoundError';

describe('Error classes', () => {
    it('NetworkError has correct name and message', () => {
        const err = new NetworkError('connection refused');
        expect(err.name).toBe('NetworkError');
        expect(err.message).toBe('connection refused');
        expect(err instanceof Error).toBe(true);
        expect(err instanceof NetworkError).toBe(true);
    });

    it('ParseError has correct name and message', () => {
        const err = new ParseError('no products found');
        expect(err.name).toBe('ParseError');
        expect(err.message).toBe('no products found');
        expect(err instanceof Error).toBe(true);
    });

    it('NotFoundError has correct name and message', () => {
        const err = new NotFoundError('device 99 not found');
        expect(err.name).toBe('NotFoundError');
        expect(err.message).toBe('device 99 not found');
        expect(err instanceof Error).toBe(true);
    });
});

