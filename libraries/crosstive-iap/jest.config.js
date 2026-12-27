module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  watchman: false,
  roots: ['<rootDir>/modules/iap/lib'],
  testMatch: ['**/*.test.{ts,tsx}'],
  transform: {
    '^.+\\.tsx?$': [
      'ts-jest',
      {tsconfig: {jsx: 'react-jsx', esModuleInterop: true, skipLibCheck: true}},
    ],
  },
  // The fake store stands in for the generated native module.
  moduleNameMapper: {
    '^react-native$':
      '<rootDir>/modules/iap/lib/__tests__/fixtures/react-native.ts',
    '(^|/)\\.\\./src$': '<rootDir>/modules/iap/lib/__tests__/fixtures/iap.ts',
    '^@amazon-devices/keplerscript-appstore-iap-lib$':
      '<rootDir>/modules/iap/lib/__tests__/fixtures/vega.ts',
  },
  collectCoverageFrom: [
    'modules/iap/lib/**/*.{ts,tsx}',
    '!modules/iap/lib/**/__tests__/**',
  ],
  coveragePathIgnorePatterns: ['<rootDir>/modules/iap/lib/types.ts'],
};
