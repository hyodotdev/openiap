// Preserve resolver implementations and handler constructors shipped in Client Protocol 1.0.
export const ADDITIONAL_OPERATION_FIELDS: Record<string, readonly string[]> = {
  Query: ['verifyAppOwnership', 'canMakePaymentsIOS'],
  Mutation: ['showAlternativeBillingOnlyInformationDialogAndroid'],
};

// These already have a Kotlin constructor and Swift initializer parameter.
// A later addition leaves both untouched: Swift sets its property, Kotlin calls with<Name>.
export const CONSTRUCTOR_OPERATION_FIELDS: readonly string[] = [
  'verifyAppOwnership',
  'showAlternativeBillingOnlyInformationDialogAndroid',
];
