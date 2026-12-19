// Preserve resolver implementations and handler constructors shipped in Client Protocol 1.0.
// Append in the order operations were added: each one gets its own Kotlin constructor.
export const ADDITIONAL_OPERATION_FIELDS: Record<string, readonly string[]> = {
  Query: ['verifyAppOwnership', 'canMakePaymentsIOS'],
  Mutation: ['showAlternativeBillingOnlyInformationDialogAndroid'],
};

// Swift published these in alphabetical position; a later addition goes last
// in its initializer, so an unlabeled trailing closure keeps its parameter.
export const SWIFT_ALPHABETICAL_ADDITIONS: readonly string[] = [
  'verifyAppOwnership',
  'showAlternativeBillingOnlyInformationDialogAndroid',
];
