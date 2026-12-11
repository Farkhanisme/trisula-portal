export type SubmissionSummaryInput = {
  status: string;
  invoiceStatus: string | null;
};

export type SubmissionSummary = {
  total: number;
  awaiting: number;
  unpaid: number;
};

export function summarizeSubmissions(
  rows: SubmissionSummaryInput[],
): SubmissionSummary {
  return {
    total: rows.length,
    awaiting: rows.filter((row) => row.status === "submitted").length,
    unpaid: rows.filter((row) => row.invoiceStatus === "unpaid").length,
  };
}
