// The schedule types of the player (player/src/types/global.ts), which the copies of
// src/core import; the block leaves out the rest, which types the window.RADPLAPAG_*
// globals of the player page (ADR 0096, 0097).

/** Day keys for the weekly schedule */
export type ScheduleDayKey =
	| 'monday'
	| 'tuesday'
	| 'wednesday'
	| 'thursday'
	| 'friday'
	| 'saturday'
	| 'sunday';

/** A program of RADPLAPAG_PROGRAMS, which schedule slots point to by its id */
export interface ProgramDefinition {
	/** Unique program id */
	id: string;
	/** Program name */
	name: string;
	/** Program description (optional) */
	description?: string | null;
	/** Extended description (optional, plain text + line breaks) */
	extendedDescription?: string | null;
	/** Program logo image URL (optional) */
	logoUrl?: string | null;
}

/** A slot of the schedule; its program's name and logo come from RADPLAPAG_PROGRAMS */
export interface ScheduleEntry {
	/** Unique ID of program in RADPLAPAG_PROGRAMS array */
	program_id: string;
	/** Start time in "HH:MM" format (24-hour) */
	start: string;
	/** End time in "HH:MM" format (24-hour) */
	end: string;
	/** True when this slot is a rerun/repeat broadcast of the program */
	is_rerun?: boolean;
}

/** The weekly schedule: the slots of each day */
export interface Schedule {
	monday?: ScheduleEntry[];
	tuesday?: ScheduleEntry[];
	wednesday?: ScheduleEntry[];
	thursday?: ScheduleEntry[];
	friday?: ScheduleEntry[];
	saturday?: ScheduleEntry[];
	sunday?: ScheduleEntry[];
}
