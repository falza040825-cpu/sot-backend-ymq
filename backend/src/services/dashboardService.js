import { ROLE_LABEL_TO_KEY, ROLES } from '../utils/roleConstants.js';
import * as contentRepository from '../repositories/contentRepository.js';
import * as slotRepository from '../repositories/slotRepository.js';
import * as activityRepository from '../repositories/activityRepository.js';

export async function getOverview(currentUser) {
  const isKetua = currentUser.member_role === ROLES.KETUA_TIM;
  const roleKey = ROLE_LABEL_TO_KEY[currentUser.member_role] || null;

  const priorityTasksPromise = isKetua
    ? contentRepository.listChairmanPriorityTasks(6)
    : roleKey
      ? slotRepository.listMemberPriorityTasks(roleKey, 6)
      : Promise.resolve([]);

  const [stats, upcomingSchedules, priorityTasks, recentActivities] = await Promise.all([
    contentRepository.getDashboardStats(),
    contentRepository.listUpcomingSchedules(5),
    priorityTasksPromise,
    activityRepository.listRecentActivities(6),
  ]);

  return {
    stats,
    upcoming_schedules: upcomingSchedules.map((row) => ({
      content_id: row.content_id,
      title: row.title,
      platform_name: row.platform_name,
      category_name: row.category_name,
      workflow_status: row.workflow_status,
      pub_date: row.pub_date,
      deadline_date: row.deadline_date,
      priority_level: row.priority_level,
      is_overdue: Boolean(row.is_overdue),
    })),
    priority_tasks: priorityTasks.map((row) => ({
      ...row,
      is_overdue: Boolean(row.is_overdue),
    })),
    recent_activities: recentActivities.map((row) => ({
      activity_id: row.activity_id,
      actor_name: row.actor_name,
      actor_initials: row.actor_initials,
      avatar_class: row.avatar_class,
      action_text: row.action_text,
      target_title: row.target_title,
      time_label: row.time_label,
    })),
  };
}

