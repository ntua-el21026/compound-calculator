export type Language = 'en' | 'el'
export const languageKey = 'compound:language'
export function language(): Language {
  return typeof document !== 'undefined' && document.documentElement.lang === 'el' ? 'el' : 'en'
}
export function t(en: string, el: string) {
  return language() === 'el' ? el : en
}
const greekErrors: Record<string, string> = {
  'Enter 0 to 1 trillion.': 'Εισαγάγετε ποσό από 0 έως 1 τρισ.',
  'Enter 0 to 100 whole years.': 'Ακέραια έτη από 0 έως 100.',
  'Enter 0 to 11 whole months.': 'Ακέραιοι μήνες από 0 έως 11.',
  'The maximum is 100 years.': 'Η μέγιστη διάρκεια είναι 100 έτη.',
  'Enter 1 to 365 whole periods.': 'Ακέραιες περίοδοι από 1 έως 365.',
  'Enter −1,000% to 1,000%.': 'Εισαγάγετε −1.000% έως 1.000%.',
  'An effective rate must exceed −100%.': 'Η απόδοση πρέπει να υπερβαίνει το −100%.',
  'Enter 0% up to but excluding 100%.': 'Εισαγάγετε από 0% έως κάτω του 100%.',
  'Inflation must exceed −100% and be at most 1,000%.':
    'Πληθωρισμός πάνω από −100% και έως 1.000%.',
  'Enter a positive goal up to 1 trillion.': 'Θετικός στόχος έως 1 τρισ.',
  'Enter −100% to 1,000%.': 'Εισαγάγετε −100% έως 1.000%.',
  'Enter −1 trillion to 1 trillion.': 'Εισαγάγετε −1 τρισ. έως 1 τρισ.',
  'Projected amounts exceed 10 trillion. Reduce the horizon, rate or payments.':
    'Τα ποσά υπερβαίνουν τα 10 τρισ. Μειώστε τη διάρκεια, το επιτόκιο ή τα ποσά των ροών.',
}
export function errorText(error: string) {
  if (language() === 'en') return error
  return (
    greekErrors[error] ??
    error.replace(
      /^APR must exceed (.+) at this frequency\.$/,
      'Το APR πρέπει να υπερβαίνει το $1 σε αυτή τη συχνότητα.',
    )
  )
}
