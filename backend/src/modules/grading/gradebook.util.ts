import { GradingMode, MissingWorkPolicy } from '../../database/entities/course.entity';
import { SubmissionStatus } from '../../database/entities/submission.entity';

export interface GradeItemInput {
  assignmentId: string;
  possiblePoints: number | null;
  categoryId: string | null;
  earnedPoints: number | null;
  isExcused: boolean;
  submissionStatus: SubmissionStatus;
}

export interface CategoryWeightInput {
  categoryId: string;
  name: string;
  weight: number;
}

/**
 * Exact Grade Calculation Formulas (PDF Section 6.1, Page 10):
 * - Total points: Percentage = (Earned points / Possible points) * 100
 * - Weighted categories: Final grade = Sum(category average * category weight)
 * - Missing, excused, and ungraded work follow explicit policy; never silently treat all missing as 0.
 */
export function computeStudentCourseGrade(
  items: GradeItemInput[],
  categories: CategoryWeightInput[],
  gradingMode: GradingMode,
  missingPolicy: MissingWorkPolicy,
): {
  overallPercentage: number | null;
  totalEarned: number;
  totalPossible: number;
  categoryBreakdown: { categoryId: string; name: string; weight: number; averagePercent: number | null }[];
} {
  if (gradingMode === GradingMode.NO_OVERALL_GRADE) {
    return { overallPercentage: null, totalEarned: 0, totalPossible: 0, categoryBreakdown: [] };
  }

  const applicableItems = items.filter((item) => {
    if (item.possiblePoints === null || item.possiblePoints <= 0) return false;
    if (item.isExcused) return false;
    // Ungraded items are excluded until graded unless explicitly zeroed by teacher
    if (item.earnedPoints === null) {
      return missingPolicy === MissingWorkPolicy.EXPLICIT_ZERO_BY_TEACHER &&
        item.submissionStatus === SubmissionStatus.MISSING;
    }
    return true;
  });

  let totalEarned = 0;
  let totalPossible = 0;
  for (const item of applicableItems) {
    const earned = item.earnedPoints ?? 0;
    totalEarned += earned;
    totalPossible += item.possiblePoints!;
  }

  if (gradingMode === GradingMode.TOTAL_POINTS || categories.length === 0) {
    const overallPercentage =
      totalPossible > 0 ? Math.round((totalEarned / totalPossible) * 10000) / 100 : null;
    return {
      overallPercentage,
      totalEarned,
      totalPossible,
      categoryBreakdown: [],
    };
  }

  // WEIGHTED_CATEGORIES: normalize weights over categories that actually have graded work
  let weightedSum = 0;
  let activeWeightSum = 0;
  const categoryBreakdown: {
    categoryId: string;
    name: string;
    weight: number;
    averagePercent: number | null;
  }[] = [];

  for (const cat of categories) {
    const catItems = applicableItems.filter((i) => i.categoryId === cat.categoryId);
    if (catItems.length === 0) {
      categoryBreakdown.push({
        categoryId: cat.categoryId,
        name: cat.name,
        weight: cat.weight,
        averagePercent: null,
      });
      continue;
    }
    const catEarned = catItems.reduce((acc, i) => acc + (i.earnedPoints ?? 0), 0);
    const catPossible = catItems.reduce((acc, i) => acc + (i.possiblePoints ?? 0), 0);
    const catAvg = catPossible > 0 ? (catEarned / catPossible) * 100 : 0;

    weightedSum += catAvg * (cat.weight / 100);
    activeWeightSum += cat.weight;
    categoryBreakdown.push({
      categoryId: cat.categoryId,
      name: cat.name,
      weight: cat.weight,
      averagePercent: Math.round(catAvg * 100) / 100,
    });
  }

  const overallPercentage =
    activeWeightSum > 0
      ? Math.round(((weightedSum / (activeWeightSum / 100)) * 100)) / 100
      : null;

  return {
    overallPercentage,
    totalEarned,
    totalPossible,
    categoryBreakdown,
  };
}
