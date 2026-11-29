/**
 * User-submitted correction reports.
 *
 * Safety invariant: reports NEVER mutate canonical campus data. They are
 * appended to a moderation queue (`pending`) and only an authenticated admin
 * portal may approve them in a future Supabase-backed phase.
 */
export type CorrectionEntityType =
  | 'place'
  | 'building'
  | 'floor'
  | 'room'
  | 'department'
  | 'staff'
  | 'route_edge';

export type CorrectionIssueType =
  | 'wrong_price'
  | 'wrong_hours'
  | 'room_moved'
  | 'closed_path'
  | 'contact_outdated'
  | 'wrong_location'
  | 'other';

export type CorrectionReportStatus = 'pending' | 'approved' | 'rejected';

export interface CorrectionReportInput {
  entityType: CorrectionEntityType;
  entityId: string;
  issueType: CorrectionIssueType;
  note?: string;
  /** Optional reporter contact. Never published and never required. */
  reporterContact?: string;
  /** Optional screen/deep-link context to help the reviewer. */
  pageUrl?: string;
}

export interface CorrectionReport {
  id: string;
  entityType: CorrectionEntityType;
  entityId: string;
  issueType: CorrectionIssueType;
  note: string;
  reporterContact?: string;
  pageUrl?: string;
  status: CorrectionReportStatus;
  createdAt: string;
  updatedAt: string;
  reviewedAt?: string;
  reviewedBy?: string;
  reviewNote?: string;
  source: 'user_report';
}

export interface CorrectionReportValidationResult {
  ok: boolean;
  errors: string[];
  value?: {
    entityType: CorrectionEntityType;
    entityId: string;
    issueType: CorrectionIssueType;
    note: string;
    reporterContact?: string;
    pageUrl?: string;
  };
}
