/**
 * Route paths for every page in docs/stitch-screen-map.md.
 * Paths are proposals from phase 0; role prefixes separate the per-role Stitch variants of the same page.
 * Each prefix is admitted only to its role by RoleGuard.
 */
export const paths = {
  home: '/',
  login: '/login',
  /** Public request to join the choir; it creates no account. */
  join: '/join',
  forgotPassword: '/forgot-password',
  /** Target of the emailed reset link; the backend's PasswordReset__WebUrl must point here. */
  resetPassword: '/reset-password',
  /** Signed-in users; Admin-created accounts are sent here until they replace the emailed first password. */
  changePassword: '/change-password',
  profile: '/profile',

  admin: {
    dashboard: '/admin',
    accounts: '/admin/accounts',
    memberRegistrations: '/admin/member-registrations',
    nominations: '/admin/director-nominations',
    roles: '/admin/roles',
    skillCategories: '/admin/skill-categories',
    liturgicalCategories: '/admin/liturgical-categories',
    choirs: '/admin/choirs',
    joinRequests: '/admin/choir-join-requests',
    settings: '/admin/settings',
    reports: '/admin/reports',
    aiUsage: '/admin/ai-usage',
    activityLog: '/admin/activity-log',
  },

  priest: {
    dashboard: '/priest',
    calendar: '/priest/calendar',
    programs: '/priest/programs',
    programCreate: '/priest/programs/new',
    programDetail: '/priest/programs/:programId',
    songListReview: '/priest/programs/:programId/song-review',
    nominations: '/priest/director-nominations',
    reports: '/priest/reports',
    notes: '/priest/notes',
  },

  director: {
    dashboard: '/director',
    members: '/director/members',
    choirs: '/director/choirs',
    joinRequests: '/director/choir-join-requests',
    skillApproval: '/director/skill-approval',
    nominations: '/director/director-nominations',
    programs: '/director/programs',
    programDetail: '/director/programs/:programId',
    songListProposal: '/director/programs/:programId/song-list',
    library: '/director/library',
    songDetail: '/director/library/:songId',
    rehearsals: '/director/rehearsals',
    rehearsalDetail: '/director/rehearsals/:rehearsalId',
    attendance: '/director/attendance',
    participation: '/director/participation',
    roster: '/director/roster',
    practice: '/director/practice',
    practiceNew: '/director/practice/new',
    reports: '/director/reports',
    notes: '/director/notes',
  },
} as const
