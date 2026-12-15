import { assertValidSubmissionTransition } from './submission-state-machine';
import { SubmissionStatus } from '../../database/entities/submission.entity';

describe('Assignment Submission State Machine (PDF Section 5.1)', () => {
  it('allows valid lifecycle transitions', () => {
    expect(() =>
      assertValidSubmissionTransition(SubmissionStatus.ASSIGNED, SubmissionStatus.IN_PROGRESS),
    ).not.toThrow();
    expect(() =>
      assertValidSubmissionTransition(SubmissionStatus.IN_PROGRESS, SubmissionStatus.SUBMITTED),
    ).not.toThrow();
    expect(() =>
      assertValidSubmissionTransition(SubmissionStatus.SUBMITTED, SubmissionStatus.RECLAIMED),
    ).not.toThrow();
    expect(() =>
      assertValidSubmissionTransition(SubmissionStatus.SUBMITTED, SubmissionStatus.GRADED),
    ).not.toThrow();
    expect(() =>
      assertValidSubmissionTransition(SubmissionStatus.RETURNED, SubmissionStatus.RESUBMITTED),
    ).not.toThrow();
  });

  it('rejects invalid state jumps such as ASSIGNED -> RECLAIMED or GRADED -> RECLAIMED', () => {
    expect(() =>
      assertValidSubmissionTransition(SubmissionStatus.ASSIGNED, SubmissionStatus.RECLAIMED),
    ).toThrow();
    expect(() =>
      assertValidSubmissionTransition(SubmissionStatus.GRADED, SubmissionStatus.RECLAIMED),
    ).toThrow();
  });
});
