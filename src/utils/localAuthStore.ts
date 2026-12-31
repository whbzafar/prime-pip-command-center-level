/**
 * Earlier versions kept a list of students, with passwords that could be read, in the browser and at an open address outside this app.
 * Accounts now exist only on the server. This clears what those versions left behind on a device; nobody is signed out by it.
 */
const LEFTOVERS = ['primepipfx_registered_students', 'primepipfx_admin_master_password'];
export function forgetOldStudentList(store: Pick<Storage, 'removeItem'> | null = typeof window === 'undefined' ? null : window.localStorage): void {
  for (const key of LEFTOVERS) try { store?.removeItem(key); } catch { /* storage is blocked, so nothing was kept there either */ }
}
