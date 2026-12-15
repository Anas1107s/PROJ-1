import { BadRequestException } from '@nestjs/common';
import { SubmissionStatus } from '../../database/entities/submission.entity';

/**
 * Authoritative Server-Side Assignment Submission State Machine (PDF Section 5.1, Page 9).
 */
const ALLOWED_TRANSITIONS: Record<SubmissionStatus, SubmissionStatus[]> = {
  [SubmissionStatus.ASSIGNED]: [
    SubmissionStatus.IN_PROGRESS,
    SubmissionStatus.SUBMITTED,
    SubmissionStatus.MISSING,
    SubmissionStatus.GRADED,
    SubmissionStatus.RETURNED,
  ],
  [SubmissionStatus.IN_PROGRESS]: [
    SubmissionStatus.IN_PROGRESS,
    SubmissionStatus.SUBMITTED,
    SubmissionStatus.MISSING,
    SubmissionStatus.GRADED,
    SubmissionStatus.RETURNED,
  ],
  [SubmissionStatus.MISSING]: [
    SubmissionStatus.IN_PROGRESS,
    SubmissionStatus.SUBMITTED,
    SubmissionStatus.GRADED,
    SubmissionStatus.RETURNED,
  ],
  [SubmissionStatus.SUBMITTED]: [
    SubmissionStatus.RECLAIMED,
    SubmissionStatus.TO_REVIEW,
    SubmissionStatus.GRADED,
    SubmissionStatus.RETURNED,
  ],
  [SubmissionStatus.RECLAIMED]: [
    SubmissionStatus.IN_PROGRESS,
    SubmissionStatus.SUBMITTED,
    SubmissionStatus.MISSING,
  ],
  [SubmissionStatus.TO_REVIEW]: [
    SubmissionStatus.GRADED,
    SubmissionStatus.RETURNED,
  ],
  [SubmissionStatus.GRADED]: [
    SubmissionStatus.RETURNED,
    SubmissionStatus.GRADED,
  ],
  [SubmissionStatus.RETURNED]: [
    SubmissionStatus.RESUBMITTED,
    SubmissionStatus.GRADED,
    SubmissionStatus.RETURNED,
  ],
  [SubmissionStatus.RESUBMITTED]: [
    SubmissionStatus.TO_REVIEW,
    SubmissionStatus.GRADED,
    SubmissionStatus.RETURNED,
    SubmissionStatus.RECLAIMED,
  ],
};

export function assertValidSubmissionTransition(
  from: SubmissionStatus,
  to: SubmissionStatus,
): void {
  const allowed = ALLOWED_TRANSITIONS[from] || [];
  if (!allowed.includes(to)) {
    throw new BadRequestException(
      `Invalid submission state transition from ${from} to ${to}`,
    );
  }
}
