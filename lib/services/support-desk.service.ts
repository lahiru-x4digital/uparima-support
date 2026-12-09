import { apiGet } from "@/lib/api";
import type { DeskProfile, Staff } from "@/types/ticket";

/** The signed-in agent, with the permissions that decide which controls to show. */
export const getMe = () => apiGet<DeskProfile>("/support-desk/me");

/** Active staff for the "Assigned to" dropdown. */
export const listStaff = () => apiGet<Staff[]>("/support-desk/staff");

/** Active and deactivated staff, so a ticket's existing assignee can still show their
 * real name after the agent is deactivated, instead of falling back to "Staff #id". */
export const listAllStaff = () => apiGet<Staff[]>("/support-desk/staff", { params: { includeInactive: true } });
