import { t } from '../locale'
import { ChevronDown } from 'lucide-react'

export function Method() {
  return (
    <details className="method">
      <summary>
        <ChevronDown size={18} />
        {t('Calculation method', 'Μέθοδος υπολογισμού')}
      </summary>
      <div className="method-text">
        <div>
          <h3>{t('Interest and time', 'Επιτόκιο και χρόνος')}</h3>
          <p>
            {t(
              'For a nominal annual rate r compounded n times a year, the annual growth factor is (1 + r/n)ⁿ. Continuous compounding uses exp(r). For an effective annual return a, the factor is 1 + a. For an effective monthly return m, it is (1 + m)¹². Rates in these equations are decimals.',
              'Για ονομαστικό ετήσιο επιτόκιο r και n ανατοκισμούς τον χρόνο, ο ετήσιος συντελεστής είναι (1 + r/n)ⁿ. Με συνεχή ανατοκισμό ισούται με exp(r). Για ετήσια απόδοση a ισούται με 1 + a και για μηνιαία απόδοση m με (1 + m)¹². Οι συντελεστές εκφράζονται σε δεκαδική μορφή.',
            )}
          </p>
          <p>
            {t(
              'Between cash flows, the annual factor is raised to the elapsed fraction of a year. The model uses a fixed year with 365 daily, 52 weekly, 26 biweekly, or 12 monthly periods. Monthly and yearly reports observe the same investment trajectory.',
              'Μεταξύ ροών ο ετήσιος συντελεστής υψώνεται σε δύναμη ίση με το κλάσμα του έτους που πέρασε. Το μοντέλο χρησιμοποιεί 365 ημέρες, 52 εβδομάδες, 26 δεκαπενθήμερα ή 12 μήνες ανά έτος. Οι μηνιαίες και ετήσιες αναφορές παρακολουθούν την ίδια επένδυση.',
            )}
          </p>
        </div>
        <div>
          <h3>{t('Deposits and withdrawals', 'Καταθέσεις και αναλήψεις')}</h3>
          <p>
            {t(
              'Beginning payments occur at period starts before the investment horizon. End payments require a complete period. Payments are not prorated.',
              'Οι πληρωμές αρχής περιόδου γίνονται πριν από τη λήξη της επένδυσης. Οι πληρωμές τέλους περιόδου προϋποθέτουν πλήρη περίοδο. Δεν επιμερίζονται.',
            )}
          </p>
          <p>
            {t(
              'At a shared boundary, growth accrues first, followed by ending deposits and withdrawals. The closing balance is then recorded before beginning payments for the next period. Deposits precede withdrawals within each group. Withdrawals use available funds, with unfunded amounts recorded as shortfalls.',
              'Σε κοινή χρονική στιγμή υπολογίζονται πρώτα οι αποδόσεις και ακολουθούν οι καταθέσεις και οι αναλήψεις τέλους περιόδου. Το υπόλοιπο καταγράφεται πριν από τις πληρωμές της επόμενης περιόδου. Οι καταθέσεις προηγούνται των αναλήψεων κάθε ομάδας. Τυχόν ανεπαρκές υπόλοιπο καταγράφεται ως έλλειμμα.',
            )}
          </p>
          <p>
            {t(
              'Annual adjustments apply to payment periods starting on or after each anniversary. Percentage adjustments compound. Fixed adjustments add the specified amount each year. Payment amounts stop at zero.',
              'Οι ετήσιες μεταβολές ισχύουν για περιόδους που ξεκινούν από κάθε επέτειο και μετά. Τα ποσοστά ανατοκίζονται, ενώ τα σταθερά ποσά προστίθενται κάθε χρόνο. Μια πληρωμή δεν μειώνεται κάτω από το μηδέν.',
            )}
          </p>
        </div>
        <div>
          <h3>{t('Fees, inflation, and goals', 'Χρεώσεις, πληθωρισμός και στόχοι')}</h3>
          <p>
            {t(
              'The annual net growth factor is the gross factor multiplied by (1 − annual fee). Gross earnings and fees accrue on the same balance using their logarithmic rates. Initial capital plus deposits, less fulfilled withdrawals, plus gross earnings, less fees equals the closing balance.',
              'Ο καθαρός ετήσιος συντελεστής ισούται με τον μικτό επί (1 − ετήσια χρέωση). Μικτά κέρδη και χρεώσεις υπολογίζονται στο ίδιο κεφάλαιο με λογαριθμικούς ρυθμούς. Το τελικό υπόλοιπο ισούται με το αρχικό κεφάλαιο συν τις καταθέσεις και τα μικτά κέρδη, μείον τις αναλήψεις που καλύφθηκαν και τις χρεώσεις.',
            )}
          </p>
          <p>
            {t(
              'Purchasing power divides the nominal balance by (1 + inflation) raised to elapsed years. Goals are assessed at the initial balance and each month-end. Earlier attainment remains recorded if the final balance later falls below the target. Doubling time uses positive net growth alone, excluding cash flows.',
              'Η αγοραστική δύναμη ισούται με το ονομαστικό υπόλοιπο διαιρεμένο με το (1 + πληθωρισμός) υψωμένο στα έτη που πέρασαν. Ο στόχος ελέγχεται στην αρχή και στο τέλος κάθε μήνα. Η πρώτη επίτευξη διατηρείται ακόμη και αν το υπόλοιπο μειωθεί αργότερα. Ο χρόνος διπλασιασμού αφορά μόνο θετικές καθαρές αποδόσεις χωρίς ροές.',
            )}
          </p>
        </div>
        <div>
          <h3>{t('Inputs and saved plans', 'Δεδομένα και αποθήκευση')}</h3>
          <p>
            {t(
              'The horizon is at most 100 years. Monetary inputs are limited to 1 trillion and projected monetary totals to 10 trillion. Interest rates are capped at 1,000% in magnitude, subject to a positive accumulation factor. Effective rates and inflation exceed −100%. Annual fees range from 0% to below 100%.',
              'Η διάρκεια περιορίζεται στα 100 έτη. Τα ποσά εισόδου φτάνουν έως 1 τρισ. και τα υπολογιζόμενα ποσά έως 10 τρισ. Τα επιτόκια φτάνουν σε απόλυτη τιμή έως 1.000% με θετικό συντελεστή. Οι αποδόσεις και ο πληθωρισμός υπερβαίνουν το −100%. Οι ετήσιες χρεώσεις κυμαίνονται από 0% έως κάτω του 100%.',
            )}
          </p>
          <p>
            {t(
              'Rounding applies to display and export. Currency selection changes units without converting amounts. Settings are saved in this browser. Shared links include the assumptions needed to reproduce a plan.',
              'Η στρογγυλοποίηση αφορά την εμφάνιση και την εξαγωγή. Η επιλογή νομίσματος δεν μετατρέπει τα ποσά. Τα δεδομένα αποθηκεύονται στο πρόγραμμα περιήγησης. Οι σύνδεσμοι περιέχουν τις παραδοχές του πλάνου.',
            )}
          </p>
          <p>
            {t(
              'Projections use constant return, fee, and inflation assumptions. Taxes, variable market returns, and institution-specific crediting schedules are outside the model.',
              'Ο υπολογιστής θεωρεί σταθερή απόδοση, χρέωση και πληθωρισμό. Δεν περιλαμβάνει φόρους, μεταβολές της αγοράς ή ειδικούς κανόνες πίστωσης.',
            )}
          </p>
        </div>
      </div>
    </details>
  )
}
