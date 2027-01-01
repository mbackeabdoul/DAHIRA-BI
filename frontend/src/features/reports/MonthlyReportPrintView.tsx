import { formatDateFr, formatFcfa, formatYearMonth } from '../../lib/format';
import type { MonthlyFinancialReport } from './reportsApi';

interface MonthlyReportPrintViewProps {
  report: MonthlyFinancialReport;
}

function formatSignedFcfa(amount: number): string {
  if (amount > 0) return `+${formatFcfa(amount)}`;
  return formatFcfa(amount);
}

export function MonthlyReportPrintView({ report }: MonthlyReportPrintViewProps) {
  const isEmptyMonth =
    report.totalIn === 0 && report.totalOut === 0 && report.cancellations.count === 0;
  const activeExpenses = report.expensesByCategory.filter((item) => item.count > 0 || item.amount > 0);

  return (
    <article className="bg-white border border-[#E5E2D9] rounded-2xl overflow-hidden print:border-0 print:rounded-none print:shadow-none">
      {/* En-tête A4 sobre Dahira-Bi */}
      <header className="bg-[#14532D] text-white px-6 py-5 border-b-4 border-[#C9A227]">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-widest text-[#C9A227] font-semibold">
              Rapport financier mensuel
            </p>
            <h2 className="font-display text-xl sm:text-2xl font-bold mt-0.5">
              {report.dahira.name}
            </h2>
            <p className="text-sm text-white/85">{report.dahira.city}</p>
          </div>
          <div className="sm:text-right">
            <p className="font-display text-lg font-bold">{formatYearMonth(report.month)}</p>
            <p className="text-xs text-white/80 mt-0.5">
              Généré le {formatDateFr(report.generatedAt)}
            </p>
          </div>
        </div>
      </header>

      <div className="p-6 space-y-6">
        {/* Synthèse comptable principale */}
        <section aria-label="Synthèse comptable">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="p-4 rounded-xl bg-[#FAF8F3] border border-[#E5E2D9]">
              <p className="text-xs text-[#707A6A] font-medium">Solde d’ouverture</p>
              <p className="font-display text-lg font-bold text-[#181D16] mt-1">
                {formatFcfa(report.openingBalance)}
              </p>
            </div>
            <div className="p-4 rounded-xl bg-emerald-50/70 border border-emerald-200">
              <p className="text-xs text-[#15803D] font-medium">Total des entrées</p>
              <p className="font-display text-lg font-bold text-[#14532D] mt-1">
                {formatFcfa(report.totalIn)}
              </p>
            </div>
            <div className="p-4 rounded-xl bg-red-50/70 border border-red-200">
              <p className="text-xs text-[#B91C1C] font-medium">Total des dépenses</p>
              <p className="font-display text-lg font-bold text-[#B91C1C] mt-1">
                {formatFcfa(report.totalOut)}
              </p>
            </div>
            <div className="p-4 rounded-xl bg-[#FAF8F3] border border-[#E5E2D9]">
              <p className="text-xs text-[#707A6A] font-medium">Variation nette</p>
              <p
                className={`font-display text-lg font-bold mt-1 ${
                  report.netVariation >= 0 ? 'text-[#15803D]' : 'text-[#B91C1C]'
                }`}
              >
                {formatSignedFcfa(report.netVariation)}
              </p>
            </div>
            <div className="p-4 rounded-xl bg-[#14532D] text-white border border-[#14532D]">
              <p className="text-xs text-white/80 font-medium">Solde de clôture</p>
              <p className="font-display text-lg font-bold text-[#FAF8F3] mt-1">
                {formatFcfa(report.closingBalance)}
              </p>
            </div>
          </div>

          <p className="mt-3 text-xs text-[#404A3B] bg-[#FAF8F3] px-3.5 py-2 rounded-lg border border-[#E5E2D9]">
            Équilibre comptable : Solde d’ouverture ({formatFcfa(report.openingBalance)}) +
            Variation nette ({formatSignedFcfa(report.netVariation)}) = Solde de clôture (
            <strong>{formatFcfa(report.closingBalance)}</strong>).
          </p>
        </section>

        {isEmptyMonth && (
          <div className="p-4 rounded-xl bg-[#FAF8F3] border border-[#E5E2D9] text-sm text-[#404A3B]">
            Aucun mouvement financier enregistré sur ce mois. Le solde de clôture est identique au
            solde d’ouverture ({formatFcfa(report.closingBalance)}).
          </div>
        )}

        {/* Ventilation Entrées & Dépenses */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section className="space-y-3">
            <h3 className="font-display text-base font-bold text-[#14532D] border-b border-[#E5E2D9] pb-2">
              Entrées ventilées par nature
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[#E5E2D9] text-left text-xs uppercase text-[#707A6A]">
                    <th className="py-2 pr-3 font-semibold">Nature</th>
                    <th className="py-2 pl-3 text-right font-semibold">Montant</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECE9E0]">
                  <tr>
                    <td className="py-2.5 pr-3 text-[#181D16]">Sass mensuel</td>
                    <td className="py-2.5 pl-3 text-right font-medium">
                      {formatFcfa(report.entriesByType.sassMonthly)}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-3 text-[#181D16]">Collectes</td>
                    <td className="py-2.5 pl-3 text-right font-medium">
                      {formatFcfa(report.entriesByType.collection)}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-3 text-[#181D16]">Diayante</td>
                    <td className="py-2.5 pl-3 text-right font-medium">
                      {formatFcfa(report.entriesByType.diayante)}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-3 text-[#181D16]">Autres entrées manuelles</td>
                    <td className="py-2.5 pl-3 text-right font-medium">
                      {formatFcfa(report.entriesByType.manualIn)}
                    </td>
                  </tr>
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-[#14532D]/30 bg-[#FAF8F3] font-bold">
                    <td className="py-2.5 px-2 text-[#14532D]">Total des entrées</td>
                    <td className="py-2.5 px-2 text-right text-[#14532D]">
                      {formatFcfa(report.totalIn)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </section>

          <section className="space-y-3">
            <h3 className="font-display text-base font-bold text-[#14532D] border-b border-[#E5E2D9] pb-2">
              Dépenses par catégorie
            </h3>
            {activeExpenses.length === 0 ? (
              <p className="text-sm text-[#707A6A] py-4">
                Aucune dépense enregistrée sur ce mois.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-[#E5E2D9] text-left text-xs uppercase text-[#707A6A]">
                      <th className="py-2 pr-3 font-semibold">Catégorie</th>
                      <th className="py-2 px-2 text-center font-semibold">Nb</th>
                      <th className="py-2 pl-3 text-right font-semibold">Montant</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ECE9E0]">
                    {activeExpenses.map((cat) => (
                      <tr key={cat.category}>
                        <td className="py-2.5 pr-3 text-[#181D16]">{cat.label}</td>
                        <td className="py-2.5 px-2 text-center text-[#707A6A]">{cat.count}</td>
                        <td className="py-2.5 pl-3 text-right font-medium text-[#B91C1C]">
                          {formatFcfa(cat.amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-[#14532D]/30 bg-[#FAF8F3] font-bold">
                      <td className="py-2.5 px-2 text-[#181D16]" colSpan={2}>
                        Total des dépenses
                      </td>
                      <td className="py-2.5 px-2 text-right text-[#B91C1C]">
                        {formatFcfa(report.totalOut)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </section>
        </div>

        {/* Annulations et contre-écritures */}
        <section className="space-y-3 pt-2">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E2D9] pb-2">
            <h3 className="font-display text-base font-bold text-[#14532D]">
              Annulations et contre-écritures ({report.cancellations.count})
            </h3>
            <p className="text-xs text-[#404A3B]">
              Impact net : <strong>{formatSignedFcfa(report.cancellations.netImpact)}</strong>
            </p>
          </div>

          {report.cancellations.items.length === 0 ? (
            <p className="text-sm text-[#707A6A]">Aucune annulation enregistrée sur ce mois.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[#E5E2D9] text-left text-xs uppercase text-[#707A6A]">
                    <th className="py-2 pr-3 font-semibold">Date</th>
                    <th className="py-2 px-2 font-semibold">Contre-écriture</th>
                    <th className="py-2 px-2 font-semibold">Écriture annulée</th>
                    <th className="py-2 px-2 font-semibold">Motif</th>
                    <th className="py-2 px-2 font-semibold">Auteur</th>
                    <th className="py-2 pl-3 text-right font-semibold">Impact</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECE9E0]">
                  {report.cancellations.items.map((item) => (
                    <tr key={item.id}>
                      <td className="py-2.5 pr-3 whitespace-nowrap text-[#404A3B]">
                        {formatDateFr(item.occurredAt)}
                      </td>
                      <td className="py-2.5 px-2 font-mono text-xs text-[#181D16]">
                        {item.receiptReference}
                      </td>
                      <td className="py-2.5 px-2 text-[#181D16]">
                        <span className="font-medium">
                          {item.reversedLabel ?? 'Écriture annulée'}
                        </span>
                        {item.reversedReceiptReference && (
                          <span className="block text-xs text-[#707A6A]">
                            Réf. {item.reversedReceiptReference}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-2 text-[#404A3B]">{item.reason || '—'}</td>
                      <td className="py-2.5 px-2 text-[#404A3B]">{item.createdByName}</td>
                      <td
                        className={`py-2.5 pl-3 text-right font-semibold whitespace-nowrap ${
                          item.direction === 'out' ? 'text-[#B91C1C]' : 'text-[#15803D]'
                        }`}
                      >
                        {item.direction === 'out' ? '-' : '+'}
                        {formatFcfa(item.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </article>
  );
}
