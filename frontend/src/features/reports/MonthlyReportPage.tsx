import { useId, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Calendar, Download, FileBarChart2, Printer } from 'lucide-react';
import { getCurrentYearMonth } from '../../lib/format';
import { MonthlyReportPrintView } from './MonthlyReportPrintView';
import {
  getReportApiErrorMessage,
  REPORTS_QUERY_KEY,
  reportsApi,
} from './reportsApi';

interface MonthlyReportPageProps {
  initialMonth?: string;
}

export function MonthlyReportPage({ initialMonth }: MonthlyReportPageProps) {
  const monthInputId = useId();
  const [month, setMonth] = useState(initialMonth ?? getCurrentYearMonth());
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  const reportQuery = useQuery({
    queryKey: [...REPORTS_QUERY_KEY, 'monthly', month],
    queryFn: ({ signal }) => reportsApi.fetchMonthlyReport(month, signal),
    enabled: /^\d{4}-(0[1-9]|1[0-2])$/.test(month),
  });

  async function handleExportCsv() {
    setExportError(null);
    setExporting(true);
    try {
      await reportsApi.downloadMonthlyReportCsv(month);
    } catch (err) {
      setExportError(getReportApiErrorMessage(err, 'Impossible de télécharger le fichier CSV.'));
    } finally {
      setExporting(false);
    }
  }

  function handlePrint() {
    window.print();
  }

  const queryError = reportQuery.error
    ? getReportApiErrorMessage(reportQuery.error, 'Impossible de charger le rapport financier.')
    : null;

  return (
    <div className="space-y-6 print:space-y-0">
      {/* Barre d'outils masquée à l'impression */}
      <div className="print:hidden bg-white border border-[#E5E2D9] rounded-2xl p-4 sm:p-5 flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="flex flex-col sm:flex-row sm:items-end gap-3">
          <div>
            <label
              htmlFor={monthInputId}
              className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[#404A3B] mb-1.5"
            >
              <Calendar className="w-3.5 h-3.5 text-[#14532D]" />
              <span>Mois du rapport</span>
            </label>
            <input
              id={monthInputId}
              type="month"
              value={month}
              onChange={(e) => {
                setExportError(null);
                setMonth(e.target.value);
              }}
              className="h-11 px-3.5 rounded-xl border border-[#D1CEC5] bg-white text-sm font-medium text-[#181D16] focus:outline-none focus:border-[#14532D]"
            />
          </div>
          <p className="text-xs text-[#707A6A] pb-1">
            Calculé côté serveur à partir du journal de caisse immuable.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => void handleExportCsv()}
            disabled={exporting || reportQuery.isLoading || !reportQuery.data}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[#14532D] bg-white text-[#14532D] text-sm font-semibold hover:bg-[#14532D]/5 disabled:opacity-50 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>{exporting ? 'Export en cours…' : 'Exporter CSV'}</span>
          </button>
          <button
            type="button"
            onClick={handlePrint}
            disabled={reportQuery.isLoading || !reportQuery.data}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#14532D] text-white text-sm font-semibold hover:bg-[#0F3E21] disabled:opacity-50 cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>Imprimer / PDF</span>
          </button>
        </div>
      </div>

      {exportError && (
        <div className="print:hidden p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm">
          {exportError}
        </div>
      )}

      {reportQuery.isLoading ? (
        <div className="bg-white border border-[#E5E2D9] rounded-2xl p-10 text-center space-y-2">
          <FileBarChart2 className="w-8 h-8 text-[#14532D]/50 mx-auto" />
          <p className="text-sm text-[#707A6A]">Génération du rapport financier mensuel…</p>
        </div>
      ) : queryError ? (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm">
          {queryError}
        </div>
      ) : reportQuery.data ? (
        <MonthlyReportPrintView report={reportQuery.data} />
      ) : (
        <div className="bg-white border border-[#E5E2D9] rounded-2xl p-8 text-center text-sm text-[#707A6A]">
          Sélectionnez un mois valide (AAAA-MM) pour afficher le rapport.
        </div>
      )}
    </div>
  );
}
