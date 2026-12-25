export type CorrectionStatus = 'pending' | 'approved' | 'rejected' | 'revoked';

export type AuditCorrectionStatus = CorrectionStatus | 'none';

export type ReviewDecision = 'approved' | 'rejected';

export type AdminFilterStatus = 'all' | CorrectionStatus;

export type AdminSortOrder = 'created_desc' | 'date_asc';

export type AiCorrectionRole = 'auditor' | 'reviewer';

export type EventOriginRow = {
  data_hash: string;
  date: string;
  time: string | null;
  title: string;
  venue: string;
  source_url: string | null;
  event_type: string | null;
};

export type CorrectionRow = {
  id: string;
  data_hash: string;
  snapshot_date: string;
  snapshot_venue: string;
  snapshot_title: string;
  original_time: string | null;
  corrected_time: string;
  reason: string;
  source_url: string;
  status: CorrectionStatus;
  requested_by: string;
  review_comment: string | null;
  reviewed_by: string | null;
  created_at: string;
  reviewed_at: string | null;
  revoked_at: string | null;
  revoked_by: string | null;
};

export type CorrectionRequestInput = {
  data_hash: string;
  expected_original_time: string | null;
  corrected_time: string;
  reason: string;
  source_url: string;
};

export type CorrectionReviewInput = {
  id: string;
  decision: ReviewDecision;
  review_comment: string;
};

export type AuditTargetEvent = {
  data_hash: string;
  date: string;
  venue: string;
  title: string;
  original_time: string | null;
  effective_time: string | null;
  correction_status: AuditCorrectionStatus;
  source_url: string | null;
};

export type PendingCorrectionItem = {
  id: string;
  data_hash: string;
  date: string;
  venue: string;
  title: string;
  original_time: string | null;
  corrected_time: string;
  source_url: string;
  created_at: string;
};

export type AdminStatusCounts = {
  all: number;
  pending: number;
  approved: number;
  rejected: number;
  revoked: number;
};

export type AdminCorrectionItem = {
  id: string;
  data_hash: string;
  snapshot_date: string;
  snapshot_venue: string;
  snapshot_title: string;
  original_time: string | null;
  corrected_time: string;
  current_original_time: string | null;
  event_exists: boolean;
  is_currently_applied: boolean;
  reason: string;
  source_url: string;
  status: CorrectionStatus;
  requested_by: string;
  review_comment: string | null;
  reviewed_by: string | null;
  created_at_jst: string;
  reviewed_at_jst: string | null;
  revoked_at_jst: string | null;
  revoked_by: string | null;
};
