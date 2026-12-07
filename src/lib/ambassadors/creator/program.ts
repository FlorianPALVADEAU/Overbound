import { pickEffectiveRows } from '@/lib/ambassadors/program'
import type {
  CreatorEarnedTarget,
  CreatorLevel,
  CreatorLevelRow,
  CreatorNextReward,
  CreatorProgramRules,
  CreatorRecurringRule,
  CreatorRuleRow,
} from './types'

export const CREATOR_MAX_POINTS_PER_SUBMISSION = 3

export const buildCreatorRules = (
  levelRows: CreatorLevelRow[],
  ruleRows: CreatorRuleRow[],
  programYear: number,
): CreatorProgramRules => {
  const levels = pickEffectiveRows(levelRows, programYear)
    .map(({ effective_year: _effectiveYear, ...level }) => level)
    .sort((a, b) => a.points_required - b.points_required)
  const [rule] = pickEffectiveRows(ruleRows, programYear)
  const recurring: CreatorRecurringRule | null = rule
    ? { base_points: rule.recurring_base_points, interval_points: rule.recurring_interval_points, reward_name: rule.recurring_reward_name }
    : null
  return { levels, recurring }
}

const lastLevelNumber = (levels: CreatorLevel[]): number =>
  levels.reduce((max, level) => Math.max(max, level.reward_level), 0)

/** Recurring rewards are numbered after the last ladder level: first one is lastLevel + 1. */
export const countRecurringRewards = (recurring: CreatorRecurringRule | null, totalPoints: number): number => {
  if (!recurring || totalPoints < recurring.base_points + recurring.interval_points) return 0
  return Math.floor((totalPoints - recurring.base_points) / recurring.interval_points)
}

export const getCreatorCurrentLevel = (levels: CreatorLevel[], totalPoints: number): number =>
  levels.reduce((unlocked, level) => (totalPoints >= level.points_required ? Math.max(unlocked, level.reward_level) : unlocked), 0)

export const getCreatorNextReward = (rules: CreatorProgramRules, totalPoints: number): CreatorNextReward | null => {
  const level = rules.levels.find((item) => totalPoints < item.points_required)
  if (level) {
    return {
      reward_level: level.reward_level,
      reward_name: level.reward_name,
      points_required: level.points_required,
      points_remaining: level.points_required - totalPoints,
      recurring: false,
    }
  }
  const { recurring } = rules
  if (!recurring) return null
  const earned = countRecurringRewards(recurring, totalPoints)
  const pointsRequired = recurring.base_points + (earned + 1) * recurring.interval_points
  return {
    reward_level: lastLevelNumber(rules.levels) + earned + 1,
    reward_name: recurring.reward_name,
    points_required: pointsRequired,
    points_remaining: pointsRequired - totalPoints,
    recurring: true,
  }
}

/** Every reward (ladder and recurring) the total points justify, in order. Used to create reward rows. */
export const listCreatorEarnedTargets = (rules: CreatorProgramRules, totalPoints: number): CreatorEarnedTarget[] => {
  const targets: CreatorEarnedTarget[] = rules.levels
    .filter((level) => totalPoints >= level.points_required)
    .map((level) => ({
      reward_level: level.reward_level,
      reward_name: level.reward_name,
      kind: level.kind,
      points_required: level.points_required,
      discount_percent: level.discount_percent,
      code_valid_hours: level.code_valid_hours,
      recurring: false,
    }))
  const { recurring } = rules
  const count = countRecurringRewards(recurring, totalPoints)
  if (recurring) {
    const first = lastLevelNumber(rules.levels) + 1
    for (let index = 1; index <= count; index += 1) {
      targets.push({
        reward_level: first + index - 1,
        reward_name: recurring.reward_name,
        kind: 'bib',
        points_required: recurring.base_points + index * recurring.interval_points,
        discount_percent: null,
        code_valid_hours: null,
        recurring: true,
      })
    }
  }
  return targets
}
