module.exports = {
    displayName: 'web',
    preset: '../../jest.preset.js',
    testEnvironment: 'jsdom',
    transform: {
        '^.+\\.[tj]sx?$': ['babel-jest', { presets: ['@nx/react/babel'] }],
    },
    moduleNameMapper: {
        '\\.css$': '<rootDir>/test/style-mock.cjs',
    },
    moduleFileExtensions: ['ts', 'tsx', 'js', 'jsx'],
    coverageDirectory: '../../coverage/apps/web',
    setupFilesAfterEnv: ['<rootDir>/test/setup.ts'],
};
