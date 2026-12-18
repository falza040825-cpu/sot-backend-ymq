import * as reportRepository from '../repositories/reportRepository.js';

export async function getReportsSummary(periodLabel = 'Okt 2026') {
  const cleanPeriod = (periodLabel || 'Okt 2026').trim();

  const [liveTotals, byPlatform, byMember, byPeriod] = await Promise.all([
    reportRepository.getLiveContentTotals(),
    reportRepository.listPlatformSnapshots(cleanPeriod),
    reportRepository.listMemberSnapshots(cleanPeriod),
    reportRepository.listPeriodSnapshots(),
  ]);

  return {
    period_label: cleanPeriod,
    live_totals: liveTotals,
    by_platform: byPlatform.map((row) => ({
      platform_name: row.platform_name,
      planned_count: Number(row.planned_count || 0),
      done_count: Number(row.done_count || 0),
      late_count: Number(row.late_count || 0),
      completion_rate: Number(row.completion_rate || 0),
    })),
    by_member: byMember.map((row) => ({
      member_display: row.member_display,
      initials: row.initials,
      avatar_class: row.avatar_class,
      done_count: Number(row.done_count || 0),
      ontime_count: Number(row.ontime_count || 0),
      late_count: Number(row.late_count || 0),
      ontime_rate: Number(row.ontime_rate || 0),
    })),
    by_period: byPeriod.map((row) => ({
      period_label: row.period_label,
      total_planned: Number(row.total_planned || 0),
      total_done: Number(row.total_done || 0),
    })),
  };
}

