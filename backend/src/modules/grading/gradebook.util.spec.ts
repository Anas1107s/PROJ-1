import { computeStudentCourseGrade } from './gradebook.util';
import { GradingMode, MissingWorkPolicy } from '../../database/entities/course.entity';
import { SubmissionStatus } from '../../database/entities/submission.entity';

describe('Gradebook Formulas (PDF Section 6.1)', () => {
  it('computes total points percentage accurately', () => {
    const res = computeStudentCourseGrade(
      [
        {
          assignmentId: 'a1',
          possiblePoints: 100,
          categoryId: null,
          earnedPoints: 85,
          isExcused: false,
          submissionStatus: SubmissionStatus.RETURNED,
        },
        {
          assignmentId: 'a2',
          possiblePoints: 50,
          categoryId: null,
          earnedPoints: 40,
          isExcused: false,
          submissionStatus: SubmissionStatus.RETURNED,
        },
      ],
      [],
      GradingMode.TOTAL_POINTS,
      MissingWorkPolicy.MARK_MISSING_NO_AUTO_ZERO,
    );
    // (85 + 40) / (100 + 50) * 100 = 125 / 150 * 100 = 83.33%
    expect(res.totalEarned).toBe(125);
    expect(res.totalPossible).toBe(150);
    expect(res.overallPercentage).toBeCloseTo(83.33, 2);
  });

  it('never silently treats missing assignments as zero when policy is MARK_MISSING_NO_AUTO_ZERO', () => {
    const res = computeStudentCourseGrade(
      [
        {
          assignmentId: 'a1',
          possiblePoints: 100,
          categoryId: null,
          earnedPoints: 90,
          isExcused: false,
          submissionStatus: SubmissionStatus.RETURNED,
        },
        {
          assignmentId: 'a2',
          possiblePoints: 100,
          categoryId: null,
          earnedPoints: null,
          isExcused: false,
          submissionStatus: SubmissionStatus.MISSING,
        },
      ],
      [],
      GradingMode.TOTAL_POINTS,
      MissingWorkPolicy.MARK_MISSING_NO_AUTO_ZERO,
    );
    expect(res.overallPercentage).toBe(90);
    expect(res.totalPossible).toBe(100);
  });

  it('excludes excused assignments from possible points', () => {
    const res = computeStudentCourseGrade(
      [
        {
          assignmentId: 'a1',
          possiblePoints: 100,
          categoryId: null,
          earnedPoints: 80,
          isExcused: false,
          submissionStatus: SubmissionStatus.RETURNED,
        },
        {
          assignmentId: 'a2',
          possiblePoints: 100,
          categoryId: null,
          earnedPoints: 0,
          isExcused: true,
          submissionStatus: SubmissionStatus.RETURNED,
        },
      ],
      [],
      GradingMode.TOTAL_POINTS,
      MissingWorkPolicy.MARK_MISSING_NO_AUTO_ZERO,
    );
    expect(res.overallPercentage).toBe(80);
  });

  it('computes weighted category grade accurately', () => {
    const res = computeStudentCourseGrade(
      [
        {
          assignmentId: 'hw1',
          possiblePoints: 100,
          categoryId: 'cat-hw',
          earnedPoints: 80,
          isExcused: false,
          submissionStatus: SubmissionStatus.RETURNED,
        },
        {
          assignmentId: 'ex1',
          possiblePoints: 100,
          categoryId: 'cat-ex',
          earnedPoints: 90,
          isExcused: false,
          submissionStatus: SubmissionStatus.RETURNED,
        },
      ],
      [
        { categoryId: 'cat-hw', name: 'Homework', weight: 40 },
        { categoryId: 'cat-ex', name: 'Exams', weight: 60 },
      ],
      GradingMode.WEIGHTED_CATEGORIES,
      MissingWorkPolicy.MARK_MISSING_NO_AUTO_ZERO,
    );
    // 80 * 0.4 + 90 * 0.6 = 32 + 54 = 86
    expect(res.overallPercentage).toBeCloseTo(86, 2);
  });
});
