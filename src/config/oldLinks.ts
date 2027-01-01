/**
 * D106: the course page (`/course/<id>`) is gone; Home shows each course. An old link to it, from
 * inside the app or from outside (biblesteps://course/<id>), opens Home instead.
 */
const OLD_COURSE_PAGE = /^\/?course\/[^/?#]+\/?(?:[?#].*)?$/;

export function isOldCoursePage(path: string): boolean {
  // biblesteps://course/x: the app's own scheme puts the route where a host would be.
  const route = path.replace(/^biblesteps:\/\//i, '');
  return OLD_COURSE_PAGE.test(route);
}
