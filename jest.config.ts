import type { Config } from 'jest';

const config: Config = {
    preset: 'ts-jest',
    testEnvironment: 'node',
    testMatch: ['**/*.test.ts'],
    collectCoverageFrom: [
        'src/**/*.ts',
        '!src/index.ts',
        '!src/**/*.test.ts',
        '!src/__tests__/**',
    ],
    coverageReporters: ['text', 'lcov'],
};

export default config;